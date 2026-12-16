import {withBrief,projectBrief} from './project-brief.mjs';
// Resolve only this recipient's original scheme or personal override. Never choose another scheme.
export function latestBriefOptions({agreement={},rows,project,person,source}){
 const invite=rows.find(r=>r.kind==='invite'&&r.id===agreement.invite&&r.project===project&&r.person===person),selection=rows.find(r=>r.kind==='project-selection'&&r.project===project&&r.person===person);
 let origin=agreement.briefSource||invite?.briefSource||source;
 if(agreement.kind==='cooperation-agreement'||agreement.offerVersion>0&&Object.hasOwn(agreement.reward||{},'briefPdfId')&&agreement.reward.briefPdfId!==invite?.reward?.briefPdfId)origin={kind:'agreement'};
 if(!origin){if(selection?.personalized)origin={kind:'personal',person};else if(selection?.schemeId)origin={kind:'scheme',id:selection.schemeId};else{const names=[invite?.offerGroup,agreement.offerGroup].filter(Boolean),matches=rows.filter(r=>r.kind==='offer-scheme'&&r.project===project&&names.includes(r.name));if(matches.length===1)origin={kind:'scheme',id:matches[0].id};}}
 let offer=agreement.reward||{};
 if(origin?.kind==='scheme'){const scheme=rows.find(r=>r.kind==='offer-scheme'&&r.project===project&&r.id===origin.id);if(scheme)offer=scheme.offer;}
 else if(origin?.kind==='personal'&&selection)offer=selection.offer;
 const original=agreement.pdfFiles?.find(f=>f.kind==='brief')?.id;
 const pdfMode=projectBrief(rows,project)?.delivery==='pdf'||Array.isArray(agreement.pdfFiles)||Object.hasOwn(offer,'briefPdfId');
 return {briefSource:origin||{kind:'agreement'},schemePdfId:pdfMode?(offer.briefPdfId??original??''):undefined,schemeHtml:offer.briefHtml||'',publicHtml:undefined};
}
const notes=[
 '活动及产品资料请查看附件 Event Information，拍摄要求请查看你的 Brief。\nPlease see the attached Event Information for campaign and product details, and your Brief for content requirements.',
 '活动及产品资料请查看附件 Event Information。\nPlease see the attached Event Information for campaign and product details.',
 '本次拍摄要求请查看你的 Brief 附件。\nPlease see your attached Brief for content requirements.'
];
export function refreshConfirmationBrief({notice,agreement,rows,state,images}){
 const project=state.projects.find(p=>p.id===notice.project),who=state.people.find(p=>p.id===notice.person);
 const options=latestBriefOptions({agreement:{...agreement,pdfFiles:agreement?.pdfFiles??notice.mailDesign?.files},rows,project:notice.project,person:notice.person,source:notice.briefSource});
 let body=notice.body;for(const note of notes)body=body.replace(note+'\n\n','').replace('\n\n'+note,'').replace(note,'');
 const {brief,files,...base}=notice.mailDesign||globalThis.MailDesign.snapshot('confirmed','',0);
 if(brief?.text)body=body.replace('\n\n'+brief.text+'\n\n','\n\n');
 const design={...base,kind:'confirmed',images:(base.images||[]).filter(im=>!im.inlineBrief)};
 const composed=withBrief({body,design,rows,project:notice.project,...options,images,projectName:project?.name||notice.project,personName:who?.name||notice.person});
 return {...notice,to:who?.email??notice.to,body:composed.body,mailDesign:composed.design,briefSource:options.briefSource};
}
