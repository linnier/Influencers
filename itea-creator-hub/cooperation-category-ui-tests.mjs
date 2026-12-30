import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Readable} from 'node:stream';
import {JSDOM,VirtualConsole} from 'jsdom';
import {createWorkflow} from './workflow.mjs';
import {appHTML} from './role-workspace-fixture.mjs';

const db=new DatabaseSync(':memory:');
const state={people:[],accounts:[],projects:[{id:'P',name:'Project P',owner:'Amy',currency:'SGD',budget:10000},{id:'Q',name:'Project Q',owner:'Amy',currency:'SGD',budget:1000}],collabs:[],posts:[]};
for(let i=1;i<=6;i++){
 state.people.push({id:'D'+i,name:'Creator '+i,email:'',itea:'',owner:i===2?'Ben':'Amy',tag:'',region:'',contact:'',notes:''});
 state.accounts.push({id:'A'+i,person:'D'+i,platform:'Instagram',handle:'creator'+i,url:'',fans:1});
 state.collabs.push({id:'C'+i,project:i===6?'Q':'P',person:'D'+i,account:'A'+i,stage:i===5?'已取消':'已确认合作',confirmed:'2026-12-01',owner:i===2?'Ben':'Amy',due:'',target:40});
}
state.accounts.push({id:'ATT',person:'D1',platform:'TikTok',handle:'creator1',url:'',fans:1});
state.collabs.push({...state.collabs[0],id:'CTT',account:'ATT'});
for(let i=1;i<=36;i++)state.posts.push({id:'POST'+i,collab:i<=31?'C1':i===32?'CTT':i===33?'C2':i===34?'C3':i===35?'C4':'C6',platformId:'id'+i,title:'Post '+i,url:'',date:i===34?'2026-12-02':'2026-12-01',views:100,reportedInteractions:2,price:null,paidCost:i===33?5:null,paidViews:null,paidExposure:null,paidInteractions:null,currency:'SGD'});
const original=structuredClone(state),flow=createWorkflow({db,lark:null,auth:{session:()=>({})},getState:async()=>({state,revision:1}),saveState:()=>{throw Error('Classification must not write')},validate:()=>{},baseURL:'https://creator.test'});
const records=[
 {id:'S',kind:'offer-scheme',project:'P',name:'KOC'},
 {id:'SQ',kind:'offer-scheme',project:'Q',name:'KOC'},
 ...[1,2,3,5,6].map(i=>({id:'R'+i,kind:i===2?'cooperation-agreement':'application',project:i===6?'Q':'P',person:'D'+i,status:'已确认合作',confirmed:'2026-12-01',reward:{amount:0,vouchers:5},...(i!==3?{briefSource:{kind:'scheme',id:i===6?'SQ':'S'},schemeName:'KOC'}:{})})),
 {id:'EDIT',kind:'benefit-category',project:'P',person:'D2',benefitCategory:{kind:'personal'}}
];
for(const r of records)await flow.store.put(r);
// Explicit corrections and direct/legacy rights must agree with the existing summary.
let index=globalThis.ApplicationBenefits.cooperationIndex(state,records);
assert.equal(index.get(JSON.stringify(['P','D1'])).label,'KOC');
assert.equal(index.get(JSON.stringify(['P','D2'])).label,'单独权益');
assert.equal(index.get(JSON.stringify(['P','D4'])).label,'单独权益');
assert.notEqual(index.get(JSON.stringify(['P','D1'])).key,index.get(JSON.stringify(['Q','D6'])).key);

async function page(role='admin',{failFirst=false,delayFirst=false}={}){
 const errors=[],calls=[];let requests=0,release;
 const gate=new Promise(resolve=>release=resolve),vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
 async function fetch(path,opt={}){
  calls.push({path,method:opt.method||'GET',project:opt.headers?.['X-Workflow-Project']});
  const ok=data=>({ok:true,status:200,json:async()=>structuredClone(data)});
  if(path==='/api/me')return ok({username:role,role,owner:'',canExport:role==='admin',contactVisible:role==='admin'});
  if(path==='/api/state')return ok({state,revision:1});
  if(path==='/api/connection')return ok({mode:'sqlite',configured:true});
  if(path.startsWith('/api/lifecycle'))return ok({settings:null,intakes:[],notifications:[],reports:[],reminders:[],revision:1});
  if(path==='/api/workflow'){
   requests++;
   if(delayFirst&&requests===1)await gate;
   if(failFirst&&requests===1)return {ok:false,status:503,json:async()=>({error:'模拟读取失败'})};
  }
  const req=Readable.from([]);req.method=opt.method||'GET';req.headers={host:'creator.test',origin:'https://creator.test',...opt.headers};req.socket={remoteAddress:'local'};
  let code,body;assert(await flow.handle(req,{writeHead(c){code=c},end(b){body=b}},new URL(path,'https://creator.test')),path);
  return {ok:code===200,status:code,json:async()=>JSON.parse(body)};
 }
 const dom=new JSDOM(appHTML(),{url:'https://creator.test',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.fetch=fetch;w.scrollTo=()=>{};w.setInterval=()=>0;}}),w=dom.window,d=w.document;
 const wait=async(fn)=>{for(let i=0;i<600;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('Timeout '+errors.join('|'));};
 const click=selector=>{const b=d.querySelector(selector);assert(b,selector);assert(!b.disabled,'Disabled '+selector);b.click();};
 const set=(id,value)=>{const e=d.getElementById(id);assert(e,id);e.value=value;e.dispatchEvent(new w.Event(id==='query'?'input':'change',{bubbles:true}));};
 const category=(kind,label)=>[...d.querySelectorAll('[data-cooperation-category][data-category-kind="'+kind+'"]')].find(b=>b.textContent.startsWith(label));
 const rows=()=>[...d.querySelectorAll('#main > .panel > .scroll > table > tbody > tr')];
 await wait(()=>d.querySelector('.overview-stats'));
 return {dom,w,d,errors,calls,wait,click,set,category,rows,release,requests:()=>requests};
}
let a,b,c;
try{
 a=await page('admin',{delayFirst:true});const {d,w,click,set,category,wait}=a;
 click('[data-tab="项目管理"]');click('[data-open-project=P]');
 await wait(()=>a.requests()===1);
 assert(d.querySelector('.cooperation-category-filter').textContent.includes('正在读取'));
 assert(d.querySelector('[data-edit-person=A1]'),'Existing rows remain available during category loading');
 assert(!category('management','单独权益'),'Unloaded categories are not guessed');
 w.eval('render();render();');assert.equal(a.requests(),1,'In-flight reads are shared');a.release();
 await wait(()=>category('management','KOC'));
 assert.equal(category('management','KOC').textContent,'KOC（1 位）','Multiple platforms count one creator');
 assert.equal(category('management','单独权益').textContent,'单独权益（3 位）');
 category('management','KOC').click();assert(d.querySelector('[data-edit-person=A1]'));assert(!d.querySelector('[data-edit-person=A2]'));
 set('managementFilter','cancelled');assert.equal(category('management','KOC').textContent,'KOC（1 位）');assert(d.querySelector('[data-edit-person=A5]'));
 set('managementFilter','todo');
 click('[data-project-view="Post 数据"]');await wait(()=>category('posts','KOC'));
 assert.equal(category('posts','KOC').textContent,'KOC（32 篇）');assert.equal(category('posts','单独权益').textContent,'单独权益（3 篇）');
 category('posts','KOC').click();assert(d.querySelector('.paid-post-summary').textContent.includes('32 篇'));
 click('[data-post-page="1"]');assert(d.querySelector('[data-post-page="1"]').parentElement.textContent.includes('第 2 / 2 页'));
 category('posts','单独权益').click();assert(d.querySelector('.paid-post-summary').textContent.includes('3 篇'));assert(d.querySelector('[data-post-page="-1"]').disabled);
 assert(!d.querySelector('[data-edit-post=POST1]'));assert(d.querySelector('[data-edit-post=POST33]'));
 set('paidPostsOnly','on');d.querySelector('#paidPostsOnly').checked=true;d.querySelector('#paidPostsOnly').dispatchEvent(new w.Event('change',{bubbles:true}));assert(d.querySelector('.paid-post-summary').textContent.includes('1 篇'));
 click('#clearPaidPosts');set('platform','TikTok');assert(d.querySelector('#main .empty'));assert.equal(category('posts','单独权益').getAttribute('aria-pressed'),'true','Zero matches preserve chosen category');
 category('posts','KOC').click();assert(d.querySelector('[data-edit-post=POST32]'));set('platform','');
 category('posts','单独权益').click();set('postDateStart','2026-12-02');assert(d.querySelector('[data-edit-post=POST34]'));assert(!d.querySelector('[data-edit-post=POST33]'));set('postDateStart','');
 set('owner','Ben');assert(d.querySelector('[data-edit-post=POST33]'));assert(!d.querySelector('[data-edit-post=POST34]'));set('owner','');
 assert.equal(a.requests(),1,'Category/status/page/filter changes reuse cached workflow');
 click('[data-project-view="合作管理"]');assert.equal(category('management','KOC').getAttribute('aria-pressed'),'true','Post selection is independent');
 click('#closeProject');click('[data-open-project=Q]');await wait(()=>category('management','KOC'));assert.equal(category('management','全部').getAttribute('aria-pressed'),'true','Project choices are isolated');
 click('[data-project-view="Post 数据"]');assert.equal(category('posts','全部').getAttribute('aria-pressed'),'true');
 // Global Post view distinguishes equal scheme names in different projects.
 click('#closeProject');w.eval("tab='Post 数据';render()");await wait(()=>category('posts','KOC · Project P'));
 assert(category('posts','KOC · Project Q'));category('posts','KOC · Project Q').click();assert(d.querySelector('[data-edit-post=POST36]'));assert(!d.querySelector('[data-edit-post=POST1]'));
 assert(a.calls.every(x=>x.method==='GET'),'Browsing never writes');assert.deepEqual(a.errors,[]);

 b=await page('viewer',{failFirst:true});b.click('[data-tab="项目管理"]');b.click('[data-open-project=P]');
 await b.wait(()=>b.d.querySelector('[data-category-retry]'));assert(b.d.querySelector('[data-edit-person=A1]'));assert(!b.category('management','单独权益'));
 assert(!b.d.querySelector('[data-category-retry]').disabled,'Viewer can retry reading');b.click('[data-category-retry]');
 await b.wait(()=>b.category('management','KOC'));assert.equal(b.requests(),2);assert(!b.category('management','KOC').disabled,'Viewer can filter');b.category('management','KOC').click();assert(b.d.querySelector('[data-edit-person=A1]').disabled,'Viewer still cannot edit');
 b.click('[data-project-view="Post 数据"]');b.category('posts','KOC').click();assert(b.d.querySelector('[data-edit-post=POST1]').disabled);assert(!b.d.querySelector('[data-post-page="1"]').disabled);assert(b.calls.every(x=>x.method==='GET'));assert.deepEqual(b.errors,[]);
 assert.deepEqual(state,original);
 console.log('PASS Post/cooperation scheme categories: shared corrections, direct and legacy rights, multi-platform dedup, pagination/counts, status/platform/owner/date/paid intersections, per-view/project isolation, global scheme disambiguation, shared reads, nonblocking loading, failure/retry, viewer permissions and no writes.');
}finally{for(const p of [a,b,c])p?.dom.window.close();db.close();}
