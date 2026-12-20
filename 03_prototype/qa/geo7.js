const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(1100);
await p.evaluate(()=>{const s=document.getElementById('obSkip'); if(s)s.click();});
await p.waitForTimeout(300);
// тап по табу Участок
const tabs=await p.evaluate(()=>[...document.querySelectorAll('.tab')].map(t=>({txt:t.textContent.trim().slice(0,10),x:Math.round(t.getBoundingClientRect().x+t.getBoundingClientRect().width/2),y:Math.round(t.getBoundingClientRect().y+t.getBoundingClientRect().height/2)})));
const plotTab=tabs.find(t=>t.txt.includes('Участок'));
await p.mouse.click(plotTab.x, plotTab.y);
await p.waitForTimeout(600);
// скроллим main, чтобы план был виден
const scrollInfo=await p.evaluate(()=>{
  const m=document.querySelector('main'); const svg=document.getElementById('planSvg');
  const sr=svg.getBoundingClientRect(), mr=m.getBoundingClientRect();
  return {svgTop:Math.round(sr.top),svgBottom:Math.round(sr.bottom),mainTop:Math.round(mr.top),mainBottom:Math.round(mr.bottom),scrollH:m.scrollHeight,clientH:m.clientHeight};
});
console.log('SCROLL INFO',JSON.stringify(scrollInfo));
// скроллим к плану
await p.evaluate(()=>{const m=document.querySelector('main'); const svg=document.getElementById('planSvg'); m.scrollTop=svg.getBoundingClientRect().top-m.getBoundingClientRect().top-20;});
await p.waitForTimeout(400);
// теперь клик по bedrect №3
const bed=await p.evaluate(()=>{
  const gs=[...document.querySelectorAll('.bedrect')];
  const g=gs.find(x=>x.textContent.includes('№ 3'));
  const r=g.getBoundingClientRect();
  return {x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2), txt:g.textContent.trim().slice(0,18), w:Math.round(r.width),h:Math.round(r.height)};
});
console.log('BED3',JSON.stringify(bed));
await p.mouse.click(bed.x, bed.y);
await p.waitForTimeout(700);
const st=await p.evaluate(()=>({sheet:document.getElementById('sheet').className, tf:getComputedStyle(document.getElementById('sheet')).transform.slice(0,30), title:document.getElementById('shTitle').textContent, bd:document.getElementById('backdrop').className}));
console.log('ПОСЛЕ ТАПА ПО ГРЯДКЕ:',JSON.stringify(st));
await p.screenshot({path:'/tmp/geo7_sheet.png'});
// клик по табу Главная
const homeTab=tabs.find(t=>t.txt.includes('Главная'));
await p.mouse.click(homeTab.x, homeTab.y);
await p.waitForTimeout(700);
const st2=await p.evaluate(()=>({sheet:document.getElementById('sheet').className, tf:getComputedStyle(document.getElementById('sheet')).transform.slice(0,30), active:document.querySelector('.screen.active').id, bd:document.getElementById('backdrop').className}));
console.log('ПОСЛЕ ТАПА ПО ГЛАВНОЙ:',JSON.stringify(st2));
await p.screenshot({path:'/tmp/geo7_home.png'});
await b.close();
})();
