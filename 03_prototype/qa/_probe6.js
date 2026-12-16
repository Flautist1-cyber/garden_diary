const {JSDOM,VirtualConsole}=require('jsdom');
const vc=new VirtualConsole();
vc.on('jsdomError',e=>{const m=e.message.split('\n')[0]; if(/Not implemented|could not parse/i.test(m))console.log('JSDOMERR:',m); else console.log('!! JSERR:',m);});
const boot=snap=>new JSDOM(snap,{runScripts:'dangerously',url:'http://127.0.0.1:8080/index.html',pretendToBeVisual:true,virtualConsole:vc});
(async()=>{
const dom=await JSDOM.fromFile('../index.html',{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,virtualConsole:vc,url:'http://127.0.0.1:8080/index.html'});
const w=dom.window; await new Promise(r=>w.addEventListener('load',r,{once:true})); await new Promise(r=>setTimeout(r,250));
const d=w.document,$=id=>d.getElementById(id); const sleep=ms=>new Promise(r=>setTimeout(r,ms));
$('csCheck').click(); $('csAccept').click(); await sleep(350);
$('obSkip').click(); await sleep(350);
// релод
const d2b=boot(dom.serialize()); const w2=d2b.window,d2=d2b.document,$2=id=>d2.getElementById(id);
await new Promise(r=>w2.addEventListener('load',r,{once:true})); await sleep(300);
const plot=[...d2.querySelectorAll('.tab')].find(t=>t.dataset.s==='plot');
plot.dispatchEvent(new w2.MouseEvent('click',{bubbles:true})); await sleep(250);
console.log('[C] tab plot →',$2('barTitle').textContent.trim(),'| s-plot active:',$2('s-plot').classList.contains('active'),'| sec:',(d2.querySelector('.sec2.on,.segs .on')||{}).textContent||'?');
// --- карточка грядки через bedcard (работает всегда, вне layEdit)
const card=d2.querySelector('.bedcard');
console.log('[D] bedcard:',card&&card.dataset.bedkey,'| bedcard всего:',d2.querySelectorAll('.bedcard').length);
card.dispatchEvent(new w2.MouseEvent('click',{bubbles:true})); await sleep(250);
const info=e=>e.id+'.'+(e.className||'');
console.log('    sheet:',info($2('sheet')),'| shTitle:',$2('shTitle').textContent.trim(),'| shSub:',$2('shSub').textContent.trim(),'| backdrop:',info($2('backdrop')),'| shPlan/Photo/Hist:',['shPlan','shPhoto','shHistBtn'].map(i=>$2(i).textContent.trim()).join(' / '));
console.log('    история строк:',$2('shHist').querySelectorAll('tr').length,'| note:',JSON.stringify($2('shNote').textContent.trim().slice(0,50)));
$2('shClose').dispatchEvent(new w2.MouseEvent('click',{bubbles:true})); await sleep(250);
console.log('[E] ✕ → sheet:',info($2('sheet')),'| backdrop:',info($2('backdrop')),'| S.shKey=',(JSON.parse(w2.localStorage.getItem('gd_state_v1')||'{}').s||{}).shKey);
card.dispatchEvent(new w2.MouseEvent('click',{bubbles:true})); await sleep(250);
console.log('[F] повторный тап → sheet:',info($2('sheet')),'(ожидаем .on — если фикс сработал)');
$2('shClose').dispatchEvent(new w2.MouseEvent('click',{bubbles:true})); await sleep(200);
// --- клик по объекту в SVG вне layEdit
const plobj=d2.querySelector('.plobj');
console.log('[G] plobj:',plobj&&plobj.dataset.oid,'bkey=',plobj&&plobj.dataset.bedkey,'| всего:',d2.querySelectorAll('.plobj').length);
if(plobj){ plobj.dispatchEvent(new w2.MouseEvent('click',{bubbles:true})); await sleep(250);
console.log('    → sheet:',info($2('sheet')),'| shTitle:',$2('shTitle').textContent.trim()); }
// --- layEdit → drag → коллизия
$('layEdit').dispatchEvent(new w2.MouseEvent('click',{bubbles:true})); await sleep(200);
console.log('[H] layEdit → layBar:',info($2('layBar')),'| hint:',JSON.stringify($2('layHint').textContent.trim().slice(0,30)),'| layDone:',JSON.stringify($2('layDone').textContent));
const target=d2.querySelector('.plobj');
const mk=(t,x,y)=>{const ev=new w2.MouseEvent(t,{bubbles:true});ev.clientX=x;ev.clientY=y;ev.pointerId=1;return ev;};
// вычислим координаты из transform объекта
console.log('    target transform:',target.getAttribute('transform'),'| data:',JSON.stringify([...target.attributes].map(a=>a.name+'='+a.value).join(' ')).slice(0,160));
process.exit(0);})();
