import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<div id="scheme"></div>',{runScripts:'outside-only'}),w=dom.window,p={id:'P',name:'Project'},m=1024*1024;
const data={brief:{pdfId:'a'.repeat(40),pdf:{id:'a'.repeat(40),name:'Event.pdf',bytes:6*m}},schemes:[{name:'Food',offer:{briefPdfId:'b'.repeat(40)},pdf:{id:'b'.repeat(40),name:'Food.pdf',bytes:4*m}}],selections:[]};let uploads=0;
w.eval(readFileSync('public/project-brief.js','utf8'));w.ProjectOffersUI={data:()=>data,api:()=>{uploads++;throw Error('No upload expected');}};w.eval(readFileSync('public/project-brief-ui.js','utf8'));
try{
 const ui=w.ProjectBriefUI;assert.doesNotThrow(()=>ui.checkPDFPair(p,'b'.repeat(40)));assert.doesNotThrow(()=>ui.checkPDFPair(p,'',false,{bytes:4*m}));
 assert.throws(()=>ui.checkPDFPair(p,'',false,{bytes:4*m+1}),/超过10MB/);assert.throws(()=>ui.checkPDFPair(p,'',true,{bytes:7*m}),/Food.*11.00MB/);
 data.selections.push({schemeName:'Custom',offer:{briefPdfId:'c'.repeat(40)},pdf:{id:'c'.repeat(40),name:'Custom.pdf',bytes:5*m}});assert.throws(()=>ui.checkPDFPair(p,'',true,{bytes:6*m}),/Custom.*11.00MB/);data.selections=[];
 const box=w.document.querySelector('#scheme');box.innerHTML=ui.pdfEditor('b'.repeat(40),p);ui.bindPDF(box,p);const input=box.querySelector('input');Object.defineProperty(input,'files',{value:[{name:'Large.pdf',size:6*m}]});await input.onchange();assert.equal(uploads,0);assert.match(box.querySelector('[data-pdf-status]').textContent,/12.00MB.*原附件保留/);assert.equal(ui.readPDF(box),'b'.repeat(40));assert.equal(input.disabled,false);
 box.querySelector('[data-pdf-remove]').click();assert.equal(ui.readPDF(box),'');assert.doesNotThrow(()=>ui.checkPDFPair(p,''));
 console.log('PASS PDF UI: exact 10MiB boundary, shared/individual scheme checks, oversized pair rejected before file read or upload, old attachment preserved, controls recover, optional removal.');
}finally{dom.window.close();}
