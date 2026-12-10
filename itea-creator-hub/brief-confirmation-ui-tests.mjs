import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<main></main>',{runScripts:'outside-only',url:'https://creator.test/creators/'}),w=dom.window,d=w.document;
const event={id:'a'.repeat(40),name:'Event.pdf',bytes:1024},brief={id:'b'.repeat(40),name:'Food.pdf',bytes:2048},p={id:'P',name:'糖水新品',currency:'SGD'};
const data={brief:{version:1,delivery:'pdf',pdfId:event.id,pdf:event},schemes:[{id:'S',name:'Food',offer:{type:'mutual',amount:0,vouchers:10,benefitsZh:'礼品',benefitsEn:'Gift',requirementsZh:'发布一条',requirementsEn:'One post',briefPdfId:brief.id},pdf:brief}],selections:[]};
w.people=[{id:'C',name:'Momo Studio'}];w.accounts=[{id:'A',person:'C',platform:'Instagram',handle:'momo'}];
for(const file of ['project-brief.js','invite-schedule.js','cooperation-offers.js','mail-templates.js','mail-design.js'])w.eval(readFileSync('public/'+file,'utf8'));
w.ProjectOffersUI={data:()=>data,canEdit:()=>true};w.eval(readFileSync('public/project-brief-ui.js','utf8'));
const ui=w.ProjectBriefUI,paint=()=>{d.querySelector('main').innerHTML=ui.html(p);ui.mount(p);},kind=value=>{const el=d.querySelector('[data-pdf-kind]');el.value=value;el.dispatchEvent(new w.Event('change'));},panel=()=>d.querySelector('#projectPdfMail');
try{
 paint();assert.equal(d.querySelector('[data-pdf-kind]').value,'confirmed','Upload preview defaults to confirmation');assert.equal(panel().querySelectorAll('a[download]').length,2);assert(panel().textContent.includes('糖水新品－Momo Studio－Brief.pdf'));
 kind('invite');assert.equal(panel().querySelectorAll('a[download]').length,0);let html=panel().querySelector('iframe').getAttribute('srcdoc');assert(!html.includes('Please see the attached'));assert(html.includes('10')&&html.includes('Gift'),'Invitation keeps benefits');assert(html.includes('https://example.invalid/apply/preview'));
 kind('confirmed');assert.equal(panel().querySelectorAll('a[download]').length,2);
 data.brief.pdfId='';data.schemes[0].offer.briefPdfId='';paint();kind('confirmed');assert.equal(panel().querySelectorAll('a[download]').length,0);html=panel().querySelector('iframe').getAttribute('srcdoc');assert(!html.includes('Please see the attached'));assert(html.includes('Gift'));
 console.log('PASS upload UI: confirmation preview defaults to correctly named Event Information and personal Brief; switching to invitation hides attachments and attachment copy while preserving benefits and signup; optional no-file confirmation. No network/mail.');
}finally{dom.window.close();}
