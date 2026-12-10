import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {JSDOM} from 'jsdom';
import './public/project-brief.js';import './public/mail-design.js';
const dir=mkdtempSync(join(tmpdir(),'itea-brief-http-')),password='bootstrap-test-password-long';let child,base;
async function start(){child=spawn(process.execPath,['server.mjs'],{env:{...process.env,HOST:'127.0.0.1',PORT:'0',DATA_BACKEND:'sqlite',DATA_DIR:dir,TEAM_PASSWORD:password,APP_BASE_PATH:'/creators',PUBLIC_BASE_URL:'https://creator.test/creators'},stdio:['ignore','pipe','pipe']});let stderr='';child.stderr.on('data',b=>stderr+=b);base=await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error(stderr||'Startup timeout')),10000);child.stdout.on('data',b=>{const m=String(b).match(/http:\/\/127.0.0.1:\d+/);if(m){clearTimeout(t);resolve(m[0]);}});child.once('exit',c=>{clearTimeout(t);reject(Error('Server '+c+' '+stderr));});});}
async function stop(){if(child?.exitCode===null){child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));}}
async function call(path,value,cookie){const headers={Origin:base,...(cookie?{Cookie:cookie}:{Authorization:'Basic '+Buffer.from('team:'+password).toString('base64')})};if(value!==undefined)headers['Content-Type']='application/json';const r=await fetch(base+'/creators'+path,{method:value===undefined?'GET':'POST',headers,body:value===undefined?undefined:JSON.stringify(value),redirect:'manual'});return {status:r.status,data:await r.json(),headers:r.headers};}
async function ok(...args){const r=await call(...args);assert.equal(r.status,200,JSON.stringify(r.data));return r.data;}
async function login(name){const r=await call('/auth/login',{username:name,password:'individual-password-123'});assert.equal(r.status,200);return r.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');}
const day=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
try{
 await start();await ok('/api/state',{revision:0,state:{people:[1,2].map(i=>({id:'P'+i,name:'Creator '+i,owner:'Alpha',tag:'美食',region:'SG',email:'creator'+i+'@example.com',contact:'',itea:'member'+i,notes:''})),accounts:[1,2].map(i=>({id:'A'+i,person:'P'+i,platform:'Instagram',handle:'creator'+i,url:'',fans:1000})),projects:[{id:'PA',name:'Alpha Project',owner:'Alpha',budget:1000,currency:'SGD'},{id:'PB',name:'Beta Project',owner:'Beta',budget:1000,currency:'SGD'}],collabs:[],posts:[]}});
 await ok('/api/admin/users/create',{username:'alpha',role:'owner',owner:'Alpha',password:'individual-password-123'});await ok('/api/admin/users/create',{username:'reader',role:'viewer',owner:'',password:'individual-password-123'});const owner=await login('alpha'),viewer=await login('reader');
 const im=(await ok('/api/mail-images',{project:'PA',name:'Reference',mime:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jhJkAAAAASUVORK5CYII='},owner)).image;
 const html='<h3>活动介绍<br>Campaign introduction</h3><p>中文产品内容<br>English product content</p><img src="/api/mail-images/'+im.id+'">';
 await ok('/api/project-offers/brief',{project:'PA',html,expectedVersion:0},owner);
 assert.equal((await call('/api/project-offers/brief',{project:'PA',html:'stale',expectedVersion:0},owner)).status,409);
 assert.equal((await call('/api/project-offers/brief',{project:'PB',html,expectedVersion:0},owner)).status,403);
 assert.equal((await call('/api/project-offers/brief',{project:'PA',html,expectedVersion:1},viewer)).status,403);
 const other=(await ok('/api/mail-images',{project:'PB',name:'Other',mime:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jhJkAAAAASUVORK5CYII='})).image;
 assert.equal((await call('/api/project-offers/brief',{project:'PA',html:'<img src="/api/mail-images/'+other.id+'">',expectedVersion:1},owner)).status,403);
 const offer={type:'paid',feeMode:'fixed',amount:550,estimate:800,benefitCost:99,vouchers:0,deadline:day(10),publishDeadline:day(20),requirementsZh:'真实试吃',requirementsEn:'Authentic tasting',briefHtml:'<p>重点拍摄口感<br>Focus on texture</p>',note:'PRIVATE INTERNAL NOTE'};
 const scheme=(await ok('/api/project-offers/scheme',{project:'PA',id:'scheme-brief-1234',name:'Food creators',offer,expectedVersion:0},owner)).scheme;
 const before=await ok('/api/project-offers?project=PA',undefined,owner);assert.equal(before.selections.length,0);assert.equal(before.brief.html,html.replace('<img src="/api/mail-images/'+im.id+'">','<img src="/api/mail-images/'+im.id+'" alt="Brief 图片">'));
 const plan={project:'PA',people:['P1'],scheme:scheme.id,schemeVersion:scheme.version,briefVersion:1,title:'Invitation {{达人名称}}',body:'你好\nHi\n\n合作安排 / Collaboration details\n{{合作权益}}\n{{合作权益英文}}\n{{报名链接}}'};
 assert.equal((await call('/api/workflow/plan',{...plan,schemeVersion:0},owner)).status,400);
 const inv=(await ok('/api/workflow/plan',plan,owner)).invites[0];assert.equal(inv.reward.amount,550);assert.equal(inv.offerGroup,'Food creators');assert(!inv.body.includes('Focus on texture'));assert(!inv.mailDesign.brief);assert.equal(inv.pdfFiles,undefined);const visibleBody=inv.body.replace(/https?:\/\/\S+/g,'');assert(!visibleBody.includes('PRIVATE')&&!visibleBody.includes('800')&&!visibleBody.includes('99'));
 const frozen=MailDesign.html(inv);assert(!frozen.includes('cid:itea-photo-'));assert.equal(new JSDOM(frozen).window.document.querySelectorAll('img[src="cid:itea-photo-'+im.id+'@itea.sg"]').length,0);
 await ok('/api/project-offers/brief',{project:'PA',html:'<p>UPDATED PUBLIC BRIEF</p>',expectedVersion:1},owner);
 const record=(await ok('/api/workflow',undefined,owner)).rows.find(r=>r.id===inv.id);assert.equal(MailDesign.html(record),frozen);assert.equal((await ok('/api/project-offers?project=PA',undefined,owner)).selections.length,0,'Choosing an invite scheme must not preassign shortlist rows');
 const apply='/api/apply/'+new URL(inv.link).pathname.split('/').pop();await ok(apply,{name:'Creator 1',email:'creator1@example.com',itea:'member1',contact:'',region:'SG',notes:'',consent:true,offerAccepted:true,accounts:[{platform:'Instagram',handle:'creator1',url:'',fans:1000}]});
 const application=(await ok('/api/workflow',undefined,owner)).rows.find(r=>r.kind==='application');assert.equal(application.publicBriefHtml,inv.publicBriefHtml);
 await ok('/api/workflow/review',{id:application.id,person:'P1',itea:'member1',contact:'',amount:550,vouchers:0,checked:true},owner);
 const notice=(await ok('/api/lifecycle?project=PA',undefined,owner)).notifications.find(n=>n.type==='confirmed');assert(notice);assert.match(notice.body,/English product content/);assert.match(notice.body,/Focus on texture/);assert(!notice.body.includes('UPDATED PUBLIC BRIEF'));assert(!notice.body.includes('PRIVATE'));assert.match(MailDesign.html(notice),/cid:itea-photo-/);
 await stop();await start();const reloaded=await ok('/api/project-offers?project=PA',undefined,owner);assert.equal(reloaded.brief.version,2);assert.match(reloaded.brief.html,/UPDATED/);
 console.log('PASS production HTTP: project/version-protected mixed Brief and scheme persistence, foreign images rejected, direct scheme choice without shortlist mutation, immutable full invitation and confirmation snapshots across public Brief edits, private fields excluded, CID image composition and restart persistence. No real mail credentials or sends.');
}finally{await stop();rmSync(dir,{recursive:true,force:true});}
