import {withBrief,projectBrief} from './project-brief.mjs';
// Resolve only this recipient's original scheme or personal override. Never choose another scheme.
export function latestBriefOptions({agreement={},rows,project,person,source}){
 const invite=rows.find(r=>r.kind==='invite'&&r.id===agreement.invite&&r.project===project&&r.person===person),selection=rows.find(r=>r.kind==='project-selection'&&r.project===project&&r.person===person);
 let origin=agreement.briefSource||invite?.briefSource||(source?.kind!=='agreement'?source:undefined);
 if(!origin){if(selection?.personalized)origin={kind:'personal',person};else if(selection?.schemeId)origin={kind:'scheme',id:selection.schemeId};else{const names=[invite?.offerGroup,agreement.offerGroup].filter(Boolean),matches=rows.filter(r=>r.kind==='offer-scheme'&&r.project===project&&names.includes(r.name));if(matches.length===1)origin={kind:'scheme',id:matches[0].id};}}
 origin=origin||source;
 let offer=agreement.reward||{};
 if(origin?.kind==='scheme'){const scheme=rows.find(r=>r.kind==='offer-scheme'&&r.project===project&&r.id===origin.id);if(scheme)offer=scheme.offer;}
 else if(origin?.kind==='personal'&&selection)offer=selection.offer;
 const ownRequirements=agreement.kind==='cooperation-agreement'||agreement.offerVersion>0&&['requirementsZh','requirementsEn'].some(key=>Object.hasOwn(agreement.reward||{},key)&&agreement.reward[key]!==invite?.reward?.[key]);
 const requirementOffer=ownRequirements?(agreement.reward||{}):offer;
 const requirements=Object.fromEntries(['requirementsZh','requirementsEn'].map(key=>[key,String(requirementOffer[key]??agreement.reward?.[key]??'').trim()]));
 if(agreement.kind==='cooperation-agreement'||agreement.offerVersion>0&&Object.hasOwn(agreement.reward||{},'briefPdfId')&&agreement.reward.briefPdfId!==invite?.reward?.briefPdfId){origin={kind:'agreement'};offer=agreement.reward||{};}
 const original=agreement.pdfFiles?.find(f=>f.kind==='brief')?.id;
 const pdfMode=projectBrief(rows,project)?.delivery==='pdf'||Array.isArray(agreement.pdfFiles)||Object.hasOwn(offer,'briefPdfId');
 return {briefSource:origin||{kind:'agreement'},requirements,schemePdfId:pdfMode?(offer.briefPdfId??original??''):undefined,schemeHtml:offer.briefHtml||'',publicHtml:undefined};
}
const requirementFallbacks={requirementsZh:'具体要求请回复本邮件与我们确认。',requirementsEn:'Please reply to confirm the content and publishing requirements.'};
function refreshRequirements(body,notice,agreement,rows,requirements){
 const invite=rows.find(r=>r.kind==='invite'&&r.id===agreement?.invite&&r.project===notice.project);
 const zh=requirements.requirementsZh||requirementFallbacks.requirementsZh,en=requirements.requirementsEn||requirementFallbacks.requirementsEn;
 const combined=/(^[ \t]*(?:\d+[ \t|｜.、]*)?拍摄与发布要求[ \t]*[/／][ \t]*Content and publishing requirements[ \t]*\r?\n)[\s\S]*?(?=\r?\n[ \t]*\r?\n(?:请通过以下|请按上述|发布后|优惠券使用说明|Please use your personal|Please publish|After publication|Voucher usage|活动及产品资料请查看|本次拍摄要求请查看|Best regards,))/im;
 if(combined.test(body))return body.replace(combined,(_all,heading)=>heading+zh+'\n'+en);
 const legacyZh=/(^[ \t]*拍摄与发布要求[ \t]*\r?\n)[\s\S]*?(?=\r?\n[ \t]*\r?\n(?:请通过以下|请按上述|发布后|优惠券使用说明|Hi |活动及产品资料请查看|本次拍摄要求请查看|Best regards,))/m;
 const legacyEn=/(^[ \t]*Content and publishing requirements[ \t]*\r?\n)[\s\S]*?(?=\r?\n[ \t]*\r?\n(?:Please use your personal|Please publish|After publication|Voucher usage|Best regards,))/im;
 if(legacyZh.test(body)&&legacyEn.test(body))return body.replace(legacyZh,(_all,heading)=>heading+zh).replace(legacyEn,(_all,heading)=>heading+en);
 for(const key of ['requirementsZh','requirementsEn']){
  const english=key==='requirementsEn',heading=english?/^Content and publishing requirements\s*$/im:/^拍摄与发布要求(?:\s*[/／]\s*Content and publishing requirements)?\s*$/im;
  const common=body.search(/^拍摄与发布要求(?:\s*[/／]\s*Content and publishing requirements)?\s*$/im),own=body.search(heading),start=own>=0?own:common>=0?common:0;
  const candidates=[notice.requirementsSnapshot?.[key],agreement?.reward?.[key],invite?.reward?.[key],requirementFallbacks[key]].filter(v=>typeof v==='string'&&v.trim()).map(v=>v.trim());
  const value=requirements[key]||requirementFallbacks[key];
  for(const old of [...new Set(candidates)]){const at=body.indexOf(old,start);if(at>=0){body=body.slice(0,at)+value+body.slice(at+old.length);break;}}
 }
 return body;
}

const notes=[
 '活动及产品资料请查看附件 Event Information，拍摄要求请查看你的 Brief。\nPlease see the attached Event Information for campaign and product details, and your Brief for content requirements.',
 '活动及产品资料请查看附件 Event Information。\nPlease see the attached Event Information for campaign and product details.',
 '本次拍摄要求请查看你的 Brief 附件。\nPlease see your attached Brief for content requirements.'
];
export function refreshConfirmationBrief({notice,agreement,rows,state,images}){
 const project=state.projects.find(p=>p.id===notice.project),who=state.people.find(p=>p.id===notice.person);
 const options=latestBriefOptions({agreement:{...agreement,pdfFiles:agreement?.pdfFiles??notice.mailDesign?.files},rows,project:notice.project,person:notice.person,source:notice.briefSource});
 let body=refreshRequirements(notice.body,notice,agreement,rows,options.requirements);for(const note of notes)body=body.replace(note+'\n\n','').replace('\n\n'+note,'').replace(note,'');
 const {brief,files,...base}=notice.mailDesign||globalThis.MailDesign.snapshot('confirmed','',0);
 if(brief?.text)body=body.replace('\n\n'+brief.text+'\n\n','\n\n');
 const design={...base,kind:'confirmed',images:(base.images||[]).filter(im=>!im.inlineBrief)};
 const composed=withBrief({body,design,rows,project:notice.project,...options,images,projectName:project?.name||notice.project,personName:who?.name||notice.person});
 return {...notice,to:who?.email??notice.to,body:composed.body,mailDesign:composed.design,briefSource:options.briefSource,requirementsSnapshot:options.requirements};
}
