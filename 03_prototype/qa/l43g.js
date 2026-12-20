/* Вердикт-3: elementsFromPoint при открытом шите, оба вьюпорта, таббар y=812/846. */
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
  await sleep(600);
  const d=await p.evaluate(()=>{
    const tb=document.querySelector('.tabbar');
    const tabY=Math.round(tb.getBoundingClientRect().top+40);
    const stack=document.elementsFromPoint(215,tabY).map(e=>{const c=(e.className&&e.className.baseVal!==undefined)?e.className.baseVal:e.className||'';return e.tagName+'.'+String(c).trim().slice(0,18);});
    return {tabY,stack:stack.join(' > ')};
  });
  console.log(vp.width+'x'+vp.height+' tabY='+d.tabY+':');
  console.log('  '+d.stack);
  await ctx.close();
}
await b.close();
})();
