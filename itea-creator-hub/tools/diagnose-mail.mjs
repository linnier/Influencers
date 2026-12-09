import https from 'node:https';
import {setTimeout as pause} from 'node:timers/promises';
import {existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
// Diagnostic-only alternative: same verified HTTPS endpoint, a new connection and paced writes.
export function pacedHTTPS({log,request=https.request,delayMs=2}){
 return async(url,options={})=>{
  const target=new URL(url);if(target.origin!=='https://open.larksuite.com')throw Error('Diagnostic HTTPS host blocked');
  if(process.env.NODE_USE_ENV_PROXY==='1'&&(process.env.HTTPS_PROXY||process.env.HTTP_PROXY))throw Error('Explicit proxy configuration requires operator review before this transport probe');
  const body=Buffer.from(options.body||''),signal=options.signal,started=Date.now();signal?.throwIfAborted();
  return new Promise((resolve,reject)=>{let settled=false,readyResolve,readyReject;const ready=new Promise((ok,no)=>{readyResolve=ok;readyReject=no;});ready.catch(()=>{});
   const headers={...options.headers,...(body.length?{'Content-Length':String(body.length)}:{}),Connection:'close'};
   const req=request(target,{method:options.method||'GET',headers,agent:false},res=>{const parts=[];let bytes=0;res.on('data',part=>{bytes+=part.length;if(bytes>1024*1024){req.destroy(Error('Diagnostic response too large'));return;}parts.push(part);});res.on('error',fail);res.on('end',()=>{if(settled)return;settled=true;cleanup();resolve(new Response(Buffer.concat(parts),{status:res.statusCode,headers:res.headers}));});});
   function cleanup(){signal?.removeEventListener('abort',abort);}
   function fail(error){if(settled)return;settled=true;cleanup();readyReject(error);reject(error);}
   function abort(){req.destroy(signal.reason||Error('Diagnostic aborted'));}
   signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();req.on('error',fail);
   req.on('socket',socket=>{socket.setNoDelay?.(true);socket.setMaxSendFragment?.(1024);if(socket.encrypted&&socket.secureConnecting!==false)socket.once('secureConnect',readyResolve);else readyResolve();});
   (async()=>{await ready;if(settled)return;req.flushHeaders?.();if(body.length)await pause(delayMs);let sent=0;for(let at=0;at<body.length;at+=1024){if(settled)return;signal?.throwIfAborted();const part=body.subarray(at,at+1024);if(!req.write(part))await new Promise((ok,no)=>{const drain=()=>{remove();ok();},error=e=>{remove();no(e);},remove=()=>{req.off('drain',drain);req.off('error',error);};req.once('drain',drain);req.once('error',error);});sent+=part.length;if(sent%(256*1024)===0)log({event:'probe_upload_progress',transport:'paced_https',bytesWritten:sent,totalBytes:body.length,elapsedMs:Date.now()-started});if(delayMs)await pause(delayMs);}req.end();log({event:'probe_body_written',transport:'paced_https',requestBytes:body.length,elapsedMs:Date.now()-started});})().catch(e=>req.destroy(e));
  });
 };
}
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
export async function diagnose({store,mail,probe=false,plainProbeFetch,log,now=Date.now}){
 const saved=await store.get('MAIL_AUTH');if(!saved){log({event:'authorization',saved:false});return;}
 const token=mail.unseal(saved.encrypted);log({event:'authorization',saved:true,expired:token.until<=now(),refreshAvailable:!!token.refresh_token});if(token.until<=now())return;
 try{await mail.api('/profile',{token:token.access_token,mailbox:'me'});log({event:'profile',ok:true});}catch(e){log({event:'profile',ok:false,status:e.status||0});return;}
 if(!probe){log({event:'finished',draftsAttempted:0,mailSent:false});return;}
  const input={to:'collab@itea.sg',subject:'itea mail diagnostics - DO NOT SEND',body:'Diagnostic draft only. Do not send.',id:'diagnostic-'+now(),token:token.access_token};
 try{await mail.draft(input);log({event:'small_draft',ok:true,mailSent:false});}catch(e){log({event:'small_draft',ok:false,status:e.status||0,mailSent:false});return;}
 if(plainProbeFetch){const originalFetch=mail.fetch,originalTimeout=mail.draftTimeoutMs;try{mail.fetch=plainProbeFetch;mail.draftTimeoutMs=20000;await mail.draft({...input,id:input.id+'-text',body:'Diagnostic text only. '.repeat(4096)});log({event:'large_plain_draft',transport:'default_fetch',ok:true,mailSent:false});}catch(e){log({event:'large_plain_draft',transport:'default_fetch',ok:false,status:e.status||0,mailSent:false});}finally{mail.fetch=originalFetch;mail.draftTimeoutMs=originalTimeout;}}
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
 const chosenTransport=process.argv.includes('--production-probe')?(await load('mail-transport.mjs')).createMailTransport({log}):process.argv.includes('--transport-probe')?pacedHTTPS({log}):fetch;
 const lark=configuredLark(),store=new WorkflowStore({lark}),dataDir=resolve(process.env.DATA_DIR||resolve(base,'data')),mail=new LarkMail({store,images:createMailImages({dataDir}),appId:process.env.LARK_APP_ID,appSecret:process.env.LARK_APP_SECRET,baseURL:process.env.PUBLIC_BASE_URL,fetchImpl:diagnosticFetch(chosenTransport,{log})});
 await diagnose({store:{get:id=>lark.withReadDeadline(()=>store.get(id)),invitationRows:()=>lark.withReadDeadline(()=>store.invitationRows({force:true}))},mail,probe:process.argv.includes('--probe-draft')||process.argv.includes('--transport-probe')||process.argv.includes('--production-probe'),...(process.argv.includes('--transport-probe')?{plainProbeFetch:diagnosticFetch(fetch,{log})}:{}),log});
}
if(process.argv[1]==='-'||process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(JSON.stringify({event:'diagnostic_failed',errorName:e.name,status:e.status||0,message:e.status?e.message:'Diagnostic setup failed'}));process.exitCode=1;});
