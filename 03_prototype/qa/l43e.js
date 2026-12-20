/* Вердикт-2: где таббар относительно окна? */
const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
for(const vp of [{width:417,height:576},{width:430,height:932}]){
  const ctx=await b.newContext({viewport:vp});
  const p=await ctx.newPage();
  const sleep=ms=>p.waitForTimeout(ms);
  await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
  await sleep(900);
  const d=await p.evaluate(()=>{
    const ph=document.querySelector('.phone'), tb=document.querySelector('.tabbar'), sh=document.getElementById('sheet');
    const R=e=>{const q=e.getBoundingClientRect();return Math.round(q.top)+'-'+Math.round(q.bottom);};
    return {winH:window.innerHeight,phone:R(ph),tabbar:R(tb),sheetClosed:R(sh),scrollH:document.documentElement.scrollHeight,bodyH:document.body.scrollHeight,phoneCssH:getComputedStyle(ph).height,docOverflow:getComputedStyle(document.documentElement).overflow};
  });
  console.log(vp.width+'x'+vp.height+':',JSON.stringify(d));
  await ctx.close();
}
await b.close();
})();
