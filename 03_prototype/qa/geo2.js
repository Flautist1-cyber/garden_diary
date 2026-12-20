const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(1200);
// активируем Участок через setTab
const r=await p.evaluate(()=>{
  setTab('plot');
  const R=e=>{const r=e.getBoundingClientRect();return {t:Math.round(r.top),b:Math.round(r.bottom),h:Math.round(r.height)};};
  return {phone:R(document.querySelector('.phone')), tabbar:R(document.querySelector('.tabbar')), tbTop:document.querySelector('.tabbar').offsetTop, main:R(document.querySelector('main')), sPlot:R(document.getElementById('s-plot')), active:document.querySelector('.screen.active').id};
});
console.log('PLOT',JSON.stringify(r));
await p.screenshot({path:'/tmp/geo_plot.png'});
await b.close();
})();
