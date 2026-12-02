import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';
const dom=new JSDOM('<main></main>',{url:'https://creator.test/',runScripts:'dangerously'}),w=dom.window,d=w.document;
try{for(const file of ['public/project-brief.js','public/project-brief-ui.js'])w.eval(readFileSync(file,'utf8'));
 w.createImageBitmap=async()=>({width:1,height:1,close(){}});const p={id:'P'},changes=[];w.ProjectOffersUI={api:async()=>({image:{id:'a'.repeat(40)}})};d.querySelector('main').innerHTML=w.ProjectBriefUI.editor('<p>原内容</p>');w.ProjectBriefUI.bindEditor(d,p,html=>changes.push(html));const el=d.querySelector('.brief-editor'),status=d.querySelector('[data-brief-editor-status]');
 function paste(html,plain='',files=[]){el.focus();const range=d.createRange();range.selectNodeContents(el);range.collapse(false);w.getSelection().removeAllRanges();w.getSelection().addRange(range);const event=new w.Event('paste',{bubbles:true,cancelable:true});Object.defineProperty(event,'clipboardData',{value:{getData:type=>type==='text/html'?html:plain,files}});el.dispatchEvent(event);}
 paste('<html><head><style>'+'.word{}'.repeat(10000)+'</style></head><body><p style="'+('font-weight:normal;'.repeat(2000))+'">中文内容<br>English copy</p><table><tr><td>价格<br>Price</td></tr></table></body></html>');assert.match(el.textContent,/原内容中文内容English copy/);assert(el.querySelector('table'));assert(!el.querySelector('style,[style]'));assert.match(status.textContent,/已粘贴/);assert(changes.length);
 paste('', '第二段中文\nSecond English paragraph');assert.match(el.innerHTML,/第二段中文<br>Second English paragraph/);
 const before=el.innerHTML;paste('', 'x'.repeat(24001));assert.equal(el.innerHTML,before);assert.match(status.textContent,/24000/);
 paste('<p>安全文字<script>alert(1)</script><img src="https://other.test/x.png" onerror="x()"></p>');assert(!el.querySelector('script,img'));assert.match(status.textContent,/原文.*图片/);
 paste('<script>bad()</script>', '粘贴纯文字后备');assert.match(el.textContent,/粘贴纯文字后备/);
 paste('','',[new w.File([new Uint8Array([1,2,3])],'paste.png',{type:'image/png'})]);await new Promise(r=>setTimeout(r,40));assert.equal(el.querySelectorAll('img').length,1);assert.match(el.querySelector('img').getAttribute('src'),/api\/mail-images/);assert.match(status.textContent,/图片已插入/);
 paste('<img src="file:///copied/image.png">','copied image',[new w.File([new Uint8Array([1,2,3])],'mixed.png',{type:'image/png'})]);await new Promise(r=>setTimeout(r,40));assert.equal(el.querySelectorAll('img').length,2,'Binary image takes precedence over HTML and text');
 const selected=el.querySelectorAll('img')[1];selected.click();const width=d.querySelector('[data-brief-image-width]');width.value='60';width.dispatchEvent(new w.Event('input',{bubbles:true}));assert.match(w.ProjectBriefUI.readEditor(el),/data-brief-width="60"/);d.querySelector('[data-brief-image-remove]').click();assert.equal(el.querySelectorAll('img').length,1);

 console.log('PASS Brief paste: large Word/web markup cleaned before content limits, preserved bilingual lines and tables, native-independent Range insertion, plain text fallback, oversized content retained with clear errors, external images explained, clipboard PNG upload and draft updates.');
}finally{dom.window.close();}
