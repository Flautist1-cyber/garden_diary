const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(1100);
// закрытие онбординга
await p.evaluate(()=>{const s=document.getElementById('obSkip'); if(s)s.click();});
await p.waitForTimeout(400);
await p.evaluate(()=>setTab('plot'));
await p.waitForTimeout(600);
// какие элементы в s-plot кликабельны?
const els=await p.evaluate(()=>{
  const s=document.getElementById('s-plot');
  return [...s.querySelectorAll('*')].filter(e=>{
    const r=e.getBoundingClientRect();
    return r.width>20&&r.height>20&&(e.onclick||e.getAttribute('onclick')||e.tagName==='SVG'||e.tagName==='svg'||/bed|gryad|rect/i.test(e.className&&e.className.baseVal!==undefined?e.className.baseVal:e.className||''));
  }).slice(0,20).map(e=>{
    const r=e.getBoundingClientRect();
    return {tag:e.tagName, id:e.id||'', cls:(e.className.baseVal!==undefined?e.className.baseVal:e.className||'').slice(0,40), txt:(e.textContent||'').trim().slice(0,25), x:Math.round(r.x+r.width/2), y:Math.round(r.y+r.height/2), w:Math.round(r.width), h:Math.round(r.height), onclick:!!e.onclick};
  });
});
console.log(JSON.stringify(els,null,1));
await b.close();
})();
