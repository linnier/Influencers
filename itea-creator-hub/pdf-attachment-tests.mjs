import assert from 'node:assert/strict';import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';import {spawnSync} from 'node:child_process';
import {createMailImages} from './mail-images.mjs';import {withBrief} from './project-brief.mjs';import {LarkMail} from './lark-mail.mjs';import {imageFiles,makeArchive,inspectArchive} from './backup-archive.mjs';
const dir=mkdtempSync(join(tmpdir(),'itea-pdfs-')),images=createMailImages({dataDir:dir}),bytes=Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF'),input={name:'Source.pdf',mime:'application/pdf',base64:bytes.toString('base64')};
try{
 const event=images.pdfs.upload('P',input),brief=images.pdfs.upload('P',input),foreign=images.pdfs.upload('Q',input);assert.throws(()=>images.pdfs.owned('P',foreign.id),/不属于/);assert.throws(()=>images.pdfs.upload('P',{...input,base64:Buffer.from('not PDF').toString('base64')}),/PDF 格式/);
 const rows=[{kind:'project-brief',project:'P',delivery:'pdf',pdfId:event.id}],original='你好\nHi\n\n合作权益 / Collaboration benefits\n10 张饮品券\n10 drink vouchers\n\n如果有兴趣，请报名\nhttps://creator.test/apply\n\nBest regards,\nitea Branding Team\ncollab@itea.sg',design=MailDesign.snapshot('invite','https://creator.test/apply',10);
 const invitation=withBrief({body:original,design,rows,project:'P',schemePdfId:brief.id,projectName:'糖水新品',personName:'Momo Studio',images});assert.deepEqual(invitation.design.files,[]);assert.equal(invitation.body,original);assert.equal(invitation.pdfFiles.length,2);assert.equal(images.pdfs.attachments('P',invitation.design).length,0);
 const result=withBrief({body:original,design:{...design,kind:'confirmed'},rows:[],project:'P',pdfFiles:invitation.pdfFiles,images});assert.equal(result.design.files.length,2);assert.equal(result.design.files[0].name,'糖水新品－Event Information.pdf');assert.equal(result.design.files[1].name,'糖水新品－Momo Studio－Brief.pdf');assert(result.body.includes('10 张饮品券'));assert(!result.design.brief);assert.equal((MailDesign.html({body:result.body,mailDesign:result.design}).match(/Best regards/g)||[]).length,1);
 const frozen=withBrief({body:original,design:{...design,kind:'confirmed'},rows:[],project:'P',pdfFiles:result.design.files,images});assert.deepEqual(frozen.design.files,result.design.files);const empty=withBrief({body:original,design,rows:[],project:'P',schemePdfId:''});assert.deepEqual(empty.design.files,[]);assert.equal(empty.body,original);for(const kind of ['issued','reminder'])assert(!withBrief({body:'short',design:{...design,kind},rows,project:'P',schemePdfId:brief.id,images}).design.files);
 let request;const mail=new LarkMail({images,store:{},appId:'test',appSecret:'test',baseURL:'https://creator.test',fetchImpl:async(url,opt)=>{request=JSON.parse(opt.body);return {ok:true,json:async()=>({code:0,data:{draft:{id:'test-draft'}}})};}});await mail.draft({to:'creator@example.test',subject:'PDF test',body:result.body,html:MailDesign.html({body:result.body,mailDesign:result.design}),design:result.design,project:'P',id:'pdf-test',token:'mock-token'});writeFileSync(join(dir,'mail.eml'),Buffer.from(request.raw,'base64url'));writeFileSync(join(dir,'pdf.bin'),bytes);
 const py=spawnSync('python',['-c',`import sys,email.policy
from email.parser import BytesParser
from pathlib import Path
p=Path(sys.argv[1]); m=BytesParser(policy=email.policy.default).parsebytes((p/'mail.eml').read_bytes())
assert m.get_content_type()=='multipart/mixed'
parts=list(m.walk()); pdfs=[x for x in parts if x.get_content_type()=='application/pdf']
assert len(pdfs)==2
assert [x.get_filename() for x in pdfs]==['糖水新品－Event Information.pdf','糖水新品－Momo Studio－Brief.pdf']
assert all(x.get_payload(decode=True)==(p/'pdf.bin').read_bytes() for x in pdfs)
assert all(x.get_content_disposition()=='attachment' for x in pdfs)
assert len([x for x in parts if x.get_content_type()=='text/html'])==1
assert len([x for x in parts if x.get_content_type()=='text/plain'])==1
assert len([x for x in parts if x.get_content_type()=='image/png'])==1
print('PASS parsed MIME: multipart/mixed, 2 byte-exact PDFs, RFC2231 personalized Unicode filenames, plain/HTML alternatives, inline logo')`,dir],{encoding:'utf8'});assert.equal(py.status,0,py.stderr);console.log(py.stdout.trim());
 const files=await imageFiles(dir),source={backend:'sqlite',business:{state:{people:[],accounts:[],projects:[],collabs:[],posts:[]}},workflow:{rows:[]}},key=Buffer.alloc(32,3),archive=await makeArchive({source,images:files},key),parsed=await inspectArchive(archive.data,key);assert.equal(parsed.manifest.counts.pdfs,3);assert.equal(parsed.files.filter(f=>f.path.startsWith('mail-pdfs/')).length,3);
 console.log('PASS PDF storage, foreign-project rejection, optional zero files, immutable confirmation snapshot, no PDFs in voucher/reminder notices, benefits retained and encrypted backup verification. Mock draft only; no real mail.');
}finally{rmSync(dir,{recursive:true,force:true});}
