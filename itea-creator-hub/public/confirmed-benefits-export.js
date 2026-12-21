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
root.ConfirmedBenefitsExport={workbook,filename,accountURL};
})(globalThis);
