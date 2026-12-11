import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Readable} from 'node:stream';
import {createWorkflow} from './workflow.mjs';
import {createLifecycle} from './lifecycle.mjs';
const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10),db=new DatabaseSync(':memory:');
let actor={role:'admin',username:'admin'},revision=0,mailCalls=0,failAfterSave=false;
let state={people:[1,2,3].map(i=>({id:'P'+i,name:'Creator '+i,email:'person'+i+'@example.com',owner:'Amy',itea:'member'+i,contact:'',region:'SG',notes:''})),accounts:[1,2,3].map(i=>({id:'A'+i,person:'P'+i,platform:'Instagram',handle:'person'+i,fans:1000,url:''})),projects:[{id:'J1',name:'Project one',owner:'Amy',currency:'SGD',budget:1000},{id:'J2',name:'Project two',owner:'Bob',currency:'SGD',budget:500}],collabs:[],posts:[]};
const hooks={},getState=async()=>({state:structuredClone(state),revision}),saveState=async(s,r)=>{assert.equal(r,revision);state=structuredClone(s);revision++;if(failAfterSave){failAfterSave=false;throw Error('Simulated lost response after state write');}},validate=s=>assert(s.projects.length===2),authorize=async(path,payload,rows,s)=>{if(actor.role==='admin')return;assert.equal(actor.role,'owner');assert(s.projects.some(p=>p.id===payload.project&&p.owner===actor.owner),'Owner cannot mutate another project');};
const flow=createWorkflow({db,lark:null,auth:{session:()=>({id:'session'})},getState,saveState,validate,hooks,getActor:()=>actor,baseURL:'https://creator.test',appId:'test',appSecret:'test-only',fetchImpl:async(url,opt)=>{mailCalls++;return {ok:true,status:200,json:async()=>({code:0,data:url.endsWith('/drafts')?{draft:{id:'draft'}}:url.endsWith('/send')?{message_id:'message'}:{}})};}});
const life=createLifecycle({store:flow.store,mail:flow.mail,getState,saveState,validate,key:'test-only',baseURL:'https://creator.test',reviewer:()=>actor.username,authorizeMutation:authorize});hooks.authorize=authorize;hooks.confirmed=life.confirmed;
async function call(path,value){const req=Readable.from(value===undefined?[]:[Buffer.from(JSON.stringify(value))]);req.method=value===undefined?'GET':'POST';req.headers={host:'creator.test',origin:'https://creator.test','content-type':'application/json'};req.socket={remoteAddress:'local'};let data,headers;const res={setHeader(){},writeHead(status,h){assert.equal(status,200);headers=h;},end(v){data=JSON.parse(v)}};const url=new URL(path,'https://creator.test');assert(await life.handle(req,res,url)||await flow.publicHandle(req,res,url)||await flow.handle(req,res,url));return data;}
const schemeOffer={type:'paid',feeMode:'fixed',amount:150,vouchers:4,deadline:day(7),publishDeadline:day(21),benefitsZh:'新品体验',benefitsEn:'New drink tasting',requirementsZh:'Reel 一条',requirementsEn:'One Reel',note:'PRIVATE INTERNAL NOTE',estimate:null,benefitCost:12};

try{
 await flow.store.put({id:'SETTINGS',kind:'settings',project:'J1',settings:{...life.settings([],'J1'),approval:false,inviteDeadline:day(7),deadline:day(30)}});
 state.accounts.push({id:'T1',person:'P1',platform:'TikTok',handle:'one_tk',fans:1000,url:''});
 state.collabs=[{id:'C1',person:'P1',account:'A1',project:'J1',stage:'已报名',confirmed:'',confirmedUnknown:false,owner:'Amy',due:'',target:1},{id:'C2',person:'P1',account:'T1',project:'J1',stage:'沟通中',confirmed:'',confirmedUnknown:false,owner:'Amy',due:'',target:1},{id:'C3',person:'P3',account:'A3',project:'J1',stage:'已确认合作',confirmed:day(-5),owner:'Amy',due:'',target:1}];
 const request={project:'J1',person:'P1',direct:true,confirmed:day(-2),offer:{...schemeOffer,amount:180,vouchers:10,deadline:day(7),publishDeadline:day(30)}};
 await assert.rejects(call('/api/lifecycle/agreement-preview',{...request,direct:false}),/尚未确认/);
 await assert.rejects(call('/api/lifecycle/agreement-preview',{...request,confirmed:day(1)}),/今天或之前/);
 await assert.rejects(call('/api/lifecycle/agreement-preview',{...request,person:'P3'}),/已确认合作/);
 await flow.store.put({id:'EXISTING',kind:'invite',project:'J1',person:'P2',status:'结果未知'});await assert.rejects(call('/api/lifecycle/agreement-preview',{...request,person:'P2'}),/已有邀约或报名/);
 const before=structuredClone(state),prepared=await call('/api/lifecycle/agreement-preview',request);assert.deepEqual(state,before);assert.equal(mailCalls,0);assert(prepared.notice.body.includes('180'));
 failAfterSave=true;const save={...request,changeId:prepared.changeId,digest:prepared.digest,confirm:true};await assert.rejects(call('/api/lifecycle/agreement-save',save),/lost response/);
 let rows=await flow.store.rows();assert.equal(rows.find(r=>r.kind==='offer-change').direct,true);assert(rows.filter(r=>r.kind==='notification').every(r=>r.status==='等待权益保存'));
 const pending=(await call('/api/lifecycle?project=J1')).pendingOfferChanges[0];assert.equal(pending.direct,true);assert.equal(pending.confirmed,request.confirmed);
 await call('/api/lifecycle/agreement-save',{project:'J1',person:'P1',id:pending.id,offer:pending.offer,direct:pending.direct,confirmed:pending.confirmed,changeId:pending.changeId,digest:pending.digest,confirm:true});
 assert(state.collabs.filter(c=>c.person==='P1').every(c=>c.stage==='已确认合作'&&c.confirmed===day(-2)));assert.equal(state.collabs.filter(c=>c.person==='P1').reduce((n,c)=>n+(c.agreedPrice||0),0),180);assert.equal(state.collabs.find(c=>c.person==='P3').confirmed,day(-5));
 const finished=structuredClone(state);assert((await call('/api/lifecycle/agreement-save',save)).alreadyApplied);assert.deepEqual(state,finished);await assert.rejects(call('/api/lifecycle/agreement-save',{...save,confirmed:day(-1)}),/日期或方式已变化/);
 rows=await flow.store.rows();assert.equal(rows.filter(r=>r.kind==='notification'&&r.status==='待发送').length,1);assert.equal(rows.find(r=>r.kind==='cooperation-agreement'&&r.person==='P1').reward.vouchers,10);assert.equal(mailCalls,0);assert.equal(state.posts.length,0);assert(!rows.some(r=>r.kind==='issue'||r.kind==='application'));
 console.log('PASS direct confirmation backend: explicit preview/date/rights, no invitation bypass, confirmed rows protected, lost-response recovery with original mode/date, idempotency, multi-account single fee, one pending notice, no mail/payment/voucher/Post mutations.');
}finally{db.close();}
