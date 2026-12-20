/* Вердикт: панель CEF (winH=576) vs Chrome (932). Что реально под пальцем? */
const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
for(const vp of [{width:417,height:576},{width:430,height:932}]){
  const ctx=await b.newContext({viewport:vp});
  const p=await ctx.newPage();
  const sleep=ms=>p.waitForTimeout(ms);
  await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
  await sleep(900);
  await p.evaluate(()=>document.getElementById('obSkip').click()); await sleep(300);
  await p.evaluate(()=>setTab('plot')); await sleep(400);
  await p.evaluate(()=>{const m=document.querySelector('main');const s=document.getElementById('planSvg');m.scrollTop=s.getBoundingClientRect().top-m.getBoundingClientRect().top-30;});
  await sleep(250);
  await p.evaluate(()=>{const g=[...document.querySelectorAll('.plobj')].find(x=>x.textContent.includes('№ 3'));g.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
  await sleep(500);
  const d=await p.evaluate(()=>{
    const sh=document.getElementById('sheet'), tb=document.querySelector('.tabbar');
    const q=sh.getBoundingClientRect(), qt=tb.getBoundingClientRect();
    const tabsR=[...document.querySelectorAll('.tab')].map(t=>{const r=t.getBoundingClientRect();return Math.round(r.y)+'-'+Math.round(r.y+r.height);});
    const tabY=qt.y+qt.height/2;
    const under=document.elementFromPoint(215,tabY);
    return {winH:window.innerHeight,sheetTop:Math.round(q.top),sheetBot:Math.round(q.bottom),tabTop:Math.round(qt.top),tabBot:Math.round(qt.bottom),tabsY:tabsR.join(','),underTab:under?under.tagName+'.'+((under.className&&under.className.baseVal!==undefined)?under.className.baseVal:under.className||'').toString().slice(0,18):'null'};
  });
  console.log(vp.width+'x'+vp.height+':',JSON.stringify(d));
  await ctx.close();
}
await b.close();
})();
