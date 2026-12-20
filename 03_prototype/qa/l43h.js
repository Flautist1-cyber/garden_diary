/* L43 ПОСЛЕ ФИКСА: шит открыт → табы кликабельны → тап по табу закрывает шит. */
const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
for(const vp of [{width:417,height:576},{width:430,height:932},{width:390,height:844}]){
  const ctx=await b.newContext({viewport:vp});
  const p=await ctx.newPage();
  const sleep=ms=>p.waitForTimeout(ms);
  const tap=async sel=>{const r=await p.$eval(sel,e=>{const q=e.getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2};});await p.mouse.click(r.x,r.y);};
  await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
  await sleep(900);
  await tap('#obSkip'); await sleep(300);
  await tap('[data-s="plot"]'); await sleep(400);
  await p.evaluate(()=>{const m=document.querySelector('main');const s=document.getElementById('planSvg');m.scrollTop=s.getBoundingClientRect().top-m.getBoundingClientRect().top-30;});
  await sleep(250);
  await p.evaluate(()=>{const g=[...document.querySelectorAll('.plobj')].find(x=>x.textContent.includes('№ 3'));g.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
  await sleep(600);
  const open=await p.evaluate(()=>({cls:document.getElementById('sheet').className,tf:getComputedStyle(document.getElementById('sheet')).transform}));
  // что под табами теперь?
  const under=await p.evaluate(()=>{
    const tb=document.querySelector('.tabbar');
    return [...document.querySelectorAll('.tab')].map(t=>{const q=t.getBoundingClientRect();const e=document.elementFromPoint(q.x+q.width/2,q.y+q.height/2);return t.dataset.s+':'+(e?e.tagName+'.'+((e.className&&e.className.baseVal!==undefined)?e.className.baseVal:e.className||'').toString().slice(0,12):'null');}).join(' ');
  });
  // реальный тап по табу Главная
  await tap('[data-s="home"]'); await sleep(600);
  const closed=await p.evaluate(()=>({sheet:document.getElementById('sheet').className,active:document.querySelector('.screen.active').id,shKey:GDUNITS.S.shKey}));
  console.log(vp.width+'x'+vp.height+': open='+open.cls+' under='+under+' → after tab: '+JSON.stringify(closed));
  await ctx.close();
}
await b.close();
})();
