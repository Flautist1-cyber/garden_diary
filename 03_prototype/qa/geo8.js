const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
p.on('console',m=>{ if(m.type()==='error') console.log('PAGEERR:',m.text().slice(0,80)); });
await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(1100);
await p.evaluate(()=>{const s=document.getElementById('obSkip'); if(s)s.click();});
await p.waitForTimeout(300);
const tabs=await p.evaluate(()=>[...document.querySelectorAll('.tab')].map(t=>({s:t.dataset.s,txt:t.textContent.trim().slice(0,10),x:Math.round(t.getBoundingClientRect().x+t.getBoundingClientRect().width/2),y:Math.round(t.getBoundingClientRect().y+t.getBoundingClientRect().height/2)})));
console.log('TABS',JSON.stringify(tabs.map(t=>({s:t.s,txt:t.txt}))));
const plotTab=tabs.find(t=>t.txt.includes('Участок'));
await p.mouse.click(plotTab.x, plotTab.y);
await p.waitForTimeout(600);
// скроллим к плану
await p.evaluate(()=>{const m=document.querySelector('main'); const svg=document.getElementById('planSvg'); m.scrollTop=svg.getBoundingClientRect().top-m.getBoundingClientRect().top-20;});
await p.waitForTimeout(400);
const bed=await p.evaluate(()=>{
  const g=[...document.querySelectorAll('.bedrect')].find(x=>x.textContent.includes('№ 3'));
  const r=g.getBoundingClientRect();
  return {x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)};
});
await p.mouse.click(bed.x, bed.y);
await p.waitForTimeout(600);
console.log('ШIT OPEN:', await p.evaluate(()=>document.getElementById('sheet').className));
// ставим перехватчик: что происходит при клике по табу?
await p.evaluate(()=>{
  window.__log=[];
  const tb=document.querySelector('.tab');
  tb.addEventListener('click',()=>window.__log.push('TAB-CLICK'));
  document.addEventListener('click',e=>{ window.__log.push('DOC-CLICK target='+e.target.tagName+'.'+(e.target.className||'').toString().slice(0,20)); },true);
});
const homeTab=tabs.find(t=>t.txt.includes('Главная'));
console.log('HOME TAB at', homeTab.x, homeTab.y);
await p.mouse.click(homeTab.x, homeTab.y);
await p.waitForTimeout(700);
const st=await p.evaluate(()=>({sheet:document.getElementById('sheet').className, active:document.querySelector('.screen.active').id, log:window.__log.slice(-6)}));
console.log('ПОСЛЕ ТАПА ПО ГЛАВНОЙ:',JSON.stringify(st));
// какой элемент под курсором в точке homeTab?
const under=await p.evaluate(([x,y])=>{
  const e=document.elementFromPoint(x,y);
  return e?e.tagName+'.'+((e.className&&e.className.baseVal!==undefined)?e.className.baseVal:e.className||'').toString().slice(0,30)+' ['+e.textContent.trim().slice(0,15)+']':'null';
},[homeTab.x,homeTab.y]);
console.log('ELEMENT FROM POINT:',under);
await b.close();
})();
