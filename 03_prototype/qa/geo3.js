const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
for(const vp of [{width:430,height:932},{width:417,height:864},{width:390,height:844},{width:375,height:812}]){
  const ctx=await b.newContext({viewport:vp});
  const p=await ctx.newPage();
  await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
  await p.waitForTimeout(900);
  const r=await p.evaluate(()=>{
    const R=e=>{const r=e.getBoundingClientRect();return Math.round(r.top)+':'+Math.round(r.bottom);};
    return {phone:R(document.querySelector('.phone')),tb:R(document.querySelector('.tabbar')),sheetTf:getComputedStyle(document.getElementById('sheet')).transform};
  });
  console.log(vp.width+'x'+vp.height, JSON.stringify(r));
  await ctx.close();
}
await b.close();
})();
