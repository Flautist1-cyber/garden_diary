/* Диагностика: почему под табом «etxt» именно в Chromium 430×932, а в панели CEF — null? */
const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
const sleep=ms=>p.waitForTimeout(ms);
await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(900);
await p.evaluate(()=>document.getElementById('obSkip').click()); await sleep(300);
await p.evaluate(()=>setTab('plot')); await sleep(400);
await p.evaluate(()=>{const m=document.querySelector('main');const s=document.getElementById('planSvg');m.scrollTop=s.getBoundingClientRect().top-m.getBoundingClientRect().top-30;});
await sleep(250);
await p.evaluate(()=>{const g=[...document.querySelectorAll('.plobj')].find(x=>x.textContent.includes('№ 3'));g.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
await sleep(500);
const d=await p.evaluate(()=>{
  const sh=document.getElementById('sheet'), tb=document.querySelector('.tabbar');
  const cs=getComputedStyle(sh), ct=getComputedStyle(tb);
  const q=sh.getBoundingClientRect(), qt=tb.getBoundingClientRect();
  // слои
  const stack=document.elementsFromPoint(215, 841).map(e=>e.tagName+'.'+((e.className&&e.className.baseVal!==undefined)?e.className.baseVal:e.className||'').toString().slice(0,18)).slice(0,8);
  return {
    sheet:{top:Math.round(q.top),h:Math.round(q.height),z:cs.zIndex,ov:cs.overflow,pos:cs.position},
    tabbar:{top:Math.round(qt.top),h:Math.round(qt.height),z:ct.zIndex,pos:ct.position},
    stackAt841:stack,
    phoneH:Math.round(document.querySelector('.phone').getBoundingClientRect().height)
  };
});
console.log(JSON.stringify(d,null,1));
await b.close();
})();
