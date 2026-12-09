import {createPDFOptimizer} from './pdf-optimize.mjs';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {randomBytes} from 'node:crypto';
import {LarkError} from './lark-store.mjs';
export const MAX_PDF_BYTES=10*1024*1024;
const fail=(message,status=400)=>{throw new LarkError(message,status);};
export const pdfName=(project,person,kind)=>[project,...(kind==='event'?[]:[person]),kind==='event'?'Event Information':'Brief'].map(v=>String(v||'').replace(/[\\/:*?"<>|\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean).join('－')+'.pdf';
export function createMailPDFs({dataDir}){
 const optimizer=createPDFOptimizer({dataDir}),dir=resolve(dataDir,'mail-pdfs');mkdirSync(dir,{recursive:true});
 function get(id){if(!/^[a-f0-9]{40}$/.test(id||''))fail('PDF 编号无效');try{const r=JSON.parse(readFileSync(resolve(dir,id+'.json'),'utf8'));if(r.id!==id)throw Error();return r;}catch{fail('PDF 附件不存在，请重新上传');}}
 const descriptor=r=>({id:r.id,name:r.name,bytes:r.bytes,mime:'application/pdf'});
 function owned(project,id){const r=get(id);if(r.project!==project)fail('PDF 附件不属于此项目',403);return descriptor(r);}
 function upload(project,v){if(v?.mime!=='application/pdf'||typeof v.base64!=='string'||!v.base64.length||v.base64.length>Math.ceil(MAX_PDF_BYTES/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(v.base64))fail('请上传不超过10MB的 PDF 文件');const b=Buffer.from(v.base64,'base64');if(b.toString('base64')!==v.base64||b.length>MAX_PDF_BYTES||b.subarray(0,5).toString()!=='%PDF-'||!b.subarray(-2048).includes(Buffer.from('%%EOF')))fail('PDF 格式无效或超过10MB');const r={id:randomBytes(20).toString('hex'),project,name:String(v.name||'Brief.pdf').replace(/[\r\n\x00-\x1f]/g,'').slice(0,160),mime:'application/pdf',bytes:b.length,base64:v.base64,created:new Date().toISOString()};writeFileSync(resolve(dir,r.id+'.json'),JSON.stringify(r),{flag:'wx',mode:0o600});return descriptor(r);}
 function select(project,items=[]){if(!Array.isArray(items)||items.length>2)fail('每封邮件最多包含2份 PDF');const ids=new Set();let total=0;const selected=items.map(item=>{if(!item||ids.has(item.id)||!['event','brief'].includes(item.kind)||typeof item.name!=='string'||!item.name.endsWith('.pdf')||item.name.length>500||/[\r\n\x00-\x1f]/.test(item.name))fail('PDF 附件清单无效');ids.add(item.id);const r=owned(project,item.id);total+=r.bytes;return {...r,kind:item.kind,name:item.name};});if(total>MAX_PDF_BYTES)fail('本次 PDF 附件合计 '+(total/1024/1024).toFixed(2)+'MB，超过10MB上限（'+selected.map(r=>r.name+' '+(r.bytes/1024/1024).toFixed(2)+'MB').join('；')+'）。请压缩公共信息或方案 Brief 后重新上传。');return selected;}
 function compose(project,{projectName,personName,eventId='',schemeId=''}={}){return select(project,[...(eventId?[{id:eventId,kind:'event',name:pdfName(projectName,personName,'event')}]:[]),...(schemeId?[{id:schemeId,kind:'brief',name:pdfName(projectName,personName,'brief')}]:[])]);}
 function attachments(project,design){return select(project,design?.files||[]).map(v=>({...v,base64:get(v.id).base64}));}
 async function handle(req,res,url,actor,payload,{getState,rows,checkActor,json}){
  if(!url.pathname.startsWith('/api/mail-pdfs'))return false;
  if(!['admin','owner'].includes(actor.role))fail('仅管理员或项目负责人可使用 PDF 附件',403);checkActor(actor,rows);
  const m=url.pathname.match(/^\/api\/mail-pdfs\/([a-f0-9]{40})$/),record=req.method==='GET'&&m?get(m[1]):null,project=record?.project||payload?.project;
  if(!record&&!(req.method==='POST'&&url.pathname==='/api/mail-pdfs'))fail('PDF 请求无效');
  const state=(await getState({rows})).state,p=state.projects.find(p=>p.id===project);if(!p||actor.role==='owner'&&!globalThis.ProjectOwners.has(p,actor.owner))fail('无权使用此项目 PDF 附件',403);
  if(record){let name=url.searchParams.get('filename')||record.name;name=name.replace(/[\r\n\x00-\x1f]/g,'').slice(0,500);res.writeHead(200,{'Content-Type':'application/pdf','Content-Length':record.bytes,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Content-Disposition':"attachment; filename=\"Brief.pdf\"; filename*=UTF-8''"+encodeURIComponent(name)});res.end(Buffer.from(record.base64,'base64'));}
  else json(res,200,{pdf:upload(project,payload)});return true;
 }
 return {get,owned,descriptor,upload,select,compose,attachments,attachmentsForMail:async(project,design)=>optimizer.attachments(attachments(project,design)),handle};
}
