import {existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
export function diagnosticFetch(fetchImpl,{log,now=Date.now}){
 return async(url,options={})=>{
  const path=new URL(url).pathname,method=options.method||'GET';
  if(new URL(url).origin!=='https://open.larksuite.com'||!((method==='GET'&&path.endsWith('/user_mailboxes/me/profile'))||(method==='POST'&&path.endsWith('/user_mailboxes/collab%40itea.sg/drafts'))))throw Error('Diagnostic request blocked: only profile reads and unsent self-addressed drafts are allowed');
  if(method==='POST'){const mime=Buffer.from(JSON.parse(options.body).raw,'base64url').toString('utf8');const header=mime.split('\r\n\r\n')[0],recipients=[...header.matchAll(/^To:\s*(.+)\r?$/gm)];if(recipients.length!==1||recipients[0][1].trim()!=='collab@itea.sg'||/^(Cc|Bcc):/im.test(header))throw Error('Diagnostic draft must be addressed to collab@itea.sg');}
  const started=now(),bytes=Buffer.byteLength(options.body||'');
  try{const response=await fetchImpl(url,options);log({event:'probe_http',operation:method==='POST'?'draft':'profile',requestBytes:bytes,httpStatus:response.status,elapsedMs:now()-started});return response;}
  catch(e){const codes=error=>[error?.code,...(error?.errors||[]).flatMap(codes),...(error?.cause?codes(error.cause):[])].filter(v=>typeof v==='string'&&/^[A-Z0-9_]+$/.test(v));log({event:'probe_network_error',operation:method==='POST'?'draft':'profile',requestBytes:bytes,elapsedMs:now()-started,errorName:e?.name||'Error',networkCodes:[...new Set(codes(e))]});throw e;}
 };
}
export async function diagnose({store,mail,probe=false,log,now=Date.now}){
 const saved=await store.get('MAIL_AUTH');if(!saved){log({event:'authorization',saved:false});return;}
 const token=mail.unseal(saved.encrypted);log({event:'authorization',saved:true,expired:token.until<=now(),refreshAvailable:!!token.refresh_token});if(token.until<=now())return;
 try{await mail.api('/profile',{token:token.access_token,mailbox:'me'});log({event:'profile',ok:true});}catch(e){log({event:'profile',ok:false,status:e.status||0});return;}
 if(!probe){log({event:'finished',draftsAttempted:0,mailSent:false});return;}
  const input={to:'collab@itea.sg',subject:'itea mail diagnostics - DO NOT SEND',body:'Diagnostic draft only. Do not send.',id:'diagnostic-'+now(),token:token.access_token};
 try{await mail.draft(input);log({event:'small_draft',ok:true,mailSent:false});}catch(e){log({event:'small_draft',ok:false,status:e.status||0,mailSent:false});return;}
 const rows=await store.invitationRows(),source=rows.filter(r=>r.kind==='invite'&&!r.open&&!r.message&&r.mailDesign?.files?.length&&['待发送','结果未知'].includes(r.status)).sort((a,b)=>String(b.created||'').localeCompare(String(a.created||'')))[0];
 if(!source?.mailDesign?.files?.length){log({event:'attachment_probe',skipped:true,reason:'No unsent invitation with PDF snapshot',mailSent:false});return;}
 try{await mail.draft({...input,id:input.id+'-pdf',body:source.body,html:globalThis.MailDesign.html(source),design:source.mailDesign,project:source.project});log({event:'attachment_draft',ok:true,attachmentCount:source.mailDesign.files.length,mailSent:false});}catch(e){log({event:'attachment_draft',ok:false,status:e.status||0,mailSent:false});}
 log({event:'finished',mailSent:false,invitationStateChanged:false});
}
async function main(){
 const log=value=>console.log(JSON.stringify(value)),base=[process.cwd(),resolve(process.cwd(),'itea-creator-hub'),resolve(dirname(fileURLToPath(import.meta.url)),'..')].find(p=>existsSync(resolve(p,'lark-mail.mjs'))&&existsSync(resolve(p,'workflow-store.mjs')));
 if(!base)throw Error('Cannot locate application modules');
 const load=name=>import(pathToFileURL(resolve(base,name)).href),[{configuredLark},{WorkflowStore},{LarkMail},{createMailImages}]=await Promise.all(['lark-store.mjs','workflow-store.mjs','lark-mail.mjs','mail-images.mjs'].map(load));
 if(process.env.DATA_BACKEND!=='lark')throw Error('This probe is for the production Lark backend only');
 const lark=configuredLark(),store=new WorkflowStore({lark}),dataDir=resolve(process.env.DATA_DIR||resolve(base,'data')),mail=new LarkMail({store,images:createMailImages({dataDir}),appId:process.env.LARK_APP_ID,appSecret:process.env.LARK_APP_SECRET,baseURL:process.env.PUBLIC_BASE_URL,fetchImpl:diagnosticFetch(fetch,{log})});
 await diagnose({store:{get:id=>lark.withReadDeadline(()=>store.get(id)),invitationRows:()=>lark.withReadDeadline(()=>store.invitationRows({force:true}))},mail,probe:process.argv.includes('--probe-draft'),log});
}
if(process.argv[1]==='-'||process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(JSON.stringify({event:'diagnostic_failed',errorName:e.name,status:e.status||0,message:e.status?e.message:'Diagnostic setup failed'}));process.exitCode=1;});
