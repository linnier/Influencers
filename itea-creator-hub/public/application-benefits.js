(function(root){'use strict';
const text=v=>String(v||'').trim().replace(/\s+/g,' '),cash=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e8,vouchers=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000;
const personal=()=>({key:'personal',label:'单独权益',personal:true});
// Use the original invitation's allocation, never another person's scheme or its current prices.
function classify(a,rows=[]){
 const scoped=rows.filter(r=>r.project===a.project),invite=scoped.find(r=>r.kind==='invite'&&r.id===a.invite),source=a.briefSource||invite?.briefSource,name=text(a.schemeName||a.offerGroup||invite?.offerGroup),reward=a.reward||{},original=invite?.reward||{};
 // Explicit report-category corrections take precedence without changing the original source of rights or Brief.
 if(a.benefitCategory?.kind==='personal')return personal();
 if(a.benefitCategory?.kind==='scheme'&&a.benefitCategory.id){const assigned=a.benefitCategory,scheme=scoped.find(r=>r.kind==='offer-scheme'&&r.id===assigned.id);return {key:'scheme:'+JSON.stringify(assigned.id),label:text(scheme?.name)||text(assigned.name)||'已删除方案',personal:false};}
 const quoted=original.feeMode==='quote',expected=quoted?a.quote:original.amount,adjusted=cash(reward.amount)&&cash(expected)&&Math.round(reward.amount*100)!==Math.round(expected*100)||vouchers(reward.vouchers)&&vouchers(original.vouchers)&&reward.vouchers!==original.vouchers;
 if(a.kind==='cooperation-agreement'&&a.briefSource?.kind!=='scheme'||a.personalized===true||Number(a.offerVersion)>0||adjusted||['personal','agreement'].includes(source?.kind)||/已单独调整/.test(name))return personal();
 let id=text(source?.kind==='scheme'?source.id:a.schemeId),label=name;
 if(!id&&!name){const selection=scoped.find(r=>r.kind==='project-selection'&&r.person===(a.person||a.invitedPerson));if(selection?.personalized)return personal();id=text(selection?.schemeId);label=text(selection?.schemeName);}
 if(!id&&(!label||label==='个人方案'||label==='项目默认权益'))return personal();
 const matches=scoped.filter(r=>r.kind==='offer-scheme'&&(id?r.id===id:r.name===label)),scheme=matches.length===1?matches[0]:null;
 id=id||scheme?.id||'';return {key:'scheme:'+JSON.stringify(id||label),label:text(scheme?.name)||label||'已删除方案',personal:false};
}
function collect(project,records,state={people:[],accounts:[],collabs:[]}){
 const scoped=records.filter(r=>r.project===project.id),groups=new Map();for(const c of state.collabs||[]){if(c.project!==project.id||['已取消','未选中'].includes(c.stage)||!(c.confirmed||c.confirmedUnknown))continue;if(!groups.has(c.person))groups.set(c.person,[]);groups.get(c.person).push(c);}
 const category=person=>scoped.find(r=>r.kind==='benefit-category'&&r.person===person),result=scoped.filter(r=>['application','cooperation-agreement'].includes(r.kind)&&r.status==='已确认合作').filter(r=>{const cs=(state.collabs||[]).filter(c=>c.project===project.id&&c.person===(r.person||r.invitedPerson));return r.kind==='cooperation-agreement'?groups.has(r.person||r.invitedPerson):!cs.length||groups.has(r.person||r.invitedPerson);}).map(r=>{const pid=r.person||r.invitedPerson,who=(state.people||[]).find(p=>p.id===pid)||{},cs=groups.get(pid)||[],stored=category(pid);return {...r,name:r.name||who.name||'未命名达人',email:r.email??who.email??'',accounts:r.accounts||(state.accounts||[]).filter(a=>cs.some(c=>c.account===a.id)),reportSource:r.kind==='application'?'报名审核':'直接添加',...(r.benefitCategory===undefined&&stored?{benefitCategory:stored.benefitCategory,benefitCategoryVersion:stored.benefitCategoryVersion}:{} )};});
 const known=new Set(result.map(r=>r.person||r.invitedPerson));for(const [person,cs]of groups){if(known.has(person))continue;const who=(state.people||[]).find(p=>p.id===person)||{},prices=cs.filter(c=>cash(c.agreedPrice)),stored=category(person);result.push({id:'direct:'+person,kind:'cooperation-agreement',virtual:true,project:project.id,person,name:who.name||'未命名达人',email:who.email||'',status:'已确认合作',confirmed:cs.map(c=>c.confirmed||'').sort().at(-1)||'',accounts:(state.accounts||[]).filter(a=>cs.some(c=>c.account===a.id)),reward:{amount:prices.length?prices.reduce((sum,c)=>sum+Math.round(c.agreedPrice*100),0)/100:null,vouchers:null,currency:project.currency},reportSource:'直接添加',...(stored?{benefitCategory:stored.benefitCategory,benefitCategoryVersion:stored.benefitCategoryVersion}:{})});}
 return aggregate(project,result).records;
}
function aggregate(project,records){
 const latest=new Map(),date=r=>Date.parse(r.updated||r.reviewed||r.confirmed||r.created||'')||0;
 for(const [index,r]of records.entries()){if(r.project!==project.id||r.status!=='已确认合作'||!['application','cooperation-agreement'].includes(r.kind))continue;const key=r.person||r.invitedPerson||'record:'+(r.id||index),old=latest.get(key),version=Number(r.offerVersion)||0,oldVersion=Number(old?.offerVersion)||0;if(!old||version>oldVersion||version===oldVersion&&date(r)>=date(old))latest.set(key,r);}
 const total={count:latest.size,vouchers:0,vouchersMissing:0,cashMissing:0,cashByCurrency:{},groups:[],records:[...latest.values()]},groups=new Map();
 for(const r of total.records){const reward=r.reward||{},amount=cash(reward.amount)?reward.amount:null,qty=vouchers(reward.vouchers)?reward.vouchers:null,currency=reward.currency||project.currency||'未设币种',category=r.benefitGroup||classify(r,records);
  if(!groups.has(category.key))groups.set(category.key,{...category,count:0,vouchers:0,vouchersMissing:0,cashMissing:0,cashByCurrency:{},records:[]});
  const group=groups.get(category.key);group.count++;group.records.push(r);for(const target of [total,group]){if(amount===null)target.cashMissing++;else target.cashByCurrency[currency]=(target.cashByCurrency[currency]||0)+Math.round(amount*100);if(qty===null)target.vouchersMissing++;else target.vouchers+=qty;}
 }
 total.groups=[...groups.values()].sort((a,b)=>Number(a.personal)-Number(b.personal)||b.count-a.count||a.label.localeCompare(b.label,'zh-CN'));for(const target of [total,...total.groups])for(const currency of Object.keys(target.cashByCurrency))target.cashByCurrency[currency]/=100;return total;
}
// One category per project/person, shared by cooperation and Post views.
function cooperationIndex(state,records=[]){
 const index=new Map(),key=c=>JSON.stringify([c.project,c.person]);
 for(const project of state.projects||[]){
  const scoped=records.filter(r=>r.project===project.id),confirmed=new Map(collect(project,records,state).map(r=>[r.person||r.invitedPerson,r]));
  for(const c of (state.collabs||[]).filter(c=>c.project===project.id)){
   if(index.has(key(c)))continue;
   const stored=scoped.find(r=>r.kind==='benefit-category'&&r.person===c.person),candidates=scoped.filter(r=>['application','cooperation-agreement','invite'].includes(r.kind)&&(r.person||r.invitedPerson)===c.person).sort((a,b)=>Number(b.kind!=='invite')-Number(a.kind!=='invite')||(Number(b.offerVersion)||0)-(Number(a.offerVersion)||0)||String(b.updated||b.confirmed||b.created||'').localeCompare(String(a.updated||a.confirmed||a.created||''))),record=confirmed.get(c.person)||candidates[0]||{project:project.id,person:c.person},withCategory=record.benefitCategory===undefined&&stored?{...record,benefitCategory:stored.benefitCategory}:record;
   const category=withCategory.benefitGroup&&!stored?withCategory.benefitGroup:classify(withCategory,scoped);
   index.set(key(c),{...category,key:category.personal?'personal':JSON.stringify([project.id,category.key]),project:project.id});
  }
 }
 return index;
}
root.ApplicationBenefits={classify,aggregate,collect,cooperationIndex};
})(globalThis);

(function(root){'use strict';
function accountURL(a,saved=[]){
 const domains={Instagram:['instagram.com'],TikTok:['tiktok.com'],小红书:['xiaohongshu.com','xhslink.com','xhslink.cn']},handle=String(a.handle||'').trim().replace(/^@/,'');
 const usable=raw=>{try{const u=new URL(raw);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&!u.port&&(domains[a.platform]||[]).some(d=>u.hostname===d||u.hostname.endsWith('.'+d)))return u.href;}catch{}return '';};
 const match=saved.find(x=>x.platform===a.platform&&String(x.handle||'').trim().replace(/^@/,'').toLowerCase()===handle.toLowerCase());
 const url=usable(a.url)||usable(match?.url);if(url)return url;
 if(!/^[a-z0-9._]+$/i.test(handle))return '';
 if(a.platform==='Instagram'&&!['p','reel','reels','explore','stories','accounts','direct'].includes(handle.toLowerCase()))return 'https://www.instagram.com/'+encodeURIComponent(handle)+'/';
 if(a.platform==='TikTok')return 'https://www.tiktok.com/@'+encodeURIComponent(handle);
 if(a.platform==='小红书'&&/^[a-f0-9]{24}$/i.test(handle))return 'https://www.xiaohongshu.com/user/profile/'+handle;
 return '';
}
function workbook({project,records,groupKey='',accounts=[]},X=root.XLSX){
 if(!X?.utils)throw Error('Excel组件尚未就绪，请刷新后重试');
 const all=root.ApplicationBenefits.aggregate(project,records),selected=all.groups.find(g=>g.key===groupKey);
 if(groupKey&&!selected)throw Error('分类已变化，请刷新后重试');
 const report=selected?root.ApplicationBenefits.aggregate(project,selected.records):all;
 if(!report.count)throw Error('当前没有可下载的已确认合作清单');
 const scope=selected?.label||'全部方案及单独权益';
 const overview=[['项目',project.name],['下载范围',scope],['已确认达人',report.count],['约定券数合计（已填）',report.vouchers],['券数待填写人数',report.vouchersMissing],['现金费用待填写人数',report.cashMissing],[],['现金币种','现金费用合计（已填）'],...Object.entries(report.cashByCurrency),[],['统计说明','按达人去重，多平台只计一份权益；未填写金额、券数留空，不按零计算。约定权益不代表已付款或已发券；不同币种分别统计。']];
 const totals=[['方案 / 权益分类','达人数','约定券数合计（已填）','券数待填写人数','现金币种','现金费用小计（已填）','现金费用待填写人数']];
 for(const g of report.groups){const currencies=Object.entries(g.cashByCurrency);if(!currencies.length)currencies.push(['',null]);currencies.forEach(([currency,amount],i)=>totals.push([g.label,i?null:g.count,i?null:g.vouchers,i?null:g.vouchersMissing,currency,amount,i?null:g.cashMissing]));}
 const details=[['达人ID','达人名称','邮箱','来源','方案 / 权益分类','合作平台 / 账号','币种','约定现金费用','约定券数','其他权益（中文）','其他权益（英文）','状态']];
 for(const g of report.groups)for(const a of g.records){const r=a.reward||{},one=root.ApplicationBenefits.aggregate(project,[a]);details.push([String(a.person||a.invitedPerson||a.id),String(a.name||''),String(a.email||''),String(a.reportSource|| (a.kind==='cooperation-agreement'?'直接添加':'报名审核')),g.label,(a.accounts||[]).map(x=>[x.platform,x.handle||x.platformId||''].filter(Boolean).join(' @')).join('；'),String(r.currency||project.currency||'未设币种'),one.cashMissing?null:r.amount,one.vouchersMissing?null:r.vouchers,String(r.benefitsZh||''),String(r.benefitsEn||''),a.status]);}
 const maxAccounts=Math.max(0,...report.records.map(a=>(a.accounts||[]).length));
 for(let i=0;i<maxAccounts;i++)details[0].push('平台账号 '+(i+1),'账号链接 '+(i+1));
 let rowIndex=1;const links=[];
 for(const g of report.groups)for(const a of g.records){const row=details[rowIndex];for(let i=0;i<maxAccounts;i++){const account=(a.accounts||[])[i],url=account?accountURL(account,accounts):'';row.push(account?[account.platform,account.handle||account.platformId||''].filter(Boolean).join(' @'):'',url|| (account?'未提供有效主页链接':''));if(url)links.push({r:rowIndex,c:13+2*i,url});}rowIndex++;}
 const wb=X.utils.book_new();
 for(const [name,grid,widths]of [['合作汇总',overview,[28,100]],['分类汇总',totals,[30,12,24,20,14,26,24]],['达人明细',details,[28,26,40,16,30,65,12,22,16,60,60,18]]]){const sheet=X.utils.aoa_to_sheet(grid);if(name==='达人明细'){for(let i=0;i<maxAccounts;i++)widths.push(30,65);for(const {r,c,url}of links)sheet[X.utils.encode_cell({r,c})].l={Target:url,Tooltip:'打开达人账号主页'};}sheet['!cols']=widths.map(wch=>({wch}));if(name!=='合作汇总')sheet['!autofilter']={ref:sheet['!ref']};for(const addr of Object.keys(sheet)){const c=sheet[addr];if(c?.t==='s')delete c.f;}if(name==='达人明细')for(let i=1;i<grid.length;i++){const c=sheet[X.utils.encode_cell({r:i,c:7})];if(c?.t==='n')c.z='#,##0.00';}if(name==='分类汇总')for(let i=1;i<grid.length;i++){const c=sheet[X.utils.encode_cell({r:i,c:5})];if(c?.t==='n')c.z='#,##0.00';}X.utils.book_append_sheet(wb,sheet,name);}
 return wb;
}
function filename(project,label='全部'){return [project.name||'项目','已确认合作',label].join('-').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,160)+'.xlsx';}
function couponWorkbook({project,rows,category='全部方案及单独权益',status='全部名单'},X=root.XLSX){
 if(!X?.utils)throw Error('Excel组件尚未就绪，请刷新后重试');
 if(!Array.isArray(rows)||!rows.length)throw Error('当前筛选下没有可下载的发券清单');
 if(new Set(rows.map(r=>r.person)).size!==rows.length)throw Error('发券名单存在重复达人，请刷新后重试');
 const max=Math.max(0,...rows.map(r=>(r.accounts||[]).length)),grid=[['达人ID','达人名称','方案 / 权益分类','itea领券账号','邮箱','约定券数','已发券数','待发券数','发券状态','备注']],links=[];
 for(let i=0;i<max;i++)grid[0].push('平台账号 '+(i+1),'账号链接 '+(i+1));
 for(const r of rows){const line=[String(r.person),String(r.name||''),String(r.category||'单独权益'),String(r.recipient||''),String(r.email||''),r.agreed??null,r.issued??0,r.remaining??null,String(r.status||''),r.overIssued?'已发超过约定，请核对':r.manualComplete?'已人工标记发券完成':r.agreed==null?'约定券数待核对':''];for(let i=0;i<max;i++){const a=(r.accounts||[])[i],url=a?accountURL(a):'';line.push(a?[a.platform,a.handle||a.platformId||''].filter(Boolean).join(' @'):'',url||(a?'未提供有效主页链接':''));if(url)links.push({r:grid.length,c:11+2*i,url});}grid.push(line);}
 const summary=[['项目',String(project.name||'')],['方案分类',String(category)],['发券状态',String(status)],['导出达人数',rows.length],['约定券数合计（已填）',rows.reduce((n,r)=>n+(r.agreed??0),0)],['约定券数待核对人数',rows.filter(r=>r.agreed==null).length],['已发券数合计',rows.reduce((n,r)=>n+(r.issued??0),0)],['待发券数合计（已知）',rows.reduce((n,r)=>n+(r.remaining??0),0)],['待发券数未知人数',rows.filter(r=>r.remaining==null).length],[],['说明','按达人去重，多平台不重复计算。已发券数沿用系统已保存记录；未保存的本次输入不计入。空白券数表示待核对，不按零计算。下载不会发券、登记结果或发送邮件。']];
 const book=X.utils.book_new(),sheet=X.utils.aoa_to_sheet(grid),info=X.utils.aoa_to_sheet(summary);sheet['!autofilter']={ref:sheet['!ref']};sheet['!cols']=[28,26,30,30,40,14,14,14,30,40,...Array.from({length:max},()=>[30,65]).flat()].map(wch=>({wch}));info['!cols']=[{wch:30},{wch:100}];for(const {r,c,url}of links)sheet[X.utils.encode_cell({r,c})].l={Target:url,Tooltip:'打开达人账号主页'};X.utils.book_append_sheet(book,sheet,'发券清单');X.utils.book_append_sheet(book,info,'导出说明');return book;
}
function couponFilename(project,category,status){return [project.name||'项目','发券清单',category,status].filter(Boolean).join('-').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,160)+'.xlsx';}
root.ConfirmedBenefitsExport={workbook,filename,accountURL,couponWorkbook,couponFilename};
root.ApplicationBenefits.excel=root.ConfirmedBenefitsExport;
})(globalThis);
