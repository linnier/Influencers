import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir,mkdtemp,readFile,writeFile,rename,rm,lstat} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {LarkError} from './lark-store.mjs';
const execute=promisify(execFile),MAX=10*1024*1024,valid=b=>b.length<=MAX&&b.subarray(0,5).toString()==='%PDF-'&&b.subarray(-2048).includes(Buffer.from('%%EOF'));
export function createPDFOptimizer({dataDir,run=execute,log=value=>console.info(JSON.stringify(value))}){
 const cache=join(dataDir,'mail-pdf-optimized'),flights=new Map();let queue=Promise.resolve();
 async function compress(base64){
  const input=Buffer.from(base64,'base64');if(input.length<128*1024||input.includes(Buffer.from('/ByteRange'))||input.includes(Buffer.from('/AcroForm')))return input;
  if(!valid(input))throw new LarkError('PDF 附件格式无效，请重新上传',400);
  const key=createHash('sha256').update('itea-pdf-mail-v1:').update(input).digest('hex'),path=join(cache,key+'.pdf');
  await mkdir(cache,{recursive:true,mode:0o700});
  try{const stat=await lstat(path);if(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=input.length){const found=await readFile(path);if(valid(found))return found;}}catch(e){if(e.code!=='ENOENT')throw e;}
  if(flights.has(key))return flights.get(key);
  const previous=queue;let release;queue=new Promise(resolve=>release=resolve);
  const task=(async()=>{await previous;let temp;try{temp=await mkdtemp(join(cache,'job-'));const source=join(temp,'source.pdf'),output=join(temp,'optimized.pdf');await writeFile(source,input,{mode:0o600});
   try{await run('gs',['-q','-dSAFER','-dBATCH','-dNOPAUSE','-sDEVICE=pdfwrite','-dCompatibilityLevel=1.7','-dPDFSETTINGS=/ebook','-dColorImageResolution=120','-dGrayImageResolution=120','-dMonoImageResolution=300','-dJPEGQ=85','-dEmbedAllFonts=true','-dSubsetFonts=true','-dAutoRotatePages=/None','-sOutputFile='+output,source],{timeout:30000,killSignal:'SIGKILL',maxBuffer:65536});}
   catch(e){throw new LarkError(e.code==='ENOENT'?'服务器尚未安装 PDF 自动压缩组件 Ghostscript，请联系管理员安装':'PDF 自动压缩未完成，请联系管理员核查；邮件尚未发送',503);}
   const optimized=await readFile(output);if(!valid(optimized))throw new LarkError('PDF 自动压缩结果无效，邮件尚未发送',502);
   if(optimized.length>=input.length*.95){await rename(source,path);return input;}
   await rename(output,path);return optimized;
  }finally{if(temp)await rm(temp,{recursive:true,force:true});release();flights.delete(key);}})();flights.set(key,task);return task;
 }
 async function attachments(files){const originalBytes=files.reduce((n,f)=>n+f.bytes,0);if(originalBytes<=1024*1024)return files;
  const out=[];for(const file of files){const b=await compress(file.base64);out.push({...file,bytes:b.length,base64:b.toString('base64')});}
  log({event:'pdf_mail_optimized',files:out.length,originalBytes,uploadBytes:out.reduce((n,f)=>n+f.bytes,0)});return out;
 }
 return {attachments};
}
