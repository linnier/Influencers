import {createHash} from 'node:crypto';
import './public/application-benefits.js';
const check=(ok,message,status=400)=>{if(!ok)throw Object.assign(Error(message),{status})},hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
// Reporting metadata only. Never apply a scheme's rights, Brief or mail configuration here.
export async function applicationBenefitCategory({preview,payload,project,rows,store,actor}){
 check(['admin','owner'].includes(actor?.role),'无权修改汇总分类',403);check(project,'项目不存在');
 check(Array.isArray(payload.ids)&&payload.ids.length>=1&&payload.ids.length<=100&&payload.ids.every(id=>typeof id==='string'&&id.length<=80)&&new Set(payload.ids).size===payload.ids.length,'请选择 1 至 100 条不同的已确认报名');
 const ids=[...payload.ids].sort(),records=ids.map(id=>rows.find(r=>r.id===id&&r.kind==='application'&&r.project===project.id&&r.status==='已确认合作'));check(records.every(Boolean),'合作记录已变化，请刷新后重新选择',409);
 const schemes=rows.filter(r=>r.kind==='offer-scheme'&&r.project===project.id).map(r=>({id:r.id,name:r.name,version:r.version||0})).sort((a,b)=>a.id.localeCompare(b.id));
 const digest=hash([project.id,records.map(r=>[r.id,r.person,r.invitedPerson,r.status,r.reward,r.offerVersion||0,r.briefSource,r.benefitCategory||null,r.benefitCategoryVersion||0]),schemes]);
 if(preview)return {digest,schemes,records:records.map(r=>({id:r.id,name:r.name,benefitGroup:globalThis.ApplicationBenefits.classify(r,rows),reward:Object.fromEntries(['amount','vouchers','currency','benefitsZh','benefitsEn'].filter(k=>Object.hasOwn(r.reward||{},k)).map(k=>[k,r.reward[k]]))}))};
 check(payload.confirm===true&&payload.digest===digest,'合作权益、方案或分类已变化，请重新打开分类核对',409);
 const category=payload.category;check(category&&['auto','personal','scheme'].includes(category.kind),'请选择有效分类');let saved=null;
 if(category.kind==='personal')saved={kind:'personal'};
 if(category.kind==='scheme'){const scheme=schemes.find(s=>s.id===category.id);check(scheme,'所选方案不属于本项目或已不存在');saved={kind:'scheme',id:scheme.id,name:scheme.name};}
 const by=actor.username||actor.owner||'team',at=new Date().toISOString(),updates=records.map(r=>({...r,benefitCategory:saved,benefitCategoryVersion:(r.benefitCategoryVersion||0)+1,benefitCategoryBy:by,benefitCategoryUpdated:at,benefitCategoryHistory:[...(r.benefitCategoryHistory||[]).slice(-19),{from:r.benefitCategory||null,to:saved,by,at}]}));
 await store.updateMany(updates,{existingRows:rows});
 return {updated:updates.length,records:updates.map(r=>({id:r.id,benefitCategory:r.benefitCategory,benefitCategoryVersion:r.benefitCategoryVersion,benefitGroup:globalThis.ApplicationBenefits.classify(r,rows)}))};
}
