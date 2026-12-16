const {JSDOM,VirtualConsole}=require('jsdom');
const vc=new VirtualConsole(); vc.on('jsdomError',e=>{if(!/Not implemented|could not parse/i.test(e.message))console.log('JSDOMERR:',e.message.split('\n')[0]);});
(async()=>{
const dom=await JSDOM.fromFile('../index.html',{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,virtualConsole:vc,url:'http://127.0.0.1:8080/index.html'});
const w=dom.window; await new Promise(r=>w.addEventListener('load',r,{once:true})); await new Promise(r=>setTimeout(r,250));
const d=w.document, $=id=>d.getElementById(id);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
console.log('boot ok. obWrap=', $('obWrap').className, ' consent=', $('consentWrap').className, ' screens:', [...d.querySelectorAll('.screen')].map(e=>e.id+(e.classList.contains('active')?'*':'')).join(' '));
// accept
$('csCheck').click(); $('csAccept').click(); await sleep(120);
console.log('consent:', JSON.stringify(w.localStorage.getItem('gd_consent_v1')).slice(0,60));
console.log('toast  :', $('toast').textContent.trim());
// onboarding
$('obSkip').click(); await sleep(200);
console.log('obSkip →', $('obWrap').className, '| toast:', $('toast').textContent.trim(), '| obSeen:', w.localStorage.getItem('gd_onboard_v1'));
// reload → onboarding must stay closed
const st=JSON.stringify(w.localStorage);
const dom2=new JSDOM(dom.serialize(),{runScripts:'dangerously',url:'http://127.0.0.1:8080/index.html',pretendToBeVisual:true,virtualConsole:vc});
const w2=dom2.window, d2=w2.document, $2=id=>d2.getElementById(id);
await new Promise(r=>w2.addEventListener('load',r,{once:true})); await sleep(250);
console.log('после reload: consentWrap=', $2('consentWrap').className, '| obWrap=', $2('obWrap').className, '(должен быть без on)');
// tab switch
const tabs=[...d2.querySelectorAll('.tabbar button, nav button, [role=tab]')].map((e,i)=>i+':'+e.textContent.trim().slice(0,14)+'|'+e.className);
console.log('tabbar:', tabs.join('  '));
process.exit(0);})();
