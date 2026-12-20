/* L43: реальный палец (mouse.click) — шит грядки → тап по табу другой вкладки.
   Проверяем НАСТОЯЩУЮ геометрию: открыт ли шит и доходит ли клик до таббара. */
const {chromium}=require('playwright-core');
(async()=>{
const URL=process.argv[2]||'http://127.0.0.1:8080/index.html';
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932},deviceScaleFactor:2});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(e.message.split('\n')[0]));
await p.goto(URL+'?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(1000);
const sleep=ms=>p.waitForTimeout(ms);
const tap=async sel=>{const r=await p.$eval(sel,e=>{const q=e.getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2};}); await p.mouse.click(r.x,r.y);};
const st=()=>p.evaluate(()=>({sheet:document.getElementById('sheet').className,bd:document.getElementById('backdrop').className,active:document.querySelector('.screen.active').id,shTitle:document.getElementById('shTitle').textContent,shKey:GDUNITS.S.shKey}));
// 1. онбординг → Пропустить
await tap('#obSkip'); await sleep(400);
// 2. тап по табу Участок
await tap('[data-s="plot"]'); await sleep(500);
// 3. скроллим к плану
await p.evaluate(()=>{const m=document.querySelector('main');const s=document.getElementById('planSvg');m.scrollTop=s.getBoundingClientRect().top-m.getBoundingClientRect().top-30;});
await sleep(300);
// 4. реальный тап по грядке №3
const bedR=await p.evaluate(()=>{const g=[...document.querySelectorAll('.plobj')].find(x=>x.textContent.includes('№ 3'));const q=g.getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2};});
await p.mouse.click(bedR.x,bedR.y); await sleep(600);
console.log('1) после тапа по грядке:',JSON.stringify(await st()));
// 5. замер: где таббар и что под табами
const geo=await p.evaluate(()=>{
  const R=e=>{const q=e.getBoundingClientRect();return Math.round(q.top)+':'+Math.round(q.bottom);};
  const sh=document.getElementById('sheet'),tb=document.querySelector('.tabbar');
  const under=[...document.querySelectorAll('.tab')].map(t=>{const q=t.getBoundingClientRect();const e=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return t.dataset.s+':'+(e?e.tagName+'.'+((e.className&&e.className.baseVal!==undefined)?e.className.baseVal:e.className||'').toString().slice(0,14):'null');});
  return {sheet:R(sh),sheetH:Math.round(sh.getBoundingClientRect().height),tabbar:R(tb),tabCssTop:getComputedStyle(tb).top,tabCssBottom:getComputedStyle(tb).bottom,under:under.join(' ')};
});
console.log('2) геометрия при открытом шите:',JSON.stringify(geo));
// 6. реальный тап по табу Главная
await tap('[data-s="home"]'); await sleep(600);
console.log('3) после тапа по табу Главная:',JSON.stringify(await st()));
// 7. скриншоты
await p.screenshot({path:'/tmp/l43_home.png'});
// 8. обратно на Участок
await tap('[data-s="plot"]'); await sleep(500);
console.log('4) обратно на Участок:',JSON.stringify(await st()));
await p.screenshot({path:'/tmp/l43_plot.png'});
console.log('PAGEERRS:',errs.length?errs.join('; '):'none');
await b.close();
})();
