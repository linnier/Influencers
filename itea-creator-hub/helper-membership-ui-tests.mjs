import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM,VirtualConsole} from 'jsdom';
const root=new URL('../tools/creator-profile-helper/',import.meta.url),read=n=>readFileSync(new URL(n,root),'utf8');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(read('batch.html'),{url:'https://helper.test/',runScripts:'outside-only',virtualConsole:vc}),w=dom.window,d=w.document;
for(const f of ['follower-count.js','profile-card.js','batch-core.js'])w.eval(read(f));
const state=w.IteaBatch.newState({mode:'links',platform:'Instagram',urls:['https://www.instagram.com/known/','https://www.instagram.com/localonly/']});state.rows=['known','localonly'].map(handle=>({url:'https://www.instagram.com/'+handle+'/',platform:'Instagram',handle,name:handle,email:handle+'@example.test',fans:100}));state.phase='done';
let lookups=0,fail=false,finish;const snapshot=JSON.stringify(state),store={'itea.discovery.batch.v1':state};
w.chrome={storage:{local:{get:async key=>({[key]:store[key]}),set:async data=>Object.assign(store,data)},onChanged:{addListener(){}}}};
w.IteaWorkTabs={targets:()=>[]};w.IteaSyncUI={pending(){}};
w.IteaSync={SITE:'https://system.test/',ARCHIVE:'archive',CONNECTION:'connection',archive:async()=>[],connection:async()=>({enabled:true,site:'https://system.test/',username:'Amy'}),membership:async urls=>{if(!urls.length)return {rows:[]};lookups++;assert.deepEqual(Array.from(urls),state.rows.map(r=>r.url));if(fail)throw Error('核对请求超时，本机资料保留');await new Promise(resolve=>finish=resolve);return {rows:urls.map((url,i)=>({accounts:[{platform:'Instagram',handle:i?'localonly':'@KNOWN'}],imported:!i,libraryStatus:i?'待入库':'已入库'}))};}};
const wait=async fn=>{for(let i=0;i<200;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}throw Error('UI timeout '+errors.join('|'));};
try{
 w.eval(read('batch.js'));await wait(()=>d.querySelector('#total').textContent==='2'&&!d.querySelector('#refreshLibrary').disabled);d.querySelector('#refreshLibrary').click();await wait(()=>finish);assert(d.querySelector('#refreshLibrary').disabled);assert.match(d.querySelector('#membershipStatus').textContent,/正在/);finish();await wait(()=>!d.querySelector('#refreshLibrary').disabled);assert.equal(d.querySelector('#tabIn').textContent,'1');assert.equal(d.querySelector('#tabOut').textContent,'1');assert.equal(d.querySelector('#tabUnknown').textContent,'0');assert.match(d.querySelector('#membershipStatus').textContent,/线索待同步不影响/);
 d.querySelector('[data-library="in"]').click();assert.match(d.querySelector('#results').textContent,/known/);d.querySelector('[data-library="out"]').click();assert.match(d.querySelector('#results').textContent,/localonly/);assert.equal(JSON.stringify(store['itea.discovery.batch.v1']),snapshot);
 fail=true;d.querySelector('#refreshLibrary').click();await wait(()=>!d.querySelector('#refreshLibrary').disabled);assert.equal(d.querySelector('#tabUnknown').textContent,'2');assert.match(d.querySelector('#membershipStatus').textContent,/超时/);assert.equal(d.querySelector('#tabOut').textContent,'0','failed read must not become no match');assert.equal(JSON.stringify(store['itea.discovery.batch.v1']),snapshot);assert.equal(lookups,2);assert.deepEqual(errors,[]);console.log('PASS full helper UI: actual current rows submitted including unsaved leads, normalized matching, in/out counts, busy state, failure remains unknown with specific error, local records unchanged.');
}finally{dom.window.close();}
