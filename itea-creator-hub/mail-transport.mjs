import https from 'node:https';
import {setTimeout as pause} from 'node:timers/promises';
export function pacedHTTPS({log,request=https.request,delayMs=2}){
 return async(url,options={})=>{
  const target=new URL(url);if(target.origin!=='https://open.larksuite.com')throw Error('Mail HTTPS host blocked');
  if(process.env.NODE_USE_ENV_PROXY==='1'&&(process.env.HTTPS_PROXY||process.env.HTTP_PROXY))throw Error('PDF 上传使用了显式代理配置，请由管理员核查代理支持');
  const body=Buffer.from(options.body||''),signal=options.signal,started=Date.now();signal?.throwIfAborted();
  return new Promise((resolve,reject)=>{let settled=false,readyResolve,readyReject;const ready=new Promise((ok,no)=>{readyResolve=ok;readyReject=no;});ready.catch(()=>{});
   const headers={...options.headers,...(body.length?{'Content-Length':String(body.length)}:{}),Connection:'close'};
   const req=request(target,{method:options.method||'GET',headers,agent:false},res=>{const parts=[];let bytes=0;res.on('data',part=>{bytes+=part.length;if(bytes>1024*1024){req.destroy(Error('Mail API response too large'));return;}parts.push(part);});res.on('error',fail);res.on('end',()=>{if(settled)return;settled=true;cleanup();resolve(new Response(Buffer.concat(parts),{status:res.statusCode,headers:res.headers}));});});
   function cleanup(){signal?.removeEventListener('abort',abort);}
   function fail(error){if(settled)return;settled=true;cleanup();readyReject(error);reject(error);}
   function abort(){req.destroy(signal.reason||Error('Mail upload aborted'));}
   signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();req.on('error',fail);
   req.on('socket',socket=>{socket.setNoDelay?.(true);socket.setMaxSendFragment?.(1024);if(socket.encrypted&&socket.secureConnecting!==false)socket.once('secureConnect',readyResolve);else readyResolve();});
   (async()=>{await ready;if(settled)return;req.flushHeaders?.();if(body.length)await pause(delayMs);let sent=0;for(let at=0;at<body.length;at+=1024){if(settled)return;signal?.throwIfAborted();const part=body.subarray(at,at+1024);if(!req.write(part))await new Promise((ok,no)=>{const drain=()=>{remove();ok();},error=e=>{remove();no(e);},remove=()=>{req.off('drain',drain);req.off('error',error);};req.once('drain',drain);req.once('error',error);});sent+=part.length;if(sent%(256*1024)===0)log({event:'mail_upload_progress',transport:'paced_https',bytesWritten:sent,totalBytes:body.length,elapsedMs:Date.now()-started});if(delayMs)await pause(delayMs);}req.end();log({event:'mail_body_written',transport:'paced_https',requestBytes:body.length,elapsedMs:Date.now()-started});})().catch(e=>req.destroy(e));
  });
 };
}
export function createMailTransport({fetchImpl=globalThis.fetch,log=value=>console.info(JSON.stringify(value)),request,delayMs=2,usePaced=fetchImpl===globalThis.fetch}={}){
 const upload=pacedHTTPS({log,...(request?{request}:{}),delayMs});
 return (url,options={})=>{const target=new URL(url),large=(options.method||'GET')==='POST'&&target.origin==='https://open.larksuite.com'&&target.pathname==='/open-apis/mail/v1/user_mailboxes/collab%40itea.sg/drafts'&&Buffer.byteLength(options.body||'')>=256*1024;return usePaced&&large?upload(url,options):fetchImpl(url,options);};
}
