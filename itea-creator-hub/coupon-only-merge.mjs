import {createHash} from 'node:crypto';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex'),norm=v=>String(v||'').trim().toLowerCase(),check=(ok,message,status=409)=>{if(!ok)throw Object.assign(Error(message),{status})},clean=r=>{const out={...r};delete out._record;return out;};
const paths=['person','invitedPerson','review.person','identityCorrection.targetPerson'],get=(r,path)=>path.split('.').reduce((v,k)=>v?.[k],r),set=(r,path,value)=>{const [a,b]=path.split('.');if(b)r[a]={...r[a],[b]:value};else r[a]=value;},keys=['name','itea','email','contact','region','tag','notes'];
const refsFor=(rows,sourceIds)=>rows.filter(r=>!['creator-merge','management-audit','trash','user','mail'].includes(r.kind)).map(r=>({id:r.id,kind:r.kind,project:r.project,mappings:paths.filter(p=>sourceIds.includes(get(r,p))).map(path=>({path,from:get(r,path)}))})).filter(r=>r.mappings.length);
const mergePeople=r=>[r.sourceId,...(r.sourceIds||[]),r.targetId];
// This route is deliberately limited to identity stubs. Existing platform/financial merges keep their original workflow.
export async function couponOnlyMerge({req,res,url,actor,payload,json,store,getState,saveState,validate,checkActor,authorize,safeguards}){
 check(['admin','owner'].includes(actor.role),'查阅账号不能合并达人',403);check(req.method==='POST','需要POST请求',405);
 check(Array.isArray(payload.sourceIds)&&payload.sourceIds.length>=2&&payload.sourceIds.length<=8&&payload.sourceIds.every(id=>typeof id==='string'&&id.length>0&&id.length<=80)&&new Set(payload.sourceIds).size===payload.sourceIds.length,'请选择 2 至 8 份不同的无平台账号档案',400);
 check(typeof payload.targetId==='string'&&typeof payload.applicationId==='string'&&!payload.sourceIds.includes(payload.targetId),'请明确保留主档案，不能将主档案列入重复档案',400);
 const sourceIds=[...payload.sourceIds].sort(),targetId=payload.targetId,id='CREATOR_MERGE_'+hash(['coupon-only-v1',payload.applicationId,sourceIds,targetId]).slice(0,40);let result;
 await store.lock(async()=>{
  let rows=await store.rows();checkActor(actor,rows);const current=await getState({rows,force:true}),state=current.state,target=state.people.find(p=>p.id===targetId),journal=rows.find(r=>r.id===id&&r.kind==='creator-merge'),application=rows.find(r=>r.id===payload.applicationId&&r.kind==='application');
  if(journal?.status==='completed'){check(actor.role==='admin'||target?.owner===actor.owner&&journal.plan.sources.every(p=>p.owner===actor.owner),'无权查看合并记录',403);result={merged:true,alreadyMerged:true,targetId,sourceIds};return;}
  check(target,'主档案不存在，请刷新核对');const sources=sourceIds.map(pid=>state.people.find(p=>p.id===pid));
  check(sources.every(Boolean),'重复档案已变化，请刷新核对');for(const source of sources){authorize(actor,source,target,application,state);safeguards(state,rows,source,target,actor);}
  const members=new Set([...sourceIds,targetId]);check(!rows.some(r=>r.kind==='creator-merge'&&r.status!=='completed'&&r.id!==id&&mergePeople(r).some(pid=>members.has(pid))),'相关档案有待完成合并，请先完成原合并');
  const coupon=String(sources[0].itea||'').trim();check(coupon&&sources.every(p=>norm(p.itea)===norm(coupon)),'这些重复档案的领券账号不同，请分别核对');check(!target.itea||norm(target.itea)===norm(coupon),'主档案已有不同的领券账号，不能覆盖');
  check(!state.people.some(p=>!members.has(p.id)&&norm(p.itea)===norm(coupon)),'仍有未纳入核对的档案占用此领券账号，请刷新并核对全部归属');
  for(const source of sources){check(norm(source.name)===norm(target.name),'重复档案「'+source.name+'」与主档案姓名不同，请单独核对');check(!state.accounts.some(a=>a.person===source.id)&&!state.collabs.some(c=>c.person===source.id),'档案「'+source.name+'」已有平台账号或合作记录，请使用原合并流程逐项核对');for(const key of keys.filter(k=>!['name','itea'].includes(k)))check(!String(source[key]||'').trim()||String(source[key]||'').trim()===String(target[key]||'').trim(),'档案「'+source.name+'」还有不同的'+key+'资料，不能作为空档案直接归集');}
  const refs=refsFor(rows,sourceIds);check(refs.every(r=>['invite','application'].includes(r.kind)),'重复档案有关联的其他历史记录，请单独核对，不能按空档案合并');check(!rows.some(r=>refs.some(ref=>ref.id===r.id)&&r.kind==='application'&&r.status!=='待审核'),'重复档案已有确认、审核中或其他处理记录，请单独核对');
  let plan=journal?.plan||{sources:structuredClone(sources),target:structuredClone(target),coupon,refs,sourceIds,applicationId:application.id};
  function nextState(){const next=structuredClone(state),out=next.people.find(p=>p.id===targetId);for(const original of plan.sources)check(hash(next.people.find(p=>p.id===original.id))===hash(original),'重复档案已变化，请重新核对');check(hash({...out,itea:plan.target.itea})===hash(plan.target),'主档案资料已变化，请重新核对');out.itea=plan.target.itea||plan.coupon;return next;}
  const next=nextState();validate(next);const digest=hash([id,current.revision,clean(application),plan,rows.filter(r=>plan.refs.some(ref=>ref.id===r.id)).map(clean).sort((a,b)=>a.id.localeCompare(b.id))]);
  const values=keys.map(key=>({key,target:String(plan.target[key]||''),source:key==='itea'?plan.coupon:String(plan.target[key]||''),choice:key==='itea'&&!plan.target.itea?'source':'target',value:key==='itea'?plan.target.itea||plan.coupon:String(plan.target[key]||'')})),accounts=state.accounts.filter(a=>a.person===targetId),summary={accounts:0,collabs:0,posts:0,workflow:plan.refs.length,issues:0,alreadyConfirmed:rows.some(r=>r.project===application.project&&r.person===targetId&&r.kind==='application'&&r.status==='已确认合作')};
  if(url.pathname.endsWith('preview')){result={group:true,sources:plan.sources,target,fields:values,missing:[],summary,accounts,ready:true,resume:!!journal,revision:current.revision,digest};return;}
  check(payload.confirm===true&&payload.samePersonConfirmed===true,'请先核对主档案及全部重复档案，确认属于同一个人',400);check(String(payload.revision)===String(current.revision)&&payload.digest===digest,'资料已变化，请重新生成预览');
  let durable=journal;if(!durable){durable={id,kind:'creator-merge',mode:'coupon-only-v1',status:'prepared',sourceId:sourceIds[0],sourceIds,targetId,plan,by:actor.username,created:new Date().toISOString()};check(JSON.stringify(durable).length<18500,'关联记录过多，请单独核对');await store.put(durable,{rows});}
  try{
   if(hash(next)!==hash(state))await saveState(next,current.revision);rows=await store.rows();
   for(const ref of plan.refs){const row=rows.find(r=>r.id===ref.id);check(row,'关联记录不存在，请核对');const updated=structuredClone(row);for(const mapping of ref.mappings){const old=get(row,mapping.path);check(old===mapping.from||old===targetId,'关联记录归属已变化，请核对');if(old===mapping.from)set(updated,mapping.path,targetId);}if(hash(clean(row))!==hash(clean(updated)))await store.put(updated,{rows});}
   rows=await store.rows();check(!refsFor(rows,sourceIds).length,'出现新的关联记录，请核对后继续合并');await store.put({...durable,status:'completed',completed:new Date().toISOString()},{rows});result={merged:true,targetId,sourceIds,summary};
  }catch(e){throw Object.assign(Error('合并尚未完成，原档案和合并记录已保留；请重新核对预览后继续：'+e.message),{status:e.status||409});}
 });json(res,200,result);return true;
}
