import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Readable} from 'node:stream';
import {JSDOM,VirtualConsole} from 'jsdom';
import {createWorkflow} from './workflow.mjs';
import {createLifecycle} from './lifecycle.mjs';
import {appHTML} from './role-workspace-fixture.mjs';

const db=new DatabaseSync(':memory:');let revision=0,failSave=false;
let state={people:[{id:'P',name:'Creator',owner:'Amy',email:'',itea:'',contact:'',tag:'',region:'',notes:''}],accounts:[{id:'A',person:'P',platform:'Instagram',handle:'demo',url:'',fans:1}],projects:[{id:'J',name:'Project',owner:'Amy',currency:'SGD',budget:1000}],collabs:[{id:'C',project:'J',person:'P',account:'A',stage:'已确认合作',confirmed:'2026-01-01',owner:'Amy',target:4,due:'',agreedPrice:300}],posts:[]};
const originalCollabs=structuredClone(state.collabs),getState=async()=>({state:structuredClone(state),revision}),saveState=async next=>{if(failSave)throw Error('Simulated business save failure');state=structuredClone(next);revision++;};
const flow=createWorkflow({db,lark:null,auth:{session:()=>({})},getState,saveState,validate:()=>{},baseURL:'https://creator.test'}),life=createLifecycle({store:flow.store,mail:flow.mail,getState,saveState,validate:()=>{},key:'test',baseURL:'https://creator.test'});
for(let i=1;i<=4;i++)await flow.store.put({id:'R'+i,kind:'report',project:'J',person:'P',account:'A',collab:'C',status:'待审核',revision:1,url:'https://www.instagram.com/p/Review'+i,platformId:'Review'+i,title:'Content '+i,date:'2026-01-01',views:i*100,exposure:null,reportedInteractions:null,likes:10,comments:2,saves:null,shares:null,follows:null});
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));let reviewCalls=0;
async function route(path,opt={}){
 const ok=data=>({ok:true,status:200,json:async()=>structuredClone(data)});
 if(path==='/api/me')return ok({username:'team',role:'admin',canExport:true});if(path==='/api/connection')return ok({configured:true,mode:'sqlite'});if(path==='/api/state')return ok(await getState());
 if(path==='/api/lifecycle/report-review')reviewCalls++;
 const req=Readable.from(opt.body?[Buffer.from(opt.body)]:[]);req.method=opt.method||'GET';req.headers={host:'creator.test',origin:'https://creator.test','content-type':'application/json',...opt.headers};req.socket={remoteAddress:'local'};let status=200,body;
 try{const url=new URL(path,'https://creator.test');assert(await life.handle(req,{writeHead(code){status=code},end(b){body=b}},url)||await life.publicHandle(req,{writeHead(code){status=code},end(b){body=b}},url)||await flow.handle(req,{writeHead(code){status=code},end(b){body=b}},url),'Unexpected '+path);}catch(e){status=e.status||500;body=JSON.stringify({error:e.message});}
 return {ok:status===200,status,json:async()=>JSON.parse(body)};
}
const post=async(path,value)=>{const r=await route(path,{method:'POST',body:JSON.stringify(value)});assert(r.ok,JSON.stringify(await r.json()));return r.json();};
const dom=new JSDOM(appHTML(),{url:'https://creator.test',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.fetch=route;w.scrollTo=()=>{};w.setInterval=()=>0;}}),w=dom.window,d=w.document;
const wait=async(fn,label='condition')=>{for(let i=0;i<650;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('Timeout '+label+' '+errors.join('|')+' '+d.querySelector('#lifeError')?.textContent);},click=sel=>{const el=d.querySelector(sel);assert(el,sel);assert(!el.disabled,sel+' disabled');el.click();},confirm=()=>{d.querySelector('#reportChecked').checked=true;click('#lifeModal [data-confirm]');};
let releaseOld,releaseState;
try{
 await wait(()=>d.querySelector('.overview-stats'));w.eval("tab='项目管理';render()");click('[data-open-project=J]');click('[data-project-view="邀约与报名"]');await wait(()=>d.querySelector('[data-invite-tab="Post回填审核"]'));click('[data-invite-tab="Post回填审核"]');await wait(()=>d.querySelector('[data-report-review=R1]'));
 const oldSnapshot=await(await route('/api/lifecycle?project=J')).json(),oldGate=new Promise(r=>releaseOld=r),stateGate=new Promise(r=>releaseState=r);let first=true,afterWrite=false;
 w.fetch=async(path,opt={})=>{
  if(path==='/api/lifecycle/report-review'){const response=await route(path,opt);afterWrite=true;return response;}
  if(path==='/api/state'&&afterWrite){await stateGate;throw Error('Refresh failed');}
  if(path==='/api/lifecycle?project=J'){if(first){first=false;await oldGate;}return {ok:true,status:200,json:async()=>structuredClone(oldSnapshot)};}
  return route(path,opt);
 };
 const staleRead=w.LifecycleUI.refresh({id:'J'});await new Promise(r=>setTimeout(r,5));click('[data-report-review=R1]');confirm();
 await wait(()=>d.querySelector('#reportReviewResult strong')?.textContent.includes('已通过'),'Immediate authoritative receipt');assert(!d.querySelector('#lifeModal'));assert(!d.querySelector('[data-report-review=R1]'));assert.equal(state.posts.length,1);assert.equal(reviewCalls,1);
 // A fresh read can itself lag behind Lark; its pending row cannot undo an acknowledged save.
 await new Promise(r=>setTimeout(r,20));assert(!d.querySelector('[data-report-review=R1]'));releaseOld();await staleRead;assert(!d.querySelector('[data-report-review=R1]'),'Late pre-write response cannot restore pending');releaseState();await wait(()=>d.querySelector('[data-report-review-sync]')?.textContent.includes('仍在同步'));
 w.fetch=route;await w.LifecycleUI.refresh({id:'J'});assert(!d.querySelector('[data-report-review=R1]'));assert.equal((await flow.store.get('R1')).status,'已通过');
 // Replaying an approval returns the stored report, not the stale submitted edits.
 const replay=await post('/api/lifecycle/report-review',{id:'R1',project:'J',action:'approve',checked:true,edits:{views:99999}});assert.equal(replay.report.id,'R1');assert.equal(replay.report.status,'已通过');assert.equal(replay.report.reviewedData.views,100);assert(!Object.hasOwn(replay.report,'audit'));assert.equal(state.posts.length,1);
 // A real creator resubmission is a NEW review version and must remain actionable.
 const grant=await post('/api/lifecycle/portal',{project:'J',person:'P'}),publicPath='/api'+new URL(grant.link).pathname;
 await post(publicPath,{id:'R1',account:'A',url:'https://www.instagram.com/p/Review1',title:'Creator revised data',date:'2026-01-01',views:222,likes:22,consent:true});
 await w.LifecycleUI.refresh({id:'J'});assert(d.querySelector('[data-report-review=R1]'));assert(d.querySelector('[data-report-review=R1]').closest('tr').textContent.includes('第 2 次提交'));assert.equal(state.posts[0].views,100,'Resubmission does not silently change approved Post');
 // Partial business saves are not falsely acknowledged; the durable saving state is recoverable.
 failSave=true;click('[data-report-review=R2]');confirm();await wait(()=>d.querySelector('#lifeError')?.textContent.includes('failure'));assert(d.querySelector('#lifeModal [data-confirm]').disabled);assert.equal((await flow.store.get('R2')).status,'保存中');assert.equal(state.posts.length,1);click('#lifeModal [data-close]');failSave=false;
 await w.LifecycleUI.refresh({id:'J'});click('[data-report-review=R2]');assert(d.querySelector('[data-report-field=views]').disabled);confirm();await wait(()=>!d.querySelector('#lifeModal'));assert.equal((await flow.store.get('R2')).status,'已通过');assert.equal(state.posts.length,2);assert(!d.querySelector('[data-report-review=R2]'));
 await wait(()=>!d.querySelector('[data-report-review-sync]')?.textContent.includes('正在刷新'));
 // Lost responses remain explicitly uncertain and cannot trigger a duplicate approval.
 w.fetch=async(path,opt={})=>{if(path==='/api/lifecycle/report-review'){await route(path,opt);throw Error('Lost response');}return route(path,opt);};click('[data-report-review=R3]');confirm();await wait(()=>d.querySelector('#lifeError')?.textContent.includes('结果未知'));assert(d.querySelector('#lifeModal [data-confirm]').disabled);const calls=reviewCalls;d.querySelector('#lifeModal [data-confirm]').click();assert.equal(reviewCalls,calls);assert.equal((await flow.store.get('R3')).status,'已通过');click('#lifeModal [data-close]');w.fetch=route;await w.LifecycleUI.refresh({id:'J'});assert(!d.querySelector('[data-report-review=R3]'));assert.equal(state.posts.length,3);
 click('[data-report-review=R4]');d.querySelector('#reportReason').value='请补充数据';click('#returnReport');await wait(()=>!d.querySelector('#lifeModal'));assert.equal((await flow.store.get('R4')).status,'退回补充');assert(!d.querySelector('[data-report-review=R4]'));assert(d.querySelector('#reportReviewResult').textContent.includes('退回补充'));
 await wait(()=>!d.querySelector('[data-report-review-sync]')?.textContent.includes('正在刷新'));assert.deepEqual(state.collabs,originalCollabs);assert(!(await flow.store.rows()).some(r=>['issue','notification'].includes(r.kind)));assert.deepEqual(errors,[]);
 console.log('PASS Post review feedback: durable response receipt, immediate completed state, late pre-write and lagging post-write snapshots, failed refresh, idempotent actual data, real creator resubmission/new revision, partial-save recovery, lost-response guard, return receipt, no duplicate Posts or financial/mail side effects.');
}finally{releaseOld?.();releaseState?.();await new Promise(r=>setTimeout(r,20));w.close();db.close();}
