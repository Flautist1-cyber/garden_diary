const {JSDOM,VirtualConsole}=require('jsdom');
const vc=new VirtualConsole(); vc.on('jsdomError',e=>{if(!/Not implemented|could not parse/i.test(e.message))console.log('JSDOMERR:',e.message.split('\n')[0]);});
(async()=>{
const dom=await JSDOM.fromFile('../index.html',{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,virtualConsole:vc,url:'http://127.0.0.1:8080/index.html'});
const w=dom.window; await new Promise(r=>w.addEventListener('load',r,{once:true})); await new Promise(r=>setTimeout(r,250));
const d=w.document, $=id=>d.getElementById(id); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const info=e=>e? e.tagName+'#'+(e.id||'-')+'.'+(e.className||'-') : 'null';
// 1. consent
$('csCheck').click(); $('csAccept').click(); await sleep(120);
console.log('[1] consent accepted, ls:', Object.keys(w.localStorage).join(','), '| consentWrap:', info($('consentWrap')), '| toast:', $('toast').textContent.trim());
// 2. onboarding: skip → save() → reload
$('obSkip').click(); await sleep(200);
console.log('[2] после Пропустить: obWrap:', info($('obWrap')), '| obSeen в сторе:', JSON.parse(w.localStorage.getItem('gd_store_v1')||w.localStorage.getItem('gd_data_v1')||'{}').s?.obSeen);
console.log('    ключи стора:', Object.keys(w.localStorage).join(','));
const store=w.localStorage.getItem('gd_store_v1')||w.localStorage.getItem('gd_data_v1');
const dom2=new JSDOM(dom.serialize(),{runScripts:'dangerously',url:'http://127.0.0.1:8080/index.html',pretendToBeVisual:true,virtualConsole:vc});
const w2=dom2.window,d2=w2.document,$2=id=>d2.getElementById(id);
await new Promise(r=>w2.addEventListener('load',r,{once:true})); await sleep(300);
console.log('[3] после reload: consentWrap:', info($2('consentWrap')), '| obWrap:', info($2('obWrap')), '(ожидаем без "on")');
// 4. tab → Участок
const tabs=[...d2.querySelectorAll('.tab')];
tabs[1].click(); await sleep(250);
console.log('[4] tab Участок:', tabs.map(t=>t.textContent.trim().slice(0,10)+(t.classList.contains('on')?'*':'')).join(' '), '| screens:', [...d2.querySelectorAll('.screen')].map(e=>e.id+(e.classList.contains('active')?'*':'')).join(' '), '| barTitle:', $2('barTitle').textContent.trim(), '/', $2('barSub').textContent.trim());
// 5. layEdit
$('layEdit').click(); await sleep(150);
console.log('[5] layEdit → layBar:', info($2('layBar')), '| layHint:', $2('layHint').textContent.trim().slice(0,60), '| layDone:', $2('layDone').textContent.trim());
// 6. bed sheet
const bedEl=[...d2.querySelectorAll('#planGrid [data-bed], #planSvg [data-bed], .bed')][0] || d2.querySelector('[data-bed]');
console.log('[6] bed el:', info(bedEl), 'beds всего:', d2.querySelectorAll('[data-bed]').length);
if(bedEl){ bedEl.dispatchEvent(new w2.MouseEvent('click',{bubbles:true})); await sleep(250);
console.log('[7] sheet:', info($2('sheet')), '| shTitle:', $2('shTitle').textContent.trim(), '| shSub:', $2('shSub').textContent.trim(), '| backdrop:', info($2('backdrop')));
$('shClose').click(); await sleep(250);
console.log('[8] после ✕: sheet:', info($2('sheet')), '| backdrop:', info($2('backdrop')), '(оба без on = фикс)');
}
process.exit(0);})();
