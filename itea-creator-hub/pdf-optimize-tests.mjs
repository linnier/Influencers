import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createPDFOptimizer} from './pdf-optimize.mjs';
import {createMailImages} from './mail-images.mjs';
import {LarkMail} from './lark-mail.mjs';
const dir=mkdtempSync(join(tmpdir(),'itea-pdf-optimize-'));
try{
 const fixture=spawnSync('python',['-c',`from pathlib import Path
import sys,random
from PIL import Image
from reportlab.pdfgen import canvas
p=Path(sys.argv[1]); im=Image.frombytes('RGB',(2000,1600),random.Random(17).randbytes(2000*1600*3));im.save(p/'large.jpg',quality=94)
c=canvas.Canvas(str(p/'input.pdf'))
for i in range(2):
 c.drawString(70,760,'itea Brief — Product information — Page '+str(i+1)); c.drawImage(str(p/'large.jpg'),70,300,width=450,height=360);c.showPage()
c.save()`,dir],{encoding:'utf8'});assert.equal(fixture.status,0,fixture.stderr);
 const input=readFileSync(join(dir,'input.pdf')),logs=[],file={id:'same-id',name:'Project－Creator－Brief.pdf',bytes:input.length,base64:input.toString('base64')},optimizer=createPDFOptimizer({dataDir:dir,log:v=>logs.push(v)});
 const [first,coalesced]=await Promise.all([optimizer.attachments([file]),optimizer.attachments([file])]);assert(first[0].bytes<input.length*.5);assert.equal(first[0].id,file.id);assert.equal(first[0].name,file.name);assert.equal(first[0].base64,coalesced[0].base64);assert.equal(readFileSync(join(dir,'input.pdf')).equals(input),true,'Original unchanged');
 const fs=await import('node:fs/promises');await fs.writeFile(join(dir,'output.pdf'),Buffer.from(first[0].base64,'base64'));
 const verify=spawnSync('python',['-c',`import fitz,sys,re
from pathlib import Path
p=Path(sys.argv[1]);a=fitz.open(p/'input.pdf');b=fitz.open(p/'output.pdf')
assert len(a)==len(b)==2
norm=lambda d:re.sub(r'\\s+','',''.join(p.get_text() for p in d))
assert norm(a)==norm(b)
assert all(abs(x.rect.width-y.rect.width)<0.05 and abs(x.rect.height-y.rect.height)<0.05 for x,y in zip(a,b))`,dir],{encoding:'utf8'});assert.equal(verify.status,0,verify.stderr);
 const cached=createPDFOptimizer({dataDir:dir,run:async()=>{throw Error('Cache must avoid process');},log:()=>{}});assert.equal((await cached.attachments([file]))[0].base64,first[0].base64);
 const images=createMailImages({dataDir:dir}),stored=images.pdfs.upload('P',{name:'Source.pdf',mime:'application/pdf',base64:file.base64}),design={...MailDesign.snapshot('invite','https://creator.test/apply',0),files:[{...stored,kind:'brief',name:file.name}]};let request;
 const mail=new LarkMail({images,store:{},appSecret:'test',fetchImpl:async(url,opt)=>{request=JSON.parse(opt.body);return {ok:true,json:async()=>({code:0,data:{draft:{id:'test'}}})};}});await mail.draft({to:'creator@example.test',subject:'Test',body:'Text',html:'<p>Text</p>',design,project:'P',id:'optimizer-test',token:'test'});await fs.writeFile(join(dir,'mail.eml'),Buffer.from(request.raw,'base64url'));
 const mime=spawnSync('python',['-c',`import email.policy,sys
from email.parser import BytesParser
from pathlib import Path
p=Path(sys.argv[1]);m=BytesParser(policy=email.policy.default).parsebytes((p/'mail.eml').read_bytes());files=[x for x in m.walk() if x.get_content_type()=='application/pdf'];assert len(files)==1;assert files[0].get_payload(decode=True)==(p/'output.pdf').read_bytes();assert files[0].get_filename()=='Project－Creator－Brief.pdf'`,dir],{encoding:'utf8'});assert.equal(mime.status,0,mime.stderr);
 const tiny={...file,bytes:20,base64:Buffer.from('%PDF-1.4\n%%EOF').toString('base64')};assert.equal((await optimizer.attachments([tiny]))[0],tiny);
 const missing=createPDFOptimizer({dataDir:join(dir,'missing'),run:async()=>{throw Object.assign(Error(),{code:'ENOENT'})},log:()=>{}});await assert.rejects(missing.attachments([file]),/Ghostscript/);
 assert(logs.every(x=>!JSON.stringify(x).includes(file.name)));console.log('PASS actual PDF compression: over 50% reduction, original untouched, same filename/ID, exact normalized text, page count and dimensions, shared/cached work, tiny-file passthrough, missing-component failure before mail.');
}finally{rmSync(dir,{recursive:true,force:true});}
