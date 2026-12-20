const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(1100);
await p.evaluate(()=>{const s=document.getElementById('obSkip'); if(s)s.click();});
await p.waitForTimeout(400);
// клик по tab Участок
const tabs=await p.evaluate(()=>[...document.querySelectorAll('.tab')].map((t,i)=>({i,txt:t.textContent.trim().slice(0,12),rect:t.getBoundingClientRect()})).map(o=>({i:o.i,txt:o.txt,x:Math.round(o.rect.x+o.rect.width/2),y:Math.round(o.rect.y+o.rect.height/2)})));
console.log('TABS',JSON.stringify(tabs));
const plotTab=tabs.find(t=>t.txt.includes('Участок'));
await p.mouse.click(plotTab.x, plotTab.y);
await p.waitForTimeout(700);
// клик по bedrect №3 в SVG
const bed=await p.evaluate(()=>{
  const gs=[...document.querySelectorAll('.bedrect')];
  const g=gs.find(x=>x.textContent.includes('№ 3'));
  const r=g.getBoundingClientRect();
  return {x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2), txt:g.textContent.trim().slice(0,20)};
});
console.log('BED3',JSON.stringify(bed));
await p.mouse.click(bed.x, bed.y);
await p.waitForTimeout(600);
const st1=await p.evaluate(()=>({sheet:document.getElementById('sheet').className, tf:getComputedStyle(document.getElementById('sheet')).transform, title:document.getElementById('shTitle').textContent, bd:document.getElementById('backdrop').className}));
console.log('ПОСЛЕ ТАПА ПО ГРЯДКЕ:',JSON.stringify(st1));
// клик по табу Главная (через mouse — реальный палец)
const homeTab=tabs.find(t=>t.txt.includes('Главная'));
await p.mouse.click(homeTab.x, homeTab.y);
await p.waitForTimeout(600);
const st2=await p.evaluate(()=>({sheet:document.getElementById('sheet').className, tf:getComputedStyle(document.getElementById('sheet')).transform, active:document.querySelector('.screen.active').id, bd:document.getElementById('backdrop').className}));
console.log('ПОСЛЕ ТАПА ПО ГЛАВНОЙ:',JSON.stringify(st2));
await p.screenshot({path:'/tmp/geo6_home.png'});
// и обратно на Участок — шит должен остаться закрытым
await p.mouse.click(plotTab.x, plotTab.y);
await p.waitForTimeout(600);
const st3=await p.evaluate(()=>({sheet:document.getElementById('sheet').className, tf:getComputedStyle(document.getElementById('sheet')).transform, active:document.querySelector('.screen.active').id}));
console.log('ПОСЛЕ ТАПА ПО УЧАСТКУ:',JSON.stringify(st3));
await p.screenshot({path:'/tmp/geo6_plot.png'});
await b.close();
})();
