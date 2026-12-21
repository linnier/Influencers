import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({URL});for(const path of ['public/vendor/xlsx.full.min.js','public/application-benefits.js','public/confirmed-benefits-export.js'])vm.runInContext(fs.readFileSync(path,'utf8'),ctx);
const p={id:'P',name:'测试/项目',currency:'SGD'},base={project:'P',status:'已确认合作',kind:'application'};
const rows=[{...base,id:'A',person:'1',name:'=HYPERLINK("evil")',email:'+test@example.com',schemeId:'S',schemeName:'KOC',reward:{amount:100,vouchers:3},accounts:[{platform:'Instagram',handle:'one'},{platform:'TikTok',handle:'one'}]},{...base,id:'old',person:'1',offerVersion:-1,reward:{amount:900,vouchers:90}},{...base,id:'B',person:'2',kind:'cooperation-agreement',reward:{amount:null,vouchers:null}},{...base,id:'C',person:'3',reward:{amount:0,vouchers:0,currency:'USD'}},{...base,id:'pending',person:'4',status:'待审核',reward:{amount:1000,vouchers:100}}];
// Latest same-version record wins; place the canonical confirmed row last.
rows.push(rows.shift());
const wb=ctx.ConfirmedBenefitsExport.workbook({project:p,records:rows});
const bytes=ctx.XLSX.write(wb,{type:'buffer',bookType:'xlsx'}),round=ctx.XLSX.read(bytes,{type:'buffer'}),grid=n=>ctx.XLSX.utils.sheet_to_json(round.Sheets[n],{header:1,defval:null});
assert.deepEqual(Array.from(round.SheetNames),['合作汇总','分类汇总','达人明细']);
assert.equal(grid('达人明细').length,4);assert.equal(grid('合作汇总')[2][1],3);assert.equal(grid('合作汇总')[3][1],3);
const detail=grid('达人明细'),one=detail.find(r=>r[0]==='1'),unknown=detail.find(r=>r[0]==='2'),zero=detail.find(r=>r[0]==='3');assert.equal(one[7],100);assert.equal(one[8],3);assert(one[5].includes('Instagram')&&one[5].includes('TikTok'));assert.equal(unknown[7],null);assert.equal(unknown[8],null);assert.equal(zero[7],0);assert.equal(zero[8],0);
const stringCell=Object.values(round.Sheets['达人明细']).find(c=>c?.v==='=HYPERLINK("evil")');assert.equal(stringCell.t,'s');assert.equal(stringCell.f,undefined);
const key=ctx.ApplicationBenefits.aggregate(p,rows).groups.find(g=>g.label==='KOC').key;
const filtered=ctx.ConfirmedBenefitsExport.workbook({project:p,records:rows,groupKey:key});assert.equal(ctx.XLSX.utils.sheet_to_json(filtered.Sheets['达人明细']).length,1);assert.throws(()=>ctx.ConfirmedBenefitsExport.workbook({project:p,records:rows,groupKey:'gone'}),/分类已变化/);assert.throws(()=>ctx.ConfirmedBenefitsExport.workbook({project:p,records:[]}),/没有可下载/);assert(!ctx.ConfirmedBenefitsExport.filename(p).includes('/'));
console.log('PASS XLSX roundtrip: creator deduplication, class filtering, multiple currencies, unknown vs zero, literal formula-like strings, no pending rows.');

const accountRows=detail.findIndex(r=>r[0]==='1')+1;
assert.equal(round.Sheets['达人明细']['N'+accountRows].l.Target,'https://www.instagram.com/one/');
assert.equal(round.Sheets['达人明细']['P'+accountRows].l.Target,'https://www.tiktok.com/@one');
const url=ctx.ConfirmedBenefitsExport.accountURL;
assert.equal(url({platform:'小红书',handle:'name'},[{platform:'小红书',handle:'name',url:'https://www.xiaohongshu.com/user/profile/abc'}]),'https://www.xiaohongshu.com/user/profile/abc');
assert.equal(url({platform:'小红书',handle:'583ab19950c4b47b41ec7233'}),'https://www.xiaohongshu.com/user/profile/583ab19950c4b47b41ec7233');
for(const raw of ['javascript:alert(1)','file:///tmp/secret','https://instagram.com.evil.test/','https://name:pass@instagram.com/'])assert.equal(url({platform:'小红书',handle:'unknown',url:raw}),'');
assert.equal(url({platform:'Instagram',handle:'reel'}),'');assert.equal(url({platform:'小红书',handle:'unknown'}),'');
console.log('PASS per-account clickable XLSX hyperlink roundtrip, saved profile URL fallback, official profile construction and unavailable/unsafe links.');
