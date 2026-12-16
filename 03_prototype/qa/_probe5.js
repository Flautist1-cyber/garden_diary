const {JSDOM,VirtualConsole}=require('jsdom');
const vc=new VirtualConsole();
vc.on('jsdomError',e=>{const m=e.message.split('\n')[0]; if(/Not implemented|could not parse/i.test(m))console.log('JSDOMERR:',m); else console.log('!! JSERR:',m);});
const boot=(snap)=>new JSDOM(snap,{runScripts:'dangerously',url:'http://127.0.0.1:8080/index.html',pretendToBeVisual:true,virtualConsole:vc});
(async()=>{
const dom=await JSDOM.fromFile('../index.html',{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,virtualConsole:vc,url:'http://127.0.0.1:8080/index.html'});
const w=dom.window; await new Promise(r=>w.addEventListener('load',r,{once:true})); await new Promise(r=>setTimeout(r,250));
const d=w.document,$=id=>d.getElementById(id); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const info=e=>e?e.id+'.'+(e.className||''):'null';
const store=()=>{try{return JSON.parse(w.localStorage.getItem('gd_state_v1'))}catch(e){return null}};
$('csCheck').click(); $('csAccept').click(); await sleep(400);
$('obSkip').click(); await sleep(400);
const st=store();
console.log('[A] obSkip: obWrap=',info($('obWrap')),'| obSeen=',st&&st.s&&st.s.obSeen,'| consent=',w.localStorage.getItem('gd_consent_v1')?'записан':'нет');
// --- релод с сохранённым стором
const dom2=boot(dom.serialize()); const w2=dom2.window,d2=w2.document,$2=id=>d2.getElementById(id);
await new Promise(r=>w2.addEventListener('load',r,{once:true})); await sleep(300);
console.log('[B] reload: consentWrap=',info($2('consentWrap')),'| obWrap=',info($2('obWrap')),'| s-plot=',info($2('s-plot')));
// --- табы через data-s
const tabBtn=s=>{const b=[...d2.querySelectorAll('.tab')].find(t=>t.dataset.s===s); b.dispatchEvent(new w2.MouseEvent('click',{bubbles:true})); return b;};
tabBtn('plot'); await sleep(250);
console.log('[C] tab plot: ',[...d2.querySelectorAll('.tab')].map(t=>t.dataset.s+(t.classList.contains('on')?'*':'')).join(' '),'| screens:',[...d2.querySelectorAll('.screen')].map(e=>e.id+(e.classList.contains('active')?'*':'')).join(' '),'| bar:',$2('barTitle').textContent.trim());
tabBtn('journal'); await sleep(200); console.log('   tab journal → bar:',$2('barTitle').textContent.trim(),'| s-journal:',$2('s-journal').classList.contains('active'));
tabBtn('plants'); await sleep(200); console.log('   tab plants → bar:',$2('barTitle').textContent.trim(),'| s-plants:',$2('s-plants').classList.contains('active'));
tabBtn('cal'); await sleep(200); console.log('   tab cal → bar:',$2('barTitle').textContent.trim(),'| s-cal:',$2('s-cal').classList.contains('active'));
tabBtn('plot'); await sleep(250);
// --- edit режим
$('layEdit').dispatchEvent(new w2.MouseEvent('click',{bubbles:true})); await sleep(200);
console.log('[D] layEdit: layBar=',info($2('layBar')),'| layDone=',JSON.stringify($2('layDone').textContent),'| hint=',JSON.stringify($2('layHint').textContent.trim().slice(0,40)),'| g[tabindex]:',d2.querySelectorAll('#planGrid g[tabindex],#planSvg g[tabindex]').length,'| g всего:',d2.querySelectorAll('#planGrid g,#planSvg g').length);
process.exit(0);})();
