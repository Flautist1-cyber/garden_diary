const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const p=await (await b.newContext({viewport:{width:430,height:932}})).newPage();
await p.goto('http://127.0.0.1:8080/index.html',{waitUntil:'load'}); await p.waitForTimeout(400);
await p.check('#csCheck'); await p.click('#csAccept'); await p.waitForTimeout(300); await p.click('#obSkip'); await p.waitForTimeout(300);
await p.click('.tab[data-s="plot"]'); await p.waitForTimeout(400);
await p.click('#layEdit'); await p.waitForTimeout(400);
const info=await p.evaluate(()=>{
  const gs=[...document.querySelectorAll('#planLayer .plobj')];
  const store=()=>JSON.parse(localStorage.getItem('gd_state_v1')||'{}').s||{};
  return {layEdit:window.S?S.layEdit:'no S', count:gs.length,
    oids:gs.map(g=>g.dataset.oid),
    layKeys:Object.keys(store().layout||{}),
    first:gs.slice(0,3).map(g=>{const r=g.getBoundingClientRect();return {oid:g.dataset.oid,x:+r.x.toFixed(1),y:+r.y.toFixed(1),w:+r.width.toFixed(1),h:+r.height.toFixed(1),tf:g.getAttribute('transform')};})};
});
console.log(JSON.stringify(info,null,1).slice(0,900));
// один drag с логом
const log=await p.evaluate(async()=>{
  const g=document.querySelector('#planLayer .plobj'); const r=g.getBoundingClientRect();
  const ev=(t,x,y,tgt)=>tgt.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:1,clientX:x,clientY:y,isPrimary:true,pointerType:'mouse'}));
  const out=[];
  ev('pointerdown',r.x+r.width/2,r.y+r.height/2,g); out.push('down ok');
  for(let i=1;i<=5;i++){ ev('pointermove',r.x+r.width/2+i*8,r.y+r.height/2+i*2,document); }
  out.push('moves ok');
  ev('pointerup',r.x+r.width/2+40,r.y+r.height/2+10,document); out.push('up ok');
  await new Promise(r=>setTimeout(r,500));
  out.push('layout='+JSON.stringify(JSON.parse(localStorage.getItem('gd_state_v1')).s.layout));
  out.push('toast='+document.getElementById('toast').textContent.trim());
  return out;
});
console.log(log.join('\n'));
// прямой путь через S
const direct=await p.evaluate(async()=>{
  S.layEdit=true; const o=planOf().objs[0]; const before={x:o.x,y:o.y,id:o.id};
  o.x+=1.5; layApply(); save(); await new Promise(r=>setTimeout(r,400));
  const st=JSON.parse(localStorage.getItem('gd_state_v1')).s.layout;
  return {before,after:o.x,stored:st,keys:Object.keys(st)};
});
console.log('DIRECT',JSON.stringify(direct));
await b.close();})();
