/* live_test.js — живой прогон в headless Chromium через тот же http://127.0.0.1:8080.
   jsdom-сьют доказывает логику; этот прогон доказывает ПИКСЕЛИ и нативные события.
   Запуск: node live_test.js [--shots] [--url http://127.0.0.1:8080/index.html]
   Нужен установленный Google Chrome (playwright-core его и находит). */
const {chromium}=require('playwright-core');
const path=require('path'), fs=require('fs');
const OUT=path.join(__dirname,'phase2','live'); fs.mkdirSync(OUT,{recursive:true});
const URL=process.argv.includes('--url')?process.argv[process.argv.indexOf('--url')+1]:'http://127.0.0.1:8080/index.html';
const SHOTS=process.argv.includes('--shots');
const P=fs.readFileSync(path.join(__dirname,'node_modules','playwright-core','package.json'),'utf8'); // только проверка
const R=[]; const ok=(n,g)=>R.push([1,n,g]); const bad=(n,g)=>R.push([0,n,g]);
const t=async(n,fn)=>{ try{ const r=await fn(); (r===1||r===true)?ok(n,''):bad(n,String(r)); }catch(e){ bad(n,'THROW: '+e.message.split('\n')[0]); } };
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932},deviceScaleFactor:2,locale:'ru-RU'});
const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(e.message.split('\n')[0]));
const shot=async n=>{ if(SHOTS) await p.locator('.phone').screenshot({path:path.join(OUT,n+'.png')}); };
const cls=s=>p.$eval(s,e=>e.className).catch(()=>'null');
const txt=s=>p.$eval(s,e=>e.textContent.trim()).catch(()=>'');

/* ---- 1. холодный старт по http: ⏸ law гейт выключен → сразу онбординг ---- */
await p.goto(URL,{waitUntil:'load'}); await p.waitForTimeout(500);
await t('L1 Холодный старт: consent-гейт выключен, obWrap виден',async()=>{
  const c=await cls('#consentWrap'), o=await cls('#obWrap');
  return (!c.includes('on')&&o.includes('on'))?1:'consent='+c+' ob='+o;});
await t('L1b consent-экран всё ещё открывается через ?consent=1',async()=>{
  await p.goto(URL+'?consent=1',{waitUntil:'load'}); await p.waitForTimeout(400);
  const c=await cls('#consentWrap');
  await p.goto(URL,{waitUntil:'load'}); await p.waitForTimeout(300);
  return c.includes('on')?1:'consent='+c;});
await t('L3 Кнопка «Пропустить» закрывает онбординг, obSeen=true',async()=>{
  await p.click('#obSkip'); await p.waitForTimeout(400);
  const o=await cls('#obWrap'); const st=await p.evaluate(()=>JSON.parse(localStorage.getItem('gd_state_v1')||'{}').s||{});
  return (!o.includes('on')&&st.obSeen===true)?1:'ob='+o+' obSeen='+st.obSeen;});
await shot('01_home');

/* ---- 2. reload: ничего не всплывает, данные на месте ---- */
const before=await p.evaluate(()=>({tasks:document.querySelectorAll('#todayTasks .task').length,beds:document.querySelectorAll('.bedcard').length}));
await p.reload({waitUntil:'load'}); await p.waitForTimeout(600);
await t('L4 Reload: consent и онбординг НЕ вернулись',async()=>{
  const c=await cls('#consentWrap'), o=await cls('#obWrap');
  return (!c.includes('on')&&!o.includes('on'))?1:'consent='+c+' ob='+o;});
await t('L5 Reload: данные пережили перезапуск',async()=>{
  const a=await p.evaluate(()=>({tasks:document.querySelectorAll('#todayTasks .task').length,beds:document.querySelectorAll('.bedcard').length}));
  return (a.tasks===before.tasks&&a.beds===before.beds)?1:'было '+JSON.stringify(before)+' стало '+JSON.stringify(a);});
await t('L6 localStorage: gd_state_v1 (consent-gate ⏸ выключен)',async()=>{
  const k=await p.evaluate(()=>Object.keys(localStorage).sort().join(','));
  return k.includes('gd_state_v1')?1:k;});

/* ---- 3. вкладка «Участок»: план, режим расстановки ---- */
await p.click('.tab[data-s="plot"]'); await p.waitForTimeout(500);
await t('L7 Tab «Участок»: экран активен, bar=Мой участок',async()=>{
  const a=await p.$eval('#s-plot',e=>e.classList.contains('active')), tt=await txt('#barTitle');
  return (a&&tt==='Мой участок')?1:'active='+a+' bar='+tt;});
await t('L8 План: 10 объектов, 7 с карточкой',async()=>{
  const r=await p.evaluate(()=>({o:document.querySelectorAll('#planLayer .plobj').length,c:document.querySelectorAll('#planLayer .bedrect').length}));
  return (r.o===10&&r.c===7)?1:JSON.stringify(r);});
await shot('02_plot');
await p.click('#layEdit'); await p.waitForTimeout(400);
await t('L9 «✥ Расставить»: полоса видна, 10 объектов focusable',async()=>{
  const l=await cls('#layBar'), f=await p.evaluate(()=>document.querySelectorAll('#planLayer .plobj[tabindex]').length);
  return (l.includes('on')||l.includes('show')||f===10)?1:'layBar='+l+' tabindex='+f;});
await shot('03_plot_edit');

/* ---- 4. drag: объект двигается, при наложении — тост коллизии ---- */
/* bed1 (1,1) → вправо на ~1 м: x 1→2, в пустоту (tree на 9, bed2 ниже по y).
   Ключ s.layout — bkey объекта ('1'), а не oid ('o-bed1'). */
const moved=await p.evaluate(async()=>{
  const g=document.querySelector('#planLayer .plobj'); const oid=g.dataset.oid;
  const gd=window.GDPLAN;
  const ob=gd.planOf().objs.find(x=>x.id===oid); const lkey=ob.bkey||ob.id;
  const before=JSON.parse(localStorage.getItem('gd_state_v1')).s.layout[lkey]||null;
  const r=g.getBoundingClientRect();
  const ev=(t,x,y,tgt)=>tgt.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:1,clientX:x,clientY:y,isPrimary:true}));
  ev('pointerdown',r.x+r.width/2,r.y+r.height/2,g);
  ev('pointermove',r.x+r.width/2+20,r.y+r.height/2,document);   /* ~1 м вправо */
  ev('pointerup',r.x+r.width/2+20,r.y+r.height/2,document);
  await new Promise(r=>setTimeout(r,350));                        /* save дебаунс 250 мс */
  return {oid,lkey,before,after:JSON.parse(localStorage.getItem('gd_state_v1')).s.layout[lkey]||null};
});
await t('L10 Drag двигает объект и пишет смещение в layout (ключ=bkey)',async()=>{
  const st=moved.after;
  const x=await p.evaluate(o=>window.GDPLAN.planOf().objs.find(z=>z.id===o).x,moved.oid);
  /* 20 px экрана ≈ 1,5 м при scale<1: ждём сдвиг ≥1 м (dx≥17) и x∈{2, 2.5} */
  return (st&&st.dx>=17&&x>=2&&x<=2.5)?1:'было '+JSON.stringify(moved.before)+' стало '+JSON.stringify(st)+' x='+x;});
/* 🔥 клиентский сценарий: потянул → перезашёл → объект там же */
await p.reload({waitUntil:'load'}); await p.waitForTimeout(600);
await t('L10b Reload: объект остался на месте (S.layout пережил перезапуск)',async()=>{
  const x=await p.evaluate(()=>window.GDPLAN.planOf().objs.find(z=>z.bkey==='1').x);
  const lay=await p.evaluate(()=>{try{return JSON.parse(localStorage.getItem('gd_state_v1')).s.layout['1']||null;}catch(e){return null;}});
  return (x>=2&&x<=2.5&&lay&&lay.dx>=17)?1:'x='+x+' layout='+JSON.stringify(lay);});
await p.click('.tab[data-s="plot"]'); await p.waitForTimeout(400);
await p.click('#layEdit'); await p.waitForTimeout(400);
await t('L10c Палитра: ➕ Объект добавляет кадрон (11 чипов, рамка, 🗑 удаляет)',async()=>{
  await p.click('#layAdd'); await p.waitForTimeout(250);
  const pal=await p.evaluate(()=>document.getElementById('layPal').children.length);
  await p.evaluate(()=>[...document.getElementById('layPal').children].find(c=>c.dataset.kind==='pot').click());
  await p.waitForTimeout(300);
  const after=await p.evaluate(()=>window.GDPLAN.planOf().objs.length);
  const framed=await p.evaluate(()=>!!document.querySelector('#planLayer .plobj.sel'));
  const delRow=await p.evaluate(()=>document.getElementById('layDelRow').style.display);
  await p.click('#layDel'); await p.waitForTimeout(300);
  const del=await p.evaluate(()=>window.GDPLAN.planOf().objs.length);
  return (pal===11&&after===11&&framed&&delRow!=="none"&&del===10)?1:'палитра='+pal+' после='+after+' рамка='+framed+' delRow='+delRow+' удалился='+del;});
await t('L10d ↻ Поворот: bed1 rot=90, габариты objBox, SVG rotate',async()=>{
  const r=await p.evaluate(()=>{
    const o=window.GDPLAN.objById('o-bed1');
    o.rot=90; window.GDPLAN.layRotate(); window.GDPLAN.renderPlan();
    const b=window.GDPLAN.objBox(o);
    const g=document.querySelector('#planLayer [data-oid="o-bed1"]');
    const hasRot=g&&/rotate\(90/.test(g.innerHTML);
    return [o.rot,b.w,b.h,hasRot].join('|');
  });
  const [rot,w,h,hasRot]=r.split('|');
  return (rot==='90'&&+w===2.5&&+h===6&&hasRot==='true')?1:'r='+r;});
await t('L10e 📐 Размер: + ширина у bed1 → ширина +0.5, цифра в laySizeTxt',async()=>{
  /* laySel рисует рамку, но planSel не ставит (тот же фикс, что в layAdd):
     ставим выбор через laySel+eval, потом клик «+ ширина» → 6.5×2.5 */
  await p.evaluate(()=>{window.eval("planSel='o-bed1'"); window.GDPLAN.laySel('o-bed1');});
  await p.waitForTimeout(200);
  const sz0=await p.evaluate(()=>document.getElementById('laySizeRow').style.display);
  await p.click('#layWplus'); await p.waitForTimeout(300);
  const r=await p.evaluate(()=>{const o=GDPLAN.objById('o-bed1');return [o.w,o.h,document.getElementById('laySizeTxt').textContent].join('|');});
  return (sz0!=='none'&&r==='6.5|2.5|6,5 м × 2,5 м')?1:'row='+sz0+' r='+r;});
await t('L11 Коллизия: перенос поверх соседа → тост «нельзя»',async()=>{
  /* bed1 (2,1) тянем к центру bed2 (4,5.25): bed1 накроет bed2 → отказ */
  const res=await p.evaluate(async()=>{
    const gs=[...document.querySelectorAll('#planLayer .plobj')];
    const a=gs[0], b=gs[1]; const ra=a.getBoundingClientRect(), rb=b.getBoundingClientRect();
    const ev=(t,x,y,tgt)=>tgt.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:2,clientX:x,clientY:y,isPrimary:true}));
    ev('pointerdown',ra.x+ra.width/2,ra.y+ra.height/2,a);
    for(let i=1;i<=6;i++) ev('pointermove',ra.x+ra.width/2+(rb.x+rb.width/2-ra.x-ra.width/2)*i/6, ra.y+ra.height/2+(rb.y+rb.height/2-ra.y-ra.height/2)*i/6, document);
    ev('pointerup',rb.x+rb.width/2,rb.y+rb.height/2,document);
    await new Promise(r=>setTimeout(r,350));
    return document.getElementById('toast').textContent.trim();});
  return /нельзя|мешает|Сюда/i.test(res)?1:'toast='+res;});
await shot('04_plot_after_drag');

/* ---- 4b. drawOk: баг-фикс boxInsideShape видит новый полигон ---- */
await p.evaluate(()=>{const g=document.getElementById('layDone'); if(g) g.click();}); await p.waitForTimeout(300);
const drawRes=await p.evaluate(async()=>{
  /* открыть модалку параметров участка */
  document.getElementById('pcEdit').click();
  await new Promise(r=>setTimeout(r,200));
  /* выбрать «Своя форма» */
  const custom=document.querySelector('#pmShapes .shp[data-shape="custom"]');
  if(custom) custom.click();
  await new Promise(r=>setTimeout(r,300));
  /* mock getBoundingClientRect для SVG */
  const svg=document.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:425,height:408,right:425,bottom:408});
  /* 3 клика: маленький треугольник в углу */
  svg.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:0,clientY:0}));
  svg.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:100,clientY:0}));
  svg.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:100,clientY:100}));
  await new Promise(r=>setTimeout(r,100));
  /* drawOk */
  const ok=document.getElementById('drawOk');
  if(ok) ok.click();
  await new Promise(r=>setTimeout(r,300));
  return document.getElementById('toast').textContent.trim();
});
await t('L11b drawOk: объект(ы) вне полигона → предупреждение (баг-фикс pl.shape)',async()=>{
  return /вне формы|объект/i.test(drawRes)?1:'toast='+drawRes.slice(0,80);});
await shot('04b_draw_ok');
/* сброс формы на rect */
await p.evaluate(()=>{
  const gs=window.GDPLAN; if(!gs) return;
  /* через модалку: pcEdit → rect */
  document.getElementById('pcEdit').click();
  setTimeout(()=>{ const rect=document.querySelector('#pmShapes .shp[data-shape="rect"]'); if(rect) rect.click(); },200);
});
await p.waitForTimeout(500);
/* закрыть plotModal если остался открытым */
await p.evaluate(()=>{
  const m=document.getElementById('plotModal');
  if(m&&m.classList.contains('on')){ m.classList.remove('on'); }
});
await p.waitForTimeout(200);

/* ---- 5. карточка грядки: открыть → ✕ → повторный тап ---- */
await p.evaluate(()=>{const g=document.getElementById('layDone'); if(g) g.click();}); await p.waitForTimeout(300);
await p.click('.bedcard'); await p.waitForTimeout(400);
await t('L12 Карточка грядки: sheet + backdrop открыты, заголовок не пустой',async()=>{
  const s=await cls('#sheet'), bd=await cls('#backdrop'), tt=await txt('#shTitle');
  return (s.includes('on')&&bd.includes('on')&&tt.length>2)?1:'sheet='+s+' bd='+bd+' title='+tt;});
await shot('05_sheet');
await p.click('#shClose'); await p.waitForTimeout(400);
await t('L13 ✕ закрывает sheet и backdrop (фикс closeSheet)',async()=>{
  const s=await cls('#sheet'), bd=await cls('#backdrop');
  return (!s.includes('on')&&!bd.includes('on'))?1:'sheet='+s+' bd='+bd;});
await p.click('.bedcard'); await p.waitForTimeout(400);
await t('L14 Повторный тап по той же грядке снова открывает карточку',async()=>{
  const s=await cls('#sheet'), tt=await txt('#shTitle');
  return (s.includes('on')&&tt.length>2)?1:'sheet='+s+' title='+tt;});
await p.click('#shClose'); await p.waitForTimeout(300);

/* ---- 5b. волна 1: CTA-онбординг, инлайн-редактор, аватар ---- */
await t('L17 CTA: последний шаг онбординга → «🌱 Настроить участок» + класс cta',async()=>{
  await p.evaluate(()=>obOpen()); await p.waitForTimeout(300);
  for(let i=0;i<4;i++){ await p.click('#obNext'); await p.waitForTimeout(150); }
  const label=await txt('#obNext');
  const hasCta=await p.$eval('#obNext',e=>e.classList.contains('cta'));
  return (label==='🌱 Настроить участок'&&hasCta)?1:'label='+label+' cta='+hasCta;});
await t('L17b CTA-клик → obWrap закрыт, plotModal открыт',async()=>{
  await p.click('#obNext'); await p.waitForTimeout(600);
  const o=await cls('#obWrap'), m=await cls('#plotModal');
  return (!o.includes('on')&&m.includes('on'))?1:'ob='+o+' modal='+m;});
await shot('17_cta');
await p.click('#pmClose'); await p.waitForTimeout(400);
await t('L18 Инлайн: клик по #pcName → contenteditable=true',async()=>{
  /* убедимся что вкладка plot активна */
  await p.evaluate(()=>setTab('plot'));
  await p.waitForTimeout(300);
  await p.click('#pcName'); await p.waitForTimeout(300);
  const ce=await p.$eval('#pcName',e=>e.getAttribute('contenteditable'));
  return ce==='true'?1:'ce='+ce;});
await t('L18b Инлайн: правка + Enter → имя сохранено, ce=false',async()=>{
  await p.evaluate(()=>{ document.getElementById('pcName').textContent='Живой сад'; });
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  const ce=await p.$eval('#pcName',e=>e.getAttribute('contenteditable'));
  const name=await p.evaluate(()=>PLOTS[S.plot].name);
  return (ce==='false'&&name==='Живой сад')?1:'ce='+ce+' name='+name;});
await shot('18_inline_name');
await t('L19 Инлайн: описание + Enter → сохранено и пережило reload',async()=>{
  await p.evaluate(()=>{ setTab('plot'); document.getElementById('pcDesc').style.display=''; });
  await p.waitForTimeout(300);
  await p.click('#pcDesc'); await p.waitForTimeout(300);
  await p.evaluate(()=>{ document.getElementById('pcDesc').textContent='Живое описание'; });
  await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  const desc=await p.evaluate(()=>PLOTS[S.plot].desc);
  if(desc!=='Живое описание') return 'desc='+desc;
  await p.reload({waitUntil:'load'}); await p.waitForTimeout(700);
  const desc2=await p.evaluate(()=>PLOTS[S.plot].desc);
  return desc2==='Живое описание'?1:'after reload desc='+desc2;});
await t('L20 Аватар: кнопка 📷 есть, applyAvatar рисует фото',async()=>{
  const btn=await p.$('#profAvaEdit');
  if(!btn) return 'кнопки нет';
  await p.evaluate(()=>{ S.avatar='data:image/jpeg;base64,ABC'; applyAvatar(); });
  await p.waitForTimeout(250);
  const bg=await p.$eval('#avatarBtn',e=>e.style.backgroundImage);
  return bg.includes('data:image/jpeg')?1:'bg='+bg;});
await t('L20b Аватар пережил reload (Store)',async()=>{
  await p.evaluate(()=>Store.save());
  await p.reload({waitUntil:'load'}); await p.waitForTimeout(700);
  const av=await p.evaluate(()=>S.avatar);
  return av==='data:image/jpeg;base64,ABC'?1:'avatar='+String(av);});

/* ---- 6. остальные вкладки ---- */
for(const [s,bar] of [['journal','Дневник'],['plants','Растения и сорта'],['cal','Календарь'],['home','Главная']]){
  await p.click('.tab[data-s="'+s+'"]'); await p.waitForTimeout(350);
  const a=await p.$eval('#s-'+s,e=>e.classList.contains('active')), tt=await txt('#barTitle');
  await t('L15 Tab '+s+' → экран активен, bar="'+bar+'"',()=> (a&&tt===bar)?1:'active='+a+' bar='+tt);
  await shot('06_'+s);
}

/* ---- 8. 🎓 тур по приложению ---- */
await t('L21 ?tour=1 → тур виден, spotlight существует',async()=>{
  await p.reload({waitUntil:'load'}); await p.waitForTimeout(600);
  await p.evaluate(()=>{ S.tourSeen=false; save(); tourOpen(); });
  await p.waitForTimeout(500);
  const on=await p.$eval('#tourWrap',e=>e.classList.contains('on'));
  const spot=await p.$('#tourSpot');
  const title=await p.$eval('#tourTitle',e=>e.textContent);
  return (on&&spot&&title==='Главная')?1:'on='+on+' spot='+!!spot+' title='+title;});
await shot('21_tour_step1');
await t('L22 tourNext×2 → шаг 3 «Дневник», тап на journal',async()=>{
  await p.click('#tourNext'); await p.waitForTimeout(400);
  await p.click('#tourNext'); await p.waitForTimeout(400);
  const title=await p.$eval('#tourTitle',e=>e.textContent);
  const tab=await p.evaluate(()=>S.tab);
  return (title==='Дневник'&&tab==='journal')?1:'title='+title+' tab='+tab;});
await t('L23 tourX → закрыт, tourSeen=true',async()=>{
  await p.click('#tourX'); await p.waitForTimeout(300);
  const on=await p.$eval('#tourWrap',e=>e.classList.contains('on'));
  const seen=await p.evaluate(()=>S.tourSeen);
  return (!on&&seen===true)?1:'on='+on+' seen='+seen;});
await t('L24 Кнопка «🎓 Тур по приложению» в кабинете есть',async()=>{
  const btn=await p.$('#profTourBtn');
  if(!btn) return 'нет кнопки';
  const txt=await p.$eval('#profTourBtn',e=>e.textContent);
  return txt.includes('Тур')?1:'txt='+txt;});

/* ---- 9. UX-волна B: структура, поиск, места, подвкладки профиля, фокус ---- */
await t('L25 Главная: «Сегодня» выше питомца и 3 плиток, плиток ровно 3',async()=>{
  await p.click('.tab[data-s="home"]'); await p.waitForTimeout(400);
  return await p.evaluate(()=>{
    const r=s=>document.querySelector(s).getBoundingClientRect();
    const today=r('#todayTasks'), pet=r('#petCard'), nav=r('#navGrid');
    const names=[...document.querySelectorAll('#navGrid .navtile')].map(x=>x.dataset.nav).join(',');
    const ok=today.top<pet.top&&pet.top<nav.top&&names==='plot,kind:home,kind:houseplant'
      &&today.top<innerHeight&&today.bottom>0;
    return ok?1:'today='+JSON.stringify([today.top,today.bottom])+' pet='+pet.top+' nav='+nav.top+' '+names;
  });
});
await t('L26 Дневник: поиск фильтрует записи, крестик возвращает все; месяц — select',async()=>{
  await p.click('.tab[data-s="journal"]'); await p.waitForTimeout(400);
  const total=await p.evaluate(()=>document.querySelectorAll('#journalList .entry').length);
  const selOk=await p.evaluate(()=>{const s=document.getElementById('jMonths');return !!(s&&s.tagName==='SELECT'&&s.options.length>=2);});
  await p.fill('#jSearch','Теплица'); await p.waitForTimeout(200);
  const found=await p.evaluate(()=>document.querySelectorAll('#journalList .entry').length);
  const hasCls=await p.$eval('#jSearchWrap',e=>e.classList.contains('has'));
  await p.click('#jSearchClear'); await p.waitForTimeout(200);
  const back=await p.evaluate(()=>document.querySelectorAll('#journalList .entry').length);
  const inp=await p.$eval('#jSearch',e=>e.value);
  return (selOk&&found>=1&&found<total&&hasCls&&back===total&&inp==='')?1
    :'sel='+selOk+' total='+total+' found='+found+' has='+hasCls+' back='+back+' inp='+inp;
});
await t('L27 Задача: места из плана + «Общее», «Когда» отдельно, чипы кликаются',async()=>{
  await p.evaluate(()=>openTaskModal()); await p.waitForTimeout(250);
  const info=await p.evaluate(()=>({
    places:[...document.querySelectorAll('#taskPlace .chip')].map(c=>c.dataset.p),
    whens:[...document.querySelectorAll('#taskWhen .chip')].map(c=>c.dataset.w),
    on:document.querySelector('#taskWhen .chip.on').dataset.w,
    modal:document.getElementById('taskModal').classList.contains('on')}));
  await p.click('#taskPlace .chip[data-p="Теплица"]');
  await p.click('#taskWhen .chip[data-w="home"]');
  await p.waitForTimeout(120);
  const picked=await p.evaluate(()=>({p:document.querySelector('#taskPlace .chip.on').dataset.p,w:document.querySelector('#taskWhen .chip.on').dataset.w}));
  await p.click('#taskCancel'); await p.waitForTimeout(200);
  const closed=await p.evaluate(()=>!document.getElementById('taskModal').classList.contains('on'));
  const ok=info.modal&&info.places.includes('Теплица')&&info.places[info.places.length-1]==='Общее'
    &&info.whens.join(',')==='home,week,date'&&info.on==='date'
    &&picked.p==='Теплица'&&picked.w==='home'&&closed;
  return ok?1:'info='+JSON.stringify(info)+' picked='+JSON.stringify(picked)+' closed='+closed;
});
await t('L28 Профиль: 3 подвкладки переключают панели, тур виден, фокус возвращается',async()=>{
  await p.click('#avatarBtn'); await p.waitForTimeout(350);
  const tabs=await p.evaluate(()=>[...document.querySelectorAll('#profTabs .kseg')].map(b=>b.textContent.trim()));
  const tour=await p.evaluate(()=>{
    const b=document.getElementById('profTourBtn'),t=document.getElementById('profTabs'); if(!b) return null;
    const rb=b.getBoundingClientRect(),rt=t.getBoundingClientRect();
    return {vis:rb.width>0&&rb.height>0&&getComputedStyle(b).display!=='none',above:rb.top<rt.top};
  });
  await p.click('#profTabs [data-pt="ach"]'); await p.waitForTimeout(200);
  const ach=await p.evaluate(()=>({
    p:getComputedStyle(document.getElementById('profPaneProfile')).display,
    a:getComputedStyle(document.getElementById('profPaneAch')).display,
    d:getComputedStyle(document.getElementById('profPaneData')).display}));
  await p.click('#profTabs [data-pt="data"]'); await p.waitForTimeout(200);
  const data=await p.evaluate(()=>{
    const pd=document.getElementById('profPaneData'),r=pd.getBoundingClientRect();
    return {p:getComputedStyle(document.getElementById('profPaneProfile')).display,
      d:getComputedStyle(pd).display,vis:r.width>0&&r.height>0,
      first:pd.firstElementChild&&pd.firstElementChild.id};
  });
  await p.click('#profClose'); await p.waitForTimeout(250);
  const focused=await p.evaluate(()=>document.activeElement&&document.activeElement.id);
  const ok=tabs.length===3&&/Профиль/.test(tabs[0])&&/Достижения/.test(tabs[1])&&/Данные/.test(tabs[2])
    &&tour&&tour.vis&&tour.above&&ach.p==='none'&&ach.a==='block'&&ach.d==='none'
    &&data.p==='none'&&data.d==='block'&&data.vis&&data.first==='dataBox'&&focused==='avatarBtn';
  return ok?1:'tabs='+tabs.join('|')+' tour='+JSON.stringify(tour)+' ach='+JSON.stringify(ach)+' data='+JSON.stringify(data)+' focus='+focused;
});
await t('L29 Рисование формы: постоянная подсказка видна и в экране',async()=>{
  await p.click('.tab[data-s="plot"]'); await p.waitForTimeout(400);
  await p.click('#pcEdit'); await p.waitForTimeout(300);
  await p.click('#pmShapes .shp[data-shape="custom"]'); await p.waitForTimeout(350);
  const h=await p.evaluate(()=>{
    const el=document.getElementById('drawHint'); if(!el) return null;
    const r=el.getBoundingClientRect();
    return {txt:el.textContent,r:{w:r.width,h:r.height,top:r.top,bottom:r.bottom},viewH:innerHeight};
  });
  const units=await p.evaluate(()=>[...document.querySelectorAll('#unitRow button')].map(b=>b.textContent.trim()).join('/'));
  await p.evaluate(()=>{ try{drawCancel();}catch(e){} try{closePlotModal();}catch(e){} }); await p.waitForTimeout(200);
  const gone=await p.evaluate(()=>!document.getElementById('drawHint'));
  const ok=h&&h.r.w>0&&h.r.h>0&&h.r.top>0&&h.r.bottom<h.viewH
    &&/кликни|тапни/i.test(h.txt)&&/перетаскив/i.test(h.txt)&&units==='м/фт/см'&&gone;
  return ok?1:'hint='+JSON.stringify(h)+' units='+units+' gone='+gone;
});
await t('L30 Тост удаления: явная кнопка «↩ Отменить» возвращает запись',async()=>{
  await p.click('.tab[data-s="journal"]'); await p.waitForTimeout(400);
  const before=await p.evaluate(()=>document.querySelectorAll('#journalList .entry').length);
  await p.click('#journalList .entry .del'); await p.waitForTimeout(250);
  const del=await p.evaluate(()=>document.querySelectorAll('#journalList .entry').length);
  const btn=await p.evaluate(()=>{
    const b=document.getElementById('toastActBtn'),r=b.getBoundingClientRect();
    return {hidden:b.hidden,label:b.textContent,vis:!b.hidden&&r.width>0&&r.height>0&&getComputedStyle(b).display!=='none'};
  });
  if(btn.vis){ await p.click('#toastActBtn'); await p.waitForTimeout(250); }
  const back=await p.evaluate(()=>document.querySelectorAll('#journalList .entry').length);
  const ok=del===before-1&&btn.vis&&btn.label.includes('Отменить')&&back===before;
  return ok?1:'before='+before+' del='+del+' btn='+JSON.stringify(btn)+' back='+back;
});

/* ---- 7. ошибки консоли за весь прогон ---- */
/* ---- 5. C0: два режима данных (волна C) ---- */
const todayISO=await p.evaluate(()=>{ const n=new Date(); return {m:n.getMonth(),y:n.getFullYear(),day:n.getDate()}; });
await p.goto(URL,{waitUntil:'load'}); await p.evaluate(()=>{ localStorage.clear(); });
await p.goto(URL+'?mine=1&ob=1',{waitUntil:'load'}); await p.waitForTimeout(600);
await t('L31 ?mine=1&ob=1: шаг 0 «Свой сад»/«Посмотреть демо»',async()=>{
  const o=await cls('#obWrap');
  const next=await txt('#obNext'), skip=await txt('#obSkip');
  return (o.includes('on')&&next==='🌱 Свой сад'&&skip==='👀 Посмотреть демо')?1:'ob='+o+' next='+next+' skip='+skip;});
await t('L32 шаг 0 «Свой сад» → mine: пустой сад, TODAY=сегодня, баннер скрыт, участок открыт',async()=>{
  await p.click('#obNext'); await p.waitForTimeout(500);
  const st=await p.evaluate(()=>({mode:S.mode,today:JSON.stringify(TODAY),tasks:TASKS.length,plots:PLOTS.length,
    banner:document.getElementById('demoBanner').hidden,tab:S.tab,plot:document.getElementById('plotModal').classList.contains('on'),ask:S.modeAsk}));
  return (st.mode==='mine'&&st.tasks===0&&st.plots===1&&st.banner===true&&st.tab==='plot'&&st.plot===true&&st.ask===false)
    ?1:'mode='+st.mode+' tasks='+st.tasks+' plots='+st.plots+' banner='+st.banner+' tab='+st.tab+' plot='+st.plot+' ask='+st.ask;});
await shot('31_mine_firststeps');
await t('L33 ?mine=1: «Первые шаги» видны (3 строки), модалка участка закрыта → клик по строке открывает',async()=>{
  await p.evaluate(()=>{ closeSheet&&closeSheet(); const pm=document.getElementById('plotModal'); if(pm) pm.classList.remove('on'); setTab('home'); });
  await p.waitForTimeout(300);
  const rows=await p.$$eval('#firstSteps .fsrow',els=>els.length);
  const vis=await p.$eval('#firstSteps',e=>e.style.display!=='none');
  await p.click('#firstSteps .fsrow'); await p.waitForTimeout(400);
  const plot=await p.$eval('#plotModal',e=>e.classList.contains('on'));
  return (vis&&rows===3&&plot)?1:'vis='+vis+' rows='+rows+' plot='+plot;});
await t('L34 ?mine=1: дневник пуст → «Дневник пока пуст» + первая запись',async()=>{
  await p.keyboard.press('Escape'); await p.waitForTimeout(250);   /* закрыть модалку участка из L33 */
  await p.evaluate(()=>{ setTab('journal'); });
  await p.waitForTimeout(300);
  const card=await p.$eval('#journalList',e=>e.textContent);
  const has=/Дневник пока пуст/.test(card);
  await p.click('#jFirst'); await p.waitForTimeout(400);
  const modal=await p.$eval('#entryModal',e=>e.classList.contains('on'));
  return (has&&modal)?1:'card='+has+' modal='+modal;});
await t('L35 ?mine=1: растения пуст → «Своих сортов пока нет» + добавить сорт',async()=>{
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.evaluate(()=>{ setTab('plants'); });
  await p.waitForTimeout(300);
  const card=await p.$eval('#plantList',e=>e.textContent);
  const has=/Своих сортов пока нет/.test(card);
  await p.click('#pFirst'); await p.waitForTimeout(400);
  const modal=await p.$eval('#plantModal',e=>e.classList.contains('on'));
  return (has&&modal)?1:'card='+has+' modal='+modal;});
await shot('32_mine_plants_empty');
await t('L36 ?demo=1: баннер «Демо-данные» виден, TODAY=13.06.2026, сиды на месте',async()=>{
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  await p.goto(URL+'?demo=1',{waitUntil:'load'}); await p.waitForTimeout(500);
  const st=await p.evaluate(()=>({mode:S.mode,today:JSON.stringify(TODAY),banner:!document.getElementById('demoBanner').hidden,
    tasks:TASKS.length,firstSteps:document.getElementById('firstSteps').style.display==='none',rem:document.getElementById('remBox').style.display!=='none'}));
  return (st.mode==='demo'&&st.today==='{"m":5,"y":2026,"day":13}'&&st.banner&&st.tasks>0&&st.firstSteps&&st.rem)
    ?1:JSON.stringify(st);});
await shot('33_demo_home');
await t('L37 демо: баннер «🌱 Свой сад» → mine, баннер скрыт, TODAY=сегодня',async()=>{
  await p.click('#dbToMine'); await p.waitForTimeout(500);
  const st=await p.evaluate(()=>({mode:S.mode,banner:document.getElementById('demoBanner').hidden,today:JSON.stringify(TODAY),tasks:TASKS.length}));
  return (st.mode==='mine'&&st.banner===true&&st.tasks===0)?1:JSON.stringify(st);});
await t('L38 ?demo=1 → «📦 Перенести из демо» (migBtn): записи/сорта сохранены, баннер скрыт',async()=>{
  await p.goto(URL+'?demo=1',{waitUntil:'load'}); await p.waitForTimeout(500);
  const before=await p.evaluate(()=>({ent:ENTRIES.length,var:VARIETIES.length}));
  await p.click('#avatarBtn'); await p.waitForTimeout(300);
  await p.click('[data-pt="data"]'); await p.waitForTimeout(250);   /* подвкладка «💾 Данные» */
  await p.click('#migBtn'); await p.waitForTimeout(500);
  const st=await p.evaluate(()=>({mode:S.mode,ent:ENTRIES.length,var:VARIETIES.length,tasks:TASKS.length,
    banner:document.getElementById('demoBanner').hidden,prof:!document.getElementById('profileModal').classList.contains('on')}));
  return (st.mode==='mine'&&st.ent===before.ent&&st.var===before.var&&before.ent>0&&before.var>0&&st.banner===true&&st.tasks===0)
    ?1:'before='+JSON.stringify(before)+' after='+JSON.stringify(st);});
await t('L39 К-11: «💾 Данные» — backupNote «не было» → «сегодня» после экспорта',async()=>{
  await p.goto(URL+'?demo=1',{waitUntil:'load'}); await p.waitForTimeout(400);
  await p.click('#avatarBtn'); await p.waitForTimeout(300);
  await p.click('[data-pt="data"]'); await p.waitForTimeout(250);   /* подвкладка «💾 Данные» */
  const note0=await txt('#backupNote');
  const hasIcs=!!(await p.$('#icsBtn'));
  const hasMig=!!(await p.$('#migBtn'));
  await p.click('#expBtn'); await p.waitForTimeout(400);
  const note1=await txt('#backupNote');
  const stamp=await p.evaluate(()=>{ try{ return JSON.parse(localStorage.getItem('gd_backup_v1')||'null'); }catch(e){ return null; } });
  return (/не было/.test(note0)&&/сегодня/.test(note1)&&hasIcs&&hasMig&&stamp&&stamp.v===2&&stamp.at)
    ?1:'0='+note0+' 1='+note1+' ics='+hasIcs+' mig='+hasMig;});
await shot('34_data_pane');
await t('L40 C4: icalExport → blob .ics скачивается (garden_tasks.ics)',async()=>{
  await p.evaluate(()=>{ closeProfile&&closeProfile(); });
  await p.waitForTimeout(200);
  const dl=p.waitForEvent('download',{timeout:4000}).catch(()=>null);
  await p.evaluate(()=>icalExport());
  const d=await dl;
  return d?1:'no download';});
await t('L41 C3: подписи плана ≥9.5px на реальном рендере',async()=>{
  await p.goto(URL+'?demo=1',{waitUntil:'load'}); await p.waitForTimeout(500);
  await p.evaluate(()=>{ setTab('plot'); });
  await p.waitForTimeout(500);
  const small=await p.$$eval('#planLayer text',els=>els.map(t=>{ const fs=parseFloat(t.getAttribute('font-size')); return {fs:fs,txt:t.textContent}; }).filter(x=>!isNaN(x.fs)&&x.fs<9.5));
  return small.length===0?1:'small='+JSON.stringify(small.slice(0,3));});
await shot('35_demo_plot');

/* ---- L42 D1: тап по вкладке закрывает шит грядки (v0.6.1) ---- */
await t('L42 D1: шит закрывается при смене вкладки',async()=>{
  await p.evaluate(()=>{ if(document.getElementById('obWrap').classList.contains('on')) obClose(); });
  await p.evaluate(()=>{ setTab('plot'); });
  await p.waitForTimeout(300);
  const has=await p.evaluate(()=>!!document.querySelector('#planLayer .bedrect'));
  if(!has) return 'нет bedrect на плане';
  await p.evaluate(()=>{ document.querySelector('#planLayer .bedrect').dispatchEvent(new MouseEvent('click',{bubbles:true})); });
  await p.waitForTimeout(300);
  const on1=await p.evaluate(()=>document.getElementById('sheet').classList.contains('on'));
  if(!on1) return 'шит не открылся';
  /* клик через JS: в живом UX таб-зона закрыта бэкдропом (он гасит шит),
     а JS-путь = клавиатура/программная смена вкладки — именно её ловит D1 */
  await p.evaluate(()=>document.querySelector('.tab[data-s="cal"]').click());
  await p.waitForTimeout(300);
  const off=await p.evaluate(()=>!document.getElementById('sheet').classList.contains('on'));
  const onCal=await p.evaluate(()=>document.getElementById('s-cal').classList.contains('active'));
  return off&&onCal?1:'off='+off+' cal='+onCal;
});
/* ---- L42b D2: «Ещё параметры» на реальном рендере ---- */
await t('L42b D2: «Ещё параметры» раскрывает блок',async()=>{
  await p.evaluate(()=>{ setTab('plot'); openPlotModal(); });
  await p.waitForTimeout(300);
  const h0=await p.evaluate(()=>document.getElementById('pmMore').hidden===true);
  await p.click('#pmMoreBtn');
  await p.waitForTimeout(200);
  const h1=await p.evaluate(()=>document.getElementById('pmMore').hidden===false);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(200);
  return h0&&h1?1:'h0='+h0+' h1='+h1;
});
/* ---- L43 E-1: клетки грядки и раскладка посадок в живом браузере ---- */
await p.goto(URL+'?demo=1',{waitUntil:'load'}); await p.waitForTimeout(500);
await t('L43 E-1: шит грядки — сетка 20×8, 12 занятых, «Свободно 148 из 160 клеток», без скролла',async()=>{
  await p.evaluate(()=>{ openSheet('o-bed3'); });
  await p.waitForTimeout(350);
  const r=await p.evaluate(()=>{
    const box=document.getElementById('shLayout');
    const grid=box.querySelector('.cellgrid');
    const cs=getComputedStyle(grid);
    return {wrap:document.getElementById('shLayoutWrap').style.display,
      cells:box.querySelectorAll('.bcell').length,
      on:box.querySelectorAll('.bcell.on').length,
      owner:box.querySelectorAll('.bcell[data-owner="pl-v-tom"]').length,
      chips:box.querySelectorAll('.plcell-chip').length,
      meta:box.textContent.replace(/\s+/g,' '),
      outer:document.getElementById('shLayoutWrap').scrollWidth-document.getElementById('shLayoutWrap').clientWidth,
      cols:cs.gridTemplateColumns.split(' ').length,
      overflow:grid.scrollWidth-grid.clientWidth};
  });
  const ok=r.wrap!=='none'&&r.cells===160&&r.on===12&&r.owner===12&&r.chips===1
    &&/Свободно 148 из 160 клеток/.test(r.meta)&&r.cols===20&&r.overflow<=1&&r.outer<=1;
  return ok?1:JSON.stringify(r).slice(0,320);
});
await t('L43b E-1: чип + тап по свободной клетке переносит посадку и пишет cell в localStorage',async()=>{
  await p.click('#shLayout .plcell-chip[data-cellplid="pl-v-tom"]');
  await p.waitForTimeout(150);
  const pick=await p.evaluate(()=>document.querySelectorAll('#shLayout .bcell.pick').length);
  await p.click('#shLayout .bcell[data-ci="14"][data-cj="0"]');
  await p.waitForTimeout(400);
  const r=await p.evaluate(()=>{
    const cell=JSON.parse(window.eval("JSON.stringify(plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom')))"));
    const own=document.querySelector('#shLayout .bcell[data-ci="14"][data-cj="0"]').dataset.owner;
    const free=!document.querySelector('#shLayout .bcell[data-ci="1"][data-cj="2"]').dataset.owner;
    const st=JSON.parse(localStorage.getItem('gd_state_v1')||'{}');
    const saved=(st.plantings||[]).find(p=>p.id==='pl-v-tom');
    const meta=document.getElementById('shLayout').textContent.replace(/\s+/g,' ');
    return {cell,own,free,saved:saved&&saved.cell,meta:meta.slice(0,60)};
  });
  const ok=pick===12&&r.cell&&r.cell.i===14&&r.cell.j===0&&r.own==='pl-v-tom'&&r.free
    &&r.saved&&r.saved.i===14&&r.saved.j===0&&/Свободно 148 из 160/.test(r.meta);
  return ok?1:JSON.stringify(r);
});
await t('L43c E-1: drag мышью (14,0)→(0,0) переносит блок 6×2 и освобождает старые клетки',async()=>{
  const src=p.locator('#shLayout .bcell[data-ci="14"][data-cj="0"]');
  await src.scrollIntoViewIfNeeded();
  const a=await src.boundingBox();
  const dst=p.locator('#shLayout .bcell[data-ci="0"][data-cj="0"]');
  const b=await dst.boundingBox();
  if(!a||!b) return 'нет bbox '+JSON.stringify({a,b});
  await p.mouse.move(a.x+a.width/2,a.y+a.height/2);
  await p.mouse.down();
  await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:6});
  await p.mouse.up();
  await p.waitForTimeout(450);
  const r=await p.evaluate(()=>{
    const cell=JSON.parse(window.eval("JSON.stringify(plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom')))"));
    const box=document.getElementById('shLayout');
    const own00=box.querySelector('.bcell[data-ci="0"][data-cj="0"]').dataset.owner;
    const own55=box.querySelector('.bcell[data-ci="5"][data-cj="1"]').dataset.owner;
    const oldFree=!box.querySelector('.bcell[data-ci="14"][data-cj="0"]').dataset.owner;
    return {cell,own00,own55,oldFree,on:box.querySelectorAll('.bcell.on').length};
  });
  const ok=r.cell&&r.cell.i===0&&r.cell.j===0&&r.own00==='pl-v-tom'&&r.own55==='pl-v-tom'&&r.oldFree&&r.on===12;
  return ok?1:JSON.stringify(r);
});
await t('L43d E-1: модалка — превью 1→5 клеток, выбор (4,3), сохранение cell, отказ на занятой',async()=>{
  await p.click('#shPlantAdd'); await p.waitForTimeout(350);
  const open=await p.evaluate(()=>document.getElementById('plantingModal').classList.contains('on')&&document.getElementById('plCellWrap').style.display!=='none');
  const prev1=await p.evaluate(()=>document.querySelectorAll('#plCellGrid .bcell.preview').length);
  await p.fill('#plQty','5'); await p.waitForTimeout(150);
  const info5=await txt('#plCellInfo');
  const prev5=await p.evaluate(()=>document.querySelectorAll('#plCellGrid .bcell.preview').length);
  await p.click('#plCellGrid .bcell[data-pci="4"][data-pcj="3"]'); await p.waitForTimeout(150);
  const infoPick=await txt('#plCellInfo');
  await p.click('#plSave'); await p.waitForTimeout(450);
  const saved=await p.evaluate(()=>{
    const L=window.eval('JSON.stringify(PLANTINGS[PLANTINGS.length-1])');
    const box=document.getElementById('shLayout');
    return {rec:JSON.parse(L),n:window.eval('PLANTINGS.length'),
      own:box.querySelector('.bcell[data-ci="4"][data-cj="3"]').dataset.owner,
      meta:box.textContent.replace(/\s+/g,' ').slice(0,60)};
  });
  await p.click('#shPlantAdd'); await p.waitForTimeout(350);
  await p.click('#plCellGrid .bcell[data-pci="4"][data-pcj="3"]'); await p.waitForTimeout(150);
  const badInfo=await txt('#plCellInfo');
  const badPrev=await p.evaluate(()=>document.querySelectorAll('#plCellGrid .bcell.previewbad').length);
  const n0=await p.evaluate(()=>window.eval('PLANTINGS.length'));
  await p.click('#plSave'); await p.waitForTimeout(300);
  const after=await p.evaluate(()=>({open:document.getElementById('plantingModal').classList.contains('on'),
    n:window.eval('PLANTINGS.length'),toast:document.getElementById('toast').textContent}));
  await p.click('#plCancel'); await p.waitForTimeout(250);
  const ok=open&&prev1===1&&/5 шт → 5 кл\./.test(info5)&&prev5===5
    &&/Клетка 5×4 · 5 шт → 5 кл\./.test(infoPick)
    &&saved.rec.qty===5&&saved.rec.cell&&saved.rec.cell.i===4&&saved.rec.cell.j===3
    &&saved.own===saved.rec.id&&/Свободно 143 из 160/.test(saved.meta)
    &&/Здесь занято/.test(badInfo)&&badPrev===1
    &&after.open&&after.n===n0&&/занята/.test(after.toast);
  return ok?1:JSON.stringify({open,prev1,info5,prev5,infoPick,saved,badInfo,badPrev,after}).slice(0,400);
});
await t('L43e E-1: drag на занятую клетку (4,3) отклонён — блок остаётся на (0,0), тост про занятость',async()=>{
  const src=p.locator('#shLayout .bcell[data-ci="0"][data-cj="0"]');
  await src.scrollIntoViewIfNeeded();
  const a=await src.boundingBox();
  const dst=p.locator('#shLayout .bcell[data-ci="4"][data-cj="3"]');
  const b=await dst.boundingBox();
  if(!a||!b) return 'нет bbox '+JSON.stringify({a,b});
  await p.mouse.move(a.x+a.width/2,a.y+a.height/2);
  await p.mouse.down();
  await p.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:6});
  await p.mouse.up();
  await p.waitForTimeout(400);
  const r=await p.evaluate(()=>{
    const cell=JSON.parse(window.eval("JSON.stringify(plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom')))"));
    return {cell,toast:document.getElementById('toast').textContent,
      own00:document.querySelector('#shLayout .bcell[data-ci="0"][data-cj="0"]').dataset.owner};
  });
  const ok=r.cell&&r.cell.i===0&&r.cell.j===0&&r.own00==='pl-v-tom'&&/занята/.test(r.toast);
  return ok?1:JSON.stringify(r);
});
await shot('36_e1_sheet');
await t('L44 H-1: соседи на клетках — огурец рядом с томатом даёт предупреждение и подсветку nbad/ngood',async()=>{
  await p.evaluate(()=>{
    window.eval("PLANTINGS.push({id:'pl-h1-cuc',varietyId:'v-cuc',plotId:'lipki',objId:'o-bed3',qty:1,status:'growing',year:2026,cell:{i:6,j:0}}); save(); if(typeof closeSheet==='function') closeSheet(); openSheet('o-bed3');");
  });
  await p.waitForTimeout(350);
  const warn=await p.evaluate(()=>{
    const w=document.querySelector('#shLayout .cellwarn');
    return w?w.textContent.replace(/\s+/g,' '):'';
  });
  await p.click('#shLayout .plcell-chip[data-cellplid="pl-v-tom"]');
  await p.waitForTimeout(250);
  const r=await p.evaluate(()=>{
    const box=document.getElementById('shLayout');
    const bad=box.querySelector('.cellnbrs .cellnbr.bad');
    const nbrs=box.querySelector('.cellnbrs');
    const cCuc=box.querySelector('.bcell[data-ci="6"][data-cj="0"]');
    return {
      nbrHead:nbrs?nbrs.querySelector('.cellnbr-head').textContent:'',
      bad:bad?bad.textContent.replace(/\s+/g,' '):'',
      cucClass:cCuc?cCuc.className:'',
      other:box.querySelectorAll('.bcell.nbad').length,
      toast:document.getElementById('toast').textContent
    };
  });
  await shot('37_h1_companion');
  const ok=/Плохие соседи/.test(warn)&&/Огурец/.test(warn)&&/влажн/.test(warn)
    &&r.nbrHead==='Соседи: 🍅 Томат Чёрный принц'
    &&/Огурец/.test(r.bad)&&/влажн/.test(r.bad)
    &&r.cucClass.includes('nbad')&&r.other===1;
  return ok?1:JSON.stringify({warn:warn.slice(0,140),...r}).slice(0,420);
});
await t('L44b H-1: модалка посадки — выбор клетки у огурца показывает плохого соседа, занятая клетка не в счёт',async()=>{
  await p.click('#shPlantAdd'); await p.waitForTimeout(350);
  const open=await p.evaluate(()=>document.getElementById('plantingModal').classList.contains('on')
    &&document.getElementById('plCellWrap').style.display!=='none');
  const auto=await p.evaluate(()=>{
    const n=document.querySelector('#plCellNbr .cellnbr.bad');
    return {nbad:document.querySelectorAll('#plCellGrid .bcell.nbad').length,
      txt:n?n.textContent.replace(/\s+/g,' '):'', info:document.getElementById('plCellInfo').textContent};
  });
  await p.click('#plCellGrid .bcell[data-pci="6"][data-pcj="1"]'); await p.waitForTimeout(200);
  const info=await txt('#plCellInfo');
  const bad=await p.evaluate(()=>{
    const n=document.querySelector('#plCellNbr .cellnbr.bad');
    const c=document.querySelector('#plCellGrid .bcell[data-pci="6"][data-pcj="0"]');
    return {txt:n?n.textContent.replace(/\s+/g,' '):'', cls:c?c.className:'',
      nbad:document.querySelectorAll('#plCellGrid .bcell.nbad').length};
  });
  await p.click('#plCancel'); await p.waitForTimeout(250);
  const closed=await p.evaluate(()=>!document.getElementById('plantingModal').classList.contains('on'));
  const ok=open&&/Огурец/.test(auto.txt)&&auto.nbad===1&&/клетк/i.test(auto.info)
    &&info==='Клетка 7×2 · 1 шт → 1 кл.'
    &&/Огурец/.test(bad.txt)&&/влажн/.test(bad.txt)&&bad.cls.includes('nbad')&&bad.nbad===1
    &&closed;
  return ok?1:JSON.stringify({open,auto,info,bad,closed}).slice(0,450);
});
await p.evaluate(()=>{ closeSheet && closeSheet(); });
await p.waitForTimeout(200);

await t('L45 Котопыт 4.0: SVG-маскот виден, зрачки следят за курсором, тап — прыжок/сердечки/реплика',async()=>{
  await p.evaluate(()=>{ try{ if($('obWrap')&&$('obWrap').classList.contains('on')&&$('obSkip')) $('obSkip').click(); }catch(e){} try{ setTab('home'); }catch(e){} });
  await p.waitForTimeout(600);
  const vis=await p.evaluate(()=>{
    const b=document.getElementById('buddy'), s=document.getElementById('buddySvg');
    if(!b||!s) return {ok:false};
    const r=s.getBoundingClientRect(), cs=getComputedStyle(s);
    return {ok:r.width>40&&r.height>40&&cs.visibility!=='hidden'&&cs.opacity!=='0',
      on:b.classList.contains('on'), stage:s.getAttribute('data-stage'), pose:s.getAttribute('data-pose')};
  });
  const box=await p.locator('#buddySvg').boundingBox();
  if(!box) return 'нет bbox #buddySvg';
  await p.mouse.move(30,300); await p.waitForTimeout(220);
  const pupL=await p.evaluate(()=>[...document.querySelectorAll('#buddySvg .b-pupil')].map(x=>x.style.transform).join('|'));
  await p.mouse.move(400,180); await p.waitForTimeout(220);
  const pupR=await p.evaluate(()=>[...document.querySelectorAll('#buddySvg .b-pupil')].map(x=>x.style.transform).join('|'));
  await p.mouse.click(box.x+box.width/2, box.y+box.height/2); await p.waitForTimeout(160);
  const tap=await p.evaluate(()=>{
    const b=document.getElementById('buddy'), s=document.getElementById('buddySvg');
    const h=s.querySelector('.b-hearts');
    return {cls:b.className, pose:s.getAttribute('data-pose'), mood:s.getAttribute('data-mood'),
      hearts:h?getComputedStyle(h).display:'', say:($('buddySay')||{}).textContent||''};
  });
  const ok=vis.ok&&vis.on&&pupL!==pupR&&/translate\(-/.test(pupL)&&/translate\(-?0?\.?\d|translate\(0\./.test(pupR)
    &&/tap/.test(tap.cls)&&tap.pose==='love'&&tap.mood==='open'&&tap.hearts==='block'&&tap.say.length>3;
  return ok?1:JSON.stringify({vis,pupL,pupR,tap}).slice(0,400);
});
await t('L45b пиксельный кот в hero: виден на главной, клик — реплика в #catBubble и состояние idle',async()=>{
  await p.evaluate(()=>{ const h=document.querySelector('.hero'); if(h) h.dataset.time='day';
    try{ localStorage.setItem('gd_catMode','awake'); }catch(e){} catSet('idle'); });
  await p.waitForTimeout(150);
  const box=await p.locator('#pixelCat').boundingBox();
  if(!box||box.width<10) return 'нет bbox #pixelCat';
  await p.mouse.click(box.x+box.width/2, box.y+box.height/2); await p.waitForTimeout(260);
  const r=await p.evaluate(()=>{
    const b=document.getElementById('catBubble'), g=document.getElementById('pixelCat');
    return {bubble:b.textContent, show:b.classList.contains('show'), state:g.getAttribute('data-state')};
  });
  const ok=r.show&&r.bubble.length>4&&r.state==='idle';
  return ok?1:JSON.stringify(r).slice(0,300);
});
await t('L45b H-2: кнопка в календаре добавляет 14 задач из посадок и переживает перезагрузку',async()=>{
  await p.evaluate(()=>{ try{ setTab('cal'); }catch(e){} });
  await p.waitForTimeout(300);
  const before=await p.evaluate(()=>TASKS.length);
  await p.click('#autoTasksBtn'); await p.waitForTimeout(400);
  const after=await p.evaluate(()=>({n:TASKS.length, auto:TASKS.filter(t=>t.src==='planting').length,
    toast:document.getElementById('toast').classList.contains('show')}));
  await p.goto(URL,{waitUntil:'load'}); await p.waitForTimeout(600); /* ?demo=1 сбрасывал бы сиды — чистый URL */
  const reloaded=await p.evaluate(()=>TASKS.filter(t=>t.src==='planting').length);
  const ok=before===14 && after.n===28 && after.auto===14 && after.toast && reloaded===14;
  return ok?1:JSON.stringify({before,after,reloaded}).slice(0,300);
});
await t('L45c H-3: касса урожая — карточка на вкладке Растения, смена года, CSV-меню',async()=>{
  await p.evaluate(()=>{ try{ if($('obWrap')&&$('obWrap').classList.contains('on')&&$('obSkip')) $('obSkip').click(); }catch(e){} setTab('plants'); });
  await p.waitForTimeout(500);
  const r=await p.evaluate(()=>{ const c=$('cashCard');
    return {ok:!!c && /Касса урожая/.test(c.textContent) && /₽/.test(c.textContent),
      years:[...$('cashYear').options].map(o=>o.value), cashCsv:!!$('cashCsv')}; });
  await p.selectOption('#cashYear', r.years[r.years.length-1]);
  await p.waitForTimeout(300);
  const after=await p.evaluate(()=>({text:$('cashCard').textContent.slice(0,90)}));
  await p.evaluate(()=>{$('csvBtn').click()}); await p.waitForTimeout(200);
  const menu=await p.evaluate(()=>!!document.querySelector('#csvMenu [data-csv="cash"]'));
  return r.ok && r.years.length>=2 && r.cashCsv && menu && /Касса урожая/.test(after.text)
    ?true:{ok:r.ok, years:r.years, cashCsv:r.cashCsv, menu, after};
});
await t('L45d H-4: отчёт сезона — печать заполняет лист, без pageerror',async()=>{
  await p.evaluate(()=>{ window.__printed=0; window.print=()=>{ window.__printed++; }; });
  await p.evaluate(()=>{ try{ if($('obWrap')&&$('obWrap').classList.contains('on')&&$('obSkip')) $('obSkip').click(); }catch(e){} $('printBtn').click(); });
  await p.waitForTimeout(400);
  const r=await p.evaluate(()=>({printed:window.__printed,
    h2:(document.getElementById('printSheet').innerHTML.match(/<h2>/g)||[]).length,
    head:document.getElementById('printSheet').textContent.slice(0,40)}));
  return r.printed===1&&r.h2===6&&/Мой сад/.test(r.head)?true:r;
});
await t('L45e S-5: дневник — ⭐ избранное и 🕘 недавние в реальном DOM',async()=>{
  await p.evaluate(()=>{ demoStart(); setTab('journal'); S.filter='all'; S.jMonth='all'; S.jq=''; S.year=2026; renderJournal(); });
  await p.waitForTimeout(300);
  const initial=await p.evaluate(()=>({n:document.querySelectorAll('#journalList .entry').length,
    chips:[...document.querySelectorAll('#jfilters .chip')].map(x=>x.dataset.f)}));
  await p.click('#journalList .entry .fav[data-fav="0"]'); await p.waitForTimeout(200);
  const marked=await p.evaluate(()=>ENTRIES[0].fav===true&&document.querySelector('#journalList .entry .fav[data-fav="0"]').classList.contains('on'));
  await p.click('#jfilters .chip[data-f="fav"]'); await p.waitForTimeout(200);
  const fav=await p.evaluate(()=>({n:document.querySelectorAll('#journalList .entry').length,
    on:document.querySelector('#jfilters .chip.on').dataset.f}));
  await p.evaluate(()=>{ ENTRIES.push({when:'12 июня · Грядка № 3',date:'2026-06-12',day:12,month:5,year:2026,text:'Новая 12',tags:['запись'],photos:[]});
    ENTRIES.push({when:'1 июня · Грядка № 3',date:'2026-06-01',day:1,month:5,year:2026,text:'Старая 1',tags:['запись'],photos:[]}); renderJournal(); });
  await p.click('#jfilters .chip[data-f="recent"]'); await p.waitForTimeout(200);
  const recent=await p.evaluate(()=>({n:document.querySelectorAll('#journalList .entry').length,
    texts:[...document.querySelectorAll('#journalList .entry p')].map(x=>x.textContent),
    on:document.querySelector('#jfilters .chip.on').dataset.f}));
  const ok=initial.n===4&&initial.chips.includes('fav')&&initial.chips.includes('recent')&&marked
    &&fav.n===1&&fav.on==='fav'&&recent.n===5&&recent.on==='recent'
    &&/первая цветочная/.test(recent.texts[0])&&/Новая 12/.test(recent.texts[1])&&!recent.texts.some(x=>/Старая 1/.test(x));
  return ok?1:JSON.stringify({initial,marked,fav,recent}).slice(0,500);
});
await t('L16 За прогон нет pageerror',()=> errs.length===0?1:errs.join(' | '));
await b.close();
const pass=R.filter(r=>r[0]).length, fail=R.length-pass;
console.log('\n===== LIVE (headless Chrome) =====');
for(const [g,n,d] of R) console.log((g?'✅ ':'❌ ')+n+(d?'  →  '+d:''));
console.log('\nPASS='+pass+'  FAIL='+fail+'  ошибок jsdom='+(errs.length||0));
if(fail) process.exit(1); process.exit(0);
})();
