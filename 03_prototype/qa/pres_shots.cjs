/* pres_shots.cjs — пересъёмка qa/pres_shots для v0.6.0 (волна C, шаг C8/S-14).
   Демонстрационный набор: те же URL/состояния, что и в老 скриншотах 15.12,
   но на живом v0.6.0. PNG 390×844 (deviceScaleFactor 2 → Retina) + JPEG q82. */
const fs=require('fs'),path=require('path');
const {chromium}=require('playwright-core');
const OUT=path.join(__dirname,'pres_shots'); fs.mkdirSync(OUT,{recursive:true});
const URL='http://127.0.0.1:8080/index.html';
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,locale:'ru-RU'});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(e.message.split('\n')[0]));
async function shot(name,opts){
  opts=opts||{};
  if(opts.js) await p.evaluate(opts.js);
  await p.waitForTimeout(opts.wait||600);
  const ph=p.locator('.phone');
  await ph.screenshot({path:path.join(OUT,name+'.png')});
  const png=fs.readFileSync(path.join(OUT,name+'.png'));
  fs.writeFileSync(path.join(OUT,name+'.jpg'),await toJpeg(png,opts.q||82));
  console.log('📸',name);
}
async function toJpeg(buf,q){ /* PNG→JPEG без зависимостей: через браузер */
  const pg=await ctx.newPage();
  const b64=buf.toString('base64');
  const out=await pg.evaluate(async(o)=>{ const img=new Image(); img.src='data:image/png;base64,'+o.a;
    await img.decode(); const c=document.createElement('canvas'); c.width=img.width; c.height=img.height;
    c.getContext('2d').drawImage(img,0,0); return c.toDataURL('image/jpeg',o.q/100); },{a:b64,q:q});
  await pg.close();
  return Buffer.from(out.split(',')[1],'base64');
}
/* --- 1. холодный старт: онбординг шаг 0 (свой сад / демо) --- */
await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>localStorage.clear());
await p.goto(URL+'?ob=1&time=day',{waitUntil:'load'}); await p.waitForTimeout(700);
await shot('home_ob0',{wait:700});
await p.click('#obSkip'); await p.waitForTimeout(700);          /* 👀 демо */
/* --- 2. главная (демо, день) --- */
await shot('home',{js:()=>{ setTab('home'); document.getElementById('main').scrollTop=0; }});
/* --- 3. главная, вечер --- */
await shot('evening',{js:()=>{ applyHeroTime('eve'); document.getElementById('main').scrollTop=0; },wait:800});
await shot('night',{js:()=>{ applyHeroTime('night'); document.getElementById('main').scrollTop=0; },wait:800});
await shot('day',{js:()=>{ applyHeroTime('day'); document.getElementById('main').scrollTop=0; },wait:500});
/* --- 4. экран участка --- */
await shot('plot',{js:()=>{ setTab('plot'); document.getElementById('main').scrollTop=0; },wait:700});
/* --- 5. севооборот --- */
await shot('rot',{js:()=>{ setSec('rot'); document.getElementById('main').scrollTop=0; },wait:700});
/* --- 6. шторка грядки --- */
await shot('sheet',{js:()=>{ setSec('beds'); openSheet&&openSheet('bed1'); },wait:800});
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
/* --- 7. календарь --- */
await shot('cal',{js:()=>{ setTab('cal'); document.getElementById('main').scrollTop=0; },wait:700});
/* --- 8. дневник --- */
await shot('journal',{js:()=>{ setTab('journal'); document.getElementById('main').scrollTop=0; },wait:700});
/* --- 9. растения --- */
await shot('plants',{js:()=>{ setTab('plants'); document.getElementById('main').scrollTop=0; },wait:700});
/* --- 10. профиль: подвкладка «Данные» (бэкап, .ics, перенос из демо) --- */
await p.click('.tab[data-s="home"]'); await p.waitForTimeout(300);
await p.click('#avatarBtn'); await p.waitForTimeout(400);
await shot('profile',{js:()=>{ const b=document.querySelector('[data-pt="profile"]'); b&&b.click(); },wait:500});
await shot('data',{js:()=>{ const b=document.querySelector('[data-pt="data"]'); b&&b.click(); },wait:500});
await p.keyboard.press('Escape'); await p.waitForTimeout(300);
/* --- 11. свой сад: пустой старт + «Первые шаги» --- */
await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>localStorage.clear());
await p.goto(URL+'?mine=1&ob=1',{waitUntil:'load'}); await p.waitForTimeout(700);
await p.click('#obNext'); await p.waitForTimeout(900);          /* → участок + модалка */
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
await p.evaluate(()=>{ setTab('home'); document.getElementById('main').scrollTop=0; }); await p.waitForTimeout(500);
await shot('mine_home',{wait:500});
/* --- 12. демо vs свой сад: баннер на главной --- */
await p.goto(URL+'?demo=1',{waitUntil:'load'}); await p.waitForTimeout(700);
await shot('demo_banner',{js:()=>{ setTab('home'); document.getElementById('main').scrollTop=0; },wait:500});
console.log(errs.length?('PAGEERROR: '+errs.join(' | ')):'pageerror: 0');
await b.close();
})().catch(e=>{console.error(e);process.exit(1);});
