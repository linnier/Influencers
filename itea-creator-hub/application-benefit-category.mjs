import {createHash} from 'node:crypto';
import './public/application-benefits.js';
const check=(ok,message,status=400)=>{if(!ok)throw Object.assign(Error(message),{status})},hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
// Reporting metadata only. Never apply a scheme's rights, Brief or mail configuration here.
export async function applicationBenefitCategory({preview,payload,project,rows,state,store,actor}){
 check(['admin','owner'].includes(actor?.role),'无权修改汇总分类',403);check(project,'项目不存在');
 check(Array.isArray(payload.ids)&&payload.ids.length>=1&&payload.ids.length<=100&&payload.ids.every(id=>typeof id==='string'&&id.length<=240)&&new Set(payload.ids).size===payload.ids.length,'请选择 1 至 100 条不同的已确认报名');
 const candidates=state?globalThis.ApplicationBenefits.collect(project,rows,state):rows.filter(r=>r.project===project.id&&['application','cooperation-agreement'].includes(r.kind)&&r.status==='已确认合作'),ids=[...payload.ids].sort(),records=ids.map(id=>candidates.find(r=>r.id===id));check(records.every(Boolean),'合作记录已变化，请刷新后重新选择',409);
 const schemes=rows.filter(r=>r.kind==='offer-scheme'&&r.project===project.id).map(r=>({id:r.id,name:r.name,version:r.version||0})).sort((a,b)=>a.id.localeCompare(b.id));
 const digest=hash([project.id,records.map(r=>[r.id,r.person,r.invitedPerson,r.status,r.reward,r.offerVersion||0,r.briefSource,r.benefitCategory||null,r.benefitCategoryVersion||0]),schemes]);
 if(preview)return {digest,schemes,records:records.map(r=>({id:r.id,name:r.name,benefitGroup:globalThis.ApplicationBenefits.classify(r,rows),reward:Object.fromEntries(['amount','vouchers','currency','benefitsZh','benefitsEn'].filter(k=>Object.hasOwn(r.reward||{},k)).map(k=>[k,r.reward[k]]))}))};
 check(payload.confirm===true&&payload.digest===digest,'合作权益、方案或分类已变化，请重新打开分类核对',409);
 const category=payload.category;check(category&&['auto','personal','scheme'].includes(category.kind),'请选择有效分类');let saved=null;
 if(category.kind==='personal')saved={kind:'personal'};
 if(category.kind==='scheme'){const scheme=schemes.find(s=>s.id===category.id);check(scheme,'所选方案不属于本项目或已不存在');saved={kind:'scheme',id:scheme.id,name:scheme.name};}
 const by=actor.username||actor.owner||'team',at=new Date().toISOString(),updates=records.map(r=>{const raw=r.virtual?rows.find(x=>x.kind==='benefit-category'&&x.project===project.id&&x.person===r.person):rows.find(x=>x.id===r.id),base=raw||{id:'BENEFIT_CATEGORY_'+hash([project.id,r.person]).slice(0,32),kind:'benefit-category',project:project.id,person:r.person};return {...base,benefitCategory:saved,benefitCategoryVersion:(base.benefitCategoryVersion||0)+1,benefitCategoryBy:by,benefitCategoryUpdated:at,benefitCategoryHistory:[...(base.benefitCategoryHistory||[]).slice(-19),{from:base.benefitCategory||null,to:saved,by,at}]};});
 const existing=updates.filter(r=>rows.some(x=>x.id===r.id)),fresh=updates.filter(r=>!rows.some(x=>x.id===r.id));if(existing.length)await store.updateMany(existing,{existingRows:rows});if(fresh.length)await store.putMany(fresh,{existingRows:rows});
 return {updated:updates.length,records:updates.map((r,i)=>({id:records[i].id,benefitCategory:r.benefitCategory,benefitCategoryVersion:r.benefitCategoryVersion,benefitGroup:globalThis.ApplicationBenefits.classify({...records[i],benefitCategory:r.benefitCategory},rows),...(r.kind==='benefit-category'?{annotation:r}:{})}))};
}
