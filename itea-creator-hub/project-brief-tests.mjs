import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {WorkflowStore,encodeWorkflowRow,decodeWorkflowRow} from './workflow-store.mjs';
import {createMailImages} from './mail-images.mjs';
import {cleanBrief,withBrief} from './project-brief.mjs';
import './public/mail-design.js';
const B=globalThis.ProjectBrief,dir=mkdtempSync(join(tmpdir(),'itea-brief-')),images=createMailImages({dataDir:dir}),db=new DatabaseSync(':memory:');
try{
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jhJkAAAAASUVORK5CYII=',im=images.upload('P',{mime:'image/png',name:'Reference',base64:png}),foreign=images.upload('Q',{mime:'image/png',name:'Other project',base64:png});
 const safe=cleanBrief('<h3>活动介绍<br>Campaign introduction</h3><p>中文内容<br>English content</p><img src="/api/mail-images/'+im.id+'" onerror="alert(1)"><script>alert(1)</script><svg><script>alert(2)</script></svg><p style="background:url(javascript:x)">End</p>','P',images);
 assert(!safe.includes('onerror')&&!safe.includes('<script')&&!safe.includes('<svg')&&!safe.includes('style='));assert.deepEqual(B.imageIds(safe),[im.id]);const sized=cleanBrief('<img src="/api/mail-images/'+im.id+'" data-brief-width="60" onerror="bad()">','P',images);assert.match(sized,/data-brief-width="60"/);assert.match(B.render(sized),/width:60%/);assert(!B.sanitize('<img src="/api/mail-images/'+im.id+'" data-brief-width="999">').includes('data-brief-width'));assert.throws(()=>cleanBrief('<img src="/api/mail-images/'+foreign.id+'">','P',images),/不属于/);assert.throws(()=>B.sanitize('x'.repeat(24001)),/24000/);
 const doc=new JSDOM(B.sanitize('<img src="javascript:alert(1)"><a href="javascript:x">bad</a><math><mtext><table><mglyph><style><!--</style><img src=x onerror=x></math><p onclick=x>safe</p>')).window.document;assert(!doc.querySelector('script,iframe,svg,math,[onclick],[onerror],a,img'));
 const composed=withBrief({body:'你好\nHi\n\n合作安排 / Collaboration details\n合作权益\nBenefits',design:MailDesign.snapshot('confirmed','https://creator.test/report',10),rows:[],project:'P',publicHtml:safe,schemeHtml:'<p>重点拍摄拉伸效果<br>Show the stretchy texture</p>',images}),html=MailDesign.html({body:composed.body,mailDesign:composed.design}),mailDoc=new JSDOM(html).window.document;
 assert.equal(mailDoc.querySelectorAll('img[src="cid:itea-photo-'+im.id+'@itea.sg"]').length,1);assert.equal(mailDoc.body.textContent.split('Campaign introduction').length-1,1);assert(mailDoc.body.textContent.indexOf('中文内容')<mailDoc.body.textContent.indexOf('English content'));assert(!html.includes('/api/mail-images/'));assert(images.attachments('P',composed.design).some(x=>x.base64===png));
 for(const type of ['invite','issued','reminder']){const r=withBrief({body:'short notice',design:MailDesign.snapshot(type,'https://creator.test/report',0),rows:[],project:'P',publicHtml:safe,images});assert(!r.design.brief);assert.equal(r.body,'short notice');}
 const large={id:'L',kind:'invite',project:'P',person:'C',reward:{publishDeadline:'2099-01-01'},body:composed.body.repeat(400),mailDesign:composed.design};const packed=encodeWorkflowRow(large);assert(packed.length<19000);assert.match(packed,/itea-gzip-v1/);assert(packed.includes('"invite"')&&packed.includes('"P"')&&packed.includes('publishDeadline'));assert.deepEqual(decodeWorkflowRow(packed),large);assert.throws(()=>decodeWorkflowRow(packed.replace('"project":"P"','"project":"Q"')),/索引/);
 const store=new WorkflowStore({db});await store.put(large);assert.deepEqual(await store.get('L'),large);assert.deepEqual((await store.rows())[0],large);const fake={fields:{工作流ID:'L',数据:packed},record_id:'rec'};assert.deepEqual(store.decodeRows([fake])[0],{...large,_record:'rec'});await store.updateMany([{...large,body:large.body+'updated'}]);assert((await store.get('L')).body.endsWith('updated'));
 console.log('PASS mixed Brief: whitelist sanitization, project-owned image validation, exact single inline CID image and MIME data, line ordering, confirmation-only Brief composition, short notices unchanged, compressed SQLite/Lark round trips, index integrity and bounded storage.');
}finally{db.close();rmSync(dir,{recursive:true,force:true});}
