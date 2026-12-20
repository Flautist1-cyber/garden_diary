const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(1200);
const g=await p.evaluate(()=>{
  const R=e=>{const r=e.getBoundingClientRect();return {t:Math.round(r.top),b:Math.round(r.bottom),h:Math.round(r.height)};};
  const ph=document.querySelector('.phone'), tb=document.querySelector('.tabbar'), sh=document.getElementById('sheet');
  return {phone:R(ph), tabbar:R(tb), tabCss:{top:getComputedStyle(tb).top,bottom:getComputedStyle(tb).bottom}, sheetClosed:R(sh), sheetTf:getComputedStyle(sh).transform,
    main:R(document.querySelector('main')), doc:document.documentElement.scrollHeight,
    sheetOn:sh.className, tbTop:document.querySelector('.tabbar').offsetTop};
});
console.log(JSON.stringify(g,null,1));
await p.screenshot({path:'/tmp/geo_mine.png'});
// теперь демо
const p2=await ctx.newPage();
await p2.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load'});
await p2.waitForTimeout(1200);
const g2=await p2.evaluate(()=>{
  const R=e=>{const r=e.getBoundingClientRect();return {t:Math.round(r.top),b:Math.round(r.bottom),h:Math.round(r.height)};};
  return {phone:R(document.querySelector('.phone')), tabbar:R(document.querySelector('.tabbar')), tbTop:document.querySelector('.tabbar').offsetTop, main:R(document.querySelector('main'))};
});
console.log('DEMO',JSON.stringify(g2));
await p2.screenshot({path:'/tmp/geo_demo.png'});
await b.close();
})();
