import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Readable} from 'node:stream';
import {createWorkflow} from './workflow.mjs';
import {createLifecycle} from './lifecycle.mjs';
const db=new DatabaseSync(':memory:');let mode='ok',drafts=0,sends=0;
const state={people:[],accounts:[],projects:[{id:'J',name:'Test',currency:'SGD',owner:'team'}],posts:[],collabs:[]};
const flow=createWorkflow({db,lark:null,auth:{session:()=>({id:'test'})},getState:async()=>({state,revision:0}),saveState:async()=>{},validate:()=>{},baseURL:'https://creator.test',appId:'test',appSecret:'test',fetchImpl:async(url,opt)=>{
 const path=new URL(url).pathname;if(path.endsWith('/drafts')){drafts++;if(mode==='draft-drop')throw Error('network');if(mode==='draft-json')return {ok:true,json:async()=>{throw Error('bad JSON');}};if(mode==='draft-id')return {ok:true,json:async()=>({code:0,data:{}})};return {ok:true,json:async()=>({code:0,data:{draft:{id:'D'+drafts}}})};}
 if(path.endsWith('/send')){sends++;if(mode==='send-drop')throw Error('network');if(mode==='send-reject')return {ok:false,status:400,json:async()=>({code:1236018})};return {ok:true,json:async()=>({code:0,data:{message_id:'M'+sends}})};}throw Error(path);
}});
const store=flow.store,put=store.put.bind(store);await put({id:'MAIL_AUTH',kind:'mail',encrypted:flow.mail.seal({access_token:'test',until:Date.now()+86400000})});
async function call(path,payload){const req=Readable.from([Buffer.from(JSON.stringify(payload))]);req.method='POST';req.headers={host:'creator.test',origin:'https://creator.test','content-type':'application/json'};const res={writeHead(){},end(v){this.data=JSON.parse(v)}};await flow.handle(req,res,new URL(path,'https://creator.test'));return res.data;}
async function seed(id){await put({id,kind:'invite',project:'J',person:'P',name:'Creator',email:'creator@example.test',subject:'Test',body:'Test',status:'待发送',digest:'digest-'+id});return {id,digest:'digest-'+id,confirm:true};}
const row=async id=>(await store.rows()).find(r=>r.id===id);
try{
 for(const error of ['draft-drop','draft-json','draft-id']){mode=error;const request=await seed(error),before=sends;await assert.rejects(call('/api/workflow/send',request),/草稿/);const saved=await row(error);assert.equal(saved.status,'待发送');assert.equal(saved.failureStage,'draft');assert.match(saved.lastError,/未发送/);assert.equal(sends,before);}
 mode='ok';await call('/api/workflow/send',{id:'draft-drop',digest:'digest-draft-drop',confirm:true});assert.equal((await row('draft-drop')).status,'已提交邮箱');assert.equal((await row('draft-drop')).lastError,'');assert.equal((await row('draft-drop')).failureStage,'');
 mode='send-drop';const unknown=await seed('unknown');await assert.rejects(call('/api/workflow/send',unknown),/结果未知/);const count=sends;assert.equal((await row('unknown')).status,'结果未知');assert((await row('unknown')).draft);await call('/api/workflow/send',unknown);assert.equal(sends,count);const unresolved=await call('/api/workflow/reconcile',unknown);assert.equal(unresolved.checked,false);assert.equal((await row('unknown')).status,'结果未知');assert.equal(sends,count);
 mode='send-reject';const reject=await seed('reject');await assert.rejects(call('/api/workflow/send',reject),/1236018/);assert.equal((await row('reject')).status,'待发送');assert.equal((await row('reject')).failureStage,'send');
 const legacy=await seed('legacy');await put({...await row('legacy'),status:'结果未知',lastError:'旧草稿请求中断'});const previous=sends;const fixed=await call('/api/workflow/reconcile',legacy);assert.equal(fixed.status,'待发送');assert.equal(fixed.checked,true);assert.equal(sends,previous);assert.match((await row('legacy')).lastError,/尚未进入发送步骤/);
 await assert.rejects(call('/api/workflow/reconcile',{...legacy,digest:'wrong'}),/核对/);assert.equal(sends,previous);
 mode='ok';const ack=await seed('ack');let failed=false;store.put=async value=>{if(value.id==='ack'&&value.message&&!failed){failed=true;throw Error('persistence timeout');}return put(value)};
 await assert.rejects(call('/api/workflow/send',ack),/persistence timeout/);const acknowledged=await row('ack');assert.equal(acknowledged.status,'已提交邮箱');assert(acknowledged.message);const before=sends;await call('/api/workflow/send',ack);assert.equal(sends,before);
 store.put=put;const life=createLifecycle({store,mail:flow.mail,getState:async()=>({state,revision:0}),saveState:async()=>{},validate:()=>{},key:'test',baseURL:'https://creator.test'});
 mode='draft-drop';const notice={id:'notice-draft',kind:'notification',project:'J',person:'P',to:'creator@example.test',subject:'Test',body:'Test',type:'issued',status:'待发送'};await put(notice);const notSent=await life.sendNotice(notice);assert.equal(notSent.status,'发送失败');assert.equal(notSent.failureStage,'draft');
 mode='send-drop';const other={...notice,id:'notice-send'};await put(other);const notKnown=await life.sendNotice(other);assert.equal(notKnown.status,'结果未知');const notificationSends=sends;await life.sendNotice(notKnown);assert.equal(sends,notificationSends);
 console.log('PASS mail stages: draft network/JSON/missing-id failures remain unsent and manually retryable; actual send uncertainty stays blocked; explicit rejection is retryable; legacy pre-send reconciliation sends nothing; digest check; acknowledged message survives failed status persistence and cannot resend. No real mail.');
}finally{db.close();}
