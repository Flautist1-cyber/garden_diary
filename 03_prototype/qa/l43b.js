const {chromium}=require('playwright-core');
(async()=>{
const URL=process.argv[2]||'http://127.0.0.1:8080/index.html';
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
const sleep=ms=>p.waitForTimeout(ms);
await p.goto(URL+'?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(1000);
const tap=async sel=>{const r=await p.$eval(sel,e=>{const q=e.getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2};});await p.mouse.click(r.x,r.y);};
await tap('#obSkip'); await sleep(300);
await tap('[data-s="plot"]'); await sleep(400);
await p.evaluate(()=>{const m=document.querySelector('main');const s=document.getElementById('planSvg');m.scrollTop=s.getBoundingClientRect().top-m.getBoundingClientRect().top-30;});
await sleep(250);
const bedR=await p.evaluate(()=>{const g=[...document.querySelectorAll('.plobj')].find(x=>x.textContent.includes('№ 3'));const q=g.getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2};});
await p.mouse.click(bedR.x,bedR.y); await sleep(500);
// перехват: куда идёт клик по табу?
await p.evaluate(()=>{
  window.__log=[];
  document.addEventListener('click',e=>{window.__log.push('CLICK→'+e.target.tagName+'.'+((e.target.className&&e.target.className.baseVal!==undefined)?e.target.className.baseVal:e.target.className||'').toString().slice(0,20));},true);
});
const tabR=await p.$eval('[data-s="home"]',e=>{const q=e.getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2};});
// элемент под точкой таба
const under=await p.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return e?e.tagName+'.'+((e.className&&e.className.baseVal!==undefined)?e.className.baseVal:e.className||'').toString().slice(0,24)+' «'+e.textContent.trim().slice(0,18)+'»':'null';},[tabR.x,tabR.y]);
console.log('под табом «Главная»:',under);
// шит: его верх и высота
const shG=await p.evaluate(()=>{const q=document.getElementById('sheet').getBoundingClientRect();return {top:Math.round(q.top),h:Math.round(q.height),maxH:getComputedStyle(document.getElementById('sheet')).maxHeight};});
console.log('шит:',JSON.stringify(shG),'точка таба y='+Math.round(tabR.y));
// кликаем
await p.mouse.click(tabR.x,tabR.y); await sleep(500);
console.log('лог кликов:',(await p.evaluate(()=>window.__log)).join(' | '));
console.log('состояние:',JSON.stringify(await p.evaluate(()=>({sheet:document.getElementById('sheet').className,active:document.querySelector('.screen.active').id}))));
// клик ПОПРБУЮ: прямой click на таб
await p.evaluate(()=>document.querySelector('[data-s="home"]').click()); await sleep(400);
console.log('после прямого .click():',JSON.stringify(await p.evaluate(()=>({sheet:document.getElementById('sheet').className,active:document.querySelector('.screen.active').id}))));
await b.close();
})();
