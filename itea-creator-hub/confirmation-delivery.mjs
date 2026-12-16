// Durable confirmation jobs are claimed briefly; provider uploads never hold the business write lock.
export function createConfirmationDelivery({store,prepare,send,runInBackground=work=>work(),log=message=>console.error(message)}){
 let flight=null,timer=null;
 const run=async()=>{
  while(true){
   const row=await store.lock(async()=>{
    const rows=await store.rows(),job=rows.find(r=>r.kind==='notification'&&r.type==='confirmed'&&r.queuedConfirmation===true&&r.status==='待发送'&&!r.message);
    if(!job)return null;
    try{const fresh=await prepare(job,rows);return await store.put({...fresh,status:'准备草稿',queueStartedAt:new Date().toISOString()},{rows});}
    catch(e){await store.put({...job,status:'发送失败',failureStage:'prepare',lastError:'合作已保存，确认邮件准备失败：'+e.message},{rows});return {skip:true};}
   });
   if(!row)return;if(row.skip)continue;await send(row);
  }
 };
 function drain(){if(timer){clearTimeout(timer);timer=null;}if(flight)return flight;flight=runInBackground(run).finally(()=>{flight=null;});return flight;}
 function schedule(){if(timer)return;timer=setTimeout(()=>{timer=null;void drain().catch(e=>log('确认邮件后台处理未完成：'+e.message));},0);timer.unref?.();}
 async function resume(){
  await store.lock(async()=>{const rows=await store.rows();for(const n of rows)if(n.kind==='notification'&&n.type==='confirmed'&&n.queuedConfirmation===true&&n.status==='准备草稿'&&!n.message){
   // The sender durably records 发送中 before calling send. Preparing a draft cannot have sent it.
   await store.put({...n,status:'待发送',lastError:'服务恢复，继续处理已保存的确认邮件。'},{rows});
  }});schedule();
 }
 return {drain,schedule,resume};
}
