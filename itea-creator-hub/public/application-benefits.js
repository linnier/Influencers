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
 if(a.kind==='cooperation-agreement'||a.personalized===true||Number(a.offerVersion)>0||adjusted||['personal','agreement'].includes(source?.kind)||/已单独调整/.test(name))return personal();
 let id=text(source?.kind==='scheme'?source.id:a.schemeId),label=name;
 if(!id&&!name){const selection=scoped.find(r=>r.kind==='project-selection'&&r.person===(a.person||a.invitedPerson));if(selection?.personalized)return personal();id=text(selection?.schemeId);label=text(selection?.schemeName);}
 if(!id&&(!label||label==='个人方案'||label==='项目默认权益'))return personal();
 const matches=scoped.filter(r=>r.kind==='offer-scheme'&&(id?r.id===id:r.name===label)),scheme=matches.length===1?matches[0]:null;
 id=id||scheme?.id||'';return {key:'scheme:'+JSON.stringify(id||label),label:text(scheme?.name)||label||'已删除方案',personal:false};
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
root.ApplicationBenefits={classify,aggregate};
})(globalThis);
