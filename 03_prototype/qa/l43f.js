/* ФИНАЛ: открыт шит. Что под пальцем на табе и почему 576≠932. */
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
    const sh=document.getElementById('sheet'), tb=document.querySelector('.tabbar'), ph=document.querySelector('.phone');
    const R=e=>{const q=e.getBoundingClientRect();return Math.round(q.top)+'-'+Math.round(q.bottom);};
    const tabY=Math.round(tb.getBoundingClientRect().top+40);
    const stack=document.elementsFromPoint(215,tabY).map(e=>e.tagName+'.'+((e.className&&e.className.baseVal!==undefined)?e.className.baseVal:e.className||'').toString().slice(0,16)).slice(0,6);
    // scroll main? и position fixed/absolute у phone
    return {winH:window.innerHeight,phone:R(ph),sheet:R(sh),tabbar:R(tb),tabY,stack:stack.join(' > '),shOv:getComputedStyle(sh).overflowY,shMax:getComputedStyle(sh).maxHeight};
  });
  console.log(vp.width+'x'+vp.height+':',JSON.stringify(d,null,0));
  await ctx.close();
}
await b.close();
})();
