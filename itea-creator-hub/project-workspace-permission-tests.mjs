import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const dom=new JSDOM('<div id="connection"></div><select id="project"><option value="">全部项目</option><option value="OWN">Own</option><option value="OTHER">Other</option></select><main id="main"></main>',{url:'https://creator.test',runScripts:'dangerously'}),w=dom.window,d=w.document;
let identity={username:'amy',role:'owner',owner:'Amy',canExport:true};
Object.assign(w,{$:id=>d.getElementById(id),projects:[{id:'OWN',owner:'Amy',coOwners:['Zhuyun']},{id:'OTHER',owner:'Ben'}],people:[],accounts:[],posts:[],collabs:[],render:()=>{},fetch:async()=>({ok:true,json:async()=>({...identity})})});
for(const file of ['public/project-owners.js','public/admin-ui.js'])w.eval(readFileSync(file,'utf8'));
const screen=(project,filter)=>{d.querySelector('#project').value=filter;d.querySelector('#main').innerHTML='<section id="projectWorkspace" data-project-id="'+project+'"><button data-offer-add>从达人库预选</button><button data-offer-export>导出预选</button><button data-invite-tab="项目预选">项目预选</button><input data-offer-select type="checkbox"></section>';};
try{await w.AdminUI.refreshIdentity();screen('OWN','');w.AdminUI.mount();assert(!d.querySelector('[data-offer-add]').disabled,'Primary owner must edit the displayed project even when the global filter is empty');
 screen('OWN','OTHER');w.AdminUI.mount();assert(!d.querySelector('[data-offer-add]').disabled,'An unrelated filter cannot disable the displayed owned project');
 identity={username:'zhuyun',role:'owner',owner:'Zhuyun',canExport:true};await w.AdminUI.refreshIdentity();screen('OWN','OTHER');w.AdminUI.mount();assert(!d.querySelector('[data-offer-add]').disabled,'Co-owner can edit the displayed project');assert(!d.querySelector('[data-offer-select]').disabled);
 identity={username:'ben',role:'owner',owner:'Ben',canExport:true};await w.AdminUI.refreshIdentity();screen('OWN','OTHER');w.AdminUI.mount();assert(d.querySelector('[data-offer-add]').disabled,'Owning the filtered project does not grant access to another displayed project');
 identity={username:'reader',role:'viewer',owner:'',canExport:false};await w.AdminUI.refreshIdentity();screen('OWN','OWN');w.AdminUI.mount();assert(d.querySelector('[data-offer-add]').disabled);assert(d.querySelector('[data-offer-export]').disabled);
 identity={username:'amy',role:'owner',owner:'Amy',canExport:true};await w.AdminUI.refreshIdentity();screen('MISSING','OWN');w.AdminUI.mount();assert(d.querySelector('[data-offer-add]').disabled,'Unknown displayed project remains read-only');
 console.log('PASS project workspace permissions: displayed project controls owner/co-owner preselection despite empty/unrelated global filters; foreign-owner, viewer and unknown-project editing remains denied.');
}finally{await new Promise(r=>setTimeout(r,10));dom.window.close();}
