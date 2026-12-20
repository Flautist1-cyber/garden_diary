const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(1100);
await p.evaluate(()=>{const s=document.getElementById('obSkip'); if(s)s.click();});
await p.waitForTimeout(300);
const tabs=await p.evaluate(()=>[...document.querySelectorAll('.tab')].map(t=>({s:t.dataset.s,txt:t.textContent.trim().slice(0,10),x:Math.round(t.getBoundingClientRect().x+t.getBoundingClientRect().width/2),y:Math.round(t.getBoundingClientRect().y+t.getBoundingClientRect().height/2)})));
const plotTab=tabs.find(t=>t.txt.includes('Участок'));
await p.mouse.click(plotTab.x, plotTab.y);
await p.waitForTimeout(600);
await p.evaluate(()=>{const m=document.querySelector('main'); const svg=document.getElementById('planSvg'); m.scrollTop=svg.getBoundingClientRect().top-m.getBoundingClientRect().top-20;});
await p.waitForTimeout(400);
const bed=await p.evaluate(()=>{
  const g=[...document.querySelectorAll('.bedrect')].find(x=>x.textContent.includes('№ 3'));
  const r=g.getBoundingClientRect();
  return {x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2)};
});
await p.mouse.click(bed.x, bed.y);
await p.waitForTimeout(600);
// замеряем: где сейчас таббар и шит, и что под точкой таба
const geo=await p.evaluate(([tx,ty])=>{
  const sh=document.getElementById('sheet'), tb=document.querySelector('.tabbar'), bd=document.getElementById('backdrop');
  const rs=sh.getBoundingClientRect(), rt=tb.getBoundingClientRect(), rb=bd.getBoundingClientRect();
  const under=document.elementFromPoint(tx,ty);
  return {
    sheet:{t:Math.round(rs.top),b:Math.round(rs.bottom),h:Math.round(rs.height)},
    tabbar:{t:Math.round(rt.top),b:Math.round(rt.bottom)},
    backdrop:{t:Math.round(rb.top),b:Math.round(rb.bottom)},
    underTab: under?under.tagName+'.'+((under.className&&under.className.baseVal!==undefined)?under.className.baseVal:under.className||'').toString().slice(0,25):'null',
    shZ:getComputedStyle(sh).zIndex, tbZ:getComputedStyle(tb).zIndex, bdZ:getComputedStyle(bd).zIndex
  };
},[plotTab.x,plotTab.y]);
console.log('ГЕОМЕТРИЯ ПРИ ОТКРЫТОМ ШИТЕ:',JSON.stringify(geo,null,1));
// клик по табу
const homeTab=tabs.find(t=>t.txt.includes('Главная'));
await p.mouse.click(homeTab.x, homeTab.y);
await p.waitForTimeout(700);
console.log('ПОСЛЕ ТАПА:',JSON.stringify(await p.evaluate(()=>({sheet:document.getElementById('sheet').className,active:document.querySelector('.screen.active').id}))));
// а теперь клик по backdrop (вне шита) — должен закрыть
const backPt=await p.evaluate(()=>{
  const sh=document.getElementById('sheet').getBoundingClientRect();
  return {x:215, y:Math.round(sh.top-40)};
});
console.log('BACKDROP POINT',JSON.stringify(backPt));
await p.mouse.click(backPt.x, backPt.y);
await p.waitForTimeout(600);
console.log('ПОСЛЕ ТАПА ПО BACKDROP:',JSON.stringify(await p.evaluate(()=>({sheet:document.getElementById('sheet').className,shKey:window.GDUNITS?GDUNITS.S.shKey:'?'}))));
await b.close();
})();
