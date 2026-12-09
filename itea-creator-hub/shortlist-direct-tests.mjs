import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Readable} from 'node:stream';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {JSDOM,VirtualConsole} from 'jsdom';
import {createWorkflow} from './workflow.mjs';
import {createLifecycle} from './lifecycle.mjs';
import {appHTML} from './role-workspace-fixture.mjs';
const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10),db=new DatabaseSync(':memory:');let state={people:[1,2,3].map(i=>({id:'P'+i,name:'Creator '+i,owner:'Amy',tag:'美食',region:'SG',email:'person'+i+'@example.com',itea:'member'+i,contact:'',notes:''})),accounts:[...[1,2,3].map(i=>({id:'A'+i,person:'P'+i,platform:'Instagram',handle:'person'+i,url:'',fans:1000})),{id:'T1',person:'P1',platform:'TikTok',handle:'person1tk',url:'',fans:9000}],projects:[{id:'J1',name:'Project one',owner:'Amy',budget:1000,currency:'SGD'}],collabs:[],posts:[]},revision=0,sends=0;
const getState=async()=>({state:structuredClone(state),revision}),saveState=async s=>{state=structuredClone(s);revision++;},hooks={},flow=createWorkflow({db,lark:null,auth:{session:()=>({id:'test'})},getState,saveState,validate:()=>{},hooks,baseURL:'https://creator.test',appId:'test',appSecret:'test',fetchImpl:async()=>{sends++;throw Error('No real mail permitted in test');}}),life=createLifecycle({store:flow.store,mail:flow.mail,getState,saveState,validate:()=>{},key:'test',baseURL:'https://creator.test'});hooks.confirmed=life.confirmed;
await flow.store.put({id:'SET',kind:'settings',project:'J1',settings:{...life.settings([], 'J1'),approval:false,inviteDeadline:day(7),deadline:day(30)}});
async function fetch(path,opt={}){const ok=data=>({ok:true,status:200,json:async()=>structuredClone(data)});if(path==='/api/me')return ok({role:'admin',username:'admin',canExport:true});if(path==='/api/connection')return ok({configured:true,mode:'sqlite'});if(path==='/api/state')return ok(await getState());const req=Readable.from(opt.body?[Buffer.from(opt.body)]:[]);req.method=opt.method||'GET';req.headers={host:'creator.test',origin:'https://creator.test','content-type':'application/json',...opt.headers};req.socket={remoteAddress:'local'};let status=200,content,headers;const res={setHeader(){},writeHead(code,h){status=code;headers=h;},end(v){content=v}};try{const url=new URL(path,'https://creator.test');assert(await life.handle(req,res,url)||await flow.publicHandle(req,res,url)||await flow.handle(req,res,url),'Unexpected '+path);}catch(e){status=e.status||400;content=JSON.stringify({error:e.message});}return {ok:status===200,status,json:async()=>JSON.parse(content),text:async()=>content};}
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));const dom=new JSDOM(appHTML(),{url:'https://creator.test',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){w.fetch=fetch;w.scrollTo=()=>{};w.setInterval=()=>0;Object.defineProperty(w.crypto,'randomUUID',{value:randomUUID});}}),w=dom.window,d=w.document;let publicDom;
const wait=async(fn,label='condition')=>{for(let i=0;i<600;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('Timeout '+label+'; '+errors.join('|')+'; '+d.querySelector('#msg')?.textContent+'; '+d.querySelector('[data-offer-error]')?.textContent);},click=s=>{assert(d.querySelector(s),s);d.querySelector(s).click();},input=(s,v,event='change')=>{const e=d.querySelector(s);assert(e,s);e.value=v;e.dispatchEvent(new w.Event(event,{bubbles:true}));};

const post=async(path,value)=>{const r=await fetch(path,{method:'POST',body:JSON.stringify(value)});const data=await r.json();if(!r.ok)throw Error(data.error);return data;};
try{
 await wait(()=>d.querySelector('#connection')?.textContent.includes('数据版本'));
 await post('/api/project-offers/add',{project:'J1',people:['P1','P2','P3'],versions:{}});
 const getOffers=async()=>(await fetch('/api/project-offers?project=J1')).json();let data=await getOffers();
 const paid={type:'paid',feeMode:'fixed',amount:375,vouchers:2,benefitsZh:'已确认礼盒',benefitsEn:'Confirmed gift box',requirementsZh:'一条视频',requirementsEn:'One video',deadline:day(12),publishDeadline:day(25)};
 for(const [person,offer]of [['P1',paid],['P2',{type:'mutual',vouchers:17,benefitsZh:'双人体验',benefitsEn:'Tasting for two',requirementsZh:'两条图文',requirementsEn:'Two posts'}],['P3',{...paid,feeMode:'quote',amount:null,estimate:999}]]){
  data=await getOffers();await post('/api/project-offers/personal',{project:'J1',people:[person],versions:{[person]:data.selections.find(r=>r.person===person).version},offer});
 }
 data=await getOffers();await post('/api/project-offers/accounts',{project:'J1',people:['P1'],versions:{P1:data.selections.find(r=>r.person==='P1').version},accountIds:['T1']});
 // A confirmed collaboration elsewhere hides P1 from discovery's recent filter.
 state.projects.push({id:'OTHER',name:'Other project',owner:'Amy',budget:1000,currency:'SGD'});
 state.collabs.push({id:'RECENT',person:'P1',account:'A1',project:'OTHER',stage:'已确认合作',confirmed:day(-1),due:day(20),target:1,owner:'Amy',agreedPrice:10});
 w.eval("collabs.push("+JSON.stringify(state.collabs[0])+");tab='项目管理';render();");click('[data-open-project=J1]');click('[data-project-view="邀约与报名"]');await wait(()=>d.querySelector('#inviteQuery'));
 assert(!d.querySelector('[data-invite-select=P1]'),'Recently confirmed creator is hidden from discovery');
 input('#inviteQuery','no matching creator');input('#invitePlatform','Instagram');input('#inviteMin','900000');
 click('[data-invite-tab="项目预选"]');await wait(()=>d.querySelector('[data-offer-invite=P1]'));
 const noInvites=async()=>assert.equal((await flow.store.rows()).filter(r=>r.kind==='invite').length,0);
 // Unsaved account edits block planning and can be excluded from this batch.
 click('[data-offer-account=A1]');click('[data-offer-invite=P1]');await wait(()=>d.querySelector('[data-invite-remove]'));
 assert(d.querySelector('#projectOfferModal [data-confirm]').disabled);assert(d.querySelector('#projectOfferModal').textContent.includes('请先保存合作账号'));await noInvites();click('#projectOfferModal [data-close]');click('[data-offer-account=A1]');click('[data-offer-accounts-save=P1]');await wait(()=>!d.querySelector('[data-offer-accounts-save=P1]'));
 // An invalid email is visible with a useful reason rather than silently disappearing.
 w.eval("people.find(p=>p.id==='P2').email='invalid'");click('[data-offer-invite=P2]');await wait(()=>d.querySelector('[data-invite-remove]'));assert(d.querySelector('#projectOfferModal [data-confirm]').disabled);assert(d.querySelector('#projectOfferModal').textContent.includes('有效邮箱'));click('#projectOfferModal [data-close]');w.eval("people.find(p=>p.id==='P2').email='person2@example.com'");
 // A refresh between review and confirmation cannot silently replace the reviewed rights.
 click('[data-offer-invite=P1]');await wait(()=>d.querySelector('[data-invite-remove]'));data=await getOffers();const row=data.selections.find(r=>r.person==='P1');
 await post('/api/project-offers/personal',{project:'J1',people:['P1'],versions:{P1:row.version},offer:{...row.offer,amount:400}});
 click('#projectOfferModal [data-confirm]');await wait(()=>d.querySelector('[data-offer-error]')?.textContent.includes('已变化'));await noInvites();click('#projectOfferModal [data-close]');
 // No scheme/default/date overrides are accepted by the dedicated server path.
 data=await getOffers();const versions=Object.fromEntries(data.selections.map(r=>[r.person,r.version]));
 const settings=(await flow.store.rows()).find(r=>r.id==='SET').settings;
 const plan={project:'J1',source:'shortlist',people:['P1','P2'],selectionVersions:{P1:versions.P1,P2:versions.P2},briefVersion:0,title:settings.inviteTitle,body:settings.inviteBody};
 for(const overrides of [{scheme:'override'},{platform:'Instagram'},{reward:{amount:99,vouchers:99,deadline:day(1)}},{avoidRecent:true},{selectionVersions:{P1:versions.P1}},{people:['P3'],selectionVersions:{P3:versions.P3}},{selectionVersions:{P1:0,P2:versions.P2}},{briefVersion:99}]){
  const r=await fetch('/api/workflow/plan',{method:'POST',body:JSON.stringify({...plan,...overrides})});assert(!r.ok,JSON.stringify(overrides));await noInvites();
 }
 // Batch review lists each person's actual saved rights; removing invalid quote doesn't delete them.
 click('[data-offer-select-all]');click('[data-offer-prepare]');await wait(()=>d.querySelector('[data-invite-remove-invalid]'));
 assert.equal(d.querySelectorAll('[data-invite-remove]').length,3);assert(d.querySelector('#projectOfferModal [data-confirm]').disabled);assert(d.querySelector('#projectOfferModal').textContent.includes('400.00'));assert(d.querySelector('#projectOfferModal').textContent.includes('17 张'));
 click('[data-invite-remove-invalid]');await noInvites();click('#projectOfferModal [data-confirm]');await wait(()=>d.querySelector('#inviteOverlay [data-confirm]')&&!d.querySelector('#projectOfferModal'));
 const stored=await flow.store.rows(),invs=stored.filter(r=>r.kind==='invite'),one=invs.find(r=>r.person==='P1'),two=invs.find(r=>r.person==='P2');
 assert.equal(invs.length,2);assert.equal(one.reward.amount,400);assert.equal(one.reward.vouchers,2);assert.equal(one.reward.benefitsZh,'已确认礼盒');assert.equal(one.reward.requirementsEn,'One video');assert.equal(one.reward.deadline,day(12));assert.equal(one.reward.publishDeadline,day(25));assert.deepEqual(one.accounts.map(a=>a.platform),['TikTok']);
 assert.equal(two.reward.amount,0);assert.equal(two.reward.vouchers,17);assert.equal(two.reward.benefitsEn,'Tasting for two');assert.equal(two.reward.requirementsEn,'Two posts');assert.equal(two.reward.deadline,settings.inviteDeadline);assert.equal(two.reward.publishDeadline,settings.deadline);
 assert(invs.every(i=>i.status==='待发送'&&i.source==='shortlist'));assert.equal(sends,0);assert.equal(state.collabs.length,1);assert.equal(state.posts.length,0);
 assert.equal(stored.find(r=>r.kind==='project-selection'&&r.person==='P3').status,'预选');assert(d.querySelector('#inviteOverlay').textContent.includes('person1@example.com'));assert(d.querySelector('#inviteOverlay').textContent.includes('person2@example.com'));assert.equal(d.querySelectorAll('#inviteOverlay iframe').length,2,'Original branded email panels');
 // Duplicate submission cannot produce another invitation batch.
 const again=await fetch('/api/workflow/plan',{method:'POST',body:JSON.stringify(plan)});assert(!again.ok);assert.equal((await flow.store.rows()).filter(r=>r.kind==='invite').length,2);assert.equal(sends,0);
 click('#inviteOverlay [data-close]');assert.deepEqual(errors,[]);
 console.log('PASS shortlist direct production UI/API: single/batch entry, bypass discovery/recent filters, saved accounts, individual fixed/mutual rights and dates, unsaved-account and invalid-email feedback, pending quote exclusion, stale review/version and override rejection, atomic no-write failures, original email panels, explicit confirmation, duplicate prevention, no real mail.');
}finally{dom.window.close();db.close();}
