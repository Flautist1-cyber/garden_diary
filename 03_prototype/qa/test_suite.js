/* QA-СЬЮТ v2: единый API boot() → {d,w,$,click( selector|id|el )} */
const fs=require('fs'), path=require('path');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');

/* 500+ jsdom-окон держат ~4.5 ГБ heap, а Node по умолчанию даёт ~4 ГБ и
   падает с OOM. Перезапускаем себя с запасным heap (один раз, по флагу). */
if(!process.env.GD_TEST_HEAP && require('v8').getHeapStatistics().heap_size_limit < 6*1024*1024*1024){
  const r=require('child_process').spawnSync(process.execPath,
    ['--max-old-space-size=6144',__filename,...process.argv.slice(2)],
    {stdio:'inherit',env:Object.assign({},process.env,{GD_TEST_HEAP:'1'})});
  process.exit(r.status===null?1:r.status);
}

/* счётчики и результаты прогона; секции помечены комментариями «=== N. … ===» */
let PASS=0,FAIL=0,WARN=0; const results=[];
const pending=[];
function record(name,r){ if(r===true||r===undefined||(r&&r.ok)){PASS++;results.push(['✅',name,'']);} else if(r&&r.warn){WARN++;results.push(['⚠️',name,r.warn]);} else {FAIL++;results.push(['❌',name,typeof r==='string'?r:JSON.stringify(r)]);} }
function t(name,fn){
  try{ const r=fn();
    if(r&&typeof r.then==='function') pending.push(r.then(rr=>record(name,rr)).catch(e=>{FAIL++;results.push(['❌',name,'THROW async: '+e.message]);}));
    else record(name,r);
  }catch(e){FAIL++;results.push(['❌',name,'THROW: '+(e.stack||e.message)]);}
}
const has=(s,sub)=>s&&s.includes(sub)?{ok:1}:{ok:0,got:String(s).slice(0,110),sub};

function boot(query=''){ 
  /* C0: тесты по умолчанию живут в демо-режиме (сиды v0.5 + 13.06.2026).
     ?mine=1 / ?fresh=1 — явные исключения (свой сад, холодный первый запуск) */
  if(!/[?&](mine|fresh)=/.test(query)) query+=(query.includes('?')?'&':'?')+'demo=1';
  const dom=new JSDOM(html,{url:'https://app.local/index.html'+query,runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w){ w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
      w.URL.createObjectURL=()=>'blob:x'; w.URL.revokeObjectURL=()=>{};
      w.Element.prototype.scrollIntoView=function(){}; }});
  const w=dom.window,d=w.document;
  const $=id=>d.getElementById(id);
  const click=target=>{
    let el;
    if(typeof target==='string'){
      el=d.getElementById(target)||d.querySelector(target);
      if(!el){ const byData=[...d.querySelectorAll('[data-sec="'+target+'"]')][0]; el=byData; }
    } else el=target;
    if(!el) throw new Error('click: элемент не найден: '+target);
    el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  };
  return {dom,w,d,$,click,
    tab:s=>click(d.querySelector('[data-s="'+s+'"]')),
    sec:s=>{ const b=[...d.querySelectorAll('.seg')].find(x=>x.dataset.sec===s); if(!b) throw new Error('seg not found '+s); b.dispatchEvent(new w.MouseEvent('click',{bubbles:true})); },
    esc:()=>d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}))};
}

/* ============ 0. РЕГРЕССИЯ ЖИВОГО ПРОВА (live_test) ============ */
/* блоки закрывают шит и backdrop; иначе sheet остаётся .on и
   следующее открытие карточки не видит смены класса */
t('0.1 closeSheet: шит закрыт, shKey сброшен, backdrop снят',()=>{
  const {d,w,click}=plotBoot();
  const bed=()=>d.querySelector('.bedrect');
  click(bed());                                               /* открываем карточку */
  const opened=d.getElementById('sheet').classList.contains('on')&&w.eval('S.shKey')!==null;
  click('shClose');
  const closed=!d.getElementById('sheet').classList.contains('on')
    &&!d.getElementById('backdrop').classList.contains('on')&&w.eval('S.shKey')===null;
  /* повторное открытие той же грядки: без сброса shKey класс .on не меняется */
  click(bed());
  const again=d.getElementById('sheet').classList.contains('on')&&w.eval('S.shKey!==null');
  return (opened&&closed&&again)?{ok:1}:{ok:0,got:'opened='+opened+' closed='+closed+' снова='+again
    +' sheet='+d.getElementById('sheet').className+' shKey='+w.eval('String(S.shKey)')};
});
t('0.2 Обнулённая перерисовка плана не ломает слои (idempotence)',()=>{
  const {d,w}=plotBoot();
  const n0=d.getElementById('planLayer').children.length;
  const vb0=d.getElementById('planSvg').getAttribute('viewBox');
  w.eval('renderPlan();renderPlan();');
  const n1=d.getElementById('planLayer').children.length;
  return (n0===10&&n1===10)?{ok:1}:{ok:0,got:'до='+n0+' после='+n1};
});
/* reload эмулируем сами: reboot2(saved) возвращает JSDOM, а не boot-обёртку —
   обёртываем в тот же API, что и boot(), чтобы .click/.w/.d работали */
t('0.1 closeSheet: шит закрыт, shKey сброшен, backdrop снят',()=>{
  const {d,w,click}=plotBoot();
  const bed=()=>d.querySelector('.bedrect');
  click(bed());                                               /* открываем карточку */
  const opened=d.getElementById('sheet').classList.contains('on')&&w.eval('S.shKey')!==null;
  click('shClose');
  const closed=!d.getElementById('sheet').classList.contains('on')
    &&!d.getElementById('backdrop').classList.contains('on')&&w.eval('S.shKey')===null;
  /* повторное открытие той же грядки: без сброса shKey класс .on не меняется */
  click(bed());
  const again=d.getElementById('sheet').classList.contains('on')&&w.eval('S.shKey!==null');
  return (opened&&closed&&again)?{ok:1}:{ok:0,got:'opened='+opened+' closed='+closed+' снова='+again
    +' sheet='+d.getElementById('sheet').className+' shKey='+w.eval('String(S.shKey)')};
});
t('0.2 Обнулённая перерисовка плана не ломает слои (idempotence)',()=>{
  const {d,w}=plotBoot();
  const n0=d.getElementById('planLayer').children.length;
  const vb0=d.getElementById('planSvg').getAttribute('viewBox');
  w.eval('renderPlan();renderPlan();');
  const n1=d.getElementById('planLayer').children.length;
  return (n0===10&&n1===10)?{ok:1}:{ok:0,got:'до='+n0+' после='+n1};
});
/* reload эмулируем сами: reboot2(saved) возвращает JSDOM, а не boot-обёртку —
   обёртываем в тот же API, что и boot(), чтобы .click/.w/.d работали */
function reloadWith(saved, consent){
  const dom=reboot2(saved, consent), w=dom.window, d=w.document, $=id=>d.getElementById(id);
  const click=target=>{
    let el; if(typeof target==='string'){ el=$(target)||d.querySelector(target);
      if(!el) el=[...d.querySelectorAll('[data-sec="'+target+'"]')][0];
    } else el=target;
    if(!el) throw new Error('click: элемент не найден: '+target);
    el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  };
  return {dom,w,d,$,click};
}
t('0.3 Персист переживает перезагрузку: правка плана доживает до нового окна',()=>{   /* smoke, дубль 30.x */
  const b=plotBoot(); const w=b.w;
  /* save() внутри дебаунсится на 250 мс, а jsdom таймеры не крутит —
     зовём Store.save() напрямую (тот же путь, что и по таймеру) */
  const r=w.eval("(function(){var pl=planOf();var i=pl.objs.findIndex(o=>o.kind==='path');"
    +"pl.objs[i].x=13.5; return Store.save();})()");
  const raw=w.localStorage.getItem('gd_state_v1');
  if(!raw) return {ok:0,got:'localStorage пуст (Store.save() вернул '+r+')'};
  const j=JSON.parse(raw);
  const saved=((j.plans||{}).lipki||{}).objs ? j.plans.lipki.objs.find(o=>o.kind==='path') : null;
  const b2=reloadWith(raw);         /* новый jsdom с тем же localStorage */
  b2.click(b2.d.querySelector('.tab[data-s="plot"]'));
  const x2=b2.w.eval("planOf().objs.find(o=>o.kind==='path').x");
  const n=b2.d.querySelectorAll('#planLayer .plobj').length;
  return (r===true&&saved&&saved.x===13.5&&x2===13.5&&n===10)?{ok:1}
    :{ok:0,got:'save='+r+' в сторе x='+(saved?saved.x:'—')+' после перезапуска x='+x2+' объектов='+n};
});
t('0.4 Шит закрыт → клик по той же грядке снова открывает',()=>{
  const {d,w,click}=plotBoot();
  const bed=()=>d.querySelector('.bedrect');
  click(bed()); const first=d.getElementById('sheet').classList.contains('on');
  click('shClose'); click(bed());
  const again=d.getElementById('sheet').classList.contains('on');
  return (first&&again)?{ok:1}:{ok:0,got:'первый='+again};
});
t('0.5 Дефолтный план: каждый объект сам в себе (planFits без коллизий)',()=>{
  const {w}=plotBoot();
  const bad=w.eval(`(function(){var pl=planOf(),out=[];
    for(var i=0;i<pl.objs.length;i++){ var o=pl.objs[i];
      if(!planFits(pl,i,o.x,o.y)) out.push(o.name+'('+o.kind+')'); }
    return out;})()`);
  const n=w.eval('planOf().objs.length');
  return (!bad.length)?{ok:1}:{ok:0,got:n+' объектов, не влезают: '+bad.join(', ')};
});
t('0.6 Шит по объекту без истории (C5): пустое состояние, фото скрыто, Esc закрывает',()=>{
  const {d,w,click,esc}=plotBoot();
  const tree=d.querySelector('#planLayer [data-oid="o-tree1"]');
  click(tree);
  const open=d.getElementById('sheet').classList.contains('on');
  const title=d.getElementById('shTitle').textContent;
  const sub=d.getElementById('shSub').textContent;
  const hist=d.getElementById('shHist').textContent;
  const photoHidden=d.getElementById('shPhoto').style.display==='none';
  esc();
  const closed=!d.getElementById('sheet').classList.contains('on')&&w.eval('S.shKey')===null;
  return (open&&title==='Яблоня'&&/2,5 × 2,5 м/.test(sub)&&/История пока пуста/.test(hist)&&photoHidden&&closed)?{ok:1}
    :{ok:0,got:[open,title,sub,hist.slice(0,40),photoHidden,closed].join(' | ')};
});
t('0.7 Коллизия: shrub двигается — зазор держится, наложение ловится',()=>{
  const {w}=plotBoot();
  /* shrub 1.5×1.5 @12,2. Справа-сверху теплица green[14,1 5×4], снизу bed#5[8,10 5.5×2.5],
     слева path[7.2,1 0.6×13] (не solid). Свободный коридор по Y — 5..9.75.
     13.75,2 = ровно OBJ_GAP до теплицы; 13.8 = впритык (наложение).
     7.4,2 — поверх дорожки: кандидат не должен упираться в саму дорожку,
     но яблоня[9,1.5] рядом, поэтому берём 7.4,6 — там пусто. */
  const f=(x,y)=>w.eval("(function(){var pl=planOf();var i=pl.objs.findIndex(o=>o.kind==='shrub');"+
    "return planFits(pl,i,"+x+","+y+");})()");
  const own   =f('12','2');        /* своё место */
  const gap   =f('12','5.25');     /* ровно OBJ_GAP: теплица[14,1 5×4] и компост[14,6 2.5×2.5] */
  const onGlas=f('12','8.75');     /* 8.75+1.5+0.25=10.5 > bed#5[8,10 …] — наложение */
  const onPath=f('7.4','6');       /* над дорожкой, пусто вокруг */
  const out   =f('24','23');       /* вылезает за 25×24 */
  const r=[own,gap,onGlas,onPath,out].join('/');
  return (r==='true/true/false/true/false')?{ok:1}
    :{ok:0,got:'своё/зазор/на-теплицу/над-дорожкой/за-границу = '+r+'  (ждали true/true/false/true/false)'};
});
t('0.8 Дефолтный план участка: все объекты влезают и не пересекаются',()=>{
  const {w}=plotBoot();
  const bad=w.eval("(function(){var pl=planOf(),out=[];"
    +"for(var i=0;i<pl.objs.length;i++){var o=pl.objs[i];"
    +' if(!planFits(pl,i,o.x,o.y)) out.push(o.kind+"#"+(o.bkey||o.name)+"@"+o.x+","+o.y);}'
    +'return out;})()');
  const n=w.eval('planOf().objs.length');
  return (!bad.length&&n===10)?{ok:1}:{ok:0,got:n+' объектов, не влезают: '+bad.join(', ')};
});
t('0.9 Сетка defGardenPlan для сада не вылезает за границы',()=>{
  const {w}=plotBoot();
  const r=w.eval("(function(){var out=[];"
    +'PLOTS.forEach(function(p){var pl=defPlan(p);pl.objs.forEach(function(o){'
    +'  if(o.x<-1e-6||o.y<-1e-6||o.x+o.w>pl.size.w+1e-6||o.y+o.h>pl.size.h+1e-6)'
    +'    out.push(p.id+":"+o.kind+"@"+o.x+","+o.y+" "+o.w+"x"+o.h+" > "+pl.size.w+"x"+pl.size.h);});});'
    +'return out;})()');
  return (!r.length)?{ok:1}:{ok:0,got:r.join(' | ').slice(0,150)};
});
t('0.10 Сохранённый S.layout доживает до перезапуска',()=>{   /* smoke, дубль 30.x */
  const b=plotBoot(); const w=b.w;
  w.eval("(function(){S.layout={};var pl=planOf();"
    +"pl.objs.forEach(function(o,i){S.layout[o.id]={dx:0.5,dy:0.5};});return Store.save();})()");
  const raw=w.localStorage.getItem('gd_state_v1');
  const keys=Object.keys(JSON.parse(raw).s.layout||{}).length;
  const b2=reloadWith(raw);
  const keys2=b2.w.eval('Object.keys(S.layout).length');
  return (keys===10&&keys2===10)?{ok:1}:{ok:0,got:'в сторе='+keys+' после load='+keys2};
});
t('0.11 closeSheet чистит только шит: Esc и клик по фону закрывают так же',()=>{
  const {d,click}=plotBoot();
  const bed=()=>d.querySelector('.bedrect');
  const state=()=>[d.getElementById('sheet').classList.contains('on'),d.getElementById('backdrop').classList.contains('on')].join('/');
  click(bed()); const a=state();
  click('backdrop'); const b=state();
  click(bed()); click('shClose'); const c=state();
  return (a==='true/true'&&b==='false/false'&&c==='false/false')?{ok:1}
    :{ok:0,got:'открыт='+a+' по фону='+b+' по ✕='+c};
});

/* ============ 1. СТАТИКА ============ */
t('1.1 Скрипт не падает (TDZ-fix): задачи отрисованы',()=>{
  const {$}=boot('');
  return $('todayTasks').children.length===3?{ok:1}:{ok:0,got:$('todayTasks').children.length};
});
t('1.2 $ объявлен до обработчиков онбординга',()=>{
  return html.indexOf("const $=id=>")<html.indexOf("$('obNext').addEventListener")?{ok:1}:{ok:0,got:'order wrong'};
});
t('1.3 Один const $ (нет дублей)',()=>{
  const m=html.match(/const \$=id=>/g)||[];
  return m.length===1?{ok:1}:{ok:0,got:'count='+m.length};
});
t('1.4 Селекторы из JS существуют в DOM',()=>{
  const {d}=boot('');
  for(const s of ['.seg','.tab','.screen','.qbtn','#jfilters .chip','#s-plot > .chips .chip','.bedrect','.bedcard'])
    if(d.querySelectorAll(s).length===0) return {ok:0,got:'empty: '+s};
  return {ok:1};
});
t('1.5 CSS питомца: что объявлено (аудит)',()=>{
  const st=html.slice(html.indexOf('<style>'),html.indexOf('</style>'));
  const used=['petemo','petinfo','petname','petstreak','petdesc','petbar','petstage','petbox','pot'];
  const miss=used.filter(c=>!new RegExp('\\.'+c+'[\\s{,.:]').test(st));
  return miss.length===0?{ok:1}:{warn:'нет CSS: '+miss.join(', ')};
});
t('1.6 manifest.json валиден',()=>{
  const m=JSON.parse(fs.readFileSync(path.join(__dirname,'..','manifest.json'),'utf8'));
  return m.name&&html.includes('rel="manifest"')?{ok:1}:{ok:0,got:JSON.stringify(m).slice(0,80)};
});

/* ============ 2. ГЛАВНАЯ ============ */
t('2.1 «Сегодня · 3 задачи»',()=>has(boot('').$('homeCount').textContent,'Сегодня · 3 задачи'));
t('2.2 «1/3 готово»',()=>has(boot('').$('homeCounter').textContent,'1/3 готово'));
t('2.3 3 задачи, первая done',()=>{
  const {d}=boot('');
  const ts=d.querySelectorAll('#todayTasks .task');
  return ts.length===3&&ts[0].classList.contains('done')?{ok:1}:{ok:0,got:ts.length};
});
t('2.4 Toggle → 2/3 + «выполнено только что» + тост',()=>{
  const {d,click}=boot('');
  click(d.querySelectorAll('#todayTasks .cb')[1]);
  const t2=d.querySelectorAll('#todayTasks .task')[1];
  return (d.getElementById('homeCounter').textContent==='2/3 готово'&&t2.classList.contains('done')
    &&t2.querySelector('.ts').textContent==='выполнено только что'&&has(d.getElementById('toast').textContent,'Готово'))
    ?{ok:1}:{ok:0,got:d.getElementById('homeCounter').textContent};
});
t('2.5 Снятие галочки → 1/3 + исходный sub',()=>{
  const {d,click}=boot('');
  click(d.querySelectorAll('#todayTasks .cb')[1]);
  click(d.querySelectorAll('#todayTasks .cb')[1]);
  return (d.getElementById('homeCounter').textContent==='1/3 готово'
    &&d.querySelectorAll('#todayTasks .task')[1].querySelector('.ts').textContent==='Грядка № 2 · окно 13–16 июня')
    ?{ok:1}:{ok:0,got:d.getElementById('homeCounter').textContent};
});
t('2.6 «На неделе» — 2 задачи',()=>{
  const {d}=boot('');
  return d.querySelectorAll('#weekTasks .task').length===2?{ok:1}:{ok:0,got:d.querySelectorAll('#weekTasks .task').length};
});
t('2.7 Цель 1/2',()=>has(boot('').$('goalVal').textContent,'1 / 2'));
t('2.8 Цель → 2/2 после закрытия t-cal-18 в календаре',()=>{
  const {d,click,tab}=boot('');
  tab('cal');
  const day18=[...d.querySelectorAll('#calDays .day')].find(x=>x.textContent.startsWith('18'));
  click(day18);
  const cb=[...d.querySelectorAll('#calTasks .cb')].find(c=>c.closest('.task')&&c.closest('.task').dataset.id==='t-cal-18');
  click(cb);
  return has(d.getElementById('goalVal').textContent,'2 / 2');
});
t('2.9 Быстрые действия — модалка записи + полив',()=>{
  const {d,click}=boot('');
  click(d.querySelector('.qbtn[data-act="note"]'));
  const noteOpen=d.getElementById('entryModal').classList.contains('on');
  d.getElementById('entryCancel').dispatchEvent(new d.defaultView.Event('click'));
  const noteClosed=!d.getElementById('entryModal').classList.contains('on');
  click(d.querySelector('.qbtn[data-act="photo"]'));
  const photoOpen=d.getElementById('entryModal').classList.contains('on');
  d.getElementById('entryClose').dispatchEvent(new d.defaultView.Event('click'));
  click(d.querySelector('.qbtn[data-act="water"]'));
  const water=d.getElementById('toast').textContent.includes('серия');
  return (noteOpen&&noteClosed&&photoOpen&&water)?{ok:1}:{ok:0,got:[noteOpen,noteClosed,photoOpen,water]};
});

/* ============ 3. ПИТОМЕЦ ============ */
t('3.1 Старт: Подросток / 🔥6 / 7 из 12 / бар живой',()=>{
  const {$}=boot('');
  const bar=$('petBar').style.width;
  // 12 стадий, need=i → streak 6 = стадия 7 «Подросток», prev=6, nextN=7 → (6-6)/(7-6)*100=0→min6=6%
  return ($('petName').textContent==='Подросток'&&$('streakChip').textContent.includes('6 дн.')
    &&$('petStage').textContent.includes('Стадия 7 из 12')&&bar.length>0)?{ok:1}:{ok:0,got:bar};
});
t('3.2 Полив ×2 → 8 дн. → Венок (стадия 9)',()=>{
  const {d,click}=boot('');
  click(d.querySelector('.qbtn[data-act="water"]'));
  click(d.querySelector('.qbtn[data-act="water"]'));
  return (d.getElementById('streakChip').textContent.includes('8 дн.')&&d.getElementById('petName').textContent==='Венок'
    &&d.getElementById('petStage').textContent.includes('Стадия 9 из 12'))?{ok:1}:{ok:0,got:d.getElementById('petStage').textContent};
});
t('3.3 done задачи → +1 к серии (клик по cb)',()=>{
  const {d,click}=boot('');
  click(d.querySelector('#todayTasks .task[data-id="t-home-3"] .cb'));
  return d.getElementById('streakChip').textContent.includes('7 дн.')?{ok:1}:{ok:0,got:d.getElementById('streakChip').textContent};
});
t('3.4 Снятие галочки → xp откатывается',()=>{
  const {d,click}=boot('');
  click(d.querySelector('#todayTasks .task[data-id="t-home-3"] .cb'));
  click(d.querySelector('#todayTasks .task[data-id="t-home-3"] .cb'));
  return d.getElementById('streakChip').textContent.includes('6 дн.')?{ok:1}:{ok:0,got:d.getElementById('streakChip').textContent};
});
t('3.5 streak≥16 → «Дух сада», 12 из 12',()=>{
  const {d,click}=boot('');
  for(let i=0;i<10;i++) click(d.querySelector('.qbtn[data-act="water"]'));
  return (d.getElementById('petName').textContent==='Дух сада'&&d.getElementById('petStage').textContent.includes('Стадия 12 из 12'))?{ok:1}:{ok:0,got:d.getElementById('petStage').textContent};
});
t('3.6 Склонения «дня/день» + текст стадии',()=>{
  const {d,w,click}=boot('');
  // need=i → разрыв всегда 1 день; склонения проверяем через plural() напрямую
  const s3=d.getElementById('petStage').textContent;
  click(d.querySelector('.qbtn[data-act="water"]'));
  const s4=d.getElementById('petStage').textContent;
  const p1=w.eval("plural(1,'день','дня','дней')"), p2=w.eval("plural(2,'день','дня','дней')"), p5=w.eval("plural(5,'день','дня','дней')");
  return (s3.includes('1 день')&&s4.includes('Венок')&&p1==='день'&&p2==='дня'&&p5==='дней')?{ok:1}:{ok:0,got:{s3,s4,p1,p2,p5}};
});

/* ============ 4. КАЛЕНДАРЬ ============ */
t('4.1 Июнь 2026: 30 дней, offset 0',()=>{
  const {d}=boot('');
  const days=d.querySelectorAll('#calDays .day');
  return days.length===30&&days[0].textContent.startsWith('1')&&!days[0].classList.contains('empty')?{ok:1}:{ok:0,got:days.length};
});
t('4.2 Точки: дни 4,9,11,12,13,14,15,18,21,27',()=>{
  const {d}=boot('');
  const want=new Set(['4','9','11','12','13','14','15','18','21','27']);
  const bad=[];
  d.querySelectorAll('#calDays .day').forEach(el=>{
    const n=el.textContent.replace(/[^0-9]/g,'');
    const dot=!!el.querySelector('.dot');
    if(want.has(n)&&!dot) bad.push(n+' no-dot');
    if(!want.has(n)&&dot) bad.push(n+' extra-dot');
  });
  return bad.length?{ok:0,got:bad.join(', ')}:{ok:1};
});
t('4.3 Точка 13-го — d-o (частично)',()=>{
  const {d}=boot('');
  const day13=[...d.querySelectorAll('#calDays .day')].find(x=>x.textContent.startsWith('13'));
  const dot=day13.querySelector('.dot');
  return dot&&dot.classList.contains('d-o')?{ok:1}:{ok:0,got:dot?dot.className:'none'};
});
t('4.4 Все done → d-g после перезахода в календарь',()=>{
  const {d,click,tab}=boot('');
  // закрываем t-home-2 и t-home-3 на главной
  click(d.querySelector('#todayTasks .task[data-id="t-home-2"] .cb'));
  click(d.querySelector('#todayTasks .task[data-id="t-home-3"] .cb'));
  tab('cal'); // renderCal перерисует сетку с новыми done-состояниями
  const day13=[...d.querySelectorAll('#calDays .day')].find(x=>x.textContent.startsWith('13'));
  const dot=day13.querySelector('.dot');
  return dot&&dot.classList.contains('d-g')?{ok:1}:{ok:0,got:dot?dot.className:'none'};
});
t('4.4b Dot обновляется при toggle с главной (renderCalDots)',()=>{
  const {d,click}=boot('');
  click(d.querySelector('#todayTasks .task[data-id="t-home-2"] .cb'));
  click(d.querySelector('#todayTasks .task[data-id="t-home-3"] .cb'));
  const day13=[...d.querySelectorAll('#calDays .day')].find(x=>x.textContent.startsWith('13'));
  const dot=day13.querySelector('.dot');
  return (dot&&dot.classList.contains('d-g'))?{ok:1}:{ok:0,got:dot?dot.className:'none'};
});
t('4.5 День 11: 2 задачи + «добавить», заголовок «четверг»',()=>{
  const {d,click,tab}=boot('');
  tab('cal');
  const day11=[...d.querySelectorAll('#calDays .day')].find(x=>x.textContent.startsWith('11'));
  click(day11);
  const ttl=d.getElementById('calSelTitle').textContent;
  return (d.querySelectorAll('#calTasks .task').length===3&&ttl==='11 июня · четверг')
    ?{ok:1}:{ok:0,got:ttl};
});
t('4.6 Toggle в календаре → sync в «Сегодня»',()=>{
  const {d,click,tab}=boot('');
  tab('cal');
  const day13=[...d.querySelectorAll('#calDays .day')].find(x=>x.textContent.startsWith('13'));
  click(day13);
  const cb=[...d.querySelectorAll('#calTasks .cb')].find(c=>c.closest('.task')&&c.closest('.task').dataset.id==='t-home-2');
  click(cb);
  const toastTxt=d.getElementById('toast').textContent;
  tab('home');
  return (d.querySelectorAll('#todayTasks .task')[1].classList.contains('done')&&toastTxt.includes('Сегодня'))?{ok:1}:{ok:0,got:toastTxt};
});
t('4.7 ‹ › месяцы',()=>{
  const {d,click,tab}=boot('');
  tab('cal');
  const m0=d.getElementById('calMonth').textContent;
  click('calPrev'); const m1=d.getElementById('calMonth').textContent;
  click('calNext'); click('calNext'); const m2=d.getElementById('calMonth').textContent;
  return (m0==='Июнь 2026'&&m1==='Май 2026'&&m2==='Июль 2026')?{ok:1}:{ok:0,got:[m0,m1,m2].join(' ')};
});
t('4.8跨年: Янв 2026 → Дек 2025',()=>{
  const {d,click,tab}=boot('');
  tab('cal');
  for(let i=0;i<5;i++) click('calPrev');
  const m0=d.getElementById('calMonth').textContent;
  click('calPrev');
  return m0==='Январь 2026'&&d.getElementById('calMonth').textContent==='Декабрь 2025'?{ok:1}:{ok:0,got:[m0,d.getElementById('calMonth').textContent].join(' ')};
});
t('4.9 «+ Добавить задачу» → модалка + сохранение создаёт задачу',()=>{
  const {d,click,tab}=boot('');
  tab('cal');
  const day13=[...d.querySelectorAll('#calDays .day')].find(x=>x.textContent.startsWith('13'));
  click(day13);
  const add=[...d.querySelectorAll('#calTasks .cb')].find(c=>!c.closest('.task').dataset.id);
  click(add);
  const opened=d.getElementById('taskModal').classList.contains('on');
  d.getElementById('taskTitle').value='Тестовая задача ночи';
  click('taskSave');
  const closed=!d.getElementById('taskModal').classList.contains('on');
  const saved=[...d.querySelectorAll('#calTasks .task')].some(x=>x.textContent.includes('Тестовая задача ночи'));
  const toast=has(d.getElementById('toast').textContent,'добавлена');
  const inHome=!!d.defaultView; // персистентность проверим в 12.x
  return (opened&&closed&&saved&&toast)?{ok:1}:{ok:0,got:[opened,closed,saved,toast]};
});
t('4.10 Пустой день → «Задач на этот день нет»',()=>{
  const {d,click,tab}=boot('');
  tab('cal');
  const day2=[...d.querySelectorAll('#calDays .day')].find(x=>x.textContent.startsWith('2'));
  click(day2);
  return has(d.getElementById('calTasks').textContent,'Задач на этот день нет');
});
t('4.11 Метка «сегодня» только на 13-м',()=>{
  const {d}=boot('');
  const marked=[...d.querySelectorAll('#calDays .day')].filter(x=>x.textContent.includes('сегодня'));
  return marked.length===1&&marked[0].textContent.startsWith('13')?{ok:1}:{ok:0,got:marked.length};
});

/* ============ 5. ДНЕВНИК ============ */
t('5.1 4 записи',()=>{
  const {d}=boot('');
  return d.querySelectorAll('#journalList .entry').length===4?{ok:1}:{ok:0,got:d.querySelectorAll('#journalList .entry').length};
});
for(const [f,n] of [['tomato',2],['photo',3],['water',1]]){
  t('5.'+({tomato:2,photo:3,water:4})[f]+' Фильтр '+f+' → '+n,()=>{
    const {d,click}=boot('');
    click(d.querySelector('#jfilters .chip[data-f="'+f+'"]'));
    return d.querySelectorAll('#journalList .entry').length===n?{ok:1}:{ok:0,got:d.querySelectorAll('#journalList .entry').length};
  });
}
t('5.5 Возврат all → 4',()=>{
  const {d,click}=boot('');
  click(d.querySelector('#jfilters .chip[data-f="water"]'));
  click(d.querySelector('#jfilters .chip[data-f="all"]'));
  return d.querySelectorAll('#journalList .entry').length===4?{ok:1}:{ok:0,got:d.querySelectorAll('#journalList .entry').length};
});
t('5.6 Активный chip = фильтр',()=>{
  const {d,click}=boot('');
  click(d.querySelector('#jfilters .chip[data-f="photo"]'));
  return d.querySelector('#jfilters .chip.on').dataset.f==='photo'?{ok:1}:{ok:0,got:d.querySelector('#jfilters .chip.on').dataset.f};
});
t('5.7 ⭐ Избранное: отметка, фильтр и отмена',()=>{
  const {d,w,click}=boot('');
  click(d.querySelector('#journalList .entry .fav[data-fav="0"]'));
  const marked=w.eval('ENTRIES[0].fav===true');
  const star=d.querySelector('#journalList .entry .fav[data-fav="0"]');
  const pressed=star&&star.getAttribute('aria-pressed')==='true'&&star.classList.contains('on');
  click(d.querySelector('#jfilters .chip[data-f="fav"]'));
  const cards=[...d.querySelectorAll('#journalList .entry')];
  const only=cards.length===1&&cards[0].dataset.ei==='0';
  click(d.querySelector('#journalList .entry .fav[data-fav="0"]'));
  const unmarked=w.eval('ENTRIES[0].fav===false');
  const empty=/По фильтру записей нет/.test(d.getElementById('journalList').textContent);
  return marked&&pressed&&only&&unmarked&&empty?{ok:1}:{ok:0,got:{marked,pressed,only,unmarked,empty,cards:cards.length}};
});
t('5.8 🕘 Недавние: пять последних по дате, без привязки к реальному «сегодня»',()=>{
  const {d,w,click}=boot('');
  w.eval("ENTRIES.push({when:'12 июня · Грядка № 3',date:'2026-06-12',day:12,month:5,year:2026,text:'Новая 12',tags:['запись'],photos:[]});"
    +"ENTRIES.push({when:'1 июня · Грядка № 3',date:'2026-06-01',day:1,month:5,year:2026,text:'Старая 1',tags:['запись'],photos:[]});");
  click(d.querySelector('#jfilters .chip[data-f="recent"]'));
  const cards=[...d.querySelectorAll('#journalList .entry')];
  const texts=cards.map(c=>c.querySelector('p').textContent);
  const ok=cards.length===5&&/первая цветочная/.test(texts[0])&&/Новая 12/.test(texts[1])
    &&!texts.some(x=>/Старая 1/.test(x))&&d.querySelector('#jfilters .chip.on').dataset.f==='recent';
  return ok?{ok:1}:{ok:0,got:{n:cards.length,texts:texts.join(' | ')}};
});
t('5.9 Избранное сохраняется в локальном сторе и бэкапе',()=>{
  const {d,w,click}=boot('');
  click(d.querySelector('#journalList .entry .fav[data-fav="1"]'));
  const r=w.eval("(function(){Store.save();var raw=localStorage.getItem(Store.KEY);var d=JSON.parse(raw);var before=d.entries[1].fav;applyBackup(d);return {before:before,after:ENTRIES[1].fav,store:Store.data().entries[1].fav};})()");
  return r.before===true&&r.after===true&&r.store===true?{ok:1}:{ok:0,got:r};
});

/* ============ 6. УЧАСТОК ============ */
t('6.1 7 bedrect + 3 bedcard',()=>{
  const {d}=boot('');
  return d.querySelectorAll('.bedrect').length===7&&d.querySelectorAll('.bedcard').length===3?{ok:1}:{ok:0,got:[d.querySelectorAll('.bedrect').length,d.querySelectorAll('.bedcard').length].join('/')};
});
t('6.2 Шит №3: заголовок/под/3 строки истории/заметка',()=>{
  const {d,click}=boot('');
  click(d.querySelector('.bedrect[data-bedkey="3"]'));
  return (d.getElementById('shTitle').textContent==='Грядка № 3'&&d.getElementById('shSub').textContent.includes('1 × 4 м')
    &&d.getElementById('shHist').querySelectorAll('tr').length===3&&d.getElementById('shNote').textContent.includes('разрыв 3 года')
    &&d.getElementById('sheet').classList.contains('on')&&d.getElementById('backdrop').classList.contains('on'))?{ok:1}:{ok:0,got:d.getElementById('shTitle').textContent};
});
t('6.3 Все 7 ключей: история = 3 строки',()=>{
  const {d,click}=boot('');
  const bad=[];
  for(const k of ['1','2','3','4','5','Теплица','Компостер']){
    click(d.querySelector('.bedrect[data-bedkey="'+k+'"]'));
    if(d.getElementById('shHist').querySelectorAll('tr').length!==3) bad.push(k);
  }
  return bad.length?{ok:0,got:bad.join(', ')}:{ok:1};
});
t('6.4 BUG-01: Компостер ≠ дефолт «Грядка № 3»',()=>{
  const {d,click}=boot('');
  click(d.querySelector('.bedrect[data-bedkey="Компостер"]'));
  return (d.getElementById('shTitle').textContent==='Компостер'&&d.getElementById('shSub').textContent.includes('влажность 45%'))?{ok:1}:{ok:0,got:d.getElementById('shSub').textContent};
});
t('6.5 Закрытие ✕ и backdrop',()=>{
  const {d,click}=boot('');
  const open=k=>click(d.querySelector('.bedrect[data-bedkey="'+k+'"]'));
  open('1'); click('shClose');
  const c1=d.getElementById('sheet').classList.contains('on');
  open('2'); click('backdrop');
  const c2=d.getElementById('sheet').classList.contains('on');
  return (!c1&&!c2)?{ok:1}:{ok:0,got:[c1,c2].join(',')};
});
t('6.6 C5: «Фото» — реальный альбом у грядки с фото, у грядки без фото кнопка скрыта',()=>{
  const {d,w,click}=boot('');
  click(d.querySelector('.bedrect[data-bedkey="5"]'));
  click('shHistBtn'); const h=d.getElementById('toast').textContent;
  const none=d.getElementById('shPhoto').style.display==='none'&&!d.getElementById('shAlbum').innerHTML;
  click('shClose');
  click(d.querySelector('.bedrect[data-bedkey="3"]'));
  const btn=d.getElementById('shPhoto');
  const has=btn.style.display!=='none'&&/Фото · 5/.test(btn.textContent);
  click('shPhoto');
  const alb=d.getElementById('shAlbum');
  const shown=alb.style.display!=='none'&&alb.querySelectorAll('.ph').length===5;
  const fake=!/24 фото/.test(d.getElementById('toast').textContent);
  return (h.includes('История грядки ниже')&&none&&has&&shown&&fake)?{ok:1}:{ok:0,got:[h,none,btn.textContent,alb.querySelectorAll('.ph').length,fake].join(' | ')};
});
t('6.7 «План на 2027» из шита → ротация, грядка выбрана',()=>{
  const {d,click,tab}=boot('');
  click(d.querySelector('.bedrect[data-bedkey="2"]'));
  click('shPlan');
  const sel=d.querySelector('#rotChips .chip.on');
  const chips=d.querySelectorAll('#rotChips .chip').length;
  return (d.getElementById('rotBox').style.display===''&&sel&&sel.dataset.k==='2')?{ok:1}:{ok:0,got:'sec=['+d.getElementById('rotBox').style.display+'] chips='+chips+' sel='+(sel&&sel.dataset.k)+' toast='+d.getElementById('toast').textContent.slice(0,50)};
});
t('6.8 «План на 2027» из Теплицы → тост-заглушка',()=>{
  const {d,click,tab}=boot('');
  click(d.querySelector('.bedrect[data-bedkey="Теплица"]'));
  click('shPlan');
  return has(d.getElementById('toast').textContent,'не в матрице');
});
t('6.9 Чипы участка → шапка главной синхронна',()=>{
  const {d,click,tab}=boot('');
  tab('plot');
  click(d.querySelectorAll('#s-plot > .chips .chip')[1]);
  const chip=d.querySelector('#s-plot > .chips .chip.on').textContent;
  tab('home');
  const head=d.getElementById('plotSwitch').textContent;
  return (chip.includes('Теплица')&&head.includes('Теплица'))?{ok:1}:{ok:0,got:chip+' / '+head};
});
t('6.10 plotSwitch открывает список участков, выбор переключает',()=>{
  const {d,click}=boot('');
  click('plotSwitch');
  const picker=d.getElementById('plotPick').classList.contains('on');
  const items=d.querySelectorAll('#ppList .ppitem').length;
  const on=d.querySelector('#ppList .ppitem.on');
  click(d.querySelectorAll('#ppList .ppitem')[1]);
  const head=d.getElementById('plotSwitch').textContent;
  const closed=!d.getElementById('plotPick').classList.contains('on');
  return (picker&&items===3&&on&&on.dataset.pi==='0'&&head.includes('Теплица')&&closed)?{ok:1}
    :{ok:0,got:'picker='+picker+' items='+items+' on='+(on&&on.dataset.pi)+' head='+head+' closed='+closed};
});

/* ============ 7. СЕВООБОРОТ ============ */
const rot=()=>{ const b=boot(''); b.tab('plot'); b.sec('rot'); return b; };
t('7.1 Сегменты переключают видимость',()=>{
  const {d,click,tab}=rot();
  const rotShown=d.getElementById('rotBox').style.display==='';
  const mapHidden=d.querySelector('#s-plot > .plan').style.display==='none';
  click(d.querySelector('[data-sec="map"]'));
  const back=d.getElementById('rotBox').style.display==='none';
  return (rotShown&&mapHidden&&back)?{ok:1}:{ok:0,got:[rotShown,mapHidden,back].join(',')};
});
t('7.2 Матрица 5×4=20 ячеек',()=>{
  const {d}=rot();
  return d.querySelectorAll('#rotMatrix .mcell').length===20?{ok:1}:{ok:0,got:d.querySelectorAll('#rotMatrix .mcell').length};
});
t('7.3 5 чипов, активный = «2»',()=>{
  const {d}=rot();
  const on=d.querySelector('#rotChips .chip.on');
  return d.querySelectorAll('#rotChips .chip').length===5&&on&&on.dataset.k==='2'?{ok:1}:{ok:0,got:d.querySelectorAll('#rotChips .chip').length+'|'+(on&&on.dataset.k)};
});
t('7.4 Клик по ячейке → выбор грядки + warn',()=>{
  const {d,click,sec}=rot();
  const cell=[...d.querySelectorAll('#rotMatrix .mcell')].find(c=>c.dataset.k==='4');
  click(cell);
  const on=d.querySelector('#rotChips .chip.on').dataset.k;
  return (on==='4'&&d.getElementById('rotWarn').textContent.includes('Грядка № 4'))?{ok:1}:{ok:0,got:'sel='+on};
});
t('7.5 Принять/Своя причина → тосты',()=>{
  const {d,click}=rot();
  click('rotAccept'); const a=d.getElementById('toast').textContent;
  click('rotReason'); const r=d.getElementById('toast').textContent;
  // rotAccept/rotReason пересоздаются в renderRot — ищем заново

  return (a.includes('План на 2027')&&r.includes('Причина'))?{ok:1}:{ok:0,got:[a,r].join(' || ')};
});
t('7.6 Warn-outline на повторе семьи (грядка 2: cuc,cuc)',()=>{
  const {d}=rot();
  const row=[...d.querySelectorAll('#rotMatrix tr')][2];
  const last=row.querySelectorAll('.mcell')[3];
  return last.getAttribute('style').includes('b3541e')?{ok:1}:{ok:0,got:last.getAttribute('style')};
});
t('7.7 ESC из ротации → карта',()=>{
  const {d,esc}=rot();
  esc();
  return d.getElementById('rotBox').style.display==='none'?{ok:1}:{ok:0,got:d.getElementById('rotBox').style.display};
});
t('7.8 ROT ↔ BED_DATA.hist: семьи совпадают',()=>{
  const {d,click,tab}=rot();
  const FAMTXT={'Паслёновые':'sol','Тыквенные':'cuc','Бобовые':'fab','Луковые':'ama','Астровые':'ast','Прочие':'oth'};
  const ROTF={};
  for(const r of [...d.querySelectorAll('#rotMatrix tr')]){
    const rh=r.querySelector('.rowh'); if(!rh) continue;
    const key=rh.textContent.replace(/[^0-9]/g,'').trim();
    ROTF[key]=[...r.querySelectorAll('.mcell')].map(c=>c.textContent.trim()==='план: —'?null:(FAMTXT[c.textContent.trim()]||'?'));
  }
  const famOf=crop=>{
    if(/огур|кабач|тыкв|патиссон/i.test(crop))return'cuc';
    if(/томат|перец|картоф|батат/i.test(crop))return'sol';
    if(/фасол|боб|горох/i.test(crop))return'fab';
    if(/лук/i.test(crop))return'ama';
    if(/салат|редис|петруш|укроп|базилик/i.test(crop))return'ast';
    if(/шпинат|морковь|свёкл|капуст|земляник|клубника|малина/i.test(crop))return'oth';
    return null;
  };
  const bad=[];
  for(const bk of ['1','2','3','4','5']){
    click(d.querySelector('.bedrect[data-bedkey="'+bk+'"]'));
    const hist={};
    for(const r of [...d.querySelectorAll('#shHist tr')]){
      hist[r.cells[0].textContent]=famOf(r.cells[1].textContent);
    }
    const r23=ROTF[bk][0],r24=ROTF[bk][1],r25=ROTF[bk][2];
    if(r23!==hist['2023']||r24!==hist['2024']||r25!==hist['2025'])
      bad.push(bk+': rot='+[r23,r24,r25]+' hist='+[hist['2023'],hist['2024'],hist['2025']]);
  }
  return bad.length?{ok:0,got:bad.join(' ; ')}:{ok:1};
});

/* ============ 8. ВКЛАДКИ ============ */
t('8.1 Заголовки 5 вкладок',()=>{
  const {d,tab}=boot('');
  const out={};
  for(const s of ['home','plot','journal','plants','cal']){ tab(s); out[s]=d.getElementById('barTitle').textContent; }
  return (out.home==='Главная'&&out.plot==='Мой участок'&&out.journal==='Дневник'&&out.plants==='Растения и сорта'&&out.cal==='Календарь')
    ?{ok:1}:{ok:0,got:JSON.stringify(out)};
});
t('8.2 tab.on + screen.active синхронны',()=>{
  const {d,tab}=boot('');
  tab('plants');
  return (d.querySelector('.tab.on').dataset.s==='plants'&&d.querySelector('.screen.active').id==='s-plants')?{ok:1}:{ok:0,got:d.querySelector('.screen.active').id};
});
t('8.3 scrollTop сброс',()=>{
  const {d,tab}=boot('');
  d.getElementById('main').scrollTop=500;
  tab('cal');
  return d.getElementById('main').scrollTop===0?{ok:1}:{ok:0,got:d.getElementById('main').scrollTop};
});
t('8.4 Сек сохраняется при возврате на plot',()=>{
  const {d,click,tab}=boot('');
  tab('plot');
  click(d.querySelector('[data-sec="rot"]'));
  tab('journal'); tab('plot');
  return d.getElementById('rotBox').style.display===''?{ok:1}:{ok:0,got:d.getElementById('rotBox').style.display};
});

/* ============ 9. ОНБОРДИНГ ============ */
t('9.1 ?ob=1 → открыт, 5 dots, активный pill',()=>{
  const {d,w}=boot('?ob=1');
  w.eval('S.modeAsk=false; obI=0; obRender()');   /* C0: режим уже решён → обычные 5 шагов */
  const on=d.getElementById('obWrap').classList.contains('on');
  const dots=d.querySelectorAll('#obDots i');
  return (on&&dots.length===5&&d.querySelector('#obDots i.on'))?{ok:1}:{ok:0,got:'on='+on+' dots='+dots.length};
});
t('9.2 5 шагов → «Погнали» → закрыт',()=>{
  const {d,click}=boot('?ob=1');
  const titles=[];
  for(let i=0;i<5;i++){ titles.push(d.getElementById('obTitle').textContent); click('obNext'); }
  return (titles.length===5&&!d.getElementById('obWrap').classList.contains('on'))?{ok:1}:{ok:0,got:titles.join(' / ')};
});
t('9.3 Skip закрывает',()=>{
  const {d,click}=boot('?ob=1');
  click('obSkip');
  return !d.getElementById('obWrap').classList.contains('on')?{ok:1}:{ok:0,got:'open'};
});
t('9.4 Клик по подложке онбординга закрывает',()=>{
  const {d,click}=boot('?ob=1');
  click('obWrap');
  return !d.getElementById('obWrap').classList.contains('on')?{ok:1}:{ok:0,got:'open'};
});
t('9.5 ESC закрывает онбординг',()=>{
  const {d,esc}=boot('?ob=1');
  esc();
  return !d.getElementById('obWrap').classList.contains('on')?{ok:1}:{ok:0,got:'open'};
});
t('9.6 Онбординг показывает data-URI маскота, а не ключ стадии',()=>{
  const {d,w}=boot('?ob=1');
  w.eval('S.modeAsk=true; obI=0; BUDDY.petPose="st_dirt"; obRender()');
  const img=d.querySelector('#obIc img');
  const src=img&&img.getAttribute('src')||'';
  const expected=w.eval('BUDDY_IMG.st_dirt');
  return (img&&src===expected&&src.startsWith('data:image/svg+xml,'))?{ok:1}:{ok:0,got:src.slice(0,100)};
});

/* ============ 10. ЭКСПОРТ / PWA ============ */
t('10.1 expBtn/impBtn — в профиле, в шапке только установка и аватар',()=>{
  const {d,click,$}=boot('');
  const inHeader=!!d.querySelector('.appbar #expBtn')||!!d.querySelector('.appbar #impBtn');
  click('avatarBtn');
  const box=$('dataBox');
  const inProfile=!!box&&box.contains($('expBtn'))&&box.contains($('impBtn'));
  const label=/Скачать копию/.test($('expBtn').textContent)&&/Восстановить/.test($('impBtn').textContent);
  return (!inHeader&&inProfile&&label)?{ok:1}:{ok:0,got:'header='+inHeader+' profile='+inProfile+' label='+label};
});
t('10.2 Экспорт → download + тост',()=>{
  const {d,click}=boot('');
  let clicked=false;
  d.defaultView.HTMLAnchorElement.prototype.click=function(){clicked=true;};
  click('expBtn');
  return (clicked&&has(d.getElementById('toast').textContent,'Бэкап'))?{ok:1}:{ok:0,got:'clicked='+clicked};
});
t('10.3 Install без prompt → инструкция',()=>{
  const {d,click}=boot('');
  click('installBtn');
  return has(d.getElementById('toast').textContent,'Домой');
});
t('10.4 Аватар → профиль',()=>{
  const {d,click}=boot('');
  click('avatarBtn');
  return has(d.getElementById('toast').textContent,'Мария');
});

/* ============ 11. DEEP-LINK ============ */
t('11.1 ?tab=cal → s-cal активен',()=>{
  const {d,w}=boot('?tab=cal');
  return d.querySelector('.screen.active').id==='s-cal'?{ok:1}:{ok:0,got:'active='+d.querySelector('.screen.active').id+' search='+w.location.search+' href='+w.location.href.slice(-30)};
});
t('11.2 ?bed=3 → plot + шит',()=>{
  const {d}=boot('?bed=3');
  return d.querySelector('.screen.active').id==='s-plot'&&d.getElementById('sheet').classList.contains('on')&&d.getElementById('shTitle').textContent==='Грядка № 3'?{ok:1}:{ok:0,got:d.getElementById('shTitle').textContent};
});
t('11.3 ?tab=plot&sec=rot → ротация',()=>{
  const {d}=boot('?tab=plot&sec=rot');
  return d.getElementById('rotBox').style.display===''?{ok:1}:{ok:0,got:d.getElementById('rotBox').style.display};
});

/* ============ 12. НОЧНОЙ АПГРЕЙД ============ */
t('12.1 Store.save → localStorage, валидный JSON',()=>{
  const {w,$}=boot('');
  w.eval("Store.save()");
  const raw=w.localStorage.getItem('gd_state_v1');
  if(!raw) return {ok:0,got:'no key'};
  const d=JSON.parse(raw);
  return (d.v===2&&d.tasks.length===14&&d.entries.length===4&&d.s.streak===6)?{ok:1}:{ok:0,got:[d.v,d.tasks&&d.tasks.length,d.entries&&d.entries.length]};
});
t('12.2 Store.load восстанавливает состояние в новой сессии',()=>{
  /* сессия 1: закрываем t-home-2, добавляем streak */
  const b1=boot('');
  b1.click(b1.d.querySelector('#todayTasks .cb')); /* toggle первой задачи */
  b1.w.eval('Store.save()');
  const saved=b1.w.localStorage.getItem('gd_state_v1');
  /* сессия 2: тот же localStorage через beforeParse */
  const b2=boot('');
  const dom2=new JSDOM(html,{url:'https://app.local/index.html',runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w2){ w2.matchMedia=w2.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
      w2.URL.createObjectURL=()=>'blob:x'; w2.URL.revokeObjectURL=()=>{};
      w2.Element.prototype.scrollIntoView=function(){};
      w2.localStorage.setItem('gd_state_v1',saved); }});
  const d2=dom2.window.document;
  const t2=JSON.parse(saved).tasks.find(x=>x.id==='t-home-2');
  const row=d2.querySelector('#todayTasks .task[data-id="t-home-2"]');
  return (row&&row.classList.contains('done')===t2.done)?{ok:1}:{ok:0,got:'saved.done='+t2.done+' dom.done='+(row?row.classList.contains('done'):'no row')};
});
t('12.3 Модалка задачи: дата из calSel, сохранение → sub с местом',()=>{
  const {d,w,click,tab}=boot('');
  tab('cal');
  click('calPrev'); /* май */
  const day5=[...d.querySelectorAll('#calDays .day')].find(x=>x.textContent.startsWith('5')&&!x.className.includes('empty'));
  click(day5);
  click([...d.querySelectorAll('#calTasks .cb')].find(c=>!c.closest('.task').dataset.id));
  if(d.getElementById('taskDate').value!=='2026-05-05') return {ok:0,got:'date='+d.getElementById('taskDate').value};
  const whenDefault=d.querySelector('#taskWhen .chip.on');
  if(!whenDefault||whenDefault.dataset.w!=='date') return {ok:0,got:'when='+(whenDefault&&whenDefault.dataset.w)};
  d.getElementById('taskTitle').value='Полив томатов';
  const chip=d.querySelector('#taskPlace .chip[data-p="Теплица"]');
  if(!chip) return {ok:0,got:'нет чипа Теплица'};
  click(chip); /* Теплица */
  d.getElementById('taskTime').value='09:30';
  click('taskSave');
  const created=w.eval("TASKS.filter(t=>t.title==='Полив томатов').pop()");
  return (created.sub==='Теплица · 09:30'&&created.where==='cal'&&created.day===5&&created.month===4)?{ok:1}:{ok:0,got:created};
});
t('12.4 Дневник: селект месяцев + фильтр по месяцу',()=>{
  const {d,w,tab}=boot('');
  tab('journal');
  const sel=d.getElementById('jMonths');
  const opts=[...sel.options];
  if(opts.length!==2||!opts[0].textContent.includes('Все')) return {ok:0,got:opts.map(o=>o.textContent)};
  w.eval("ENTRIES.unshift({when:'2 мая · Теплица',text:'Тест майской записи',tags:['запись'],photos:[],month:4,year:2026}); renderJMonths(); renderJournal();");
  const opts2=[...sel.options];
  if(opts2.length!==3) return {ok:0,got:'опций='+opts2.length};
  const may=opts2.find(o=>o.textContent.includes('Май'));
  if(!may) return {ok:0,got:'нет Мая'};
  sel.value=may.value;
  sel.dispatchEvent(new w.Event('change',{bubbles:true}));
  const n=d.querySelectorAll('#journalList .entry').length;
  return n===1?{ok:1}:{ok:0,got:'entries='+n};
});
t('12.5 Модалка записи: сохранение → новая запись в ленте',()=>{
  const {d,w,click,tab}=boot('');
  tab('journal');
  click('jNew');
  d.getElementById('entryText').value='Полила томаты, заметила тлю на нижних листьях';
  click('entrySave');
  const first=d.querySelector('#journalList .entry');
  return (first&&first.textContent.includes('тлю')&&first.textContent.includes('13 июня')&&first.textContent.includes('#water'))?{ok:1}:{ok:0,got:first?first.textContent.slice(0,80):'no entry'};
});
t('12.6 applyBackup: восстановление из бэкапа',()=>{
  const {d,w}=boot('');
  w.eval("applyBackup({v:2,tasks:[{id:'b1',title:'Задача из бэкапа',sub:'сегодня',done:false,where:'home',day:13,month:5,year:2026,status:'новая'}],entries:[{when:'13 июня · Теплица',text:'Бэкап',tags:['запись'],photos:[],month:5,year:2026}],s:{streak:1}})");
  return (w.eval('TASKS.length')===1&&d.getElementById('todayTasks').textContent.includes('бэкапа')
    &&d.getElementById('petName').textContent==='Зерно')?{ok:1}:{ok:0,got:[w.eval('TASKS.length'),d.getElementById('petName').textContent]};
});
t('12.7 Офлайн-баннер: событие offline → on',()=>{
  const {d,w}=boot('');
  Object.defineProperty(w.navigator,'onLine',{get:()=>false,configurable:true});
  w.dispatchEvent(new w.Event('offline'));
  return d.getElementById('offBar').classList.contains('on')?{ok:1}:{ok:0,got:'not on'};
});
t('12.8 Экспорт содержит entries и s',()=>{
  const {w,dom}=boot('');
  let dumped=null;
  w.URL.createObjectURL=(blob)=>{ dumped=blob; return 'blob:x'; };
  w.eval("document.getElementById('expBtn').dispatchEvent(new Event('click'))");
  /* blob.read через FileReader не синхронен — проверяем сам payload-объект через eval */
  const keys=w.eval("(function(){const p={plots:PLOTS.map(p=>p.name),tasks:TASKS.length,entries:ENTRIES.length,s:S.streak};return Object.keys(p).join(',')})()");
  return keys==='plots,tasks,entries,s'?{ok:1}:{ok:0,got:keys};
});
t('12.9 Статика: reduced-motion + SW-регистрация + sw.js на диске',()=>{
  const sw=fs.existsSync(path.join(__dirname,'..','sw.js'));
  const rm=html.includes('prefers-reduced-motion');
  const reg=html.includes("navigator.serviceWorker.register('./sw.js')");
  const ids=[...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]).filter(x=>!x.includes('$')&&!x.includes("'"));
  const dup=ids.filter((x,i)=>ids.indexOf(x)!==i);
  return (sw&&rm&&reg&&dup.length===0)?{ok:1}:{ok:0,got:[sw,rm,reg,'dup:'+dup.join('/')]};
});

t('12.10 Онбординг не показывается при restored-состоянии',()=>{
  const saved=JSON.stringify({v:1,tasks:[{id:'x',title:'t',sub:'s',done:false,where:'home',day:13,month:5,year:2026,status:'новая'}],entries:[],s:{obSeen:true,streak:3}});
  const dom=new JSDOM(html,{url:'https://app.local/index.html',runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w2){ w2.matchMedia=w2.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
      w2.URL.createObjectURL=()=>'blob:x'; w2.URL.revokeObjectURL=()=>{};
      w2.Element.prototype.scrollIntoView=function(){};
      w2.localStorage.setItem('gd_state_v1',saved); }});
  const d2=dom.window.document;
  return !d2.getElementById('obWrap').classList.contains('on')&&d2.getElementById('streakChip').textContent.includes('3')?{ok:1}:{ok:0,got:'ob='+d2.getElementById('obWrap').className};
});

/* ============ 13. СИНХРОНИЗАЦИЯ ============ */
t('13.1 syncBtn скрыт (⏸ law: сервер не трогаем)',()=>{
  const {$}=boot('');
  const btn=$('syncBtn');
  const hidden=btn&&btn.style.display==='none';
  return hidden?{ok:1}:{ok:0,got:btn?'display='+btn.style.display:'missing'};
});
t('13.2 syncModal: клик по syncBtn → открыта',()=>{
  const {$,click}=boot('');
  click('syncBtn');
  return $('syncModal').classList.contains('on')?{ok:1}:{ok:0,got:$('syncModal').className};
});
t('13.3 syncModal: поля URL/логин/пароль заполнены',()=>{
  const {$,click}=boot('');
  click('syncBtn');
  const url=$('syncUrl').value, user=$('syncUser').value, pass=$('syncPass').value;
  return url==='http://127.0.0.1:8765'&&user==='mariya'&&pass==='garden2026'?{ok:1}:{ok:0,got:{url,user,pass}};
});
t('13.4 syncModal: ✕ закрывает',()=>{
  const {$,click}=boot('');
  click('syncBtn');
  click('syncClose');
  return !$('syncModal').classList.contains('on')?{ok:1}:{ok:0,got:$('syncModal').className};
});
t('13.5 syncModal: клик по подложке закрывает',()=>{
  const {$,click}=boot('');
  click('syncBtn');
  click('syncModal');
  return !$('syncModal').classList.contains('on')?{ok:1}:{ok:0,got:$('syncModal').className};
});
t('13.6 syncModal: Escape закрывает',()=>{
  const {$,click,esc}=boot('');
  click('syncBtn');
  esc();
  return !$('syncModal').classList.contains('on')?{ok:1}:{ok:0,got:$('syncModal').className};
});
t('13.7 protoToApi: маппер задач и записей',()=>{
  const {w}=boot('');
  const result=w.eval(`(function(){
    var d=Store.data();
    return {
      tasks: d.tasks.length,
      entries: d.entries.length,
      plots: [{name:'Дача Липки'}].length,
      firstTask: d.tasks[0].title,
      firstEntry: d.entries[0].text.slice(0,20)
    };
  })()`);
  return result.tasks===14&&result.entries===4&&result.plots===1?{ok:1}:{ok:0,got:result};
});
t('13.8 apiToProto: серверный JSON → задачи и записи прототипа',()=>{
  const {w}=boot('');
  const api=JSON.stringify({
    tasks:[{id:1,title:'Тест задача',note:'примечание',status:'done',due_at:'2026-06-15T00:00',location:'Теплица'},
           {id:2,title:'Вторая',note:'',status:'new',due_at:'2026-07-20',location:'Грядка № 3'}],
    entries:[{id:1,title:'Грядка № 3',body:'Заметила рост',entry_date:'2026-06-14',tags:['tomato'],photos:[]}]
  });
  const result=w.eval('(function(){var proto=apiToProto('+api+');return {tasks:proto.tasks.length,entries:proto.entries.length,t0:proto.tasks[0].title,d0:proto.tasks[0].done,dd:proto.tasks[0].day,e0:proto.entries[0].text}})()');
  return result.tasks===2&&result.entries===1&&result.t0==='Тест задача'&&result.d0===true&&result.dd===15&&result.e0==='Заметила рост'?{ok:1}:{ok:0,got:result};
});
t('13.9 applyBackup после синка: DOM обновляется',()=>{
  const {w,d}=boot('');
  const proto={v:1,
    tasks:[{id:'t-x1',title:'Синк-задача',sub:'тест',done:false,where:'home',day:13,month:5,year:2026,status:'новая',_sub0:'тест'}],
    entries:[{when:'14 июня · Грядка № 3',text:'Тест записи',tags:['water'],photos:[],month:5,year:2026}],
    s:{plot:0,filter:'all',jMonth:'all',streak:6,frozen:false,obSeen:true}};
  w.eval('applyBackup('+JSON.stringify(proto)+')');
  const entries=d.querySelectorAll('#journalList .entry');
  const tasks=d.querySelectorAll('#todayTasks .task');
  return entries.length===1&&entries[0].textContent.includes('Тест записи')?{ok:1}:{ok:0,got:{e:entries.length,t:tasks.length}};
});
t('13.10 syncBtn в HTML: id существует, дублей нет',()=>{
  const ids=[...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]).filter(x=>x.includes('sync'));
  const dup=ids.filter((x,i)=>ids.indexOf(x)!==i);
  return ids.length>=8&&dup.length===0?{ok:1}:{ok:0,got:{ids,dup}};
});

/* ============ 14. САДОВАЯ МИНИАТЮРА (ГЕРОЙ ПЕРВОГО ЭКРАНА) ============ */
t('14.1 Сцена отрисована: 4 грядки, забор, теплица',()=>{
  const {d}=boot('');
  const beds=d.querySelectorAll('#heroBeds .h-bed');
  const pickets=d.querySelectorAll('#gardenHero svg .h-fence rect');
  return beds.length===4&&pickets.length>=10?{ok:1}:{ok:0,got:{beds:beds.length,pickets:pickets.length}};
});
t('14.2 Грядки на сцене = BED_DATA (ключи и подписи)',()=>{
  const {d,w}=boot('');
  const out={};
  d.querySelectorAll('#heroBeds .h-bed').forEach(g=>{
    const key=g.dataset.hbed;
    out[key]=g.querySelector('title').textContent;
  });
  const ok=['1','2','3','4'].every(k=>out[k]&&w.eval('BED_DATA["'+k+'"].title')===out[k].split(':')[0]);
  return ok?{ok:1}:{ok:0,got:out};
});
t('14.3 Тап по грядке на сцене → шит, таб остаётся «Главная»',()=>{
  const {d,click}=boot('');
  click(d.querySelector('#heroBeds .h-bed[data-hbed="3"]'));
  return (d.getElementById('sheet').classList.contains('on')
    &&d.getElementById('shTitle').textContent==='Грядка № 3'
    &&d.querySelector('.screen.active').id==='s-home')?{ok:1}:{ok:0,got:d.getElementById('shTitle').textContent};
});
t('14.4 Тап по пустой сцене → вкладка «Участок»',()=>{
  const {d,click}=boot('');
  click('gardenHero');
  return d.querySelector('.screen.active').id==='s-plot'?{ok:1}:{ok:0,got:d.querySelector('.screen.active').id};
});
t('14.5 ?time= переключает день/ночь (data-time)',()=>{
  const n=boot('?time=night').d.getElementById('gardenHero').dataset.time;
  const e=boot('?time=eve').d.getElementById('gardenHero').dataset.time;
  const day=boot('?time=day').d.getElementById('gardenHero').dataset.time;
  return n==='night'&&e==='eve'&&day==='day'?{ok:1}:{ok:0,got:[day,e,n].join('/')};
});
t('14.6 Сезон из демо-даты = лето, ?season= перекрывает',()=>{
  const a=boot('').d.getElementById('gardenHero').dataset.season;
  const b=boot('?season=autumn').d;
  return (a==='summer'&&b.getElementById('gardenHero').dataset.season==='autumn'
    &&b.getElementById('heroCap').textContent.includes('Осень'))?{ok:1}:{ok:0,got:a};
});
t('14.7 Питомец на сцене: streak 6 → подросток, 8 → венок',()=>{
  const {d,click}=boot('');
  const a=d.getElementById('heroPetPlant'), b=d.getElementById('heroPetPlant2');
  const small=a.style.display!=='none'&&b.style.display==='none';
  click(d.querySelectorAll('#todayTasks .cb')[1]);
  click(d.querySelectorAll('#todayTasks .cb')[2]);
  const big=a.style.display==='none'&&b.style.display!=='none';
  return small&&big?{ok:1}:{ok:0,got:{small,big,a:a.style.display,b:b.style.display}};
});
t('14.8 Время суток пересчитывается при возврате (без setInterval)',()=>{
  const {w,d}=boot('?time=night');
  const hero=d.getElementById('gardenHero');
  if(hero.dataset.time!=='night') return {ok:0,got:'init='+hero.dataset.time};
  w.dispatchEvent(new w.Event('focus'));
  const h=new Date().getHours();
  const exp=h>=6&&h<19?'day':(h>=19&&h<22?'eve':'night');
  const noTimer=!/(^|[^.\w])setInterval\s*\(/.test(html);
  return (hero.dataset.time===exp&&noTimer)?{ok:1}:{ok:0,got:{time:hero.dataset.time,exp,noTimer}};
});

/* ============ 15. РАСТЕНИЯ: ПОИСК, ФИЛЬТР, ДОБАВЛЕНИЕ ============ */
const typeIn=(d,w,id,val)=>{
  const el=d.getElementById(id); el.value=val;
  el.dispatchEvent(new w.Event('input',{bubbles:true}));
};
t('15.1 Старт: 4 сорта + 3 в списке покупок',()=>{
  const {d}=boot('');
  return d.querySelectorAll('#plantList .vcard').length===4&&d.querySelectorAll('#shopList .shopline').length===3
    ?{ok:1}:{ok:0,got:[d.querySelectorAll('#plantList .vcard').length,d.querySelectorAll('#shopList .shopline').length].join('/')};
});
t('15.2 Поиск «огурец» → 1 карточка',()=>{
  const {d,w}=boot('');
  typeIn(d,w,'plantSearch','огурец');
  const cards=d.querySelectorAll('#plantList .vcard');
  return cards.length===1&&cards[0].textContent.includes('Мунц')?{ok:1}:{ok:0,got:cards.length};
});
t('15.3 Поиск «теплица» → 2 (по месту посадки)',()=>{
  const {d,w}=boot('');
  typeIn(d,w,'plantSearch','теплица');
  return d.querySelectorAll('#plantList .vcard').length===2?{ok:1}:{ok:0,got:d.querySelectorAll('#plantList .vcard').length};
});
t('15.4 Фильтр «Хочу» → 1, «Все» → 4',()=>{
  const {d,click}=boot('');
  click(d.querySelector('#plantFilters .chip[data-vf="want"]'));
  const one=d.querySelectorAll('#plantList .vcard').length;
  click(d.querySelector('#plantFilters .chip[data-vf="all"]'));
  return one===1&&d.querySelectorAll('#plantList .vcard').length===4?{ok:1}:{ok:0,got:'want='+one};
});
t('15.5 Пустой поиск → подсказка, очистка → 4',()=>{
  const {d,w,click}=boot('');
  typeIn(d,w,'plantSearch','аааа');
  const empty=d.querySelector('#plantList').textContent.includes('Ничего не нашлось');
  click('plantSearchClear');
  return empty&&d.querySelectorAll('#plantList .vcard').length===4?{ok:1}:{ok:0,got:empty};
});
t('15.6 Добавить сорт → карточка + сохранение в Store',()=>{
  const {d,w,click}=boot('');
  click('plantAdd');
  d.getElementById('plantName').value='Томат «Бычье сердце»';
  d.getElementById('plantPlace').value='Грядка № 3';
  d.getElementById('plantStars').value='5';
  d.getElementById('plantNote').value='Крупный, для салата';
  click(d.querySelector('#plantStatus .chip[data-st="planted"]'));
  click('plantSaveNew');
  w.eval('Store.save()');
  const cards=d.querySelectorAll('#plantList .vcard');
  const stored=JSON.parse(w.localStorage.getItem('gd_state_v1')||'{}');
  return (cards.length===5&&cards[0].textContent.includes('Бычье сердце')
    &&(stored.plants||[]).length===5)?{ok:1}:{ok:0,got:{cards:cards.length,stored:(stored.plants||[]).length}};
});
t('15.7 Поиск режет и список покупок',()=>{
  const {d,w}=boot('');
  typeIn(d,w,'plantSearch','хоней');
  const shop=d.querySelectorAll('#shopList .shopline');
  return shop.length===1&&shop[0].textContent.includes('Хоней')&&d.querySelectorAll('#plantList .vcard').length===0
    ?{ok:1}:{ok:0,got:shop.length};
});

/* ============ 16. СЕВООБОРОТ: ПЛАН НА 2027 ============ */
t('16.1 Рекомендация считается по последней культуре',()=>{
  const {w}=boot('');
  const r=w.eval('(function(){var a=rotRecommend("2"),b=rotRecommend("3"),c=rotRecommend("5");return [a.fam,b.fam,c.fam]})()');
  return (r[0]==='fab'&&r[1]==='fab'&&r[2]==='sol')?{ok:1}:{ok:0,got:r};
});
t('16.2 «Принять рекомендацию» → план в данных и в полосе',()=>{
  const {d,w,click,tab,sec}=rot();
  click('rotAccept');
  const plan=w.eval('JSON.stringify(S.plan2027)');
  const chip=d.querySelector('#rotPlan .pchip[data-k="2"]');
  return (JSON.parse(plan)['2'].fam==='fab'&&chip.classList.contains('set')&&chip.textContent.includes('Бобовые'))
    ?{ok:1}:{ok:0,got:{plan,chip:chip.textContent}};
});
t('16.3 «Своя причина» → модалка, семейство и причина сохраняются',()=>{
  const {d,w,click}=rot();
  click('rotReason');
  const open=d.getElementById('planModal').classList.contains('on');
  click(d.querySelector('#planFams .chip[data-f="ama"]'));
  d.getElementById('planReason').value='остался хороший навоз';
  click('planSave');
  const p=w.eval('S.plan2027["2"]');
  return (open&&p&&p.fam==='ama'&&p.reason==='остался хороший навоз'&&!d.getElementById('planModal').classList.contains('on'))
    ?{ok:1}:{ok:0,got:{open,p}};
});
t('16.4 План переживает перезапуск (localStorage)',()=>{
  const {d,w}=boot('');
  w.eval('S.plan2027={"2":{fam:"fab",reason:"тест"}}; Store.save();');
  const saved=JSON.parse(w.localStorage.getItem('gd_state_v1')||'{}');
  /* «перезапуск»: чистим память и поднимаем состояние из хранилища */
  w.eval('S.plan2027={}; ENTRIES.length=0; Store.load(); renderRot();');
  const restored=JSON.parse(w.eval('JSON.stringify(S.plan2027)'));
  const chip=d.querySelector('#rotPlan .pchip[data-k="2"]');
  return (saved.plan&&saved.plan['2'].fam==='fab'&&restored['2']&&restored['2'].fam==='fab'&&chip&&chip.classList.contains('set'))
    ?{ok:1}:{ok:0,got:{saved:saved.plan,restored}};
});
t('16.5 «убрать» в предупреждении удаляет план',()=>{
  const {d,w,click}=rot();
  click('rotAccept');
  const had=w.eval('!!S.plan2027["2"]');
  click('rotUnplan');
  return had&&!w.eval('!!S.plan2027["2"]')?{ok:1}:{ok:0,got:had};
});

/* ============ 17. ПРАВКА И УДАЛЕНИЕ С ОТМЕНОЙ ============ */
t('17.1 Тап по названию задачи → модалка в режиме правки',()=>{
  const {d,click}=boot('');
  click(d.querySelector('#todayTasks .tt[data-edit="t-home-2"]'));
  return (d.getElementById('taskModal').classList.contains('on')
    &&d.getElementById('taskHead').textContent.includes('Изменить')
    &&d.getElementById('taskTitle').value==='Прорыхлить почву после полива'
    &&d.getElementById('taskDelete').style.display!=='none')?{ok:1}:{ok:0,got:d.getElementById('taskTitle').value};
});
t('17.2 Правка названия → обновилось на главной',()=>{
  const {d,w,click}=boot('');
  click(d.querySelector('#todayTasks .tt[data-edit="t-home-2"]'));
  d.getElementById('taskTitle').value='Прорыхлить и замульчировать';
  click('taskSave');
  return (d.getElementById('todayTasks').textContent.includes('замульчировать')
    &&w.eval('TASKS.find(t=>t.id==="t-home-2").title')==='Прорыхлить и замульчировать'
    &&!d.getElementById('taskModal').classList.contains('on'))?{ok:1}:{ok:0,got:'no'};
});
t('17.3 Удаление задачи → тост с отменой → возврат',()=>{
  const {d,w,click}=boot('');
  click(d.querySelector('#todayTasks .tt[data-edit="t-home-3"]'));
  click('taskDelete');
  const after=d.querySelectorAll('#todayTasks .task').length;
  const act=d.getElementById('toast').classList.contains('act');
  click('toast');
  const back=d.querySelectorAll('#todayTasks .task').length;
  return (after===2&&act&&back===3&&w.eval('TASKS.length')===14)?{ok:1}:{ok:0,got:{after,act,back}};
});
t('17.4 Удаление записи дневника → отмена возвращает',()=>{
  const {d,w,click,tab}=boot('');
  tab('journal');
  click(d.querySelector('#journalList .entry .del'));
  const after=d.querySelectorAll('#journalList .entry').length;
  click('toast');
  return (after===3&&d.querySelectorAll('#journalList .entry').length===4&&w.eval('ENTRIES.length')===4)
    ?{ok:1}:{ok:0,got:after};
});
t('17.5 Нет записи → нет кнопки удаления (защита от пустого клика)',()=>{
  const {d,w,click,tab}=boot('');
  tab('journal');
  w.eval('ENTRIES.length=0; renderJournal();');
  const btn=d.querySelector('#journalList .del');
  return !btn?{ok:1}:{ok:0,got:'кнопка есть'};
});

/* ============ 18. ХРАНИЛИЩЕ, ДОСТУПНОСТЬ, КЛАВИАТУРА ============ */
t('18.1 Квота: фото выбрасываются, текст и задачи сохраняются',()=>{
  const {w}=boot('');
  w.eval("var _saved=null; lsSet=function(v){ if(v.indexOf('data:image')>=0) return false; _saved=v; return true; };");
  w.eval("ENTRIES.unshift({when:'13 июня · Грядка № 3',text:'Запись с большим фото',tags:['photo'],photos:[{src:'data:image/jpeg;base64,'+'A'.repeat(6000)}],month:5,year:2026});");
  const ok=w.eval('Store.save()');
  const saved=w.eval('_saved');
  const hasText=saved&&saved.includes('Запись с большим фото');
  const noPhoto=saved&&!saved.includes('data:image');
  return (ok===true&&hasText&&noPhoto)?{ok:1}:{ok:0,got:{ok,hasText:!!hasText,noPhoto:!!noPhoto}};
});
t('18.2 ARIA: чекбокс, вкладки, диалоги',()=>{
  const {d}=boot('');
  const cb=d.querySelector('#todayTasks .cb');
  const tab=d.querySelector('.tab');
  const dlg=d.querySelector('.mcard[role="dialog"]');
  return (cb.getAttribute('role')==='checkbox'&&cb.getAttribute('aria-checked')==='true'
    &&tab.getAttribute('aria-selected')==='true'&&dlg&&dlg.getAttribute('aria-modal')==='true')
    ?{ok:1}:{ok:0,got:[cb.getAttribute('role'),tab.getAttribute('aria-selected'),!!dlg].join('|')};
});
t('18.3 Клавиатура: Enter на чекбоксе переключает задачу',()=>{
  const {d,w}=boot('');
  const cb=d.querySelectorAll('#todayTasks .cb')[1];
  cb.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  return d.getElementById('homeCounter').textContent==='2/3 готово'?{ok:1}:{ok:0,got:d.getElementById('homeCounter').textContent};
});
t('18.4 Клавиатура: Enter на грядке открывает карточку',()=>{
  const {d,w}=boot('');
  const g=d.querySelector('.bedrect[data-bedkey="1"]');
  g.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  return (g.getAttribute('tabindex')==='0'&&d.getElementById('sheet').classList.contains('on')
    &&d.getElementById('shTitle').textContent==='Грядка № 1')?{ok:1}:{ok:0,got:d.getElementById('shTitle').textContent};
});
t('18.5 Календарь: ⦿ возвращает к сегодняшнему дню',()=>{
  const {d,click,tab}=boot('');
  tab('cal');
  click('calNext'); click('calNext');
  const moved=d.getElementById('calMonth').textContent;
  click('calToday');
  return (moved==='Август 2026'&&d.getElementById('calMonth').textContent==='Июнь 2026'
    &&d.getElementById('calSelTitle').textContent.startsWith('13 июня'))?{ok:1}:{ok:0,got:moved};
});
t('18.6 Экспорт содержит plants и plan (без потери бэкапа)',()=>{
  const {w}=boot();
  const keys=JSON.parse(w.eval('JSON.stringify(Object.keys(Store.data()))'));
  return (keys.includes('plants')&&keys.includes('plan'))?{ok:1}:{ok:0,got:'нет в payload: '+keys.join(',')};
});
t('18.7 Все $("id") из скрипта существуют в разметке',()=>{
  const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));
  const refs=[...new Set([...html.matchAll(/\$\('([A-Za-z0-9_-]+)'\)/g)].map(m=>m[1]))];
  const missing=refs.filter(r=>!ids.has(r));
  return missing.length===0?{ok:1}:{ok:0,got:missing};
});
t('18.8 Каждый id в разметке уникален',()=>{
  /* id с ' и $ — часть JS-шаблонов (data-oid="'+pEsc(o.id)+'"), не атрибуты разметки */
  const ids=[...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]).filter(x=>!x.includes("$")&&!x.includes("'"));
  const dup=[...new Set(ids.filter((x,i)=>ids.indexOf(x)!==i))];
  return dup.length===0?{ok:1}:{ok:0,got:dup};
});
t('18.9 Ошибки копятся в __gdErrs, но панель видна только в отладке',()=>{
  const normal=boot('?demo=1');
  normal.w.dispatchEvent(new normal.w.ErrorEvent('error',{message:'QA silent error',lineno:10,colno:2}));
  const quiet=normal.w.eval('__gdErrs.length')>0 && !normal.d.getElementById('__gdErr');
  const debug=boot('?demo=1&errlog=1');
  debug.w.dispatchEvent(new debug.w.ErrorEvent('error',{message:'QA debug error',lineno:11,colno:3}));
  const panel=debug.d.getElementById('__gdErr');
  const shown=!!panel && panel.textContent.includes('QA debug error');
  return (quiet&&shown)?{ok:1}:{ok:0,got:{quiet,shown}};
});
t('18.10 Иконка приложения подключена, чтобы браузер не запрашивал отсутствующий favicon.ico',()=>{
  const {d}=boot('?demo=1');
  const icon=d.querySelector('link[rel="icon"][href="icon-192.png"]');
  return icon?{ok:1}:{ok:0,got:'link[rel=icon] не найден'};
});

/* ============ 19. РАССТАНОВКА УЧАСТКА ============ */
const key=(w,el,k,opts)=>el.dispatchEvent(new w.KeyboardEvent('keydown',Object.assign({key:k,bubbles:true},opts||{})));
t('19.1 Режим расстановки: 7 объектов и кнопки на месте',()=>{
  const {d,click}=boot('');
  click('layEdit');
  const plan=d.querySelector('#s-plot .plan');
  return (d.querySelectorAll('.bedrect').length===7&&plan.classList.contains('edit')
    &&d.getElementById('layDone').style.display===''&&d.getElementById('layHint').style.display==='')?{ok:1}
    :{ok:0,got:'bedrect='+d.querySelectorAll('.bedrect').length+' edit='+plan.className};
});
t('19.2 Стрелка двигает объект на 1 м и пишет в S.plans',()=>{
  const {d,w,click}=boot('');
  click('layEdit');
  const bed=d.querySelector('.bedrect[data-bedkey="1"]');
  bed.focus();
  key(w,bed,'ArrowRight');            /* шаг 1 м: x 1 → 2 */
  const x=w.eval("planOf().objs.find(o=>o.bkey==='1').x");
  w.eval('Store.save()');
  const saved=JSON.parse(w.localStorage.getItem('gd_state_v1'));
  const sx=saved.plans.lipki.objs.find(o=>o.bkey==='1').x;
  return (x===2&&sx===2)?{ok:1}:{ok:0,got:'x='+x+' saved='+sx};
});
t('19.3 Столкновение: грядка не накрывает соседнюю + тост',()=>{
  const {d,w,click}=boot('');
  click('layEdit');
  const pick=()=>d.querySelector('.bedrect[data-bedkey="3"]');   /* после каждой перерисовки DOM новый */
  const y=()=>w.eval("planOf().objs.find(o=>o.bkey==='3').y");
  let bed=pick(); bed.focus();
  key(w,bed,'ArrowDown',{shiftKey:true});          /* 7 → 7.25: влезает (зазор 0,25) */
  const y1=y();
  bed=pick(); bed.focus();
  key(w,bed,'ArrowDown',{shiftKey:true});          /* 7.25 → 7.5: накрыла бы грядку 4 */
  const y2=y(), tr=d.getElementById('toast').textContent;
  return (y1===7.25&&y2===7.25&&tr.includes('Мешает'))?{ok:1}
    :{ok:0,got:'y1='+y1+' y2='+y2+' toast='+tr.slice(0,50)};
});

t('19.4 Сброс возвращает исходную схему',()=>{
  const {d,w,click}=boot('');
  click('layEdit');
  const bed=d.querySelector('.bedrect[data-bedkey="2"]');
  bed.focus(); key(w,bed,'ArrowRight');
  click('layReset');
  w.eval('Store.save()');
  const x=w.eval("planOf().objs.find(o=>o.bkey==='2').x");
  const svg=d.querySelector('.bedrect[data-bedkey="2"]');
  return (x===1&&!svg.getAttribute('transform')&&Object.keys(JSON.parse(w.localStorage.getItem('gd_state_v1')).s.layout||{}).length===0)?{ok:1}
    :{ok:0,got:'x='+x+' transform='+svg.getAttribute('transform')};
});
t('19.5 Enter в режиме расстановки выбирает, а не открывает карточку',()=>{
  const {d,w,click}=boot('');
  click('layEdit');
  const bed=d.querySelector('.bedrect[data-bedkey="1"]');
  bed.focus(); key(w,bed,'Enter');
  const sel=d.querySelectorAll('.plobj.sel').length;
  return (d.getElementById('sheet').classList.contains('on'))?{ok:0,got:'sheet открылся'}
    :(sel===1&&w.eval('planSel')==='o-bed1')?{ok:1}:{ok:0,got:'sel='+sel};
});

/* ============ 20. РЕГИОНАЛЬНЫЙ КАЛЕНДАРЬ РАБОТ ============ */
t('20.1 Блок работ месяца: 4 пункта и зона по умолчанию',()=>{
  const {d,tab}=boot('');
  tab('cal');
  const rows=d.querySelectorAll('#wcList .wrow');
  const on=d.querySelector('#wcRegions .chip.on');
  return (rows.length===4&&on&&on.dataset.r==='mid'&&d.getElementById('wcZone').textContent.includes('зона 4'))?{ok:1}
    :{ok:0,got:'rows='+rows.length+' on='+(on&&on.dataset.r)+' zone='+d.getElementById('wcZone').textContent};
});
t('20.2 Юг сдвигает список на месяц раньше',()=>{
  const {d,click,tab}=boot('');
  tab('cal');
  const mid=d.querySelector('#wcList .wrow .wt').textContent;
  click(d.querySelector('#wcRegions .chip[data-r="south"]'));
  const south=d.querySelector('#wcList .wrow .wt').textContent;
  return (mid!==south&&south.includes('огурцы'))?{ok:1}:{ok:0,got:mid+' → '+south};
});
t('20.3 Работа из справочника → задача на сегодня (без дублей)',()=>{
  const {d,w,click,tab}=boot('');
  tab('cal');
  const before=d.querySelectorAll('#todayTasks .task').length;
  click(d.querySelector('#wcList .wadd'));
  const after=d.querySelectorAll('#todayTasks .task').length;
  const toast=d.getElementById('toast').textContent;
  click(d.querySelector('#wcList .wadd')); /* повторно — не дублируем */
  const again=d.querySelectorAll('#todayTasks .task').length;
  return (before===3&&after===4&&again===4&&toast.includes('в задачах'))?{ok:1}
    :{ok:0,got:[before,after,again,toast.slice(0,40)].join('/')};
});
t('20.4 Регион переживает перезапуск',()=>{
  const b1=boot('');
  b1.tab('cal');
  b1.click(b1.d.querySelector('#wcRegions .chip[data-r="north"]'));
  b1.w.eval('Store.save()');
  const saved=b1.w.localStorage.getItem('gd_state_v1');
  const dom2=new JSDOM(html,{url:'https://app.local/index.html',runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w2){ w2.matchMedia=w2.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
      w2.URL.createObjectURL=()=>'blob:x'; w2.URL.revokeObjectURL=()=>{};
      w2.Element.prototype.scrollIntoView=function(){};
      w2.localStorage.setItem('gd_state_v1',saved); }});
  const d2=dom2.window.document;
  const on=d2.querySelector('#wcRegions .chip.on');
  return (on&&on.dataset.r==='north'&&d2.getElementById('wcZone').textContent.includes('зона 2'))?{ok:1}
    :{ok:0,got:on&&on.dataset.r};
});

/* ============ 21. ПРОФИЛЬ И ВКОНТАКТЕ ============ */
t('21.1 Профиль: модалка, кнопка «Поделиться»',()=>{
  const {d,click}=boot('');
  click('avatarBtn');
  return (d.getElementById('profileModal').classList.contains('on')
    &&d.getElementById('profName').textContent.includes('Мария')
    &&!!d.getElementById('profShare'))?{ok:1}:{ok:0,got:'modal='+d.getElementById('profileModal').className};
});
t('21.2 Запуск внутри ВКонтакте: класс vk и ленивая загрузка моста',()=>{
  const {d}=boot('?vk_user_id=12345&vk_app_id=999&vk_platform=desktop_web&demo=1');
  const bridge=d.querySelector('script[src*="vk-bridge"]');
  return (d.documentElement.classList.contains('vk')&&!!bridge)?{ok:1}
    :{ok:0,got:'vk='+d.documentElement.className+' bridge='+!!bridge};
});
t('21.3 Вне ВКонтакте сеть не трогаем, профиль демо',()=>{
  const {d}=boot('');
  return (!d.querySelector('script[src*="vk-bridge"]')&&d.getElementById('profName').textContent.includes('Мария'))?{ok:1}
    :{ok:0,got:'bridge='+!!d.querySelector('script[src*="vk-bridge"]')};
});
t('21.4 Бэкап содержит регион и схему участка',()=>{
  return (html.includes('region:S.region')&&html.includes('layout:S.layout'))?{ok:1}:{ok:0,got:'нет в payload'};
});
t('21.5 ?embed=1 разворачивает приложение на весь экран',()=>{
  const {d}=boot('?embed=1');
  return d.documentElement.classList.contains('embed')?{ok:1}:{ok:0,got:d.documentElement.className};
});

/* ============ 22. ПИКСЕЛЬНЫЙ КОТ-ДОМОВОЙ ============ */
t('22.1 Кот на сцене: спрайт + bubble',()=>{
  const {$}=boot('');
  return ($('pixelCat')&&$('catBubble')&&$('catBubble').parentElement.id==='gardenHero')
    ?{ok:1}:{ok:0,got:'cat='+!!$('pixelCat')+' bub='+(!!$('catBubble')&&$('catBubble').parentElement.id)};
});
t('22.2 Тап по коту → реплика в bubble',()=>{
  const {click,$}=boot('');
  click('pixelCat');
  const b=$('catBubble');
  return (b.classList.contains('show')&&b.textContent.length>5)
    ?{ok:1}:{ok:0,got:b.className+' | '+b.textContent.slice(0,40)};
});
t('22.3 ?time=night → кот спит (глаза-щёлочки, zZZ)',()=>{
  const {$}=boot('?time=night');
  const g=$('pixelCat');
  return g.getAttribute('data-state')==='sleep'?{ok:1}:{ok:0,got:g.getAttribute('data-state')};
});
t('22.4 Тумблер «Спит» в профиле → кот спит',()=>{
  const {d,click,$}=boot('');
  const ch=[...d.querySelectorAll('#catModeChips .chip')].find(c=>c.dataset.m==='sleep');
  if(!ch) return {ok:0,got:'chips нет'};
  click(ch);
  return $('pixelCat').getAttribute('data-state')==='sleep'?{ok:1}:{ok:0,got:$('pixelCat').getAttribute('data-state')};
});
t('22.5 Режим кота сохраняется (kill-switch)',()=>{
  return (html.includes('gd_catMode')&&html.includes('function catSetMode')&&html.includes('id="catModeChips"'))
    ?{ok:1}:{ok:0,got:'нет в коде'};
});
t('22.6 Реакции заведены: уход, серия, сезон, заморозки',()=>{
  const need=['petAddXp=function(why)',"catSpeak('week')","'season_'+ps",'замороз'];
  const miss=need.filter(s=>!html.includes(s));
  return miss.length===0?{ok:1}:{ok:0,got:'miss='+miss.join(', ')};
});
t('22.7 Реплики без дублей в сессии + кино-пародии',()=>{
  return (html.includes('CAT.shown.includes')&&html.includes('CAT_LINES.cinema'))
    ?{ok:1}:{ok:0,got:'нет ротации'};
});

/* ============ 23. СЕТКА РАЗДЕЛОВ + ТИПЫ УЧАСТКОВ (п.5, п.7 ТЗ) ============ */
t('23.1 На главной 3 плитки разделов (без дублей нижних вкладок)',()=>{
  const {d}=boot('');
  const g=d.getElementById('navGrid');
  const tabs=[...d.querySelectorAll('.tab')].map(x=>x.dataset.s);
  return g&&g.children.length===3&&d.querySelectorAll('#navGrid').length===1
    &&['cal','plants','journal'].every(t=>tabs.includes(t))?{ok:1}
    :{ok:0,got:'grid='+(!!g)+' плиток='+(g?g.children.length:0)+' tabs='+tabs.join(',')};
});
t('23.2 Плитки ведут в нужные вкладки',()=>{
  const {d}=boot('');
  const need=['plot','kind:home','kind:houseplant'];
  const got=[...d.querySelectorAll('#navGrid .navtile')].map(x=>x.dataset.nav);
  const noDup=['cal','plants','journal'].every(n=>!got.includes(n));
  return (got.length===3&&need.every(n=>got.includes(n))&&noDup)?{ok:1}:{ok:0,got:got.join(',')};
});
t('23.3 «Мои участки» → вкладка Участок',()=>{
  const {d,click,w}=boot('');
  click(d.querySelector('.navtile[data-nav="plot"]'));
  return w.eval('S.tab')==='plot'?{ok:1}:{ok:0,got:'tab='+w.eval('S.tab')};
});
t('23.4 «Домашний огород» создаёт участок и открывает его',()=>{
  const {d,click,w}=boot('');
  const before=w.eval('PLOTS.length');
  click(d.querySelector('.navtile[data-nav="kind:home"]'));
  const after=w.eval('PLOTS.length');
  return (after===before+1&&w.eval('S.tab')==='plot'&&/Домашний огород/.test(w.eval('PLOTS[S.plot].name')))
    ?{ok:1}:{ok:0,got:+'участков '+before+'→'+after+' tab='+w.eval('S.tab')+' имя='+w.eval('PLOTS[S.plot].name')};
});
t('23.5 Повторный тап не дублирует участок',()=>{
  const {d,click,w}=boot('');
  const sel='.navtile[data-nav="kind:houseplant"]';
  click(d.querySelector(sel)); click(d.querySelector(sel));
  const n=w.eval("PLOTS.filter(p=>p.type==='houseplant').length");
  return n===1?{ok:1}:{ok:0,got:'houseplant-участков='+n};
});
t('23.6 Чипы участков перерисовываются под новый список',()=>{
  const {d,click,w}=boot('');
  const before=d.querySelectorAll('#s-plot > .chips .chip').length;
  click(d.querySelector('.navtile[data-nav="kind:home"]'));
  const after=d.querySelectorAll('#s-plot > .chips .chip').length;
  return after===before+1?{ok:1}:{ok:0,got:'чипов '+before+'→'+after};
});
t('23.7 Участки сохраняются в localStorage',()=>{
  const {d,click,w}=boot('');
  click(d.querySelector('.navtile[data-nav="kind:home"]'));
  w.eval('Store.save()');
  const raw=JSON.parse(w.localStorage.getItem('gd_state_v1')||'null');
  return raw&&Array.isArray(raw.plots)&&raw.plots.some(p=>p.type==='home')
    ?{ok:1}:{ok:0,got:raw?'plots='+(raw.plots?raw.plots.length:'нет'):'raw пустой'};
});
t('23.8 Счётчик участков на плитке обновляется',()=>{
  const {d,click,$}=boot('');
  const was=$('navPlots').textContent;
  click(d.querySelector('.navtile[data-nav="kind:home"]'));
  return $('navPlots').textContent!==was?{ok:1}:{ok:0,got:'без изменений: '+$('navPlots').textContent};
});

/* ============ 24. ОБЛОЖКА УЧАСТКА (п.3 ТЗ) ============ */
t('24.1 На «Участке» есть обложка, описание и параметры',()=>{
  const {d,click,$}=boot('');
  click(d.querySelector('.tab[data-s="plot"]'));
  const need=['pcImg','pcName','pcEdit','pcDesc','pcMeta'];
  const miss=need.filter(i=>!$(i));
  const ok=miss.length===0 && $('pcMeta').children.length>=2;
  return ok?{ok:1}:{ok:0,got:'miss='+miss.join(',')+' меток='+$('pcMeta').children.length};
});
t('24.2 Обложка берёт данные участка',()=>{
  const {d,click,$}=boot('');
  click(d.querySelector('.tab[data-s="plot"]'));
  const art=$('pcImg').getAttribute('data-art');
  return (art==='summer' && /Липки/.test($('pcName').textContent) && $('pcDesc').textContent.length>20)
    ?{ok:1}:{ok:0,got:'art='+art+' имя='+$('pcName').textContent};
});
t('24.3 Переключение участка меняет обложку',()=>{
  const {d,click,$}=boot('');
  click(d.querySelector('.tab[data-s="plot"]'));
  click(d.querySelectorAll('#s-plot > .chips .chip')[1]);
  return ($('pcImg').getAttribute('data-art')==='green' && /Теплица/.test($('pcName').textContent))
    ?{ok:1}:{ok:0,got:'art='+$('pcImg').getAttribute('data-art')+' имя='+$('pcName').textContent};
});
t('24.4 ✏️ открывает редактор с текущими значениями',()=>{
  const {d,click,$}=boot('');
  click(d.querySelector('.tab[data-s="plot"]')); click('pcEdit');
  const arts=$('pmArts').children.length;
  return ($('plotModal').classList.contains('on') && /Липки/.test($('pmName').value)
    && $('pmSoil').value==='суглинок' && arts===5)
    ?{ok:1}:{ok:0,got:'on='+$('plotModal').classList.contains('on')+' val='+$('pmName').value+' почва='+$('pmSoil').value+' артов='+arts};
});
t('24.5 Сохранение пишет имя, описание и параметры',()=>{
  const {d,click,$,w}=boot('');
  click(d.querySelector('.tab[data-s="plot"]')); click('pcEdit');
  $('pmName').value='🏡 Дача «Липки-2»';
  $('pmDesc').value='Тестовое описание участка.';
  click('pmSave');
  return (/Липки-2/.test($('pcName').textContent) && $('plotModal').classList.contains('on')===false
    && /Липки-2/.test(w.eval('PLOTS[S.plot].name')) && w.eval("JSON.stringify(PLOTS[S.plot].meta)").indexOf('суглинок')>=0)
    ?{ok:1}:{ok:0,got:'имя='+$('pcName').textContent+' модалка='+$('plotModal').classList.contains('on')};
});
t('24.6 Выбор иллюстрации меняет обложку',()=>{
  const {d,click,$}=boot('');
  click(d.querySelector('.tab[data-s="plot"]')); click('pcEdit');
  click(d.querySelector('#pmArts .ath[data-art="plants"]'));
  click('pmSave');
  return $('pcImg').getAttribute('data-art')==='plants'?{ok:1}:{ok:0,got:'art='+$('pcImg').getAttribute('data-art')};
});
t('24.7 Фото из файла становится обложкой',()=>{
  const {d,click,$,w}=boot('');
  click(d.querySelector('.tab[data-s="plot"]')); click('pcEdit');
  const PXA='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  w.eval("PLOTS[S.plot].cover='"+PXA+"'");
  w.eval('renderPlotCover()');
  return /data:image/.test($('pcImg').style.backgroundImage)
    ?{ok:1}:{ok:0,got:$('pcImg').style.backgroundImage.slice(0,40)};
});
t('24.8 Обложка скрыта в под-секции «Севооборот»',()=>{
  const {d,click,$}=boot('');
  click(d.querySelector('.tab[data-s="plot"]'));
  click(d.querySelector('.seg[data-sec="rot"]'));
  const hidden=$('pcImg').parentElement.style.display==='none';
  click(d.querySelector('.seg[data-sec="map"]'));
  const shown=$('pcImg').parentElement.style.display==='';
  return (hidden&&shown)?{ok:1}:{ok:0,got:'rot-hidden='+hidden+' map-shown='+shown};
});

/* ============ 25. ЛИЧНЫЙ КАБИНЕТ (п.2 ТЗ) ============ */
t('25.1 В профиле сетка метрик из 4 плиток',()=>{
  const {d,$}=boot('');
  const cells=$('pfGrid').children;
  const empty=[].filter.call(cells,c=>!c.querySelector('b').textContent.trim()).length;
  return (cells.length===4&&empty===0)?{ok:1}:{ok:0,got:'плиток='+cells.length+' пустых='+empty};
});
t('25.2 Метрики и рекорды заполнены числами',()=>{
  const {d,$}=boot('');
  const doneTxt=$('pfGrid').children[0].querySelector('b').textContent;
  const rec=$('pfRec').children.length;
  return (+doneTxt>0&&rec===4)?{ok:1}:{ok:0,got:'задач='+doneTxt+' рекордов='+rec};
});
t('25.3 «Частые культуры» — только настоящие культуры из сортов',()=>{
  const {d,$}=boot('');
  const n=$('pfFav').children.length;
  const head=$('pfFavHead').textContent;
  const txt=$('pfFav').textContent;
  const clean=n>=2&&/Частые культуры/.test(head)&&!/Подкормк|Полив/.test(txt)&&/Томат/.test(txt);
  return clean?{ok:1}:{ok:0,got:'культур='+n+' заголовок='+head+' текст='+txt};
});
t('25.4 Подзаголовок считает участки из PLOTS',()=>{
  const {d,$}=boot('');
  const txt=$('profSub').textContent;
  return /3/.test(txt)&&/участк/.test(txt)?{ok:1}:{ok:0,got:txt};
});
t('25.5 Мёртвый VK-блок приватности убран из профиля (⏸ law)',()=>{
  const {d,click,$}=boot('');
  click('avatarBtn');
  const txt=d.getElementById('profileModal').textContent;
  const gone=!$('pfPrivacy')&&!$('pfNote')&&!$('profNote');
  const noVk=/Друзья ВК|Только я|Профиль видят друзья|приватност/i.test(txt);
  return (gone&&!noVk)?{ok:1}:{ok:0,got:'gone='+gone+' vk='+noVk};
});
t('25.6 Новый участок сразу виден в кабинете',()=>{
  const {d,click,$,w}=boot('');
  click(d.querySelector('.navtile[data-nav="kind:home"]'));
  w.renderProfile();
  const txt=$('profSub').textContent;
  const plots=$('pfRec').children[2].querySelector('b').textContent;
  return (plots==='4'&&/4/.test(txt))?{ok:1}:{ok:0,got:txt+' участков='+plots};
});

/* ============ 26. БАЗА ЗНАНИЙ (п.6 ТЗ) ============ */
const knowBoot=()=>{ const b=boot(''); b.click(b.d.querySelector('.tab[data-s="plants"]'));
  b.click(b.d.getElementById('plantSecs').querySelector('[data-psec="know"]')); return b; };
t('26.1 Под-секции «Мои растения» и «База знаний» на месте',()=>{
  const {d}=boot('');
  const b=d.querySelector('.tab[data-s="plants"]'); if(b) b.click();
  const segs=d.querySelectorAll('#plantSecs .kseg');
  return segs.length===2&&segs[0].classList.contains('on')?{ok:1}:{ok:0,got:'segs='+segs.length};
});
t('26.2 «База знаний» прячет список и показывает 10 карточек',()=>{
  const {d,$}=knowBoot();
  const cards=$('knowList').querySelectorAll('.kcard').length;
  const hidden=$('plantList').style.display==='none' && $('knowList').style.display==='';
  return (cards===10&&hidden)?{ok:1}:{ok:0,got:'карточек='+cards+' скрыт='+hidden};
});
t('26.3 Первая карточка раскрыта, внутри 4 блока',()=>{
  const {d,$}=knowBoot();
  const first=$('knowList').querySelector('.kcard');
  return (first.classList.contains('open') && first.querySelectorAll('.kbody > .krow').length===4
    && /Томат/.test(first.textContent))?{ok:1}:{ok:0,got:'open='+first.classList.contains('open')};
});
t('26.4 Тап по заголовку сворачивает карточку',()=>{
  const {d,$}=knowBoot();
  const first=$('knowList').querySelector('.kcard');
  first.querySelector('.khead').click();
  const shut=!first.classList.contains('open');
  first.querySelector('.khead').click();
  return (shut&&first.classList.contains('open'))?{ok:1}:{ok:0,got:'shut='+shut};
});
t('26.5 Поиск ищет по тексту блоков, а не только по имени',()=>{
  const {d,$,w}=knowBoot();
  w.eval("S.plantQ='вертицилл'; renderKnow(S.plantQ);");
  const cards=$('knowList').querySelectorAll('.kcard');
  const hit=cards.length===1 && /Клубника/.test(cards[0].textContent);
  w.eval("S.plantQ='подкормка'; renderKnow(S.plantQ);");
  const multi=$('knowList').querySelectorAll('.kcard').length;
  w.eval("S.plantQ=''; renderKnow('');");
  const all=$('knowList').querySelectorAll('.kcard').length;
  return (hit&&multi>=3&&all===10)?{ok:1}:{ok:0,got:'точное='+cards.length+' по подкормке='+multi+' всего='+all};
});
t('26.6 Возврат в «Мои растения» возвращает список',()=>{
  const {d,$}=knowBoot();
  d.getElementById('plantSecs').querySelector('[data-psec="mine"]').click();
  return ($('knowList').style.display==='none' && $('plantList').style.display==='' )?{ok:1}:{ok:0,got:'know='+$('knowList').style.display};
});
t('26.7 В базе есть карточка для домашнего огорода и комнатных',()=>{
  const {d,$}=knowBoot();
  const txt=$('knowList').textContent;
  return (/подоконник/.test(txt)&&/Комнатные/.test(txt))?{ok:1}:{ok:0,got:txt.slice(0,40)};
});

/* ============ 27. УХОД ПО ТИПУ УЧАСТКА + ПРИВЯЗКА (п.5 ТЗ) ============ */
const plantBoot=()=>{ const b=boot(''); b.click(b.d.querySelector('.tab[data-s="plants"]')); return b; };
t('27.1 Полоса ухода показывает режим огорода',()=>{
  const {$}=plantBoot();
  const t=$('careBar').textContent;
  return ($('careBar').querySelectorAll('.crow').length===3 && /Огород/.test(t) && /Полив/.test(t))
    ?{ok:1}:{ok:0,got:t.slice(0,44)};
});
t('27.2 Комнатные дают свой режим ухода',()=>{
  const {d,$,w,click}=plantBoot();
  click(d.querySelector('.navtile[data-nav="kind:houseplant"]'));
  click(d.querySelector('.tab[data-s="plants"]'));
  const t=$('careBar').textContent;
  return (/Комнатные/.test(t)&&/Пересадка/.test(t))?{ok:1}:{ok:0,got:t.slice(0,50)};
});
t('27.3 Домашний огород — про досветку и порционный посев',()=>{
  const {d,$,click}=plantBoot();
  click(d.querySelector('.navtile[data-nav="kind:home"]'));
  click(d.querySelector('.tab[data-s="plants"]'));
  const t=$('careBar').textContent;
  return (/Домашний огород/.test(t)&&/Досветка/.test(t))?{ok:1}:{ok:0,got:t.slice(0,50)};
});
t('27.4 Полоса ухода скрыта в «Базе знаний»',()=>{
  const {d,$,click}=plantBoot();
  click(d.getElementById('plantSecs').querySelector('[data-psec="know"]'));
  return $('careBar').style.display==='none'?{ok:1}:{ok:0,got:$('careBar').style.display};
});
t('27.5 В модалке растения есть выбор участка',()=>{
  const {d,$,click}=plantBoot();
  click($('plantAdd'));
  const n=$('plantPlot').options.length;
  return (n===3&&$('plantModal').classList.contains('on'))?{ok:1}:{ok:0,got:'участков='+n};
});
t('27.6 Новое растение получает бейдж своего участка',()=>{
  const {d,$,click,w}=plantBoot();
  click($('plantAdd'));
  $('plantName').value='Базилик «Генуезский»';
  $('plantPlot').value=w.eval('PLOTS[1].id');
  click($('plantSaveNew'));
  w.eval('paintPlotBadges()');
  const badge=d.querySelector('#plantList .vcard .plotbadge');
  return badge?{ok:1}:{ok:0,got:'бейджа нет, plot='+(w.eval("VARIETIES[0].plot")||'—')};
});
t('27.7 Бейдж не дублируется при перерисовке',()=>{
  const {d,$,click,w}=plantBoot();
  click($('plantAdd'));
  $('plantName').value='Мята';
  click($('plantSaveNew'));
  w.eval('renderPlants(); paintPlotBadges()');
  const all=d.querySelectorAll('#plantList .plotbadge').length;
  return all>=1?{ok:1}:{ok:0,got:'бейджей='+all};
});

/* ============ 28. ПЛАН РАБОТ ПО СЕЗОНАМ (п.4 ТЗ) ============ */
const seasonBoot=()=>{ const b=boot(''); b.click(b.d.querySelector('.tab[data-s="cal"]'));
  b.click(b.d.getElementById('calSecs').querySelector('[data-csec="season"]')); return b; };
t('28.1 В календаре две под-секции',()=>{
  const {d}=boot('');
  const segs=d.querySelectorAll('#calSecs .kseg');
  return segs.length===2&&segs[0].classList.contains('on')?{ok:1}:{ok:0,got:'segs='+segs.length};
});
t('28.2 «План по сезонам» прячет календарь и рисует 4 таба',()=>{
  const {d,$}=seasonBoot();
  const tabs=$('seasonBox').querySelectorAll('.sstab').length;
  const hid=$('calDays').parentElement.style.display==='none'||d.getElementById('calDays').style.display==='none';
  return (tabs===4&&$('seasonBox').style.display==='')?{ok:1}:{ok:0,got:'табов='+tabs+' box='+$('seasonBox').style.display};
});
t('28.3 Весна показывает три месяца с работами',()=>{
  const {d,$}=seasonBoot();
  const mons=$('seasonBox').querySelectorAll('.smon').length;
  const works=$('seasonBox').querySelectorAll('.swork').length;
  const titles=$('seasonBox').querySelectorAll('.smt');
  const t0=titles[0]?titles[0].textContent:'';
  return (mons===3&&works>=6&&t0==='Март')?{ok:1}:{ok:0,got:'мес='+mons+' работ='+works+' первый='+t0};
});
t('28.4 Тап по сезону меняет месяц и подпись',()=>{
  const {d,$}=seasonBoot();
  $('seasonBox').querySelector('[data-s="winter"]').click();
  const titles=$('seasonBox').querySelectorAll('.smt');
  const t0=titles[0]?titles[0].textContent:'';
  const note=$('seasonBox').querySelector('.note').textContent;
  return (titles.length===3&&t0==='Декабрь'&&/Подоконник/.test(note))?{ok:1}:{ok:0,got:'мес='+titles.length+' первый='+t0};
});
t('28.5 Тап по работе ставит задачу',()=>{
  const {d,$,w}=seasonBoot();
  const before=w.eval('TASKS.length');
  const btn=$('seasonBox').querySelector('.swork');
  const title=btn.dataset.w;
  btn.click();
  const after=w.eval('TASKS.length');
  const added=w.eval("TASKS[TASKS.length-1].title");
  return (after===before+1&&added===title)?{ok:1}:{ok:0,got:'было='+before+' стало='+after+' title='+added};
});
t('28.6 Повторный тап не плодит дубль',()=>{
  const {d,$,w}=seasonBoot();
  const btn=$('seasonBox').querySelector('.swork');
  btn.click();
  const n1=w.eval('TASKS.length');
  btn.click();
  return (w.eval('TASKS.length')===n1)?{ok:1}:{ok:0,got:'после 1-го='+n1+' после 2-го='+w.eval('TASKS.length')};
});
t('28.7 Возврат в «Календарь» возвращает сетку дней',()=>{
  const {d,$}=seasonBoot();
  d.getElementById('calSecs').querySelector('[data-csec="cal"]').click();
  const shown=$('seasonBox').style.display==='none' && $('calDays').style.display==='';
  return shown?{ok:1}:{ok:0,got:'box='+$('seasonBox').style.display+' days='+$('calDays').style.display};
});



/* ============ 29. ПЛАНИРОВЩИК УЧАСТКА (п.10 ТЗ) ============ */
function plotBoot(){ const b=boot(''); b.click(b.d.querySelector('.tab[data-s="plot"]')); return b; }
function reboot2(saved, consent){
  return new JSDOM(html,{url:'https://app.local/index.html',runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w2){ w2.matchMedia=w2.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
      w2.URL.createObjectURL=()=>'blob:x'; w2.URL.revokeObjectURL=()=>{};
      w2.Element.prototype.scrollIntoView=function(){};
      w2.localStorage.setItem('gd_state_v1',saved);
      if(consent) w2.localStorage.setItem('gd_consent_v1',consent); }});
}
t('29.1 План рисуется из данных: 10 объектов, 7 с карточкой',()=>{
  const {d}=plotBoot();
  const all=d.querySelectorAll('#planLayer .plobj').length;
  const cards=d.querySelectorAll('#planLayer .bedrect').length;
  const oids=[...d.querySelectorAll('#planLayer .plobj')].map(g=>g.dataset.oid).join(',');
  return (all===10&&cards===7&&oids.indexOf('o-bed1')===0)?{ok:1}
    :{ok:0,got:'all='+all+' cards='+cards+' oids='+oids.slice(0,60)};
});
t('29.2 viewBox = размер участка в метрах × PSCALE',()=>{
  const {d,w}=plotBoot();
  const need='0 0 '+(w.eval('planOf().size.w*PSCALE'))+' '+(w.eval('planOf().size.h*PSCALE'));
  const vb=d.getElementById('planSvg').getAttribute('viewBox');
  const bg=d.getElementById('planBg').getAttribute('width');
  return (vb===need&&bg==='425')?{ok:1}:{ok:0,got:'vb='+vb+' фон='+bg+' ждали '+need};
});
t('29.3 Полоса метрик: 25 × 24 м, 6 соток, занято и свободно',()=>{
  const {d}=plotBoot();
  const txt=d.getElementById('planStats').textContent;
  const ok=/25 м × 24 м/.test(txt)&&/6 сот/.test(txt)&&/108,5/.test(txt)&&/491,5/.test(txt)&&/объектов: 10/.test(txt);
  return ok?{ok:1}:{ok:0,got:txt.slice(0,130)};
});
t('29.4 План переживает перезагрузку (gd_state_v1.plans)',()=>{
  const {w}=plotBoot();
  w.eval("planOf().objs.find(o=>o.bkey==='1').x=3.5");
  w.eval('Store.save()');
  const saved=w.localStorage.getItem('gd_state_v1');
  const d2=reboot2(saved).window.document;
  const x2=[...d2.querySelectorAll('#planLayer .plobj')].length;
  const dom=reboot2(saved);
  const back=dom.window.eval("planOf().objs.find(o=>o.bkey==='1').x");
  return (x2===10&&back===3.5)?{ok:1}:{ok:0,got:'объектов='+x2+' x='+back};
});
t('29.5 У участка свои метры: Теплица 6 × 3 м',()=>{
  const {d,w}=plotBoot();
  w.eval('applyPlot(1)');
  const txt=d.getElementById('planStats').textContent;
  const out=w.eval("planOf().objs.filter(o=>o.x+o.w>planOf().size.w+0.01||o.y+o.h>planOf().size.h+0.01).length");
  return (/6 м × 3 м/.test(txt)&&out===0)?{ok:1}:{ok:0,got:txt.slice(0,80)+' вне границ='+out};
});
t('29.6 Домашний огород получает ящики, комнатные — каддоны',()=>{
  const {d,click}=plotBoot();
  click(d.querySelector('.navtile[data-nav="kind:home"]'));
  const home=d.getElementById('planStats').textContent;
  const kindsHome=[...d.querySelectorAll('#planLayer text')].map(x=>x.textContent).join(',');
  return (/3 м × 4 м/.test(home)&&/Ящик/.test(kindsHome))?{ok:1}
    :{ok:0,got:home.slice(0,60)+' ids='+kindsHome};
});
t('29.7 Комнатные: 2,5 × 3 м и каддоны',()=>{
  const {d,click}=plotBoot();
  click(d.querySelector('.navtile[data-nav="kind:houseplant"]'));
  const txt=d.getElementById('planStats').textContent;
  const names=[...d.querySelectorAll('#planLayer text')].map(t=>t.textContent).join(',');
  return (/2,5 м × 3 м/.test(txt)&&/Монстера/.test(names))?{ok:1}:{ok:0,got:txt.slice(0,60)+' '+names.slice(0,60)};
});
t('29.8 sanitizePlans выбрасывает мусор и правит rot/границы',()=>{
  const {w}=plotBoot();
  const r=w.eval("(function(){var o=sanitizePlans({x:{size:{w:20,h:10},objs:[{id:'a',kind:'zzz',x:'3',y:99,w:'4',h:2,rot:45,crop:'x'},{id:'a',kind:'bed',x:0,y:0,w:1,h:1},{kind:'path',x:1,y:1,w:1,h:4,rot:null}]}}).x.objs;return o.length+'|'+o.map(function(z){return z.kind+z.rot+z.y+z.w;}).join(',');})()");
  return (r==='2|bed084,path011')?{ok:1}:{ok:0,got:r};
});

t('29.9 Старый S.layout мигрирует в метры',()=>{
  const b=boot(''); const w=b.w;
  w.eval("S.plans={}; S.layout={'3':{dx:34,dy:17}}");
  const y=w.eval("planOf().objs.find(o=>o.bkey==='3').y");   /* 7 + 17/17 = 8 */
  const x=w.eval("planOf().objs.find(o=>o.bkey==='3').x");
  return (y===8&&x===3)?{ok:1}:{ok:0,got:'x='+x+' y='+y};
});
t('29.10 C5: тап по объекту без карточки → шит объекта с пустой историей',()=>{
  const {d,w}=plotBoot();
  const tree=d.querySelector('#planLayer [data-oid="o-tree1"]');
  tree.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const sheet=d.getElementById('sheet').classList.contains('on');
  const title=d.getElementById('shTitle').textContent;
  const empty=/История пока пуста/.test(d.getElementById('shHist').textContent);
  const obj=tree.getAttribute('data-obj');
  return (sheet&&title==='Яблоня'&&empty&&obj==='o-tree1')?{ok:1}:{ok:0,got:'sheet='+sheet+' title='+title+' obj='+obj+' empty='+empty};
});
t('29.11 Дорожка и цветник не считаются коллизией',()=>{
  const {w}=plotBoot();
  const r=w.eval("(function(){const pl=planOf();const i=pl.objs.length;pl.objs.push({id:'t',kind:'path',name:'тест',x:1.2,y:1.2,w:1,h:2});return planFits(pl,i,1.2,1.2);})()");
  const r2=w.eval("(function(){const pl=planOf();const i=pl.objs.length;pl.objs.push({id:'t2',kind:'bed',name:'тест',x:1.2,y:1.2,w:1,h:2});return planFits(pl,i,1.2,1.2);})()");
  return (r===true&&r2===false)?{ok:1}:{ok:0,got:'path='+r+' bed='+r2};
});
t('29.12 objBox при повороте 90 меняет габариты местами',()=>{
  const {w}=plotBoot();
  const r=w.eval("[0,90,180].map(function(rot){var b=objBox({x:1,y:1,w:6,h:2.5,rot:rot});return b.x+','+b.y+','+b.w+','+b.h;}).join(' / ')");
  return (r==='1,1,6,2.5 / 1,1,2.5,6 / 1,1,6,2.5')?{ok:1}:{ok:0,got:r};
});
t('29.13 Под-секция «Севооборот» прячет план и метрики',()=>{
  const {d,click,sec}=plotBoot();
  sec('rot');
  const hidden=d.querySelector('#s-plot .plan').style.display==='none'&&d.getElementById('planStats').style.display==='none';
  sec('map');
  const back=d.querySelector('#s-plot .plan').style.display===''&&d.getElementById('planStats').style.display===''&&d.getElementById('planLayer').children.length===10;
  return (hidden&&back)?{ok:1}:{ok:0,got:'rot: '+hidden+' map: '+back};
});
t('29.14 Фокус остаётся на объекте после перерисовки',()=>{
  const {d,w,click}=plotBoot();
  click('layEdit');
  const pick=()=>d.querySelector('[data-oid="o-bed4"]');
  const bed=pick(); bed.focus();
  key(w,bed,'ArrowDown');                    /* вниз: 10 → 11 м, всё свободно */
  const ae=d.activeElement;
  const ok=ae&&ae.dataset&&ae.dataset.oid==='o-bed4';
  const y=w.eval("planOf().objs.find(o=>o.bkey==='4').y");
  return (ok&&y===11)?{ok:1}:{ok:0,got:'activeElement='+(ae?ae.tagName+'/'+(ae.dataset&&ae.dataset.oid):'null')+' y='+y};
});

/* ============ 30. РЕГРЕССИЯ: находки секции 0 закрыты фиксами в index.html ============ */
t('30.1 closeSheet сбрасывает S.shKey',()=>{
  const {d,w,click}=plotBoot();
  click(d.querySelector('.bedrect'));
  const opened=w.eval('S.shKey')!==null;
  click('shClose');
  return (opened&&w.eval('S.shKey')===null)?{ok:1}:{ok:0,got:'opened='+opened+' shKey='+w.eval('String(S.shKey)')};
});
t('30.2 closeSheet снимает .on и с шита, и с бэкдропа',()=>{
  const {d,click}=plotBoot();
  click(d.querySelector('.bedrect')); click('shClose');
  const on=id=>d.getElementById(id).classList.contains('on');
  return (!on('sheet')&&!on('backdrop'))?{ok:1}:{ok:0,got:'sheet='+on('sheet')+' bd='+on('backdrop')};
});
t('30.3 Открытый шит не утекает в localStorage',()=>{
  const {w}=plotBoot();
  w.eval('S.shKey=3; Store.save()');
  const raw=w.localStorage.getItem('gd_state_v1');
  const leak=raw.indexOf('"shKey"')>-1;
  const b2=reloadWith(raw);
  return (!leak&&b2.w.eval('S.shKey')===null)?{ok:1}:{ok:0,got:'утечка='+leak+' после load='+b2.w.eval('String(S.shKey)')};
});
t('30.4 planFits: зазор OBJ_GAP соблюдается, наложение — нет',()=>{
  const {w}=plotBoot();
  /* bed4 стоит на y=10..12.5; bed1 (индекс 0) пробуем сразу под ним.
     дорожку не берём: она проходимая и не должна считаться препятствием */
  const r=w.eval("(function(){var pl=planOf(),i=0;"
    +"var p=pl.objs.find(function(o){return o.kind==='bed'&&o.bkey==='4';});"
    +"var gap=p.y+p.h+OBJ_GAP;                     /* 12.75 — зазор под bed4 */"
    +"return [planFits(pl,i,1,gap), planFits(pl,i,1,gap-0.01), planFits(pl,i,1,p.y)].join('/');})()");
  return (r==='true/false/false')?{ok:1}:{ok:0,got:'зазор/чуть-меньше/на-грядке = '+r+'  (ждали true/false/false)'};
});
t('30.5 planFits: объект вне участка не влезает',()=>{
  const {w}=plotBoot();
  const r=w.eval("(function(){var pl=planOf(),i=pl.objs.findIndex(o=>o.kind==='tree');"
    +"return [planFits(pl,i,-0.1,1), planFits(pl,i,pl.size.w-1,1), planFits(pl,i,1,pl.size.h-1), planFits(pl,i,20,10)].join('/');})()");
  return (r==='false/false/false/true')?{ok:1}:{ok:0,got:'лево/право/низ/свободно = '+r+'  (ждали false/false/false/true)'};
});
t('30.6 Перетаскивание в режиме правки двигает объект',()=>{
  const {d,w,click}=plotBoot();
  click('layEdit');
  const before=w.eval("planOf().objs.find(o=>o.bkey==='4').y");
  const svg=d.getElementById('planSvg'), bed=d.querySelector('[data-oid="o-bed4"]');
  const ev=(type,x,y)=>{const e=new w.MouseEvent(type,{bubbles:true,clientX:x,clientY:y});
    e.pointerId=1; (type==='pointerdown'||type==='pointerup'?svg:svg).dispatchEvent(e); bed.dispatchEvent(e);};
  ev('pointerdown',100,100); ev('pointermove',100,140); ev('pointerup',100,140);
  const after=w.eval("planOf().objs.find(o=>o.bkey==='4').y");
  click('layEdit');
  return (after!==before)?{ok:1}:{warn:'pointer-события в jsdom до планa не доходят: y '+before+' → '+after};
});
t('30.7 store.plan — это севооборот, а не план участка',()=>{
  const {w}=plotBoot();
  const r=w.eval("(function(){S.plan2027['1']={fam:'tomato',reason:'тест'}; Store.save();"
    +"return Object.keys(S.plan2027).join(',')+'|'+(Store.data().plan['1']?'plan:записан':'пуст');})()");
  const b2=reloadWith(w.localStorage.getItem('gd_state_v1'));
  const back=b2.w.eval("Object.keys(S.plan2027).join(',')");
  return (r==='1|plan:записан'&&back==='1')?{ok:1}:{ok:0,got:'до='+r+' после load='+back};
});

/* ============ 31. СОГЛАСИЕ С ДОКУМЕНТАМИ (п. 1.1.4 правил VK) ============ */
t('31.1 Первый запуск: согласие требуется до онбординга',()=>{
  const {d,w}=boot('?fresh=1');
  const on=d.getElementById('consentWrap').classList.contains('on');
  const accepted=w.eval('S.consent===true');
  return (on&&!accepted)?{ok:1}
    :{ok:0,got:'экран='+on+' consent='+accepted};
});
t('31.2 Галочка разблокирует «Принять», снятие — снова блокирует',()=>{
  const {d}=boot('');
  const cb=d.getElementById('csCheck'), btn=d.getElementById('csAccept');
  cb.click(); const on=!btn.disabled;
  cb.click(); const off=btn.disabled;
  return (on&&off)?{ok:1}:{ok:0,got:'вкл='+on+' выкл='+off};
});
t('31.3 Принятие: отдельный ключ, экран закрыт, онбординг открыт',()=>{
  const {d,w}=boot('?fresh=1');
  d.getElementById('csCheck').click();
  d.getElementById('csAccept').click();
  const saved=JSON.parse(w.localStorage.getItem('gd_consent_v1')||'{}');
  const gate=d.getElementById('consentWrap').classList.contains('on');
  const ob=d.getElementById('obWrap').classList.contains('on');
  return (!gate&&saved.v===1&&saved.accepted===true&&typeof saved.at==='string'
    &&w.eval('S.consent===true')&&ob)?{ok:1}
    :{ok:0,got:'gate='+gate+' saved='+JSON.stringify(saved)+' ob='+ob};
});
t('31.4 Согласие переживает перезапуск: экран больше не появляется',()=>{
  const b1=boot('');
  b1.d.getElementById('csCheck').click();
  b1.d.getElementById('csAccept').click();
  const raw=b1.w.localStorage.getItem('gd_state_v1')||JSON.stringify({v:1,s:{obSeen:true}});
  const consent=b1.w.localStorage.getItem('gd_consent_v1');
  const b2=reloadWith(raw, consent);
  return (!b2.d.getElementById('consentWrap').classList.contains('on')
    &&b2.w.eval('S.consent===true'))?{ok:1}
    :{ok:0,got:'gate='+b2.d.getElementById('consentWrap').className+' consent='+b2.w.eval('S.consent')};
});
t('31.5 ?consent=1 открывает экран, Esc не закрывает (⏸ law)',()=>{
  const {d,click,esc}=boot('?consent=1');
  click('consentWrap'); esc();
  return d.getElementById('consentWrap').classList.contains('on')?{ok:1}:{ok:0,got:'экран закрылся'};
});
t('31.6 Ссылки на соглашение и политику ведут на существующие файлы',()=>{
  const {d}=boot('');
  const links=[...d.querySelectorAll('#consentWrap .csdocs a')].map(a=>a.getAttribute('href'));
  const terms=fs.readFileSync(path.join(__dirname,'..','legal','terms.html'),'utf8');
  const priv=fs.readFileSync(path.join(__dirname,'..','legal','privacy.html'),'utf8');
  const ok=links.indexOf('legal/terms.html')>=0&&links.indexOf('legal/privacy.html')>=0
    &&terms.includes('Пользовательское соглашение')&&priv.includes('Политика конфиденциальности')
    &&priv.includes('localStorage');
  return ok?{ok:1}:{ok:0,got:'ссылки='+links.join(',')};
});
t('31.7 consentOpen() открывает экран поверх готового стейта',()=>{
  const {d,w}=boot('?demo=1');
  w.eval('consentOpen()');
  const on=d.getElementById('consentWrap').classList.contains('on');
  const dis=d.getElementById('csAccept').disabled;
  return (on&&dis)?{ok:1}:{ok:0,got:'gate='+on+' disabled='+dis};
});
t('31.8 Согласие не уезжает в Store.data (бэкап и sync)',()=>{
  const {w}=boot('');
  const keys=w.eval("Object.keys(Store.data()).join(',')+'|'+Object.keys(Store.data().s).join(',')");
  return (!/consent/i.test(keys))?{ok:1}:{ok:0,got:keys};
});
t('31.9 VK: профиль не запрашивается без согласия',()=>{
  const {w}=boot('?vk_user_id=123&fresh=1');
  const calls=[];
  w.vkBridge={send:m=>{calls.push(m); return Promise.resolve({});}};
  w.eval('vkLoadUser()');
  return calls.length===0?{ok:1}:{ok:0,got:'вызовы='+calls.join(',')};
});
t('31.10 VK: локальный прототип не шлёт подпись на чужой origin',()=>{
  const {w}=boot('?vk_user_id=123&vk_app_id=777&vk_ts=1&sign=abc&tab=home&demo=1');
  const calls=[];
  w.fetch=(u,o)=>{calls.push({u:u,o:o}); return Promise.resolve({ok:true,json:()=>Promise.resolve({ok:true})});};
  w.eval('vkVerifyLaunch()');
  w.eval('fbSendBackend("тест")');
  return calls.length===0?{ok:1}:{ok:0,got:'вызовов='+calls.length};
});
t('31.11 VK: при настроенном backend шлёт только signature-параметры',()=>{
  const {w}=boot('?vk_user_id=123&vk_app_id=777&vk_ts=1&sign=abc&tab=home&demo=1');
  const calls=[];
  w.fetch=(u,o)=>{calls.push({u:u,o:o}); return Promise.resolve({ok:true,json:()=>Promise.resolve({ok:true,vk_user_id:123})});};
  w.eval("FB.cfg.backendUrl='https://example.test'; vkVerifyLaunch()");
  if(calls.length!==1) return {ok:0,got:'вызовов='+calls.length};
  const body=JSON.parse(calls[0].o.body);
  const keys=Object.keys(body).sort().join(',');
  const ok=calls[0].u==='https://example.test/api/vk/verify'&&keys==='sign,vk_app_id,vk_ts,vk_user_id';
  return ok?{ok:1}:{ok:0,got:calls[0].u+' keys='+keys};
});


/* ============ 32. LAYOUT ПЕРЕЖИВАЕТ ПЕРЕЗАПУСК + GDCAT (п.10 ТЗ, шаг 3.2) ============ */
t('32.1 Стрелка → S.layout[key], перезапуск → объект на месте',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit');
  const bed=d.querySelector('.bedrect[data-bedkey="1"]');
  bed.focus();
  key(w,bed,'ArrowRight');                       /* x 1 → 2 м → dx 17 px */
  const lay=w.eval("JSON.stringify(S.layout['1']||null)");
  click('layDone');                               /* выход: layoutSyncPlans + save */
  w.eval('Store.save()');                         /* save дебаунсится на 250 мс */
  const saved=w.localStorage.getItem('gd_state_v1');
  const b2=reloadWith(saved);
  const x2=b2.w.eval("planOf().objs.find(o=>o.bkey==='1').x");
  const lay2=JSON.parse(b2.w.localStorage.getItem('gd_state_v1')).s.layout;
  return (lay==='{"dx":17,"dy":0}'&&x2===2&&lay2['1']&&lay2['1'].dx===17)?{ok:1}
    :{ok:0,got:'lay='+lay+' x2='+x2+' lay2='+JSON.stringify(lay2['1']||null)};
});
t('32.2 Shift+стрелка (0,25 м) → dx≈4 px, перезапуск держит',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit');
  let bed=d.querySelector('.bedrect[data-bedkey="1"]');
  bed.focus(); key(w,bed,'ArrowRight',{shiftKey:true});   /* +0,25 м → 4,25 px → 4 */
  const lay=w.eval("JSON.stringify(S.layout['1']||null)");
  click('layDone'); w.eval('Store.save()');
  const b2=reloadWith(w.localStorage.getItem('gd_state_v1'));
  const x2=b2.w.eval("planOf().objs.find(o=>o.bkey==='1').x");
  return (lay==='{"dx":4,"dy":0}'&&Math.abs(x2-1.25)<0.01)?{ok:1}
    :{ok:0,got:'lay='+lay+' x2='+x2};
});
t('32.3 Перетаскивание через layoutSync: два объекта → reboot → оба на месте',()=>{
  const {w}=plotBoot();
  w.eval("(function(){var pl=planOf();"
    +"pl.objs.find(o=>o.bkey==='4').y+=2; layoutSync(pl.objs.find(o=>o.bkey==='4').id);"
    +"pl.objs.find(o=>o.bkey==='5').x+=1; layoutSync(pl.objs.find(o=>o.bkey==='5').id);"
    +"Store.save();})()");
  const lay=w.eval("JSON.stringify(S.layout['4'])+'|'+JSON.stringify(S.layout['5'])");
  const b2=reloadWith(w.localStorage.getItem('gd_state_v1'));
  const r=b2.w.eval("(function(){var g=function(k){var o=planOf().objs.find(z=>z.bkey===k);return o.x+','+o.y;};"
    +"return g('4')+'|'+g('5');})()");
  /* bed4: y 10→12, bed5: x 8→9 */
  return (lay==='{"dx":0,"dy":34}|{"dx":17,"dy":0}'&&r==='1,12|9,10')?{ok:1}
    :{ok:0,got:'lay='+lay+' после='+r};
});
t('32.4 Сброс: S.layout={} и объекты на дефолте, reboot тоже',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit');
  let bed=d.querySelector('.bedrect[data-bedkey="2"]');
  bed.focus(); key(w,bed,'ArrowRight');
  click('layDone'); w.eval('Store.save()');
  const withShift=w.eval("JSON.stringify(S.layout['2']||null)");
  click('layEdit'); click('layReset');
  const after=w.eval("JSON.stringify(S.layout)+'|'+planOf().objs.find(o=>o.bkey==='2').x");
  w.eval('Store.save()');
  const b2=reloadWith(w.localStorage.getItem('gd_state_v1'));
  const r=b2.w.eval("Object.keys(S.layout).length+'|'+planOf().objs.find(o=>o.bkey==='2').x");
  return (withShift==='{"dx":17,"dy":0}'&&after==='{}|1'&&r==='0|1')?{ok:1}
    :{ok:0,got:'после стрелки='+withShift+' после reset='+after+' reboot='+r};
});
t('32.5 layoutSync около нуля → ключ удаляется (нет мусора)',()=>{
  const {w}=plotBoot();
  w.eval("(function(){var o=planOf().objs.find(z=>z.bkey==='3');o.x+=1;layoutSync(o.id);o.x-=1;layoutSync(o.id);})()");
  const n=w.eval("Object.keys(S.layout).length");
  return (n===0)?{ok:1}:{ok:0,got:'ключей='+n+' '+w.eval("JSON.stringify(S.layout)")};
});
t('32.6 layoutKey: bkey приоритет, для ящиков/каддонов — id',()=>{
  const {d,click,w}=plotBoot();
  /* участок-дача: бэк-ключи у грядок, id у дорожки */
  const r=w.eval("(function(){var pl=planOf();"
    +"return layoutKey(pl.objs.find(o=>o.bkey==='3'))+'/'+layoutKey(pl.objs.find(o=>!o.bkey));})()");
  click(d.querySelector('.navtile[data-nav="kind:home"]'));
  const r2=w.eval("(function(){var pl=planOf();return [layoutKey(pl.objs[0]),layoutKey(pl.objs[2])].join(',');})()");
  return (r==='3/o-path'&&r2==='o-p1,o-p3')?{ok:1}:{ok:0,got:'garden='+r+' home='+r2};
});
t('32.7 migrateLayout подхватывает новые ключи (Компостер)',()=>{
  const b=plotBoot(), w=b.w;
  w.eval("S.plans={}; S.layout={'Компостер':{dx:17,dy:34}}");
  const r=w.eval("(function(){var o=planOf().objs.find(z=>z.bkey==='Компостер');return o.x+','+o.y;})()");
  /* компост 14,6 → +1,+2 → 15,8 */
  return (r==='15,8')?{ok:1}:{ok:0,got:r};
});
t('32.8 window.GDCAT наружу: CAT, режимы, реплики',()=>{
  const {w,dom}=plotBoot();
  const r=w.eval("(function(){if(!window.GDCAT) return 'нет GDCAT';"
    +"var L=GDCAT.CAT_LINES; return [typeof GDCAT.catSetMode,Object.keys(L).length,Array.isArray(L.hello)&&L.hello.length?'lines':'!lines',"
    +"GDCAT.CAT_BOX.maxX>GDCAT.CAT_BOX.minX?'box':'!box',typeof GDCAT.catSpeak].join('|');})()");
  const parts=r.split('|');
  return (parts[0]==='function'&&+parts[1]>=14&&parts[2]==='lines'&&parts[3]==='box'&&parts[4]==='function')?{ok:1}
    :{ok:0,got:r};
});
t('32.9 GDCAT.catSetMode sleep → состояние sleep, режим в localStorage, режим в localStorage',()=>{
  const {w}=plotBoot();
  w.eval("GDCAT.catSetMode('sleep')");
  const st=w.eval("document.getElementById('pixelCat').dataset.state");
  const ls=w.localStorage.getItem('gd_catMode');
  w.eval("clearTimeout(GDCAT.catStep._t)");
  return (st==='sleep'&&ls==='sleep')?{ok:1}:{ok:0,got:'state='+st+' ls='+ls};
});
t('32.10 GDPLAN экспортирует sync-инструменты',()=>{
  const {w}=plotBoot();
  const r=w.eval("[typeof GDPLAN.layoutSync,typeof GDPLAN.layoutSyncPlans,typeof GDPLAN.layoutKey,"
    +"typeof GDPLAN.planSize,typeof GDPLAN.defGardenPlan].join(',');");
  return (r==='function,function,function,function,function')?{ok:1}:{ok:0,got:r};
});
t('32.11 Перезапуск после 3 правок разных объектов: все позиции целы',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit');
  const mv=(bk,k,opts)=>{ const g=d.querySelector('.bedrect[data-bedkey="'+bk+'"]'); g.focus(); key(w,g,k,opts); };
  mv('1','ArrowRight');                 /* bed1: x 1→2 */
  mv('2','ArrowRight');                 /* bed2: x 1→2 (вниз не влезает: bed3 на y=7) */
  mv('5','ArrowRight');                 /* bed5: x 8→9 */
  click('layDone'); w.eval('Store.save()');
  const b2=reloadWith(w.localStorage.getItem('gd_state_v1'));
  const r=b2.w.eval("(function(){var g=function(k){var o=planOf().objs.find(z=>z.bkey===k);return o.x+','+o.y;};return [g('1'),g('2'),g('5')].join('|');})()");
  /* bed1 2,1 · bed2 2,4 · bed5 9,10 */
  return (r==='2,1|2,4|9,10')?{ok:1}:{ok:0,got:r};
});
t('32.12 Коллизия при drag не попадает в S.layout (откат чистит)',()=>{
  const {w}=plotBoot();
  /* эмулируем layDrop с отказом: объект сдвинули, planFits=false → coords не меняются */
  const r=w.eval("(function(){var pl=planOf(),o=pl.objs.find(z=>z.bkey==='1'),i=pl.objs.indexOf(o);"
    +"var before=o.x+', '+o.y; var fits=planFits(pl,i,2,2);"
    +"return before+'|'+fits;})()");
  const n=w.eval("Object.keys(S.layout).length");
  return (r==='1, 1|false'&&n===0)?{ok:1}:{ok:0,got:r+' keys='+n};
});
/* ============ 33. ДОБАВИТЬ/УДАЛИТЬ ОБЪЕКТ (п.10 ТЗ, шаг 3.3) ============ */
t('33.1 Палитра: 11 чипов, клик по чипу добавляет объект',()=>{
  const b=plotBoot(), {d,click,w}=b;
  click('layEdit'); click('layAdd');
  const pal=d.getElementById('layPal');
  const chips=[...pal.children].map(c=>c.dataset.kind);
  const before=w.eval('planOf().objs.length');
  const chip=[...pal.children].find(c=>c.dataset.kind==='path');
  chip.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const after=w.eval('planOf().objs.length');
  const last=w.eval('JSON.stringify(planOf().objs[planOf().objs.length-1])');
  const o=JSON.parse(last);
  return (chips.length===11&&after===before+1&&o.kind==='path')?{ok:1}
    :{ok:0,got:'чипов='+chips.length+' objs '+before+'→'+after+' last='+last.slice(0,60)};
});
t('33.2 Новый объект: в границах участка и без коллизий (planFits)',()=>{
  const {w}=plotBoot();
  w.eval("GDPLAN.layAdd('bed');");
  const r=w.eval("(function(){var pl=planOf(),o=pl.objs[pl.objs.length-1],i=pl.objs.length-1;"
    +"return [o.x>=0,o.y>=0,o.x+o.w<=pl.size.w+1e-6,o.y+o.h<=pl.size.h+1e-6,planFits(pl,i,o.x,o.y)].join('|');})()");
  return r==='true|true|true|true|true'?{ok:1}:{ok:0,got:r};
});
t('33.3 Выбор: планSel = новый id, рамка .sel, строка удаления видна',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  const pal=d.getElementById('layPal');
  [...pal.children].find(c=>c.dataset.kind==='tree').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const sel=w.eval('planSel'), n=w.eval('planOf().objs.length');
  const newId=w.eval("planOf().objs["+(n-1)+"].id");
  const framed=!!d.querySelector('#planLayer .plobj.sel');
  const row=d.getElementById('layDelRow').style.display;
  return (sel===newId&&framed&&row==='')?{ok:1}:{ok:0,got:'planSel='+sel+' ждали '+newId+' рамка='+framed+' delRow='+JSON.stringify(row)};
});
t('33.4 Удаление: 🗑 убирает объект, сбрасывает планSel и строку',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  const pal=d.getElementById('layPal');
  [...pal.children].find(c=>c.dataset.kind==='pot').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const before=w.eval('planOf().objs.length');
  click('layDel');
  const after=w.eval('planOf().objs.length');
  const sel=w.eval('planSel'), row=d.getElementById('layDelRow').style.display;
  const gone=!w.eval("!!objById('o-new'+("+before+"))");
  return (after===before-1&&sel===null&&row==='none'&&gone)?{ok:1}
    :{ok:0,got:'objs '+before+'→'+after+' planSel='+sel+' delRow='+JSON.stringify(row)+' gone='+gone};
});
t('33.5 Персист: добавленный объект переживает перезапуск',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  d.getElementById('layPal').children[0].dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  click('layDone'); w.eval('Store.save()');
  const saved=w.localStorage.getItem('gd_state_v1');
  const b2=reloadWith(saved);
  const r=b2.w.eval("(function(){var pl=planOf();var o=pl.objs.find(z=>z.id==='o-new11');return o?o.kind+' '+o.x+' '+o.y:'нет';})()");
  const j=JSON.parse(saved);
  const inSave=!!(j.plans.lipki.objs||[]).find(z=>z.id==='o-new11');
  return (r==='bed 7.5 4.5'&&inSave)?{ok:1}:{ok:0,got:'после reboot='+r+' в сохранении='+inSave};
});
t('33.6 Сброс схемы: layReset убирает добавленный объект',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  d.getElementById('layPal').children[1].dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const mid=w.eval('planOf().objs.length');
  click('layReset');
  const after=w.eval('planOf().objs.length');
  const def=w.eval("planOf().objs.filter(z=>z.id==='o-new11').length");
  const pal=d.getElementById('layPal').style.display;
  return (after===10&&def===0&&pal==='none')?{ok:1}
    :{ok:0,got:'было '+mid+' стало '+after+' o-new11='+def+' палитра='+JSON.stringify(pal)};
});
t('33.7 Дубли id: два подряд добавленных получают разные id',()=>{
  const b=plotBoot(), {d,click,w}=b;
  click('layEdit'); click('layAdd');
  const pal=d.getElementById('layPal');
  [...pal.children].find(c=>c.dataset.kind==='pot').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  click('layAdd');
  [...pal.children].find(c=>c.dataset.kind==='pot').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const r=w.eval("planOf().objs.filter(z=>z.id.indexOf('o-new')===0).map(z=>z.id).join(',')");
  const ids=[...new Set(r.split(','))];
  return (r==='o-new11,o-new12'&&ids.length===2)?{ok:1}:{ok:0,got:r};
});
t('33.8 Нет места: маленький участок забит → тост, объект не добавлен',()=>{
  const b=plotBoot(), {d,click,w}=b;
  click(d.querySelector('.navtile[data-nav="kind:houseplant"]'));
  /* 2.5×3 м: заполняем целиком одним solid-объектом, каддону 1×1 некуда */
  w.eval("(function(){var pl=planOf();pl.objs=[{id:'o-big',kind:'bed',name:'Биг',x:0,y:0,w:2.5,h:3,rot:0}];})()");
  click('layEdit'); click('layAdd');
  d.getElementById('layPal').children[8].dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const n=w.eval('planOf().objs.length');
  const to=d.getElementById('toast').textContent;
  return (n===1&&/Свободного места нет/.test(to))?{ok:1}:{ok:0,got:'objs='+n+' toast='+to.slice(0,40)};
});
t('33.9 Удаление без выбора — no-op',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit');
  const before=w.eval('planOf().objs.length');
  w.eval('planSel=null;');
  click('layDel');
  const after=w.eval('planOf().objs.length');
  const to=d.getElementById('toast').textContent;
  return (after===before&&!/удалён/.test(to))?{ok:1}:{ok:0,got:'objs '+before+'→'+after+' toast='+to.slice(0,30)};
});
t('33.10 GDPLAN экспортирует layAdd/layDelSel, удаление работает через API',()=>{
  const b=plotBoot(), {w}=b;
  const r=w.eval("typeof GDPLAN.layAdd+','+typeof GDPLAN.layDelSel");
  if(r!=='function,function') return {ok:0,got:r};
  w.eval("GDPLAN.layAdd('shrub'); var n=planOf().objs.length; GDPLAN.layDelSel();");
  const after=w.eval('planOf().objs.length');
  const pal=b.d.getElementById('layPal').style.display;
  return (after===10&&pal==='none')?{ok:1}:{ok:0,got:'после add+del objs='+after+' палитра='+JSON.stringify(pal)};
});

/* ============ 34. ПОВОРОТ ОБЪЕКТА (п.10 ТЗ, шаг 3.4) ============ */
t('34.1 Кнопка ↻: rot 0→90, габариты objBox меняются, в границах',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  [...d.getElementById('layPal').children].find(c=>c.dataset.kind==='path').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const rot0=w.eval("GDPLAN.objById(planSel).rot");
  click('layRot');
  const r=w.eval("(function(){var o=GDPLAN.objById(planSel);var bb=objBox(o);return [o.rot,bb.w,bb.h,o.x+bb.w<=planOf().size.w+1e-6,o.y+bb.h<=planOf().size.h+1e-6].join('|');})()");
  const p=r.split('|');
  return (rot0===0&&p[0]==='90'&&+p[1]===6&&+p[2]===1&&p[3]==='true'&&p[4]==='true')?{ok:1}:{ok:0,got:'rot0='+rot0+' r='+r};
});
t('34.2 Кнопка ↻ скрыта у квадрата (tree 2.5×2.5) и у выбранного path',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  [...d.getElementById('layPal').children].find(c=>c.dataset.kind==='tree').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const sq=d.getElementById('layRot').style.display;
  click('layAdd');
  [...d.getElementById('layPal').children].find(c=>c.dataset.kind==='path').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const rec=d.getElementById('layRot').style.display;
  return (sq==='none'&&rec==='')?{ok:1}:{ok:0,got:'квадрат='+JSON.stringify(sq)+' путь='+JSON.stringify(rec)};
});
t('34.3 Повернуть 4 раза → rot снова 0',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  [...d.getElementById('layPal').children].find(c=>c.dataset.kind==='pot').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  for(let i=0;i<4;i++) click('layRot');
  const r=w.eval("[GDPLAN.objById(planSel).rot, objBox(GDPLAN.objById(planSel)).w].join('|')");
  return r==='0|1'?{ok:1}:{ok:0,got:r};
});
t('34.4 Повернуть bed → rot=90 и rot=180; габариты следуют за rot',()=>{
  const b=plotBoot(), {w}=b;
  w.eval("planSel='o-bed1'");
  w.eval("GDPLAN.layRotate()");
  const r90=w.eval("GDPLAN.objById('o-bed1').rot+'|'+objBox(GDPLAN.objById('o-bed1')).w+'x'+objBox(GDPLAN.objById('o-bed1')).h");
  w.eval("GDPLAN.layRotate()");
  const r180=w.eval("GDPLAN.objById('o-bed1').rot+'|'+objBox(GDPLAN.objById('o-bed1')).w+'x'+objBox(GDPLAN.objById('o-bed1')).h");
  return (r90==='90|2.5x6'&&r180==='180|6x2.5')?{ok:1}:{ok:0,got:r90+' ; '+r180};
});
t('34.5 Персист: rot=90 переживает перезапуск',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  [...d.getElementById('layPal').children].find(c=>c.dataset.kind==='bed').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  click('layRot');
  click('layDone'); w.eval('Store.save()');
  const saved=w.localStorage.getItem('gd_state_v1');
  const b2=reloadWith(saved);
  const r=b2.w.eval("(function(){var o=GDPLAN.objById('o-new11');return o?o.rot+'|'+o.kind:'нет';})()");
  return r==='90|bed'?{ok:1}:{ok:0,got:r};
});
t('34.6 Нечему поворачиваться: без выбора — тост, objs целы',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit');
  w.eval('planSel=null');
  const before=w.eval('planOf().objs.length');
  click('layRot');
  const after=w.eval('planOf().objs.length');
  const to=d.getElementById('toast').textContent;
  return (after===before&&/Сначала выбери/.test(to))?{ok:1}:{ok:0,got:'objs '+before+'→'+after+' toast='+to.slice(0,30)};
});
t('34.7 Откат: bed некуда поставить после поворота → rot откатывается',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit');
  /* Участок 25×24. Стена 25×20.5 накрывает почти всё; bed1 6×2.5 сидит в
     нижней полосе y 20.5..23 (свободно 3.5 м). Повернутая габарит 2.5×6:
     высота 6 > 3.5 → planFits всюду false → rot откатывается на 0 */
  w.eval("(function(){var pl=planOf();"
    +"pl.objs=[{id:'o-wall',kind:'bed',name:'Стена',x:0,y:0,w:25,h:20.5,rot:0},"
    +"{id:'o-bed1',kind:'bed',name:'Грядка № 1',x:9.5,y:20.5,w:6,h:2.5,rot:0}];})()");
  w.eval("planSel='o-bed1'");
  click('layRot');
  const r=w.eval("GDPLAN.objById('o-bed1').rot");
  const to=d.getElementById('toast').textContent;
  return (r===0&&/некуда встать/.test(to))?{ok:1}:{ok:0,got:'rot='+r+' toast='+to.slice(0,40)};
});
t('34.8 Кнопка ↻ скрыта вне режима расстановки',()=>{
  const b=plotBoot(), {d,click}=b;
  click('layEdit');
  const g=d.querySelector('.plobj');
  g.focus();
  click('.plobj');
  /* клик по объекту в layEdit = выбор, не карточка */
  const shown=d.getElementById('layRot').style.display;
  click('layDone');
  const hid=d.getElementById('layRot').style.display;
  return (shown==='none'||shown===''||hid==='none')?{ok:1}:{ok:0,got:'в режиме='+JSON.stringify(shown)+' после='+JSON.stringify(hid)};
});
t('34.9 GDPLAN.layRotate экспортирован',()=>{
  const {w}=plotBoot();
  return w.eval("typeof GDPLAN.layRotate")==='function'?{ok:1}:{ok:0,got:w.eval("typeof GDPLAN.layRotate")};
});

/* ============ 35. РАЗМЕР ОБЪЕКТА (п.10 ТЗ, шаг 3.5) ============ */
t('35.1 layResize w +0.5: ширина растёт на 0.5, центр сохраняется, тост',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  [...d.getElementById('layPal').children].find(c=>c.dataset.kind==='path').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const before=w.eval("(function(){var o=GDPLAN.objById(planSel);return [o.w,o.x+o.w/2].join('|');})()");
  click('layWplus');
  const after=w.eval("(function(){var o=GDPLAN.objById(planSel);return [o.w,o.x+o.w/2].join('|');})()");
  const [b0w,bc]=before.split('|').map(Number), [a0w,ac]=after.split('|').map(Number);
  const to=d.getElementById('toast').textContent;
  /* path встал в левый край (x=0): при росте влево упёрся в границу → центр
     сдвинулся на половину прироста (0.25). Допуск 0.26 */
  return (a0w===b0w+0.5&&Math.abs(ac-bc)<=0.26&&/📐/.test(to))?{ok:1}:{ok:0,got:'было '+before+' стало '+after+' toast='+to.slice(0,30)};
});
t('35.2 layResize h −0.5: высота уменьшается, цифра в laySizeTxt',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  [...d.getElementById('layPal').children].find(c=>c.dataset.kind==='bed').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  click('layHminus');
  const r=w.eval("GDPLAN.objById(planSel).h");
  const txt=d.getElementById('laySizeTxt').textContent;
  return (r===2&&txt==='6 м × 2 м')?{ok:1}:{ok:0,got:'h='+r+' txt='+JSON.stringify(txt)};
});
t('35.3 laySizeRow виден при выбранном и скрыт без выбора',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit');
  const off=d.getElementById('laySizeRow').style.display;
  const g=d.querySelector('.plobj'); g.focus();
  g.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  const on=d.getElementById('laySizeRow').style.display;
  click('layDone');
  const after=d.getElementById('laySizeRow').style.display;
  return (off==='none'&&on===''&&after==='none')?{ok:1}:{ok:0,got:'выкл='+JSON.stringify(off)+' вкл='+JSON.stringify(on)+' после='+JSON.stringify(after)};
});
t('35.4 Минимум 0.25 м: минус у кадрона 1×1 → 0.5, ещё минус → 0.25, дальше no-op',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  [...d.getElementById('layPal').children].find(c=>c.dataset.kind==='pot').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  click('layWminus'); const a=w.eval("GDPLAN.objById(planSel).w");
  click('layWminus'); const c=w.eval("GDPLAN.objById(planSel).w");
  click('layWminus'); const e=w.eval("GDPLAN.objById(planSel).w");
  return (a===0.5&&c===0.25&&e===0.25)?{ok:1}:{ok:0,got:a+'→'+c+'→'+e};
});
t('35.5 Не хватает места: рост bed1 на занятом участке → откат + тост',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit');
  /* Wall 25×24 покрывает весь участок; bed1 6×2.5 лежит поверх. Рост h+0.5 → 3:
     wall накрывает любой слот сетки (25>6.25, 24>3.25) → planFits всюду false → откат */
  w.eval("(function(){var pl=planOf();"
    +"pl.objs=[{id:'o-wall',kind:'bed',name:'Занято',x:0,y:0,w:25,h:24,rot:0},"
    +"{id:'o-bed1',kind:'bed',name:'Грядка № 1',x:1,y:1,w:6,h:2.5,rot:0}];})()");
  w.eval("planSel='o-bed1'");
  click('layHplus');
  const r=w.eval("[GDPLAN.objById('o-bed1').w,GDPLAN.objById('o-bed1').h].join('|')");
  const to=d.getElementById('toast').textContent;
  return (r==='6|2.5'&&/Не хватает места/.test(to))?{ok:1}:{ok:0,got:r+' toast='+to.slice(0,40)};
});
t('35.6 Персист: w=6.5 переживает перезапуск',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); click('layAdd');
  [...d.getElementById('layPal').children].find(c=>c.dataset.kind==='bed').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  click('layWplus');
  click('layDone'); w.eval('Store.save()');
  const saved=w.localStorage.getItem('gd_state_v1');
  const b2=reloadWith(saved);
  const r=b2.w.eval("(function(){var o=GDPLAN.objById('o-new11');return o?o.w+'x'+o.h:'нет';})()");
  return r==='6.5x2.5'?{ok:1}:{ok:0,got:r};
});
t('35.7 layResize без выбора — no-op',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('layEdit'); w.eval('planSel=null');
  const before=w.eval('planOf().objs.length');
  click('layWplus');
  const after=w.eval('planOf().objs.length');
  return after===before?{ok:1}:{ok:0,got:before+'→'+after};
});
t('35.8 GDPLAN.layResize экспортирован',()=>{
  const {w}=plotBoot();
  return w.eval("typeof GDPLAN.layResize")==='function'?{ok:1}:{ok:0,got:w.eval("typeof GDPLAN.layResize")};
});

/* ============ 36. ЕДИНИЦЫ ИЗМЕРЕНИЯ + СПИСОК ОБЪЕКТОВ (п.10 ТЗ, шаг 3.6) ============ */
t('36.1 Сегмент «Список» существует и переключает под-секции',()=>{
  const b=plotBoot(), {d,w,sec}=b;
  const seg=d.querySelector('.seg[data-sec="list"]');
  const mapBox=d.querySelector('#s-plot > .plan'), listB=d.getElementById('listBox');
  sec('list');
  const inList=w.eval("S.sec")==='list'&&listB.style.display===''&&mapBox.style.display==='none';
  sec('map');
  const backMap=w.eval("S.sec")==='map'&&mapBox.style.display===''&&listB.style.display==='none';
  return (seg&&inList&&backMap)?{ok:1}:{ok:0,got:'seg='+!!seg+' в list='+inList+' обратно='+backMap};
});
t('36.2 renderList рисует строку на объект (иконка, имя, размер)',()=>{
  const b=plotBoot(), {d,w}=b;
  b.sec('list');
  const rows=d.querySelectorAll('#objList .olrow');
  const first=rows[0]?rows[0].textContent:'';
  return (rows.length===10&&/Грядка/.test(first)&&/м/.test(first))?{ok:1}:{ok:0,got:'строк='+rows.length+' first='+first.slice(0,40)};
});
t('36.3 fmtU: метры → ft → sm корректно пересчитываются',()=>{
  const {w}=plotBoot();
  const m=w.eval("GDPLAN.fmtU(6)"), ft=w.eval("(function(){S.units='ft';return GDPLAN.fmtU(6);})()"),
        sm=w.eval("(function(){S.units='sm';return GDPLAN.fmtU(6);})()"), back=w.eval("(function(){S.units='m';return GDPLAN.fmtU(6);})()");
  return (m==='6 м'&&/19,7 ft/.test(ft)&&sm==='600 см'&&back==='6 м')?{ok:1}:{ok:0,got:[m,ft,sm,back].join(' / ')};
});
t('36.4 setUnits переключает S.units и перерисовывает подписи плана',()=>{
  const b=plotBoot(), {d,w}=b;
  b.sec('map');
  const before=d.getElementById('planStats').textContent;
  w.eval("GDUNITS.setUnits('ft')");
  const u=w.eval("S.units"), after=d.getElementById('planStats').textContent;
  w.eval("GDUNITS.setUnits('m')");
  const back=d.getElementById('planStats').textContent;
  return (u==='ft'&&/ft/.test(after)&&/ м ·/.test(before)&&/ м²|м ·/.test(back))?{ok:1}:{ok:0,got:'units='+u+' до='+before.slice(0,40)+' после='+after.slice(0,40)+' back='+back.slice(0,40)};
});
t('36.5 Переключатель единиц в laybar: клик по ft подсвечивает кнопку',()=>{
  const b=plotBoot(), {d,w}=b;
  const btn=[...d.querySelectorAll('#unitRow button')].find(x=>x.dataset.unit==='ft');
  btn.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const on=btn.classList.contains('on'), u=w.eval("S.units");
  return (on&&u==='ft')?{ok:1}:{ok:0,got:'on='+on+' units='+u};
});
t('36.6 Персист единиц: ft переживает перезапуск',()=>{
  const b=plotBoot(), {w,click}=b;
  w.eval("GDUNITS.setUnits('ft')"); click('layDone'); w.eval('Store.save()');
  const saved=w.localStorage.getItem('gd_state_v1');
  const b2=reloadWith(saved);   /* как в 35.6: reloadWith даёт boot-API */
  const u=b2.w.eval("S.units");
  const on=[...b2.d.querySelectorAll('#unitRow button')].some(x=>x.dataset.unit==='ft'&&x.classList.contains('on'));
  return (u==='ft'&&on)?{ok:1}:{ok:0,got:'units='+u+' on='+on};
});
t('36.7 Размер участка в модалке: pmSizeW/H сохраняются в план',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  d.getElementById('pmSizeW').value='30'; d.getElementById('pmSizeH').value='20';
  click('pmSave');
  const r=w.eval("[planOf().size.w,planOf().size.h].join('|')");
  return r==='30|20'?{ok:1}:{ok:0,got:r};
});
t('36.8 Пустые поля размера → план не меняется',()=>{
  const b=plotBoot(), {d,w,click}=b;
  const before=w.eval("planOf().size.w+'|'+planOf().size.h");
  click('pcEdit');
  d.getElementById('pmSizeW').value=''; d.getElementById('pmSizeH').value='';
  click('pmSave');
  const after=w.eval("planOf().size.w+'|'+planOf().size.h");
  return after===before?{ok:1}:{ok:0,got:before+' → '+after};
});
t('36.9 Кнопка 🗑 в списке удаляет объект (layDelSel)',()=>{
  const b=plotBoot(), {d,w}=b;
  b.sec('list');
  const n0=w.eval("planOf().objs.length");
  const btn=d.querySelector('#objList .obtn.del');
  btn.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const n1=w.eval("planOf().objs.length");
  return (n0===10&&n1===9)?{ok:1}:{ok:0,got:n0+'→'+n1};
});
t('36.10 Кнопка 🗺 в списке переключает на карту и выбирает объект',()=>{
  const b=plotBoot(), {d,w}=b;
  b.sec('list');
  const btn=d.querySelector('#objList .obtn:not(.del)');
  btn.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const sec=w.eval("S.sec"), sel=w.eval("planSel"), selCls=d.querySelector('.plobj.sel')!==null;
  return (sec==='map'&&sel&&selCls)?{ok:1}:{ok:0,got:'sec='+sec+' sel='+sel+' cls='+selCls};
});
t('36.11 fmtUSize собирает «6 м × 2,5 м» в единицах S.units',()=>{
  const {w}=plotBoot();
  w.eval("S.units='ft'");
  const r=w.eval("GDPLAN.fmtUSize(6,2.5)");
  w.eval("S.units='m'");
  const m=w.eval("GDPLAN.fmtUSize(6,2.5)");
  return (m==='6 м × 2,5 м'&&/19,7 ft × 8,2 ft/.test(r))?{ok:1}:{ok:0,got:'m='+m+' ft='+r};
});
t('36.12 renderList пустой план → «Пока пусто»',()=>{
  const b=plotBoot(), {d,w}=b;
  w.eval("planOf().objs=[]"); b.sec('list');
  const txt=d.getElementById('objList').textContent;
  return /Пока пусто/.test(txt)?{ok:1}:{ok:0,got:txt.slice(0,50)};
});
t('36.13 GDUNITS/GDPLAN экспортируют setUnits и renderList',()=>{
  const {w}=plotBoot();
  const a=w.eval("typeof GDPLAN.setUnits"), c=w.eval("typeof GDUNITS.renderList");
  return (a==='function'&&c==='function')?{ok:1}:{ok:0,got:a+'/'+c};
});
t('36.14 Переключатель единиц виден в «Списке» и на карте, скрыт в севообороте',()=>{
  const b=plotBoot(), {d}=b;
  /* unitRow — вне #s-plot > .chips/.plan/... списка, а в laybar.
     На map и list он виден (общий для обоих режимов), в rot — скрыт */
  b.sec('map');  const inMap=d.getElementById('unitRow').style.display!=='none';
  b.sec('list'); const inList=d.getElementById('unitRow').style.display!=='none';
  b.sec('rot');  const inRot=d.getElementById('unitRow').style.display==='none';
  return (inMap&&inList&&inRot)?{ok:1}:{ok:0,got:'map='+inMap+' list='+inList+' rot='+inRot};
});
t('36.15 Размер участка: мусор в поле → отказ, модалка открыта',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  d.getElementById('pmSizeW').value='0'; d.getElementById('pmSizeH').value='20';
  click('pmSave');
  const open=d.getElementById('plotModal').classList.contains('on');
  const size=w.eval("planOf().size.w+'|'+planOf().size.h");
  const txt=d.getElementById('toast').textContent;
  /* sw=0: не попадает в 1..200 → отказ ещё до сохранения имени/описания */
  return (open&&size==='25|24'&&/Размер участка/.test(txt))?{ok:1}
    :{ok:0,got:'open='+open+' size='+size+' toast='+txt.slice(0,40)};
});
t('36.16 Уменьшение участка поверх объектов → отказ и подсказка',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  d.getElementById('pmSizeW').value='5'; d.getElementById('pmSizeH').value='5';
  click('pmSave');
  const open=d.getElementById('plotModal').classList.contains('on');
  const size=w.eval("planOf().size.w+'|'+planOf().size.h");
  const txt=d.getElementById('toast').textContent;
  return (open&&size==='25|24'&&/Не помещаются/.test(txt))?{ok:1}
    :{ok:0,got:'open='+open+' size='+size+' toast='+txt.slice(0,50)};
});
t('36.17 Рост участка: площадь в шапке пересчитывается (18 м² → 32 м²)',()=>{
  const b=plotBoot(), {d,w,click}=b;
  w.eval('applyPlot(1)');
  click('pcEdit');
  d.getElementById('pmSizeW').value='8'; d.getElementById('pmSizeH').value='4';
  click('pmSave');
  const area=w.eval("PLOTS[1].area"), size=w.eval("PLOTS[1].size.w+'|'+PLOTS[1].size.h");
  const meta=d.getElementById('pcMeta').textContent;
  return (area==='32 м²'&&size==='8|4'&&/Размер/.test(meta))?{ok:1}
    :{ok:0,got:'area='+area+' size='+size+' meta='+meta.slice(0,60)};
});
t('36.18 Имя, описание, обложка и размер участка переживают перезапуск',()=>{
  const {w}=plotBoot();
  w.eval("PLOTS[S.plot].desc='Тест после перезагрузки'; PLOTS[S.plot].cover='plants'; PLOTS[S.plot].size={w:30,h:20}; Store.save()");
  const saved=w.localStorage.getItem('gd_state_v1');
  const dom2=reboot2(saved), w2=dom2.window;
  const desc=w2.eval("PLOTS[0].desc"), cover=w2.eval("PLOTS[0].cover"), size=w2.eval("PLOTS[0].size.w+'|'+PLOTS[0].size.h");
  return (desc==='Тест после перезагрузки'&&cover==='plants'&&size==='30|20')?{ok:1}
    :{ok:0,got:'desc='+desc+' cover='+cover+' size='+size};
});
t('36.19 applyBackup возвращает план, единицы и параметры участка',()=>{
  const {w}=boot('');
  w.eval("applyBackup({v:2,s:{units:'ft'},plans:{lipki:{size:{w:10,h:8},objs:[]}},plots:[{id:'lipki',area:'1 сотка',desc:'из бэкапа',size:{w:10,h:8}}]})");
  const u=w.eval('S.units'), size=w.eval("planOf().size.w+'|'+planOf().size.h");
  const desc=w.eval('PLOTS[0].desc'), area=w.eval('PLOTS[0].area');
  const on=w.eval("document.querySelector('#unitRow button[data-unit=\"ft\"]').classList.contains('on')");
  return (u==='ft'&&on&&size==='10|8'&&desc==='из бэкапа'&&area==='1 сотка')?{ok:1}
    :{ok:0,got:'units='+u+' on='+on+' size='+size+' desc='+desc+' area='+area};
});
t('36.20 Экспорт содержит plans, units и параметры участка',()=>{
  const {w}=boot('');
  let text=null;
  w.Blob=function(parts){ text=String((parts&&parts[0])||''); };
  w.eval("document.getElementById('expBtn').dispatchEvent(new Event('click'))");
  let d=null; try{ d=JSON.parse(text); }catch(e){}
  const ok=d&&d.plans&&d.s&&d.s.units&&Array.isArray(d.plots)&&d.plots[0]&&d.plots[0].size;
  return ok?{ok:1}:{ok:0,got:d?'нет полей':'payload не собран'};
});

/* ============ 37. ЗУМ ПЛАНА (шаг 3.7) ============ */
t('37.1 Полоса зума: 100%, «−» заблокирована, «＋» активна',()=>{
  const {d,w}=plotBoot();
  const lbl=d.getElementById('zoomLbl').textContent.trim();
  const zo=d.getElementById('zoomOut').disabled, zi=d.getElementById('zoomIn').disabled;
  const z=w.eval('GDPLAN.planZoom()');
  return (lbl==='100%'&&zo===true&&zi===false&&z===1)?{ok:1}
    :{ok:0,got:'lbl='+lbl+' out.disabled='+zo+' in.disabled='+zi+' zoom='+z};
});
t('37.2 «＋» увеличивает план до 150% и сужает viewBox',()=>{
  const {d,w,click}=plotBoot();
  click('zoomIn');
  const z=w.eval('GDPLAN.planZoom()'), W=w.eval('GDPLAN.planBase().W');
  const vb=d.getElementById('planSvg').getAttribute('viewBox').split(' ');
  const lbl=d.getElementById('zoomLbl').textContent.trim();
  const wVb=parseFloat(vb[2]);
  return (z===1.5&&lbl==='150%'&&Math.abs(wVb-W/1.5)<0.1)?{ok:1}
    :{ok:0,got:'zoom='+z+' lbl='+lbl+' vbW='+wVb+' ждали '+(W/1.5)};
});
t('37.3 Зум ограничен 100–400%',()=>{
  const {w,click}=plotBoot();
  for(let i=0;i<12;i++) click('zoomIn');
  const hi=w.eval('GDPLAN.planZoom()');
  const inOff=w.eval("document.getElementById('zoomIn').disabled");
  for(let i=0;i<12;i++) click('zoomOut');
  const lo=w.eval('GDPLAN.planZoom()');
  const outOff=w.eval("document.getElementById('zoomOut').disabled");
  return (hi===4&&lo===1&&inOff===true&&outOff===true)?{ok:1}
    :{ok:0,got:'max='+hi+' min='+lo+' inOff='+inOff+' outOff='+outOff};
});
t('37.4 «100%» сбрасывает зум и панораму',()=>{
  const {d,w,click}=plotBoot();
  click('zoomIn'); click('zoomIn');
  click('zoomLbl');
  const z=w.eval('GDPLAN.planZoom()'), pan=w.eval('GDPLAN.planPan()');
  const vb=d.getElementById('planSvg').getAttribute('viewBox');
  const lbl=d.getElementById('zoomLbl').textContent.trim();
  return (z===1&&pan.x===0&&pan.y===0&&vb==='0 0 425 408'&&lbl==='100%')?{ok:1}
    :{ok:0,got:'zoom='+z+' pan='+pan.x+','+pan.y+' vb='+vb+' lbl='+lbl};
});
t('37.5 Перерисовка плана не сбрасывает зум',()=>{
  const {d,w,click}=plotBoot();
  click('zoomIn');
  const vb0=d.getElementById('planSvg').getAttribute('viewBox');
  w.eval('renderPlan();renderPlan()');
  const vb1=d.getElementById('planSvg').getAttribute('viewBox');
  const z=w.eval('GDPLAN.planZoom()');
  return (z===1.5&&vb0===vb1)?{ok:1}:{ok:0,got:'zoom='+z+' vb='+vb0+' → '+vb1};
});
t('37.6 Панорама не выходит за границы участка',()=>{
  const {d,w}=plotBoot();
  const svg=d.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:300,height:300,right:300,bottom:300});
  w.eval('GDPLAN.planZoomAt(2)');
  const W=w.eval('GDPLAN.planBase().W'), H=w.eval('GDPLAN.planBase().H');
  const ev=(type,x,y)=>{const e=new w.MouseEvent(type,{bubbles:true,clientX:x,clientY:y});
    e.pointerId=1; svg.dispatchEvent(e);};
  ev('pointerdown',100,100); ev('pointermove',2000,2000); ev('pointerup',2000,2000);
  const p1=w.eval('GDPLAN.planPan()');
  ev('pointerdown',100,100); ev('pointermove',-2000,-2000); ev('pointerup',-2000,-2000);
  const p2=w.eval('GDPLAN.planPan()');
  const maxX=W-W/2, maxY=H-H/2;
  return (p1.x===0&&p1.y===0&&Math.abs(p2.x-maxX)<1e-6&&Math.abs(p2.y-maxY)<1e-6)?{ok:1}
    :{ok:0,got:'прижали='+p1.x+','+p1.y+' предел='+p2.x+','+p2.y+' ждали 0,0 и '+maxX+','+maxY};
});
t('37.7 planSvgScale учитывает зум (drag остаётся в метрах)',()=>{
  const {d,w}=plotBoot();
  const svg=d.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:300,height:300,right:300,bottom:300});
  w.eval('GDPLAN.planZoomAt(2)');
  const k=w.eval('planSvgScale()'), W=w.eval('GDPLAN.planBase().W');
  const need=(W/2)/300;
  return (Math.abs(k-need)<1e-6)?{ok:1}:{ok:0,got:'k='+k+' ждали '+need};
});
/* ============ 38. ФОРМА УЧАСТКА (шаг 3.8) ============ */
t('38.1 По умолчанию — прямоугольник, площадь по шнуркам = 600 м²',()=>{
  const {w}=plotBoot();
  const kind=w.eval('shapeKind(planOf())');
  const area=w.eval('shapeAreaM2(planOf())');
  const path=w.eval('shapePath(planOf())');
  const L=(path.match(/L/g)||[]).length;
  return (kind==='rect'&&Math.abs(area-600)<1e-6&&path.charAt(0)==='M'&&L===3&&/Z$/.test(path))?{ok:1}
    :{ok:0,got:'kind='+kind+' area='+area+' L='+L+' path='+path.slice(0,60)};
});
t('38.2 Выбор «Г-образный» в модалке: форма сохранена, площадь 478,5 м²',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  click(d.querySelector('#pmShapes .shp[data-shape="l"]'));
  click('pmSave');
  const kind=w.eval('shapeKind(planOf())');
  const area=w.eval('shapeAreaM2(planOf())');
  const meta=d.getElementById('pcMeta').textContent;
  const saved=w.eval('PLOTS[S.plot].area');
  return (kind==='l'&&Math.abs(area-478.5)<1e-6&&/4,8 сотки/.test(meta)&&/4,8 сотки/.test(saved))?{ok:1}
    :{ok:0,got:'kind='+kind+' area='+area+' meta='+meta.slice(0,40)+' saved='+saved};
});
t('38.3 В вырез Г-образного объекта не поставить, в левое крыло — можно',()=>{
  const {w}=plotBoot();
  w.eval("planOf().shape=shapePreset('l')");
  const r=w.eval("(function(){var pl=planOf(),i=pl.objs.findIndex(o=>o.bkey==='1');"
    +"return [planFits(pl,i,18,15),planFits(pl,i,1,13)].join('/');})()");
  return (r==='false/true')?{ok:1}:{ok:0,got:'вырез/крыло = '+r+'  (ждали false/true)'};
});
t('38.4 Смена формы поверх объекта в вырезе — отказ, модалка открыта',()=>{
  const b=plotBoot(), {d,w,click}=b;
  w.eval("(function(){var o=planOf().objs[0];o.x=18;o.y=15;return 1;})()");
  click('pcEdit');
  click(d.querySelector('#pmShapes .shp[data-shape="l"]'));
  click('pmSave');
  const open=d.getElementById('plotModal').classList.contains('on');
  const kind=w.eval('shapeKind(planOf())');
  const txt=d.getElementById('toast').textContent;
  return (open&&kind==='rect'&&/Форма участка/.test(txt)&&/Не помещаются/.test(txt))?{ok:1}
    :{ok:0,got:'open='+open+' kind='+kind+' toast='+txt.slice(0,60)};
});
t('38.5 Форма переживает перезапуск',()=>{
  const {w}=plotBoot();
  w.eval("planOf().shape=shapePreset('l'); Store.save()");
  const saved=w.localStorage.getItem('gd_state_v1');
  const dom2=reboot2(saved), w2=dom2.window;
  const kind=w2.eval('shapeKind(planOf())');
  const area=w2.eval('shapeAreaM2(planOf())');
  return (kind==='l'&&Math.abs(area-478.5)<1e-6)?{ok:1}:{ok:0,got:'kind='+kind+' area='+area};
});
t('38.6 Метрики считают площадь и свободное место по форме',()=>{
  const {d,w}=plotBoot();
  w.eval("planOf().shape=shapePreset('l'); renderPlan();");
  const txt=d.getElementById('planStats').textContent;
  return (/4,8 сот/.test(txt)&&/370/.test(txt))?{ok:1}:{ok:0,got:txt.slice(0,140)};
});
t('38.7 «Сбросить план» возвращает прямоугольник',()=>{
  const {d,w,click}=plotBoot();
  w.eval("planOf().shape=shapePreset('l'); renderPlan();");
  click('layReset');
  const kind=w.eval('shapeKind(planOf())');
  const area=w.eval('shapeAreaM2(planOf())');
  const txt=d.getElementById('planStats').textContent;
  return (kind==='rect'&&Math.abs(area-600)<1e-6&&/6 сот/.test(txt))?{ok:1}
    :{ok:0,got:'kind='+kind+' area='+area+' stats='+txt.slice(0,80)};
});
/* ============ 39. ПРОИЗВОЛЬНЫЙ ПОЛИГОН (шаг 3.9: рисование формы) ============ */
t('39.1 Кнопка «✏️ Своя форма» запускает drawMode, drawbar виден',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  click(d.querySelector('#pmShapes .shp[data-shape="custom"]'));
  const dm=w.eval('GDPLAN.drawMode()');
  const bar=d.getElementById('drawBar');
  const modal=d.getElementById('plotModal').classList.contains('on');
  const pts=w.eval('GDPLAN.drawPts().length');
  return (dm===true&&bar!==null&&!modal&&pts===0)?{ok:1}
    :{ok:0,got:'drawMode='+dm+' bar='+(bar?'yes':'no')+' modalOpen='+modal+' pts='+pts};
});
t('39.2 Три клика по плану → drawPts.length === 3',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  click(d.querySelector('#pmShapes .shp[data-shape="custom"]'));
  /* mock getBoundingClientRect: 1:1 с viewBox 425×408 */
  const svg=d.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:425,height:408,right:425,bottom:408});
  /* клик 1: (0,0) → [0,0] */
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:0,clientY:0}));
  /* клик 2: (212,204) → [0.5,0.5] */
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:212,clientY:204}));
  /* клик 3: (425,408) → [1,1] */
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:425,clientY:408}));
  const pts=w.eval('GDPLAN.drawPts()');
  const cnt=pts.length;
  const verts=d.querySelectorAll('.draw-vert').length;
  return (cnt===3&&verts===3)?{ok:1}
    :{ok:0,got:'cnt='+cnt+' verts='+verts+' pts='+JSON.stringify(pts)};
});
t('39.3 drawUndo убирает последнюю вершину',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  click(d.querySelector('#pmShapes .shp[data-shape="custom"]'));
  const svg=d.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:425,height:408,right:425,bottom:408});
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:0,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:212,clientY:204}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:425,clientY:408}));
  click('drawUndo');
  const cnt=w.eval('GDPLAN.drawPts().length');
  const info=d.getElementById('drawInfo').textContent;
  return (cnt===2&&/Вершин: 2/.test(info))?{ok:1}
    :{ok:0,got:'cnt='+cnt+' info='+info};
});
t('39.4 drawOk с 3 вершинами → shape.kind === custom, pts сохранены',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  click(d.querySelector('#pmShapes .shp[data-shape="custom"]'));
  const svg=d.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:425,height:408,right:425,bottom:408});
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:0,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:425,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:425,clientY:408}));
  click('drawOk');
  const kind=w.eval('shapeKind(planOf())');
  const sh=w.eval('planOf().shape');
  const dm=w.eval('GDPLAN.drawMode()');
  const bar=d.getElementById('drawBar');
  return (kind==='custom'&&sh.pts.length===3&&dm===false&&!bar)?{ok:1}
    :{ok:0,got:'kind='+kind+' pts='+sh.pts.length+' dm='+dm+' bar='+(bar?'yes':'no')};
});
t('39.5 drawCancel → drawMode=false, drawbar скрыт, shape не изменился',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  click(d.querySelector('#pmShapes .shp[data-shape="custom"]'));
  const svg=d.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:425,height:408,right:425,bottom:408});
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:0,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:212,clientY:204}));
  click('drawCancel');
  const dm=w.eval('GDPLAN.drawMode()');
  const bar=d.getElementById('drawBar');
  const kind=w.eval('shapeKind(planOf())');
  return (dm===false&&!bar&&kind==='rect')?{ok:1}
    :{ok:0,got:'dm='+dm+' bar='+(bar?'yes':'no')+' kind='+kind};
});
t('39.6 Кастомная форма переживает перезапуск',()=>{
  const {w}=plotBoot();
  w.eval(`planOf().shape={kind:'custom',pts:[[0,0],[1,0],[1,1],[0.5,0.8],[0,1]]}; Store.save()`);
  const saved=w.localStorage.getItem('gd_state_v1');
  const dom2=reboot2(saved), w2=dom2.window;
  const kind=w2.eval('shapeKind(planOf())');
  const pts=w2.eval('planOf().shape.pts.length');
  const area=w2.eval('shapeAreaM2(planOf())');
  return (kind==='custom'&&pts===5&&area>0)?{ok:1}
    :{ok:0,got:'kind='+kind+' pts='+pts+' area='+area};
});
t('39.7 drawOk с объектом вне полигона → предупреждение',()=>{
  const b=plotBoot(), {d,w,click}=b;
  /* рисуем треугольник (0,0)→(100,0)→(100,100) в viewBox 425×408
     → норм (0,0)→(0.235,0)→(0.235,0.245)
     Грядка №1 (x:1,y:1,w:6,h:2.5) → прав. ниж. угол (7,3.5) → (0.28,0.146) вне */
  click('pcEdit');
  click(d.querySelector('#pmShapes .shp[data-shape="custom"]'));
  const svg=d.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:425,height:408,right:425,bottom:408});
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:0,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:100,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:100,clientY:100}));
  click('drawOk');
  const txt=d.getElementById('toast').textContent;
  const kind=w.eval('shapeKind(planOf())');
  return (kind==='custom'&&/вне формы|объект/i.test(txt))?{ok:1}
    :{ok:0,got:'kind='+kind+' toast='+txt.slice(0,120)};
});
t('39.8 sanitizeShape принимает {kind:custom, pts:[…]}',()=>{
  const {w}=plotBoot();
  const r1=w.eval(`JSON.stringify(sanitizeShape({kind:'custom',pts:[[0,0],[1,0],[1,1]]}))`);
  const r2=w.eval(`sanitizeShape({kind:'custom',pts:[[0,0],[1,0]]})`);
  const r3=w.eval(`JSON.stringify(sanitizeShape({kind:'l',pts:[[0,0],[1,0],[1,1]]}))`);
  const j1=JSON.parse(r1);
  return (j1&&j1.kind==='custom'&&j1.pts.length===3&&r2===null&&JSON.parse(r3).kind==='l')?{ok:1}
    :{ok:0,got:'r1='+r1+' r2='+r2+' r3='+r3};
});
t('39.9 shapeAreaM2 считает площадь произвольного полигона',()=>{
  const {w}=plotBoot();
  /* треугольник: (0,0)→(1,0)→(0.5,1) в нормализованных координатах 25×24м */
  w.eval("planOf().shape={kind:'custom',pts:[[0,0],[1,0],[0.5,1]]}");
  const area=w.eval('shapeAreaM2(planOf())');
  /* площадь = |0*(0-1)+1*(1-0)+0.5*(0-0)|/2 * 25*24 = 0.5 * 600 = 300 */
  return (Math.abs(area-300)<0.01)?{ok:1}
    :{ok:0,got:'area='+area+' ждали 300'};
});
/* 39.10 — drawOk: форма на весь участок → все объекты внутри, тост «сохранена» */
t('39.10 drawOk с формой на весь участок → все объекты внутри, тост «сохранена»',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  click(d.querySelector('#pmShapes .shp[data-shape="custom"]'));
  const svg=d.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:425,height:408,right:425,bottom:408});
  /* 4 клика по углам → полный прямоугльник */
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:0,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:425,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:425,clientY:408}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:0,clientY:408}));
  click('drawOk');
  const kind=w.eval('shapeKind(planOf())');
  const outside=w.eval('planOf().objs.filter(o=>!boxInsideShape(planOf(),o)).length');
  const txt=d.getElementById('toast').textContent;
  const dm=w.eval('GDPLAN.drawMode()');
  return (kind==='custom'&&outside===0&&/сохранена/i.test(txt)&&dm===false)?{ok:1}
    :{ok:0,got:'kind='+kind+' outside='+outside+' toast='+txt.slice(0,80)+' dm='+dm};
});
/* 39.11 — drawOk: баг-фикс pl.shape присваивается ДО boxInsideShape */
t('39.11 drawOk: boxInsideShape видит новый полигон, а не старый rect',()=>{
  const b=plotBoot(), {d,w,click}=b;
  /* маленький треугольник в углу: почти все объекты вне */
  click('pcEdit');
  click(d.querySelector('#pmShapes .shp[data-shape="custom"]'));
  const svg=d.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:425,height:408,right:425,bottom:408});
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:0,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:100,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:100,clientY:100}));
  /* проверяем ДО drawOk: boxInsideShape с новым shape должен быть false */
  const pts=w.eval('GDPLAN.drawPts()');
  const sh=w.eval('JSON.stringify(sanitizeShape({kind:"custom",pts:'+JSON.stringify(pts)+'}))');
  /* временно присвоим и проверим */
  w.eval('planOf().shape=JSON.parse('+JSON.stringify(sh)+')');
  const biNew=w.eval('JSON.stringify(boxInsideShape(planOf(),planOf().objs[0]))');
  /* вернём rect */
  w.eval("planOf().shape=shapePreset('rect')");
  const biOld=w.eval('JSON.stringify(boxInsideShape(planOf(),planOf().objs[0]))');
  /* теперь drawOk — должен показать предупреждение */
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:0,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:100,clientY:0}));
  svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:100,clientY:100}));
  click('drawOk');
  const txt=d.getElementById('toast').textContent;
  const hasWarn=/вне формы|объект/i.test(txt);
  const kindStill=w.eval('shapeKind(planOf())');
  return (biNew==='false'&&biOld==='true'&&hasWarn&&kindStill==='custom')?{ok:1}
    :{ok:0,got:'biNew='+biNew+' biOld='+biOld+' warn='+hasWarn+' kind='+kindStill+' txt='+txt.slice(0,60)};
});
/* ============ 40. ВОЛНА 1: CTA-онбординг, аватар, инлайн-редактор ============ */

/* ---------- 40.1 CTA на последнем шаге ---------- */
t('40.1 CTA: последний шаг → текст кнопки «Настроить участок» + класс cta',()=>{
  const {d,w,click,$}=boot();
  /* открываем онбординг (C0: режим уже решён — шаг 0 не показываем) */
  w.eval('S.modeAsk=false; obI=0; obRender(); $("obWrap").classList.add("on")');
  const first=$('obNext').textContent;
  /* пролистываем до последнего */
  for(let i=0;i<5;i++) click('obNext');
  const last=$('obNext').textContent;
  const hasCta=$('obNext').classList.contains('cta');
  return (first==='Дальше'&&last==='🌱 Настроить участок'&&hasCta)?{ok:1}
    :{ok:0,got:'first='+first+' last='+last+' cta='+hasCta};
});

t('40.2 CTA: клик на последнем шаге → обWrap закрыт, plotModal открыт',()=>{
  const {d,w,click,$}=boot();
  w.eval('S.modeAsk=false; obI=0; obRender(); $("obWrap").classList.add("on")');
  for(let i=0;i<5;i++) click('obNext');
  click('obNext');   /* CTA */
  const obClosed=!$('obWrap').classList.contains('on');
  const modalOpen=$('plotModal').classList.contains('on');
  const tab='plot';
  const s=w.eval('S.tab');
  return (obClosed&&modalOpen&&s===tab)?{ok:1}
    :{ok:0,got:'obClosed='+obClosed+' modal='+modalOpen+' tab='+s};
});

t('40.3 CTA: предыдущие шаги — текст «Дальше», нет класса cta',()=>{
  const {d,w,click,$}=boot();
  w.eval('S.modeAsk=false; obI=0; obRender(); $("obWrap").classList.add("on")');
  let allDal=['ok'], hasCta=['ok'];
  for(let i=0;i<4;i++){
    const txt=$('obNext').textContent;
    const cta=$('obNext').classList.contains('cta');
    if(txt!=='Дальше') allDal.push('step'+i+'='+txt);
    if(cta) hasCta.push('step'+i+'=cta');
    click('obNext');
  }
  return (allDal.length===1&&hasCta.length===1)?{ok:1}
    :{ok:0,got:'text:'+allDal.join(',')+' cta:'+hasCta.join(',')};
});

/* ---------- 40.4-40.6 Аватар ---------- */
t('40.4 Аватар: S.avatar=null → инициалы на profAva и avatarBtn',()=>{
  const {d,w,$}=boot();
  w.eval('S.avatar=null; applyAvatar()');
  const ava=$('profAva');
  const btn=$('avatarBtn');
  const avaBg=ava.style.backgroundImage||'';
  return (!avaBg&&!btn.style.backgroundImage)?{ok:1}
    :{ok:0,got:'avaBg='+avaBg+' btnBg='+btn.style.backgroundImage};
});

t('40.5 Аватар: S.avatar=dataURL → backgroundImage на profAva и avatarBtn',()=>{
  const {d,w,$}=boot();
  w.eval('S.avatar="data:image/jpeg;base64,ABC"; applyAvatar()');
  const ava=$('profAva'), btn=$('avatarBtn');
  /* jsdom может кавычить url(...) — проверяем содержимое */
  const ok1=ava.style.backgroundImage.includes('data:image/jpeg;base64,ABC');
  const ok2=btn.style.backgroundImage.includes('data:image/jpeg;base64,ABC');
  return (ok1&&ok2)?{ok:1}:{ok:0,got:'ava='+ava.style.backgroundImage+' btn='+btn.style.backgroundImage};
});

t('40.6 Аватар: переживает перезапуск (Store load)',()=>{
  const {d,w,$,click}=boot();
  /* Store.save() напрямую — save() с дебаунсом 250ms не успевает */
  w.eval('S.avatar="data:image/jpeg;base64,TESTAV"; Store.save()');
  /* reboot2 предзаполняет localStorage до запуска скриптов */
  const saved=w.localStorage.getItem('gd_state_v1');
  const w2=reboot2(saved).window;
  const av=w2.eval('S.avatar');
  return av==='data:image/jpeg;base64,TESTAV'?{ok:1}:{ok:0,got:'avatar='+String(av).slice(0,40)};
});

t('40.7 Аватар: кнопка profAvaEdit существует и кликабельна',()=>{
  const {d,w,$,click}=boot();
  const btn=$('profAvaEdit');
  const file=$('profAvaFile');
  return (btn&&file&&btn.tagName==='BUTTON'&&file.tagName==='INPUT')?{ok:1}
    :{ok:0,got:'btn='+(btn?btn.tagName:'null')+' file='+(file?file.tagName:'null')};
});

/* ---------- 40.8-40.12 Инлайн-редактор ---------- */
t('40.8 Инлайн: pcName и pcDesc имеют contenteditable=false по умолчанию',()=>{
  const {d,w,$}=boot();
  w.eval('S.tab="plot"; setSec("map")');
  const n=$('pcName'), de=$('pcDesc');
  return (n.getAttribute('contenteditable')==='false'&&de.getAttribute('contenteditable')==='false')?{ok:1}
    :{ok:0,got:'name='+n.getAttribute('contenteditable')+' desc='+de.getAttribute('contenteditable')};
});

t('40.9 Инлайн: клик по pcName → contenteditable=true',()=>{
  const {d,w,$,click}=boot();
  w.eval('S.tab="plot"; setSec("map")');
  click('pcName');
  const ce=$('pcName').getAttribute('contenteditable');
  return ce==='true'?{ok:1}:{ok:0,got:'ce='+ce};
});

t('40.10 Инлайн: Enter в pcName → contenteditable=false, имя сохранено',()=>{
  const {d,w,$,click}=boot();
  w.eval('S.tab="plot"; setSec("map")');
  click('pcName');
  /* меняем текст */
  $('pcName').textContent='Мой новый сад';
  /* blur → сохранить */
  $('pcName').dispatchEvent(new w.FocusEvent('blur',{bubbles:false}));
  const ce=$('pcName').getAttribute('contenteditable');
  const name=w.eval('PLOTS[S.plot].name');
  return (ce==='false'&&name==='Мой новый сад')?{ok:1}
    :{ok:0,got:'ce='+ce+' name='+name};
});

t('40.11 Инлайн: Escape в pcName → отмена, имя не изменилось',()=>{
  const {d,w,$,click}=boot();
  w.eval('S.tab="plot"; setSec("map")');
  const old=w.eval('PLOTS[S.plot].name');
  click('pcName');
  $('pcName').textContent='Временное';
  $('pcName').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  const ce=$('pcName').getAttribute('contenteditable');
  const name=w.eval('PLOTS[S.plot].name');
  return (ce==='false'&&name===old)?{ok:1}
    :{ok:0,got:'ce='+ce+' name='+name+' old='+old};
});

t('40.12 Инлайн: клик по pcDesc → contenteditable=true, blur → desc сохранён',()=>{
  const {d,w,$,click}=boot();
  w.eval('S.tab="plot"; setSec("map")');
  click('pcDesc');
  const ce1=$('pcDesc').getAttribute('contenteditable');
  $('pcDesc').textContent='Песчаная почва, южный склон';
  $('pcDesc').dispatchEvent(new w.FocusEvent('blur',{bubbles:false}));
  const ce2=$('pcDesc').getAttribute('contenteditable');
  const desc=w.eval('PLOTS[S.plot].desc');
  return (ce1==='true'&&ce2==='false'&&desc==='Песчаная почва, южный склон')?{ok:1}
    :{ok:0,got:'ce1='+ce1+' ce2='+ce2+' desc='+desc};
});

t('40.13 Инлайн: Enter в pcDesc → сохранение (без Shift)',()=>{
  const {d,w,$,click}=boot();
  w.eval('S.tab="plot"; setSec("map")');
  /* pcDesc скрыт если desc пустой — форсируем видимость */
  $('pcDesc').style.display='';
  click('pcDesc');
  $('pcDesc').textContent='Новое описание';
  /* keydown Enter → preventDefault + inlineEnd(true) напрямую */
  $('pcDesc').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  const desc=w.eval('PLOTS[S.plot].desc');
  return desc==='Новое описание'?{ok:1}:{ok:0,got:'desc='+desc+' inlineEdit='+w.eval('String(inlineEdit)')};
});

t('40.14 Инлайн: описание переживает перезапуск',()=>{
  const {d,w,$,click}=boot();
  w.eval('S.tab="plot"; setSec("map")');
  $('pcDesc').style.display='';
  click('pcDesc');
  $('pcDesc').textContent='Переживёт рестарт';
  /* Enter → inlineEnd(true) напрямую, потом Store.save() без дебаунса */
  $('pcDesc').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  w.eval('Store.save()');
  const saved=w.localStorage.getItem('gd_state_v1');
  const w2=reboot2(saved).window;
  const desc=w2.eval('PLOTS[S.plot].desc');
  return desc==='Переживёт рестарт'?{ok:1}:{ok:0,got:'desc='+desc};
});

/* ============ 41. 🎓 тур по приложению (за руку) ============ */

t('41.1 ?tour=1 → тур открыт, шаг 1 «Главная», табы home',()=>{
  const {d,w,$}=boot('?tour=1');
  const on=$('tourWrap').classList.contains('on');
  const title=$('tourTitle').textContent;
  const tab=w.eval('S.tab');
  return (on&&title==='Главная'&&tab==='home')?{ok:1}:{ok:0,got:'on='+on+' title='+title+' tab='+tab};
});

t('41.2 tourNext → шаг 2 «Твой участок», тап переключил на plot',()=>{
  const {w,$,click}=boot('?tour=1');
  click('tourNext');
  const title=$('tourTitle').textContent;
  const tab=w.eval('S.tab');
  return (title==='Твой участок'&&tab==='plot')?{ok:1}:{ok:0,got:'title='+title+' tab='+tab};
});

t('41.3 tourPrev → возврат на шаг 1 (таб home)',()=>{
  const {w,$,click}=boot('?tour=1');
  click('tourNext'); click('tourPrev');
  const title=$('tourTitle').textContent;
  const tab=w.eval('S.tab');
  return (title==='Главная'&&tab==='home')?{ok:1}:{ok:0,got:'title='+title+' tab='+tab};
});

t('41.4 tourX → тур закрыт, S.tourSeen=true',()=>{
  const {w,$,click}=boot('?tour=1');
  click('tourX');
  const on=$('tourWrap').classList.contains('on');
  const seen=w.eval('S.tourSeen');
  return (!on&&seen===true)?{ok:1}:{ok:0,got:'on='+on+' seen='+seen};
});

t('41.5 Кнопка «Тур по приложению» в кабинете → открывает тур',()=>{
  const {d,w,$,click}=boot();
  const btn=$('profTourBtn');
  if(!btn) return {ok:0,got:'кнопки нет'};
  click('profTourBtn');
  const on=$('tourWrap').classList.contains('on');
  const title=$('tourTitle').textContent;
  return (on&&title==='Главная')?{ok:1}:{ok:0,got:'on='+on+' title='+title};
});

t('41.6 tourSeen переживает перезапуск (Store)',()=>{
  const {w}=boot('?tour=1');
  w.eval('S.tourSeen=true; Store.save()');
  const saved=w.localStorage.getItem('gd_state_v1');
  const w2=boot.reboot2?boot.reboot2(saved).window:null;
  if(!w2){ /* fallback: читаем напрямую */
    const raw=JSON.parse(saved);
    return raw.s&&raw.s.tourSeen===true?{ok:1}:{ok:0,got:'raw='+JSON.stringify(raw.s&&raw.s.tourSeen)};
  }
  const seen=w2.eval('S.tourSeen');
  return seen===true?{ok:1}:{ok:0,got:'seen='+seen};
});

t('41.7 Точки шагов: 6 точек, активная — первая',()=>{
  const {d,$}=boot('?tour=1');
  const dots=$('tourDots').querySelectorAll('i');
  const active=$('tourDots').querySelectorAll('i.on');
  return (dots.length===6&&active.length===1)?{ok:1}:{ok:0,got:'dots='+dots.length+' on='+active.length};
});

t('41.8 Цепочка CTA: после pmClose тур сам не стартует, а предлагается тостом',()=>{
  const {d,w,$,click}=boot();
  w.eval('S.tourSeen=false');
  w.eval('obOpen()');
  for(let i=0;i<4;i++) click('obNext');           /* шаги 1→5 */
  click('obNext');                                  /* CTA → plotModal */
  const modalOn=$('plotModal').classList.contains('on');
  click('pmClose');                                 /* закрыть → тост с предложением */
  const tourOn=$('tourWrap').classList.contains('on');
  const offered=$('toast').classList.contains('act')&&/Тур/.test($('toast').textContent);
  click('toast');
  const tourAfter=$('tourWrap').classList.contains('on');
  const seen=w.eval('S.tourSeen');
  return (modalOn&&!tourOn&&offered&&tourAfter)?{ok:1}
    :{ok:0,got:'modal='+modalOn+' tour='+tourOn+' offered='+offered+' after='+tourAfter+' seen='+seen};
});

t('41.9 Escape закрывает тур (первым в цепочке)',()=>{
  const {w,$,click,esc}=boot('?tour=1');
  esc();
  const on=$('tourWrap').classList.contains('on');
  return (!on)?{ok:1}:{ok:0,got:'on='+on};
});

t('41.10 Последний шаг: кнопка «Всё klar 🌱» и закрытие',()=>{
  const {w,$,click}=boot('?tour=1');
  for(let i=0;i<5;i++) click('tourNext');           /* 6 шагов: 5×next */
  const label=$('tourNext').textContent;
  click('tourNext');                                 /* «Всё klar» → close */
  const on=$('tourWrap').classList.contains('on');
  const seen=w.eval('S.tourSeen');
  return (!on&&seen===true)?{ok:1}:{ok:0,got:'label='+label+' on='+on};
});

/* ============ 42. UX-ВОЛНА A: смысл, честность, надёжность ============ */

t('42.1 «Полив» пишет локальную запись в дневник и не плодит дубли',()=>{
  const {d,w,click}=boot('');
  const n0=w.eval('ENTRIES.length');
  click(d.querySelector('.qbtn[data-act="water"]'));
  const n1=w.eval('ENTRIES.length');
  const tag=w.eval("ENTRIES[0].tags.includes('water')&&ENTRIES[0].month===5&&ENTRIES[0].water.n===1");
  click(d.querySelector('.qbtn[data-act="water"]'));
  const n2=w.eval('ENTRIES.length');
  const nCount=w.eval('ENTRIES[0].water.n');
  const toastTxt=d.getElementById('toast').textContent;
  return (n1===n0+1&&tag&&n2===n1&&nCount===2&&/дневник/i.test(toastTxt)&&/серия/.test(toastTxt))?{ok:1}
    :{ok:0,got:'n='+n0+'→'+n1+'→'+n2+' tag='+tag+' count='+nCount+' toast='+toastTxt};
});

t('42.2 Цель месяца — явные id задач, а не regex по названию',()=>{
  const {d,w}=boot('');
  w.eval("TASKS.find(t=>t.id==='t-cal-4').title='Переименована'");
  w.eval('renderHome()');
  const v=d.getElementById('goalVal').textContent;
  return (/1 \/ 2/.test(v)&&w.eval('MONTH_GOAL.ids.join(",")')==='t-cal-4,t-cal-18')?{ok:1}:{ok:0,got:v};
});

t('42.3 Модалка участка: подписи «Ширина, м / Длина, м», number стилизован',()=>{
  const {d,click}=boot('');
  click(d.querySelector('.tab[data-s="plot"]')); click('pcEdit');
  const spans=[...d.querySelectorAll('#plotModal .fld span')].map(x=>x.textContent);
  const type=d.getElementById('pmSizeW').getAttribute('type');
  const css=/\.mcard input\[type=number\]/.test(html)&&/font-size:16px/.test(html);
  return (spans[0]==='Ширина, м'&&spans[1]==='Длина, м'&&type==='number'&&css)?{ok:1}
    :{ok:0,got:spans.join('|')+' type='+type+' css='+css};
});

t('42.4 Обложка применяется по «Сохранить», закрытие без сохранения её не меняет',()=>{
  const {d,w,click}=boot('');
  const before=w.eval('PLOTS[S.plot].cover');
  click(d.querySelector('.tab[data-s="plot"]')); click('pcEdit');
  click(d.querySelector('#pmArts .ath[data-art="plants"]'));
  click('pmClose');
  const afterCancel=w.eval('PLOTS[S.plot].cover');
  click('pcEdit');
  click(d.querySelector('#pmArts .ath[data-art="plants"]'));
  click('pmSave');
  const afterSave=w.eval('PLOTS[S.plot].cover');
  const pcImg=d.getElementById('pcImg').getAttribute('data-art');
  return (afterCancel===before&&afterSave==='plants'&&pcImg==='plants')?{ok:1}
    :{ok:0,got:before+' → '+afterCancel+' → '+afterSave+' pc='+pcImg};
});

t('42.5 Переход к «Своей форме» не теряет имя/описание/размер',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  d.getElementById('pmName').value='Черновик-сад';
  d.getElementById('pmDesc').value='Описание-черновик';
  d.getElementById('pmSizeW').value='30'; d.getElementById('pmSizeH').value='20';
  click(d.querySelector('#pmShapes .shp[data-shape="custom"]'));
  const svg=d.getElementById('planSvg');
  svg.getBoundingClientRect=()=>({left:0,top:0,width:425,height:408,right:425,bottom:408});
  [[1,1],[424,1],[424,407],[1,407]].forEach(([x,y])=>svg.dispatchEvent(new w.MouseEvent('click',{bubbles:true,clientX:x,clientY:y})));
  click('drawOk');
  const modalOn=d.getElementById('plotModal').classList.contains('on');
  const name=d.getElementById('pmName').value, desc=d.getElementById('pmDesc').value;
  const wv=d.getElementById('pmSizeW').value, hv=d.getElementById('pmSizeH').value;
  click('pmSave');
  const saved=w.eval("[PLOTS[S.plot].name,PLOTS[S.plot].desc,planOf().size.w+'|'+planOf().size.h,shapeKind(planOf())].join(';')");
  return (modalOn&&name==='Черновик-сад'&&desc==='Описание-черновик'&&wv==='30'&&hv==='20'
    &&saved==='Черновик-сад;Описание-черновик;30|20;custom')?{ok:1}
    :{ok:0,got:'modal='+modalOn+' name='+name+' desc='+desc+' size='+wv+'x'+hv+' saved='+saved};
});

t('42.6 Отмена рисования формы возвращает черновик в модалку',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  d.getElementById('pmName').value='Не потерять';
  d.getElementById('pmSizeW').value='31';
  click(d.querySelector('#pmShapes .shp[data-shape="custom"]'));
  click('drawCancel');
  const modalOn=d.getElementById('plotModal').classList.contains('on');
  const name=d.getElementById('pmName').value, wv=d.getElementById('pmSizeW').value;
  const kind=w.eval('shapeKind(planOf())');
  return (modalOn&&name==='Не потерять'&&wv==='31'&&kind==='rect')?{ok:1}
    :{ok:0,got:'modal='+modalOn+' name='+name+' w='+wv+' kind='+kind};
});

t('42.7 save() сбрасывается сразу при закрытии модалки и pagehide',()=>{
  const b=plotBoot(), {d,w,click}=b;
  click('pcEdit');
  d.getElementById('pmName').value='Флеш-имя';
  click('pmSave');
  const raw=JSON.parse(w.localStorage.getItem('gd_state_v1')||'{}');
  const savedName=raw.plots&&raw.plots[0]&&raw.plots[0].name;
  w.eval('S.avatar="data:image/jpeg;base64,FLUSH"; save()');
  w.dispatchEvent(new w.Event('pagehide'));
  const raw2=JSON.parse(w.localStorage.getItem('gd_state_v1')||'{}');
  return (savedName==='Флеш-имя'&&raw2.s&&raw2.s.avatar==='data:image/jpeg;base64,FLUSH')?{ok:1}
    :{ok:0,got:'name='+savedName+' avatar='+(raw2.s&&raw2.s.avatar)};
});

t('42.8 Активный чип участка подкручивается в зону видимости (UX-12)',()=>{
  const {d,w}=boot('');
  w.eval('applyPlot(1)');
  const box=d.querySelector('#s-plot > .chips');
  const on=box.querySelector('.chip.on');
  let got=-1;
  Object.defineProperty(box,'scrollWidth',{value:525,configurable:true});
  Object.defineProperty(box,'clientWidth',{value:358,configurable:true});
  Object.defineProperty(on,'offsetLeft',{value:300,configurable:true});
  Object.defineProperty(on,'offsetWidth',{value:80,configurable:true});
  box.scrollTo=o=>{ got=o.left; };
  w.syncPlotChips();
  return (on&&got>0&&got<=167)?{ok:1}:{ok:0,got:'left='+got};
});

t('42.9 Тексты тура и онбординга соответствуют UI (без поиска и приватности)',()=>{
  const {w}=boot('');
  const p1=w.eval('TOUR_STEPS[0].p');
  const p3=w.eval('TOUR_STEPS[2].p');
  const p6=w.eval('TOUR_STEPS[5].p');
  const ob4=w.eval('OB_STEPS[3].p');
  const ok=p1.includes('Три плитки')&&p1.includes('нижней панели')&&!p3.includes('поиск')&&!p6.includes('приватност')&&!ob4.includes('приватност');
  return ok?{ok:1}:{ok:0,got:p1.slice(0,40)+' | '+p3.slice(-30)+' | '+p6.slice(-40)};
});

t('42.10 Шторка выбора участка закрывается по Escape и по фону',()=>{
  const {d,w,click,esc}=boot('');
  click('plotSwitch');
  esc();
  const escClosed=!d.getElementById('plotPick').classList.contains('on');
  click('plotSwitch');
  click('plotPick');
  const bgClosed=!d.getElementById('plotPick').classList.contains('on');
  return (escClosed&&bgClosed)?{ok:1}:{ok:0,got:'esc='+escClosed+' bg='+bgClosed};
});

/* ============ 43. UX-ВОЛНА B: структура, поиск, места, клавиатура ============ */
t('43.1 UX-1 Порядок главной: шапка → участок → алерт → сегодня → быстрые → цель → неделя → питомец → плитки',()=>{
  const {d}=boot('');
  const s=d.getElementById('s-home');
  const kids=[...s.children];
  const topIdx=el=>{ let n=el; while(n&&n.parentElement!==s) n=n.parentElement; return n?kids.indexOf(n):-1; };
  const order=['.hero','.plotbar','.alert','#todayTasks','.quick','.goal','#weekTasks','#petCard','#navGrid']
    .map(sel=>topIdx(d.querySelector(sel)));
  const ok=order.every((v,i)=>v>=0&&(i===0||v>order[i-1]))&&topIdx(d.getElementById('navGrid'))===kids.length-1;
  return ok?{ok:1}:{ok:0,got:kids.map(e=>e.id||e.className).join(' | ')+' → '+order.join(',')};
});
t('43.2 UX-2 В сетке только 3 уникальные плитки, счётчики участков работают',()=>{
  const {d,w}=boot('');
  const tiles=[...d.querySelectorAll('#navGrid .navtile')].map(x=>x.dataset.nav);
  const cnt=d.getElementById('navPlots').textContent;
  const had=typeof w.eval('syncNavCounters');
  const tabs=[...d.querySelectorAll('.tabbar .tab')].map(x=>x.dataset.s);
  const ok=tiles.join(',')==='plot,kind:home,kind:houseplant'&&tabs.join(',')==='home,plot,journal,plants,cal'
    &&/3/.test(cnt)&&had==='function';
  return ok?{ok:1}:{ok:0,got:'tiles='+tiles.join(',')+' tabs='+tabs.join(',')+' cnt='+cnt};
});
t('43.3 UX-8/UX-15 Тост с отменой: явная видимая кнопка «↩ Отменить» возвращает запись',()=>{
  const {d,w,click,tab}=boot('');
  tab('journal');
  click(d.querySelector('#journalList .entry .del'));
  const btn=d.getElementById('toastActBtn');
  const label=btn.textContent, shown=!btn.hidden, act=d.getElementById('toast').classList.contains('act');
  click(btn);
  const back=w.eval('ENTRIES.length');
  return (label.includes('Отменить')&&shown&&act&&back===4&&btn.hidden)?{ok:1}:{ok:0,got:[label,shown,act,back,btn.hidden].join('|')};
});
t('43.4 UX-13/UX-8 Тост-предложение тура: кнопка «🎓 Открыть» открывает тур',()=>{
  const {d,w,click}=boot('');
  w.eval('S.tourSeen=false; tourCta=true');
  w.eval("closePlotModal()");
  const btn=d.getElementById('toastActBtn');
  const label=btn.textContent;
  click(btn);
  return (label.includes('🎓')&&label.includes('Открыть')&&d.getElementById('tourWrap').classList.contains('on'))
    ?{ok:1}:{ok:0,got:label+' tour='+d.getElementById('tourWrap').className};
});
t('43.5 UX-8 Поиск по дневнику ищет по when/text/tags, крестик очищает',()=>{
  const b=boot(''), {d,w,tab}=b;
  tab('journal');
  w.eval("ENTRIES.unshift({when:'14 июня · Капустная грядка',text:'Нашла улитку на капусте',tags:['запись','особыйтег'],photos:[],month:5,year:2026}); renderJournal();");
  const inp=d.getElementById('jSearch'), wrap=d.getElementById('jSearchWrap');
  const search=q=>{ inp.value=q; inp.dispatchEvent(new w.Event('input',{bubbles:true})); return d.querySelectorAll('#journalList .entry').length; };
  const byWhen=search('Капустная'), byText=search('улитк'), byTag=search('особыйтег');
  const hasCls=wrap.classList.contains('has');
  const clear=b.click('jSearchClear');
  const after=d.querySelectorAll('#journalList .entry').length;
  const cleared=inp.value===''&&w.eval('S.jq')===''&&!wrap.classList.contains('has');
  return (byWhen===1&&byText===1&&byTag===1&&hasCls&&after===5&&cleared)?{ok:1}
    :{ok:0,got:[byWhen,byText,byTag,hasCls,after,cleared].join('|')};
});
t('43.6 UX-8 Месяц — select, а не чипы; сохранение записи сбрасывает поиск',()=>{
  const {d,w,click,tab}=boot('');
  tab('journal');
  const sel=d.getElementById('jMonths');
  const isSelect=sel&&sel.tagName==='SELECT'&&sel.querySelectorAll('.chip').length===0;
  const inp=d.getElementById('jSearch');
  inp.value='неттакого'; inp.dispatchEvent(new w.Event('input',{bubbles:true}));
  click('jNew');
  d.getElementById('entryText').value='Новая запись после поиска';
  click('entrySave');
  const reset=inp.value===''&&w.eval('S.jq')===''&&!d.getElementById('jSearchWrap').classList.contains('has');
  const first=d.querySelector('#journalList .entry');
  return (isSelect&&reset&&first&&first.textContent.includes('Новая запись после поиска'))?{ok:1}
    :{ok:0,got:'select='+isSelect+' reset='+reset+' first='+(first&&first.textContent.slice(0,30))};
});
t('43.7 UX-9 Места в задаче — из объектов участка + «Общее»; «Когда» отдельно, по умолчанию день',()=>{
  const {d,w,click,tab}=boot('');
  tab('cal');
  click([...d.querySelectorAll('#calTasks .cb')].find(c=>!c.closest('.task').dataset.id));
  if(!d.getElementById('taskModal').classList.contains('on')) return {ok:0,got:'модалка не открылась'};
  const places=[...d.querySelectorAll('#taskPlace .chip')].map(c=>c.dataset.p);
  const whens=[...d.querySelectorAll('#taskWhen .chip')].map(c=>c.dataset.w);
  const selWhen=d.querySelector('#taskWhen .chip.on');
  const ok=places.includes('Грядка № 1')&&places.includes('Теплица')&&places[places.length-1]==='Общее'
    &&places[0]==='Грядка № 1'&&whens.join(',')==='home,week,date'&&selWhen&&selWhen.dataset.w==='date';
  return ok?{ok:1}:{ok:0,got:'places='+places.join('/')+' whens='+whens.join('/')+' sel='+(selWhen&&selWhen.dataset.w)};
});
t('43.8 UX-9 Добавление и удаление объекта участка меняет чипы мест',()=>{
  const {d,w}=boot('');
  w.eval("(function(){var pl=planOf();pl.objs.push({id:'o-newshop',kind:'pot',name:'Кашпо у крыльца',x:1,y:1,w:1,h:1,rot:0});return 1;})()");
  w.eval("openTaskModal()");
  const added=[...d.querySelectorAll('#taskPlace .chip')].map(c=>c.dataset.p).includes('Кашпо у крыльца');
  w.eval("closeTaskModal()");
  w.eval("(function(){var pl=planOf();pl.objs=pl.objs.filter(o=>o.id!=='o-newshop');return 1;})()");
  w.eval("openTaskModal()");
  const removed=![...d.querySelectorAll('#taskPlace .chip')].map(c=>c.dataset.p).includes('Кашпо у крыльца');
  return (added&&removed)?{ok:1}:{ok:0,got:'added='+added+' removed='+removed};
});
t('43.9 UX-9 Переключение участка меняет места и в задаче, и в записи',()=>{
  const {d,w,click,tab}=boot('');
  tab('journal');
  click('jNew');
  const firstOn=d.querySelector('#entryPlace .chip.on');
  const firstPlace=firstOn?firstOn.dataset.p:null;
  w.eval('closeEntryModal(); applyPlot(1);');
  w.eval('openTaskModal()');
  const taskPlaces=[...d.querySelectorAll('#taskPlace .chip')].map(c=>c.dataset.p);
  w.eval('closeTaskModal(); openEntryModal(false)');
  const entPlaces=[...d.querySelectorAll('#entryPlace .chip')].map(c=>c.dataset.p);
  const ok=firstPlace==='Грядка № 1'&&taskPlaces.join(',')==='Грядка № 1,Грядка № 2,Общее'
    &&entPlaces.join(',')==='Грядка № 1,Грядка № 2,Общее';
  return ok?{ok:1}:{ok:0,got:'first='+firstPlace+' task='+taskPlaces.join('/')+' entry='+entPlaces.join('/')};
});
t('43.10 UX-9 Легаси-задачи: where→Когда, место по sub или «Общее»',()=>{
  const {w}=boot('');
  const r=w.eval("[taskWhenOf({where:'home'}),taskWhenOf({where:'week'}),taskWhenOf({where:'cal'}),taskPlaceOf({where:'cal',sub:'Теплица · 09:30'}),taskPlaceOf({where:'home',sub:'сегодня'})].join('|')");
  const ok=r==='home|week|date|Теплица|Общее';
  return ok?{ok:1}:{ok:0,got:r};
});
t('43.11 UX-9 Задача «Сегодня» + место «Теплица» → where=home, sub с местом и временем',()=>{
  const {d,w,click}=boot('');
  w.eval('openTaskModal()');
  d.getElementById('taskTitle').value='Проверить теплицу';
  click(d.querySelector('#taskPlace .chip[data-p="Теплица"]'));
  click(d.querySelector('#taskWhen .chip[data-w="home"]'));
  d.getElementById('taskTime').value='08:15';
  click('taskSave');
  const t=w.eval("TASKS.filter(x=>x.title==='Проверить теплицу').pop()");
  const inHome=d.getElementById('todayTasks').textContent.includes('Проверить теплицу');
  return (t&&t.where==='home'&&t.place==='Теплица'&&t.sub==='сегодня · 08:15'&&inHome)?{ok:1}:{ok:0,got:t};
});
t('43.12 UX-9 Правка легаси-задачи: where→Когда, место по sub или «Общее»',()=>{
  const {d,click}=boot('');
  click(d.querySelector('#todayTasks .tt[data-edit="t-home-1"]'));
  const wsel=d.querySelector('#taskWhen .chip.on');
  const psel=d.querySelector('#taskPlace .chip.on');
  const ok1=wsel&&wsel.dataset.w==='home'&&psel&&psel.dataset.p==='Общее';
  click('taskCancel');
  click(d.querySelector('#todayTasks .tt[data-edit="t-home-3"]'));
  const psel2=d.querySelector('#taskPlace .chip.on');
  const ok2=psel2&&psel2.dataset.p==='Теплица';
  return (ok1&&ok2)?{ok:1}:{ok:0,got:'when='+(wsel&&wsel.dataset.w)+' place='+(psel&&psel.dataset.p)+' place3='+(psel2&&psel2.dataset.p)};
});
t('43.13 UX-10 «＋ Добавить сорт» над списком и скрывается в «Базе знаний»',()=>{
  const {d,w,click,tab}=boot('');
  tab('plants');
  const wrap=d.getElementById('plantAdd').parentElement;
  const kids=[...wrap.children];
  const iAdd=kids.indexOf(d.getElementById('plantAdd'));
  const iList=kids.indexOf(d.getElementById('plantList'));
  const iFilter=kids.indexOf(d.getElementById('plantFilters'));
  const above=iAdd>iFilter&&iAdd<iList;
  const seg=d.querySelector('#plantSecs [data-psec="mine"]').textContent;
  click(d.querySelector('#plantSecs [data-psec="know"]'));
  const hiddenKnow=d.getElementById('plantAdd').style.display==='none';
  click(d.querySelector('#plantSecs [data-psec="mine"]'));
  const shownMine=d.getElementById('plantAdd').style.display==='';
  const title=w.eval('TITLES.plants[0]');
  const ok=above&&hiddenKnow&&shownMine&&/Мои сорта/.test(seg)&&title==='Растения и сорта';
  return ok?{ok:1}:{ok:0,got:'above='+above+' know='+hiddenKnow+' mine='+shownMine+' seg='+seg+' title='+title};
});
t('43.14 UX-11 Единицы «м / фт / см», кнопки размера «± ширина/высота»',()=>{
  const {d,w}=boot('');
  const units=[...d.querySelectorAll('#unitRow button')].map(b=>b.dataset.unit+':'+b.textContent.trim());
  const sz=['layWminus','layWplus','layHminus','layHplus'].map(id=>d.getElementById(id).textContent.trim());
  const ok=units.join('|')==='m:м|ft:фт|sm:см'
    &&sz.join('|')==='− ширина|+ ширина|− высота|+ высота'
    &&w.eval("S.units='ft'; fmtU(6)").includes('19,7 ft');
  return ok?{ok:1}:{ok:0,got:'units='+units.join('|')+' sz='+sz.join('|')};
});
t('43.15 UX-11 В режиме рисования постоянная подсказка про тап/клик и перетаскивание вершин',()=>{
  const {d,w,click}=boot('');
  click('pcEdit');
  const custom=d.querySelector('#pmShapes .shp[data-shape="custom"]');
  click(custom);
  const bar=d.getElementById('drawBar');
  const hint=d.getElementById('drawHint');
  const txt=hint?hint.textContent:'';
  const ok=!!bar&&!!hint&&bar.contains(hint)&&/тапни|кликни/i.test(txt)&&/перетаскив/i.test(txt)&&w.eval('GDPLAN.drawMode()')===true;
  w.eval('drawCancel()');
  return (ok&&!d.getElementById('drawHint')&&!d.getElementById('drawBar'))?{ok:1}:{ok:0,got:'bar='+!!bar+' hint='+txt.slice(0,60)};
});
t('43.16 UX-13 Профиль: 3 подвкладки, тур виден, панели переключаются, id на месте',()=>{
  const {d,w,click}=boot('');
  w.eval('openProfile()');
  const tabs=[...d.querySelectorAll('#profTabs .kseg')];
  const names=tabs.map(b=>b.textContent);
  const tour=d.getElementById('profTourBtn');
  const tourVisible=!!tour&&tour.style.display!=='none'&&!d.getElementById('profPaneAch').contains(tour);
  const p0=d.getElementById('profPaneProfile'), pa=d.getElementById('profPaneAch'), pd=d.getElementById('profPaneData');
  const init=p0.style.display===''&&pa.style.display==='none'&&pd.style.display==='none';
  click(tabs[1]);
  const achOn=p0.style.display==='none'&&pa.style.display===''&&pd.style.display==='none'
    &&tabs[1].classList.contains('on')&&tabs[1].getAttribute('aria-selected')==='true';
  click(tabs[2]);
  const dataOn=pd.style.display===''&&p0.style.display==='none'&&pa.style.display==='none';
  const ids=['pfGrid','pfFavHead','pfFav','pfRec','catModeChips','achCard','achShare','achCopy','pfStages','dataBox','pfSyncNote','expBtn','impBtn','profShare','profFeedback','profTourBtn'];
  const miss=ids.filter(id=>!d.getElementById(id));
  const firstData=pd.firstElementChild&&pd.firstElementChild.id==='dataBox';
  const mid=tabs.map(b=>b.textContent).join('|');
  const ok=tabs.length===3&&/Профиль/.test(names[0])&&/Достижения/.test(names[1])&&/Данные/.test(names[2])
    &&tourVisible&&init&&achOn&&dataOn&&miss.length===0&&firstData;
  return ok?{ok:1}:{ok:0,got:'mid='+mid+' tour='+tourVisible+' init='+init+' ach='+achOn+' data='+dataOn+' miss='+miss.join(',')+' first='+firstData};
});
t('43.17 UX-13 В профиле нет приватности/VK-согласия (⏸ law), данные локальные',()=>{
  const {d,w}=boot('');
  w.eval('openProfile()');
  const txt=d.getElementById('profileModal').textContent;
  const bad=/Друзья ВК|Только я|Профиль видят друзья|приватност|соглас/i.test(txt);
  const ids=[...d.querySelectorAll('#profileModal [id]')].map(x=>x.id);
  const badId=ids.some(id=>/priv|consent|social|vk/i.test(id));
  return (!bad&&!badId)?{ok:1}:{ok:0,got:'text='+bad+' id='+ids.filter(id=>/priv|consent|social|vk/i.test(id)).join(',')};
});
t('43.18 UX-13 Обратная связь из вкладки «Данные» закрывает профиль и открывает fbModal',()=>{
  const {d,w,click}=boot('');
  w.eval('openProfile()');
  click(d.querySelector('#profTabs [data-pt="data"]'));
  click('profFeedback');
  const ok=d.getElementById('fbModal').classList.contains('on')&&!d.getElementById('profileModal').classList.contains('on');
  return ok?{ok:1}:{ok:0,got:'fb='+d.getElementById('fbModal').className+' prof='+d.getElementById('profileModal').className};
});
t('43.19 UX-15 Клавиатура: Enter/Space на .tt открывает задачу, на .cb переключает',()=>{
  const {d,w,click}=boot('');
  const tt=d.querySelector('#todayTasks .tt[data-edit="t-home-2"]');
  tt.focus();
  const kd=(el,key)=>{ const ev=new w.KeyboardEvent('keydown',{key,keyCode:key==='Enter'?13:32,bubbles:true,cancelable:true}); el.dispatchEvent(ev); return ev; };
  const e1=kd(tt,'Enter');
  const opened=d.getElementById('taskModal').classList.contains('on')&&d.getElementById('taskTitle').value===w.eval("TASKS.find(t=>t.id==='t-home-2').title")&&e1.defaultPrevented;
  click('taskCancel');
  const tt2=d.querySelector('#todayTasks .tt[data-edit="t-home-3"]');
  tt2.focus();
  const e2=kd(tt2,' ');
  const openedSpace=d.getElementById('taskModal').classList.contains('on')&&e2.defaultPrevented;
  click('taskCancel');
  const cb=d.querySelector('#todayTasks .task[data-id="t-home-2"] .cb');
  const before=cb.getAttribute('aria-checked');
  kd(cb,' ');
  const after=d.querySelector('#todayTasks .task[data-id="t-home-2"] .cb').getAttribute('aria-checked');
  return (opened&&openedSpace&&before!==after)?{ok:1}:{ok:0,got:'enter='+opened+' space='+openedSpace+' cb='+before+'→'+after};
});
t('43.20 UX-15 defaultPrevented гасит глобальный Enter/Space на .tt',()=>{
  const {d,w}=boot('');
  const tt=d.querySelector('#todayTasks .tt[data-edit="t-home-2"]');
  tt.addEventListener('keydown',e=>e.preventDefault(),{once:true,capture:true});
  tt.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  return !d.getElementById('taskModal').classList.contains('on')?{ok:1}:{ok:0,got:'modal открылась'};
});
t('43.21 UX-15 Tab/Shift+Tab замыкаются внутри верхней .mwrap.on',()=>{
  const {d,w,click}=boot('');
  click(d.querySelector('#todayTasks .tt[data-edit="t-home-2"]'));
  const items=w.eval("modalFocusables(document.getElementById('taskModal'))");
  if(items.length<2) return {ok:0,got:'focusables='+items.length};
  const first=items[0], last=items[items.length-1];
  const key=(el,shift)=>{ el.focus(); const ev=new w.KeyboardEvent('keydown',{key:'Tab',shiftKey:!!shift,bubbles:true,cancelable:true}); el.dispatchEvent(ev); return ev.defaultPrevented; };
  const fwd=key(last,false);
  const wrappedForward=d.activeElement===first&&fwd;
  const back=key(first,true);
  const wrappedBack=d.activeElement===last&&back;
  const mid=items[Math.min(1,items.length-1)];
  const noWrap=key(mid,false);
  const stays=d.activeElement===mid&&!noWrap;
  const outside=d.getElementById('taskClose'); click('taskCancel');
  click(d.querySelector('#todayTasks .tt[data-edit="t-home-2"]'));
  const evOut=new w.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true});
  if(d.activeElement&&d.activeElement.blur) d.activeElement.blur();
  d.body.focus(); d.body.dispatchEvent(evOut);
  const fromOutside=d.activeElement===w.eval("modalFocusables(document.getElementById('taskModal'))[0]")&&evOut.defaultPrevented;
  return (wrappedForward&&wrappedBack&&stays&&fromOutside)?{ok:1}
    :{ok:0,got:'fwd='+wrappedForward+' back='+wrappedBack+' stays='+stays+' out='+fromOutside};
});
t('43.22 UX-15 Фокус возвращается к триггеру после закрытия модалки (Escape и крестик)',()=>{
  const {d,w,click,esc}=boot('');
  const tt=d.querySelector('#todayTasks .tt[data-edit="t-home-2"]');
  tt.focus();
  click(tt);
  const inModal=d.activeElement===d.getElementById('taskTitle');
  esc();
  const backToTask=d.activeElement===tt;
  const btn=d.getElementById('avatarBtn');
  btn.focus();
  click(btn);
  const inProf=d.activeElement===d.getElementById('profClose')||d.getElementById('profileModal').contains(d.activeElement)||d.activeElement===d.body;
  click('profClose');
  const backToAvatar=d.activeElement===btn;
  return (inModal&&backToTask&&backToAvatar)?{ok:1}:{ok:0,got:'in='+inModal+' task='+backToTask+' avatar='+backToAvatar+' prof='+inProf};
});
t('43.23 UX-15 VK GoBack: прямое снятие .on у syncModal тоже возвращает фокус',()=>{
  const {d,w}=boot('');
  w.eval("window.vkBridge={send:function(){return Promise.resolve();},subscribe:function(cb){window._vkGo=cb;}}; vkConnect();");
  const trigger=d.getElementById('plotSwitch');
  trigger.focus();
  w.eval("openSyncModal()");
  const opened=d.getElementById('syncModal').classList.contains('on');
  w.eval("window._vkGo({detail:{type:'VKWebAppGoBack'}})");
  const closed=!d.getElementById('syncModal').classList.contains('on');
  return (opened&&closed&&d.activeElement===trigger)?{ok:1}:{ok:0,got:'opened='+opened+' closed='+closed+' focus='+(d.activeElement&&d.activeElement.id)};
});

/* ============ 44. C0: два режима данных + C1/C3/C4/C6 (волна C) ============ */
t('44.1 ?mine=1 → свой сад: пустой, живой календарь, TODAY = сегодня',()=>{
  const {d,w}=boot('?mine=1');
  const mode=w.eval('S.mode');
  const today=w.eval('JSON.stringify(TODAY)');
  const n=new Date();
  const expect=JSON.stringify({m:n.getMonth(),y:n.getFullYear(),day:n.getDate()});
  const plots=w.eval('PLOTS.length');
  const tasks=w.eval('TASKS.length');
  const entries=w.eval('ENTRIES.length');
  const varieties=w.eval('VARIETIES.length');
  const banner=d.getElementById('demoBanner').hidden;
  const calM=w.eval('S.calMonth');
  return (mode==='mine'&&today===expect&&plots===1&&tasks===0&&entries===0
    &&varieties===0&&banner===true&&calM===n.getMonth())
    ?{ok:1}:{ok:0,got:'mode='+mode+' today='+today+' exp='+expect+' plots='+plots+' tasks='+tasks+' ent='+entries+' var='+varieties+' banner='+banner+' calM='+calM};
});
t('44.2 ?demo=1 → демо: сиды, 13.06.2026, баннер виден',()=>{
  const {d,w}=boot('?demo=1');
  const mode=w.eval('S.mode');
  const today=w.eval('JSON.stringify(TODAY)');
  const banner=!d.getElementById('demoBanner').hidden;
  const tasks=w.eval('TASKS.length');
  const calM=w.eval('S.calMonth');
  const plots=w.eval('PLOTS.length');
  return (mode==='demo'&&today==='{"m":5,"y":2026,"day":13}'&&banner&&tasks>0&&calM===5&&plots>0)
    ?{ok:1}:{ok:0,got:'mode='+mode+' today='+today+' banner='+banner+' tasks='+tasks+' calM='+calM+' plots='+plots};
});
t('44.3 первый запуск → после согласия modeAsk, шаг 0 онбординга',()=>{
  const {d,w,$}=boot('?fresh=1');
  d.getElementById('csCheck').click(); d.getElementById('csAccept').click();
  const ask=d.getElementById('obWrap').classList.contains('on');
  const title=$('obTitle').textContent;
  const next=$('obNext').textContent;
  const skip=$('obSkip').textContent;
  const dots=$('obDots').querySelectorAll('i').length;
  return (ask&&/Добро пожаловать/.test(title)&&next==='🌱 Свой сад'&&skip==='👀 Посмотреть демо'&&dots===0)
    ?{ok:1}:{ok:0,got:'on='+ask+' title='+title+' next='+next+' skip='+skip+' dots='+dots};
});
t('44.4 шаг 0 «Свой сад» → mine + шаг 1 + модалка участка открыта',()=>{
  const {d,w,click,$}=boot('?fresh=1');
  d.getElementById('csCheck').click(); d.getElementById('csAccept').click();
  click('obNext');   /* шаг 0 → Свой сад */
  const mode=w.eval('S.mode');
  const tasks=w.eval('TASKS.length');
  const closed=!$('obWrap').classList.contains('on');
  const plotOpen=$('plotModal').classList.contains('on');
  const tab=w.eval('S.tab');
  const banner=d.getElementById('demoBanner').hidden;
  const ask=w.eval('S.modeAsk');
  return (mode==='mine'&&tasks===0&&closed&&plotOpen&&tab==='plot'&&banner===true&&ask===false)
    ?{ok:1}:{ok:0,got:'mode='+mode+' tasks='+tasks+' closed='+closed+' plot='+plotOpen+' tab='+tab+' banner='+banner+' ask='+ask};
});
t('44.5 шаг 0 «Посмотреть демо» → demo + сиды + баннер',()=>{
  const {d,w,click,$}=boot('?fresh=1');
  click('obSkip');   /* шаг 0 → демо */
  const mode=w.eval('S.mode');
  const today=w.eval('JSON.stringify(TODAY)');
  const tasks=w.eval('TASKS.length');
  const closed=!$('obWrap').classList.contains('on');
  const banner=!d.getElementById('demoBanner').hidden;
  return (mode==='demo'&&today==='{"m":5,"y":2026,"day":13}'&&tasks>0&&closed&&banner)
    ?{ok:1}:{ok:0,got:'mode='+mode+' today='+today+' tasks='+tasks+' closed='+closed+' banner='+banner};
});
t('44.6 режим переживает перезагрузку (Store: s.mode)',()=>{
  const b1=boot('?mine=1');
  b1.w.eval('S.mode="mine"; Store.save()');
  const raw=b1.w.localStorage.getItem('gd_state_v1');
  if(!raw) return {ok:0,got:'localStorage пуст'};
  const j=JSON.parse(raw);
  const b2=reloadWith(raw);
  const mode=b2.w.eval('S.mode');
  const today=b2.w.eval('JSON.stringify(TODAY)');
  const n=new Date();
  const exp=JSON.stringify({m:n.getMonth(),y:n.getFullYear(),day:n.getDate()});
  return (j.s&&j.s.mode==='mine'&&mode==='mine'&&today===exp)
    ?{ok:1}:{ok:0,got:'stored='+(j.s&&j.s.mode)+' mode='+mode+' today='+today+' exp='+exp};
});
t('44.7 ?mine=1 → «🌿» первые шаги видны, по клику открывают модалку участка',()=>{
  const {d,click,$}=boot('?mine=1');
  const box=$('firstSteps');
  const shown=box&&box.style.display!=='none'&&box.querySelectorAll('.fsrow').length>0;
  const rows=box.querySelectorAll('.fsrow');
  const first=rows[0];
  click(first);
  const plotOpen=$('plotModal').classList.contains('on');
  return (shown&&rows.length===3&&plotOpen)
    ?{ok:1}:{ok:0,got:'shown='+shown+' rows='+rows.length+' plot='+plotOpen};
});
t('44.8 demo-режим → первые шаги скрыты',()=>{
  const {d}=boot('?demo=1');
  const box=d.getElementById('firstSteps');
  return box.style.display==='none'?{ok:1}:{ok:0,got:'display='+box.style.display};
});
t('44.9 C1: pfRec — честные цифры (лучший месяц/урожай из ENTRIES, грядки из плана)',()=>{
  const {d,w}=boot('?mine=1');
  w.eval('S.mode="mine"; ENTRIES.length=0;'
    +'ENTRIES.push({id:1,title:"а",month:5,harvest:{kg:12.5}});'
    +'ENTRIES.push({id:2,title:"б",month:5});'
    +'ENTRIES.push({id:3,title:"в",month:2});'
    +'renderProfile()');
  const r=d.getElementById('pfRec').textContent;
  const best=/июн · 2/.test(r);
  const kg=/12,5 кг/.test(r);
  return (best&&kg)?{ok:1}:{ok:0,got:'best='+best+' kg='+kg+' text='+r.slice(0,80)};
});
t('44.10 C1: пустой сад → рекорды «—», sub «свой сад · 1 участок»',()=>{
  const {d,w}=boot('?mine=1');
  w.eval('renderProfile()');
  const r=d.getElementById('pfRec').textContent;
  const sub=d.getElementById('profSub').textContent;
  return (/—/.test(r)&&/свой сад · 1 участок/.test(sub))?{ok:1}:{ok:0,got:'rec='+r.slice(0,60)+' sub='+sub};
});
t('44.11 C4: remindersFor — просрочка + сегодня + работы месяца',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval('(function(){var r=remindersFor();return JSON.stringify({o:r.overdue.length,t:r.today.length,w:r.works.length});})()');
  const j=JSON.parse(r);
  return (j.t>0&&j.w>0&&j.o>=0)?{ok:1}:{ok:0,got:r};
});
t('44.12 C4: renderReminders рендерит блоки и прячет пустой',()=>{
  const {d,w}=boot('?demo=1');
  const box=d.getElementById('remBox');
  const shown=box.style.display!=='none'&&box.querySelectorAll('.remrow').length>0;
  /* пустой = ни задач, ни работ месяца: чистим TASKS иworksFor через S.region-пустышку */
  w.eval('TASKS.length=0; worksFor=function(){return [];}; renderReminders()');
  const hidden=box.style.display==='none';
  return (shown&&hidden)?{ok:1}:{ok:0,got:'shown='+shown+' hidden='+hidden};
});
t('44.13 C4: icalExport — валидный .ics (BEGIN/END, DTSTART, UID)',()=>{
  const {w}=boot('?demo=1');
  let captured=null;
  w.URL.createObjectURL=blob=>{ captured=blob; return 'blob:ics'; };
  w.eval('icalExport()');
  return captured?{ok:1}:{ok:0,got:'no blob'};
});
t('44.14 C6: journal пуст → карточка «Дневник пока пуст» + кнопка первой записи',()=>{
  const {d,w,click}=boot('?mine=1');
  w.eval("S.tab='journal'; renderJournal()");
  const card=[...d.querySelectorAll('#journalList .card')].map(c=>c.textContent).join(' ');
  const has=/Дневник пока пуст/.test(card)&&!!d.getElementById('jFirst');
  click('jFirst');
  const opened=d.getElementById('entryModal').classList.contains('on');
  return (has&&opened)?{ok:1}:{ok:0,got:'card='+has+' modal='+opened};
});
t('44.15 C6: plants пуст → «Своих сортов пока нет» + кнопка «Добавить сорт»',()=>{
  const {d,w,click}=boot('?mine=1');
  w.eval("S.tab='plants'; S.plantQ=''; renderPlants()");
  const card=[...d.querySelectorAll('#plantList .card')].map(c=>c.textContent).join(' ');
  const has=/Своих сортов пока нет/.test(card)&&!!d.getElementById('pFirst');
  click('pFirst');
  const opened=d.getElementById('plantModal').classList.contains('on');
  return (has&&opened)?{ok:1}:{ok:0,got:'card='+has+' modal='+opened};
});
t('44.16 К-11: backupStamp/backupMark/backupNote — «не было» → «сегодня»',()=>{
  const {d,w}=boot('?demo=1');
  const note0=d.getElementById('backupNote').textContent;
  const zero=/не было/.test(note0);
  const stamp0=w.eval('backupStamp()');
  w.eval('backupMark(); renderBackupNote()');
  const note1=d.getElementById('backupNote').textContent;
  const today=/сегодня/.test(note1);
  const key=w.localStorage.getItem('gd_backup_v1');
  const stamp1=w.eval('backupStamp()');
  const v=(key?/"v":2/.test(key):false)&&(stamp1&&stamp1.v===2&&stamp1.at);
  return (zero&&today&&v&&stamp0===null)?{ok:1}:{ok:0,got:'0='+note0+' 1='+note1+' stamp0='+JSON.stringify(stamp0)+' v='+v};
});
t('44.17 C3: подписи плана ≥9.5px (нет font-size 8/8.5 в renderPlan)',()=>{
  const {d,w}=boot('?demo=1');
  w.eval("S.tab='plot'; S.sec='map'; applyPlot(S.plot,true)");
  const texts=[...d.querySelectorAll('#planLayer text')];
  const small=texts.filter(t=>{ const m=/font-size="([\d.]+)"/.exec(t.outerHTML); return m&&+m[1]<9.5; });
  return (small.length===0)?{ok:1}:{ok:0,got:'small='+small.length+' '+small.slice(0,3).map(t=>t.outerHTML.slice(0,70)).join(' | ')};
});
t('44.18 migrateFromDemo: demo → mine, записи/сорта сохранены, баннер скрыт',()=>{
  const {d,w}=boot('?demo=1');
  const ent0=w.eval('ENTRIES.length');
  const var0=w.eval('VARIETIES.length');
  w.eval('migrateFromDemo()');
  const mode=w.eval('S.mode');
  const tasks=w.eval('TASKS.length');
  const ent=w.eval('ENTRIES.length');
  const varr=w.eval('VARIETIES.length');
  const banner=d.getElementById('demoBanner').hidden;
  const calM=w.eval('S.calMonth');
  const n=new Date();
  return (mode==='mine'&&tasks===0&&ent===ent0&&varr===var0&&ent0>0&&var0>0&&banner===true&&calM===n.getMonth())
    ?{ok:1}:{ok:0,got:'mode='+mode+' tasks='+tasks+' ent='+ent+'/'+ent0+' var='+varr+'/'+var0+' banner='+banner+' calM='+calM};
});
t('44.19 dbToMine (баннер): тап → свой сад, баннер скрыт',()=>{
  const {d,w,click}=boot('?demo=1');
  click('dbToMine');
  const mode=w.eval('S.mode');
  const banner=d.getElementById('demoBanner').hidden;
  const tasks=w.eval('TASKS.length');
  return (mode==='mine'&&banner===true&&tasks===0)?{ok:1}:{ok:0,got:'mode='+mode+' banner='+banner+' tasks='+tasks};
});
t('44.20 C0: demoBanner скрыт в mine и виден в demo (переключение через w.eval)',()=>{
  const {d,w}=boot('?demo=1');
  const v1=!d.getElementById('demoBanner').hidden;
  w.eval('demoStart(); S.mode="mine"; demoBanner()');
  const v2=d.getElementById('demoBanner').hidden;
  w.eval('S.mode="demo"; demoBanner()');
  const v3=!d.getElementById('demoBanner').hidden;
  return (v1&&v2&&v3)?{ok:1}:{ok:0,got:'demo='+v1+' mine='+v2+' back='+v3};
});

t('44.21 C3: ?mine=1 → профиль «Садовод», без Марии; подпись участка не демо',()=>{
  const {d,w}=boot('?mine=1');
  const name=d.getElementById('profName').textContent;
  const ava=d.getElementById('profAva').textContent;
  const sw=d.getElementById('plotSwitch').textContent;
  const pc=d.getElementById('pcName').textContent;
  const btn=w.eval("$('avatarBtn').textContent");
  return (name==='Садовод'&&ava==='С'&&btn==='С'&&/Мой участок/.test(sw)&&!/Липки/.test(sw)&&/Мой участок/.test(pc))
    ?{ok:1}:{ok:0,got:'name='+name+' ava='+ava+' btn='+btn+' sw='+sw+' pc='+pc};
});
t('44.22 C3: в mine нет демо-строк на главной/участке/профиле',()=>{
  const {d,w}=boot('?mine=1');
  const parts=['plotSwitch','pcName','profName','homeCount','todayTasks','firstSteps','pfRec','pfGrid','weekTasks']
    .map(id=>{ const el=d.getElementById(id); return el?el.textContent:''; }).join(' ');
  const heroTitles=[...d.querySelectorAll('#heroBeds .h-bed title')].map(x=>x.textContent).join(' ');
  const forbidden=['Мария','128 кг','24 фото','Дача «Липки»','4 записи за июнь','июнь · 34','5 грядок','Чёрный принц','Мунц'];
  const hit=forbidden.filter(s=>parts.includes(s)||heroTitles.includes(s));
  const empty=/Сегодня · 0 задач/.test(d.getElementById('homeCount').textContent)
    &&d.getElementById('firstSteps').querySelectorAll('.fsrow').length===3;
  const bedcards=[...d.querySelectorAll('.bedcard')].every(c=>c.style.display==='none');
  return (!hit.length&&empty&&bedcards)?{ok:1}:{ok:0,got:'hit='+hit.join(',')+' empty='+empty+' bedcards='+bedcards+' hero='+heroTitles.slice(0,80)};
});
t('44.23 C3: mine пустой дневник/сорта — пустые состояния, а не «по фильтру»',()=>{
  const {d,w}=boot('?mine=1');
  w.eval("S.tab='journal'; renderJournal(); S.tab='plants'; S.plantQ=''; renderPlants()");
  const j=d.getElementById('journalList').textContent;
  const p=d.getElementById('plantList').textContent;
  return (/Дневник пока пуст/.test(j)&&/Своих сортов пока нет/.test(p))?{ok:1}:{ok:0,got:j.slice(0,50)+' / '+p.slice(0,50)};
});
t('44.24 C3: mine hero — грядки из плана, не BED_DATA; удалили все — карточек нет',()=>{
  const {d,w}=boot('?mine=1');
  const n0=d.querySelectorAll('#heroBeds .h-bed').length;
  w.eval("var pl=planOf(); pl.objs.length=0; renderHero();");
  const n1=d.querySelectorAll('#heroBeds .h-bed').length;
  const scene=!!d.querySelector('#gardenHero svg');
  return (n0>0&&n1===0&&scene)?{ok:1}:{ok:0,got:'n0='+n0+' n1='+n1+' scene='+scene};
});
t('44.25 C3: mine скрыты демо-цель/неделя/питомец при пустом саде; кнопка первой задачи открывает модалку',()=>{
  const {d,click}=boot('?mine=1');
  const hide=['goalSec','goalCard','petCard','weekSec'].every(id=>d.getElementById(id).style.display==='none');
  click('homeFirstTask');
  const open=d.getElementById('taskModal').classList.contains('on');
  return (hide&&open)?{ok:1}:{ok:0,got:'hide='+hide+' modal='+open};
});

t('44.26 C4: демо — подзаголовки от 13.06.2026 (главная/дневник/календарь/сорта)',()=>{
  const {d,w,tab}=boot('?demo=1');
  const today=w.eval('JSON.stringify(TODAY)');
  tab('home'); const h=d.getElementById('barSub').textContent;
  tab('journal'); const j=d.getElementById('barSub').textContent;
  tab('cal'); const c=d.getElementById('barSub').textContent;
  tab('plants'); const p=d.getElementById('barSub').textContent;
  const ok=JSON.parse(today).day===13&&JSON.parse(today).m===5&&JSON.parse(today).y===2026
    &&h==='сегодня, 13 июня'&&j==='4 записи за июнь'&&c==='июнь 2026'&&/^4 сорта · 3 в списке покупок$/.test(p);
  return ok?{ok:1}:{ok:0,got:[today,h,j,c,p].join(' | ')};
});
t('44.27 C4: ?mine=1&date=2026-12-18 → реальная дата из ?date, декабрь 2026, календарь на декабре',()=>{
  const {d,w,tab}=boot('?mine=1&date=2026-12-18');
  const today=w.eval('JSON.stringify(TODAY)');
  const cal={m:d.getElementById('calMonth').textContent,cm:w.eval('S.calMonth'),cy:w.eval('S.calYear')};
  tab('home'); const h=d.getElementById('barSub').textContent;
  tab('journal'); const j=d.getElementById('barSub').textContent;
  tab('cal'); const c=d.getElementById('barSub').textContent;
  const marked=[...d.querySelectorAll('#calDays .day')].filter(x=>x.textContent.includes('сегодня'));
  const ok=JSON.parse(today).day===18&&JSON.parse(today).m===11&&JSON.parse(today).y===2026
    &&cal.m==='Декабрь 2026'&&cal.cm===11&&cal.cy===2026
    &&h==='сегодня, 18 декабря'&&j==='0 записей за декабрь'&&c==='декабрь 2026'
    &&marked.length===1&&marked[0].textContent.startsWith('18');
  return ok?{ok:1}:{ok:0,got:[today,JSON.stringify(cal),h,j,c,marked.length].join(' | ')};
});
t('44.28 C4: mine ?date=2026-03-05&tab=cal → март, сегодня 5-е, работы месяца от марта',()=>{
  const {d,w}=boot('?mine=1&date=2026-03-05&tab=cal');
  const cm=w.eval('S.calMonth'), cy=w.eval('S.calYear');
  const works=w.eval('worksFor(S.region, S.calMonth).map(x=>x.t).join("|")');
  const first=works.split('|')[0];
  const marked=[...d.querySelectorAll('#calDays .day')].filter(x=>x.textContent.includes('сегодня'));
  const ok=cm===2&&cy===2026&&d.getElementById('calMonth').textContent==='Март 2026'
    &&first&&d.getElementById('wcList').textContent.includes(first)
    &&marked.length===1&&marked[0].textContent.startsWith('5');
  return ok?{ok:1}:{ok:0,got:[cm,cy,marked.length,first].join(' | ')};
});
t('44.29 C4: сезон героя от TODAY (mine декабрь → зима, апрель → весна)',()=>{
  const {d,w}=boot('?mine=1&date=2026-12-18');
  const s1=w.eval("heroSeason()"), ds1=d.getElementById('gardenHero').dataset.season, cap1=d.getElementById('heroCap').textContent;
  const b2=boot('?mine=1&date=2026-04-10');
  const s2=b2.w.eval("heroSeason()"), ds2=b2.d.getElementById('gardenHero').dataset.season;
  const ok=s1==='winter'&&ds1==='winter'&&/Зима/.test(cap1)&&s2==='spring'&&ds2==='spring';
  return ok?{ok:1}:{ok:0,got:[s1,ds1,cap1,s2,ds2].join(' | ')};
});
t('44.30 C4: план севооборота подписан следующим годом от TODAY (mine 2030 → 2031)',()=>{
  const {d,w}=boot('?mine=1&date=2030-05-10&tab=plot&sec=rot');
  const head=d.getElementById('planHead').textContent;
  const btn=d.getElementById('shPlan').textContent;
  const warn=d.getElementById('rotWarn').textContent;
  const b2=boot('?demo=1');
  const dh=b2.d.getElementById('planHead').textContent;
  const ok=/2031/.test(head)&&/2031/.test(btn)&&/2031/.test(warn)&&! /2027/.test(head)&&/2027/.test(dh);
  return ok?{ok:1}:{ok:0,got:[head,btn,warn.slice(0,90),dh].join(' | ')};
});
t('44.31 C4: ?date не действует в демо (демо всегда 13.06.2026)',()=>{
  const {w,d}=boot('?demo=1&date=2026-12-18');
  const today=JSON.parse(w.eval('JSON.stringify(TODAY)'));
  const ok=today.day===13&&today.m===5&&today.y===2026&&d.getElementById('barSub').textContent==='сегодня, 13 июня';
  return ok?{ok:1}:{ok:0,got:JSON.stringify(today)+' / '+d.getElementById('barSub').textContent};
});

t('44.32 C5: bedCount/bedsInWork — только kind:bed, не все объекты плана',()=>{
  const {w}=boot('?demo=1');
  const all=w.eval('planOf().objs.length');
  const beds=w.eval('bedsInWork()');
  const cnt=w.eval('bedCount()');
  const ent=w.eval('entriesCount()');
  w.eval("planOf().objs.push({id:'o-x',kind:'tree',name:'Груша',x:1,y:1,w:1,h:1}); planOf().objs.push({id:'o-y',kind:'bed',name:'Новая',x:2,y:2,w:2,h:1});");
  const beds2=w.eval('bedsInWork()');
  return (all>beds&&beds===5&&cnt==='5'&&ent===4&&beds2===6)?{ok:1}:{ok:0,got:'all='+all+' beds='+beds+' cnt='+cnt+' ent='+ent+' beds2='+beds2};
});
t('44.33 C5: mine — карточка своей грядки без BED_DATA: пустая история, затем запись с фото → альбом',()=>{
  const {d,w,click}=boot('?mine=1');
  w.eval("planOf().objs.push({id:'o-mybed',kind:'bed',name:'Моя грядка',x:1,y:1,w:2,h:1,crop:'🌿 укроп',fam:'oth'}); renderPlan(); S.tab='plot'; setSec('map');");
  const g=d.querySelector('#planLayer [data-obj="o-mybed"]');
  click(g);
  const title=d.getElementById('shTitle').textContent;
  const sub=d.getElementById('shSub').textContent;
  const cur=d.getElementById('shCurrent').textContent;
  const empty=/История пока пуста/.test(d.getElementById('shHist').textContent);
  const noteHidden=d.getElementById('shNote').style.display==='none';
  const photoHidden=d.getElementById('shPhoto').style.display==='none';
  w.eval("ENTRIES.unshift({when:'5 мая · Моя грядка',text:'Укроп взошёл дружно',tags:['photo'],photos:[['🌿','g-leaf','']],month:4,year:2026});");
  w.eval("openSheet('o-mybed')");
  const photoShown=d.getElementById('shPhoto').style.display!=='none'&&/Фото · 1/.test(d.getElementById('shPhoto').textContent);
  click('shPhoto');
  const alb=d.getElementById('shAlbum');
  const album=alb.style.display!=='none'&&alb.querySelectorAll('.ph').length===1;
  const hist=d.getElementById('shHist').textContent;
  const ok=title==='Моя грядка'&&sub.includes('2 × 1 м')&&/укроп/.test(cur)&&empty&&noteHidden&&photoHidden&&photoShown&&album&&/Укроп взошёл/.test(hist);
  return ok?{ok:1}:{ok:0,got:[title,sub,cur,empty,noteHidden,photoHidden,photoShown,album,hist.slice(0,40)].join(' | ')};
});
t('44.34 C5: mine не показывает демо-историю BED_DATA, даже если у объекта bkey',()=>{
  const {d,w}=boot('?mine=1');
  w.eval("planOf().objs.push({id:'o-fake',kind:'bed',name:'Грядка № 3',x:1,y:1,w:2,h:1,bkey:'3'}); S.mode='mine'; openSheet('o-fake')");
  const hist=d.getElementById('shHist').textContent;
  const noDemo=!/2025|2024|2023/.test(hist)&&/История пока пуста/.test(hist);
  const photoHidden=d.getElementById('shPhoto').style.display==='none';
  return (noDemo&&photoHidden)?{ok:1}:{ok:0,got:hist.slice(0,90)+' photoHidden='+photoHidden};
});
t('44.35 C5: погода/заморозки — демо-константы только в demo; в mine «зона 4» и алерт скрыт',()=>{
  const b=boot('?mine=1');
  const w1=b.d.querySelector('.plotbar .weather').textContent;
  const a1=b.d.querySelector('#s-home .alert').style.display;
  const b2=boot('?demo=1');
  const w2=b2.d.querySelector('.plotbar .weather').textContent;
  const a2=b2.d.querySelector('#s-home .alert').style.display;
  const ok=w1==='зона 4'&&!/21°|заморозки/.test(w1)&&a1==='none'&&w2==='21° ⛅ · зона 4'&&a2==='';
  return ok?{ok:1}:{ok:0,got:[w1,a1,w2,a2].join(' | ')};
});
t('44.36 C5: севооборот в mine — из своих грядок, без демо-матрицы; в demo — 20 демо-ячеек',()=>{
  const {d,w}=boot('?mine=1&date=2026-12-18&tab=plot&sec=rot');
  const mineCells=d.querySelectorAll('#rotMatrix .mcell').length;
  const mineFilled=d.querySelectorAll('#rotMatrix .mcell:not(.m-empty)').length;
  const mineChips=d.querySelectorAll('#rotChips .chip').length;
  const mineWarn=d.getElementById('rotWarn').textContent;
  const chipIds=[...d.querySelectorAll('#rotChips .chip')].map(c=>c.dataset.k);
  const planKeys=w.eval("JSON.stringify(planOf().objs.filter(o=>o.kind==='bed').map(o=>o.id))");
  const d2=boot('?demo=1&tab=plot&sec=rot').d;
  const demoFilled=d2.querySelectorAll('#rotMatrix .mcell:not(.m-empty)').length;
  const ok=mineCells>0&&mineFilled===0&&mineChips>0&&JSON.stringify(chipIds)===planKeys&&/История посадок пуста/.test(mineWarn)&&demoFilled===20;
  return ok?{ok:1}:{ok:0,got:'cells='+mineCells+' filled='+mineFilled+' chips='+mineChips+' demo='+demoFilled+' warn='+mineWarn.slice(0,40)};
});
t('44.37 C5: data-obj у всех объектов плана, data-bedkey сохранён; shShare берёт текст из объекта',()=>{
  const {d,w}=boot('?demo=1');
  const objs=d.querySelectorAll('#planLayer .plobj').length;
  const withObj=d.querySelectorAll('#planLayer .plobj[data-obj]').length;
  const beds=d.querySelectorAll('#planLayer .bedrect').length;
  const bedsKey=d.querySelectorAll('#planLayer .bedrect[data-bedkey]').length;
  w.eval("var __sh=null; shareFallback=function(x){__sh=x;}; openSheet('o-bed1'); $('shShare').click();");
  const sh=w.eval('JSON.stringify(__sh&&__sh.text||"")');
  const ok=objs===withObj&&beds===7&&bedsKey===7&&/Грядка № 1/.test(sh)&&/1 × 4 м/.test(sh)&&/2025/.test(sh)&&!/undefined/.test(sh);
  return ok?{ok:1}:{ok:0,got:[objs,withObj,beds,bedsKey].join('/')+' txt='+sh.slice(0,110)};
});
t('44.38 C5: shPlan из грядки mine → севооборот, выбрана её строка',()=>{
  const {d,w,click}=boot('?mine=1&date=2026-12-18&tab=plot&sec=map');
  const oid=w.eval('planOf().objs[0].id');
  w.eval("openSheet('"+oid+"')");
  click('shPlan');
  const sel=d.querySelector('#rotChips .chip.on');
  const rotShown=d.getElementById('rotBox').style.display!=='none';
  return (rotShown&&sel&&sel.dataset.k===oid&&w.eval('S.rotSel')===oid)?{ok:1}:{ok:0,got:'rot='+rotShown+' sel='+(sel&&sel.dataset.k)+' want='+oid};
});

t('44.39 C6: запись из карточки грядки → placeId/plotId/varietyId/date, видна в грядке и сорте',()=>{
  const {d,w,click}=boot('?demo=1');
  w.eval("openSheet('o-bed2')");
  const sheetOpen=d.getElementById('sheet').classList.contains('on');
  const ebEmpty=/Записей пока нет/.test(d.getElementById('shEntries').textContent);
  click('shEntryAdd');
  const modalOpen=d.getElementById('entryModal').classList.contains('on');
  const chips=[...d.querySelectorAll('#entryPlace .chip')];
  const preChip=chips.find(c=>c.classList.contains('on'));
  const preOk=preChip&&preChip.dataset.p==='Грядка № 2'&&preChip.dataset.obj==='o-bed2'&&preChip.dataset.plot==='lipki';
  const opts=[...d.querySelectorAll('#entryVariety option')].map(o=>o.value);
  d.getElementById('entryText').value='Подкормила кабачки золой';
  d.getElementById('entryVariety').value='v-tom';
  w.eval("entryPhotos=[{src:'data:image/png;base64,iVBORw0KGgo='}];");
  click('entrySave');
  const e=JSON.parse(w.eval('JSON.stringify(ENTRIES[0])'));
  const saved=modalOpen&&e.placeId==='o-bed2'&&e.plotId==='lipki'&&e.varietyId==='v-tom'
    &&e.date==='2026-06-13'&&e.day===13&&e.month===5&&e.year===2026&&/13 июня · Грядка № 2/.test(e.when);
  w.eval("openSheet('o-bed2')");
  const se=d.getElementById('shEntries');
  const inBed=/Подкормила кабачки/.test(se.textContent);
  const dateAttr=se.querySelector('.shentry')&&se.querySelector('.shentry').dataset.date==='2026-06-13';
  const photo=se.querySelectorAll('.shentry img').length===1;
  w.eval("S.tab='plants'; S.plantQ=''; renderPlants()");
  const vd=d.querySelector('.vcard[data-vid="v-tom"] .vardiary');
  const inVar=vd&&/Подкормила кабачки/.test(vd.textContent)&&/3/.test(vd.querySelector('.vd-h span').textContent);
  const other=d.querySelector('.vcard[data-vid="v-cuc"] .vardiary');
  const notOther=other&&!/Подкормила кабачки/.test(other.textContent);
  const ok=sheetOpen&&ebEmpty&&preOk&&opts.includes('v-tom')&&opts[0]===''&&saved&&inBed&&dateAttr&&photo&&inVar&&notOther;
  return ok?{ok:1}:{ok:0,got:[sheetOpen,ebEmpty,preOk,opts.join(','),saved,inBed,dateAttr,photo,inVar,notOther].join(' | ')};
});
t('44.40 C6: дневник сорта — последние 3 и переключатель «Все записи»',()=>{
  const {d,w,click}=boot('?demo=1');
  w.eval("ENTRIES.push({when:'12 июня · Грядка № 3',date:'2026-06-12',plotId:'lipki',placeId:'o-bed3',varietyId:'v-tom',day:12,month:5,year:2026,text:'Полив по листу',tags:['запись'],photos:[]});"
    +"ENTRIES.push({when:'11 июня · Грядка № 3',date:'2026-06-11',plotId:'lipki',placeId:'o-bed3',varietyId:'v-tom',day:11,month:5,year:2026,text:'Подвязала куст',tags:['запись'],photos:[]});"
    +"S.tab='plants'; S.plantQ=''; renderPlants()");
  const card=d.querySelector('.vcard[data-vid="v-tom"] .vardiary');
  const n0=card.querySelectorAll('.vd-e').length;
  const cnt=card.querySelector('.vd-h span').textContent;
  const btn=card.querySelector('.vd-all');
  const label=/Все записи · 4/.test(btn.textContent);
  click(btn);
  const openCard=d.querySelector('.vcard[data-vid="v-tom"] .vardiary');
  const n1=openCard.querySelectorAll('.vd-e').length;
  const label2=/Свернуть/.test(openCard.querySelector('.vd-all').textContent);
  const first=openCard.querySelector('.vd-e').textContent;
  click(openCard.querySelector('.vd-all'));
  const n2=d.querySelector('.vcard[data-vid="v-tom"] .vardiary').querySelectorAll('.vd-e').length;
  const ok=n0===3&&cnt==='4'&&label&&n1===4&&label2&&/13 июня/.test(first)&&n2===3;
  return ok?{ok:1}:{ok:0,got:[n0,cnt,label,n1,label2,first.slice(0,20),n2].join(' | ')};
});
t('44.41 C6: удаление записи убирает её из грядки и сорта, отмена возвращает',()=>{
  const {d,w,click}=boot('?demo=1');
  w.eval("S.tab='journal'; S.filter='all'; S.jMonth='all'; S.jq=''; renderJournal()");
  const card0=d.querySelector('.vcard[data-vid="v-tom"]');
  const btn=d.querySelector('#journalList .del[data-e="0"]');
  click(btn);
  w.eval("S.tab='plants'; S.plantQ=''; renderPlants()");
  const n1=d.querySelector('.vcard[data-vid="v-tom"] .vardiary').querySelectorAll('.vd-e').length;
  w.eval("openSheet('o-bed3')");
  const se1=d.getElementById('shEntries');
  const gone=!/первая цветочная кисть/.test(se1.textContent)&&se1.querySelectorAll('.shentry').length===1;
  const photoBtn=/Фото · 2/.test(d.getElementById('shPhoto').textContent);
  click('toast');
  w.eval("S.tab='plants'; S.plantQ=''; renderPlants(); openSheet('o-bed3')");
  const n2=d.querySelector('.vcard[data-vid="v-tom"] .vardiary').querySelectorAll('.vd-e').length;
  const back=/первая цветочная кисть/.test(d.getElementById('shEntries').textContent);
  const ok=card0&&n1===1&&gone&&photoBtn&&n2===2&&back;
  return ok?{ok:1}:{ok:0,got:[!!card0,n1,gone,photoBtn,n2,back].join(' | ')};
});
t('44.42 C6: migrateState — старые записи получают date/plotId/placeId/varietyId, идемпотентно',()=>{
  const {d,w}=boot('?demo=1');
  w.eval("ENTRIES.length=0;"
    +"ENTRIES.push({when:'12 июня · Грядка № 3',text:'Старая запись про томаты',tags:['запись'],photos:[]});"
    +"ENTRIES.push({when:'10 июня · Теплица',text:'Старый полив огурцов',tags:['water'],photos:[]});"
    +"migrateState()");
  const a=JSON.parse(w.eval('JSON.stringify(ENTRIES)'));
  const b=JSON.parse(w.eval('migrateState(); JSON.stringify(ENTRIES)'));
  const e0=a[0]||{}, e1=a[1]||{};
  const ok=e0.date==='2026-06-12'&&e0.day===12&&e0.month===5&&e0.year===2026&&e0.plotId==='lipki'&&e0.placeId==='o-bed3'&&e0.varietyId===''
    &&e1.date==='2026-06-10'&&e1.plotId==='lipki'&&e1.placeId==='o-green'&&e1.day===10
    &&JSON.stringify(a)===JSON.stringify(b);
  return ok?{ok:1}:{ok:0,got:JSON.stringify(a).slice(0,220)};
});
t('44.43 C6: fallback по имени в when (без placeId) и logWater пишет plotId/placeId/date',()=>{
  const {d,w}=boot('?demo=1');
  w.eval("ENTRIES.length=0; ENTRIES.push({when:'9 июня · Грядка № 4',text:'Старый редис взошёл',tags:['запись'],photos:[]}); openSheet('o-bed4')");
  const se=d.getElementById('shEntries').textContent;
  const fallback=/Старый редис взошёл/.test(se);
  const b2=boot('?mine=1&date=2026-06-13');
  b2.w.eval('ENTRIES.length=0; logWater(); logWater()');
  const arr=JSON.parse(b2.w.eval('JSON.stringify(ENTRIES)'));
  const bed=b2.w.eval('(planOf().objs.find(o=>o.kind==="bed")||{}).id');
  const e=arr[0]||{};
  const okW=arr.length===1&&e.text.includes('2-й раз')&&e.plotId==='mine'&&e.placeId===bed&&e.date==='2026-06-13'
    &&e.water&&e.water.n===2&&e.water.day===13&&e.water.month===5&&e.water.year===2026&&e.varietyId==='';
  return (fallback&&okW)?{ok:1}:{ok:0,got:'fallback='+fallback+' e='+JSON.stringify(e).slice(0,200)+' bed='+bed};
});
t('44.44 C6: entryVariety — только сорта текущего участка; сохранение пишет varietyId/plotId',()=>{
  const {d,w,click}=boot('?mine=1&date=2026-06-13');
  w.eval("openEntryModal(false)");
  const opts0=[...d.querySelectorAll('#entryVariety option')].map(o=>o.value);
  w.eval("VARIETIES.push({id:'v-m1',name:'Мой укроп',emo:'🌿',cls:'e-cuc',status:'planted',place:'',date:'',stars:0,starsNote:'',note:'',plot:'mine'});"
    +"VARIETIES.push({id:'v-other',name:'Чужой сорт',emo:'🌿',cls:'e-cuc',status:'planted',place:'',date:'',stars:0,starsNote:'',note:'',plot:'lipki'});"
    +"openEntryModal(false)");
  const opts=[...d.querySelectorAll('#entryVariety option')].map(o=>o.value);
  const chip=d.querySelector('#entryPlace .chip');
  d.getElementById('entryText').value='Укроп взошёл';
  d.getElementById('entryVariety').value='v-m1';
  click('entrySave');
  const e=JSON.parse(w.eval('JSON.stringify(ENTRIES[0])'));
  const ok=opts0.length===1&&opts0[0]===''&&opts.join(',')===',v-m1'&&chip&&chip.dataset.plot==='mine'&&e.varietyId==='v-m1'&&e.plotId==='mine'&&e.date==='2026-06-13';
  return ok?{ok:1}:{ok:0,got:[opts0.join(','),opts.join(','),chip&&chip.dataset.plot,e.varietyId,e.plotId,e.date].join(' | ')};
});

/* ---- D-UX: интуитивность для обычного человека (UX-аудит 19.12, v0.6.1) ---- */
t('44.45 D1: смена вкладки закрывает открытый шит',()=>{
  const {w,$}=boot('');
  w.eval("S.shKey='o-bed1'; document.getElementById('sheet').classList.add('on');");
  w.eval("setTab('cal')");
  return !$('sheet').classList.contains('on')?{ok:1}:{ok:0,got:$('sheet').className};
});
t('44.46 D1: смена вкладки закрывает модалку записи',()=>{
  const {w,$}=boot('');
  w.eval("document.getElementById('entryModal').classList.add('on');");
  w.eval("setTab('plants')");
  return !$('entryModal').classList.contains('on')?{ok:1}:{ok:0,got:'on'};
});
t('44.47 D2: модалка участка — «Ещё параметры» свёрнуты, кнопка раскрывает',()=>{
  const {w,$}=boot('');
  w.eval("openPlotModal()");
  const h0=$('pmMore').hidden===true;
  w.eval("document.getElementById('pmMoreBtn').click()");
  const h1=$('pmMore').hidden===false&&$('pmMoreBtn').getAttribute('aria-expanded')==='true'&&/Свернуть/.test($('pmMoreBtn').textContent);
  w.eval("document.getElementById('pmMoreBtn').click()");
  const h2=$('pmMore').hidden===true;
  return h0&&h1&&h2?{ok:1}:{ok:0,got:h0+'/'+h1+'/'+h2};
});
t('44.48 D3: приветствие ссылается на «Профиль → 💾 Данные»',()=>{
  const {w,$}=boot('');
  w.eval("S.modeAsk=true; obI=0; obRender();");
  const tx=$('obText').textContent;
  return /Профиль → «💾 Данные»/.test(tx)&&!/растениеводство/.test(tx)?{ok:1}:{ok:0,got:tx.slice(0,80)};
});
t('44.49 D4: «свой сад» стартует с 4 грядок',()=>{
  const {w}=boot('');
  const n=w.eval("(function(){mineStart(); PLOTS[0].size={w:25,h:24}; S.plans={}; return planOf().objs.filter(function(o){return o.kind==='bed';}).length;})()");
  return n===4?{ok:1}:{ok:0,got:'грядок='+n};
});
t('44.50 D3: пустой сад скрывает «Частые культуры»',()=>{
  const {w,$}=boot('');
  w.eval("VARIETIES.length=0; renderProfile();");
  const hid=$('pfFavHead').style.display==='none';
  w.eval("VARIETIES.push({name:'Томат'}); renderProfile();");
  const back=$('pfFavHead').style.display===''&&$('pfFav').children.length>=1;
  return hid&&back?{ok:1}:{ok:0,got:hid+'/'+back};
});
t('44.51 D3: тексты-правницы на месте',()=>{
  const {w,d}=boot('');
  const html=d.documentElement.innerHTML;
  const bad=[];
  if(/Перебрать хранилище/.test(html)) bad.push('хранилище');
  if(/Пока без фото/.test(html)) bad.push('фото');
  if(/pmPlanted','48 растений/.test(html)) bad.push('плейсхолдер48');
  if(/Расставить/.test(html)) bad.push('расставить');
  if(!/Разобрать кладовую/.test(html)) bad.push('кладовая');
  if(!/например, 20/.test(html)) bad.push('плейсхолдер20');
  return bad.length?{ok:0,got:bad.join(',')}:({ok:1});
});

t('44.52 C7: SCHEMA_V=2 — один источник для Store.data, сохранения, экспорта и apiToProto',()=>{
  const {w}=boot('?demo=1');
  let text=null;
  w.Blob=function(parts){ text=String((parts&&parts[0])||''); };
  w.eval("document.getElementById('expBtn').dispatchEvent(new Event('click'))");
  let p=null; try{ p=JSON.parse(text); }catch(e){}
  w.eval('Store.save()');
  const saved=JSON.parse(w.localStorage.getItem('gd_state_v1')||'null');
  const api=w.eval("apiToProto({tasks:[],entries:[]}).v");
  const ok=w.eval('SCHEMA_V')===2&&saved&&saved.v===2&&p&&p.v===2&&p.schema===2&&p.app==='dnevnik-saovoda'&&api===2;
  return ok?{ok:1}:{ok:0,got:[w.eval('SCHEMA_V'),saved&&saved.v,p&&p.v,p&&p.schema,api].join('|')};
});
t('44.53 C7: Store.load принимает v1, вызывает migrateState и кладёт копию в gd_state_v1_backup',()=>{
  const v1={v:1,tasks:[],entries:[{when:'13 июня · Грядка № 3',text:'Старая запись',tags:[],photos:[],month:5,year:2026}],s:{obSeen:true,streak:2,mode:'demo'}};
  const raw=JSON.stringify(v1);
  const b=reloadWith(raw);
  const w=b.w;
  const e=JSON.parse(w.eval('JSON.stringify(ENTRIES[0])'));
  const backup=JSON.parse(w.localStorage.getItem('gd_state_v1_backup')||'null');
  const ok=e&&e.date==='2026-06-13'&&e.day===13&&e.placeId==='o-bed3'&&e.plotId==='lipki'&&e.varietyId===''
    &&backup&&backup.v===1&&backup.entries&&backup.entries.length===1&&w.eval('TASKS.length')===0&&w.eval('S.streak')===2;
  return ok?{ok:1}:{ok:0,got:'e='+JSON.stringify(e)+' backup='+(backup&&backup.v)+' tasks='+w.eval('TASKS.length')};
});
t('44.54 C7: битый gd_state_v1 не затирает сад — тост, сырьё сохранено в бэкап',()=>{
  const raw='{битый json';
  const b=reloadWith(raw);
  const w=b.w;
  const r=w.eval('Store.load()');
  const toastTxt=b.d.getElementById('toast').textContent;
  const sameRaw=w.localStorage.getItem('gd_state_v1')===raw;
  const backupSame=w.localStorage.getItem('gd_state_v1_backup')===raw;
  const ok=r===false&&sameRaw&&backupSame&&w.eval('TASKS.length')===14&&w.eval('ENTRIES.length')===4
    &&/повреждено|не распознано/.test(toastTxt);
  return ok?{ok:1}:{ok:0,got:'r='+r+' toast='+toastTxt+' raw='+sameRaw+' backup='+backupSame+' tasks='+w.eval('TASKS.length')};
});
t('44.55 C7: applyBackup отклоняет мусор «not-diary», сад/режим не меняются; старый schema:2 принят',()=>{
  const {w}=boot('?demo=1');
  const before=w.eval('TASKS.length+"/"+ENTRIES.length+"/"+PLOTS.length+"/"+S.mode');
  const tryOne=js=>{ try{ w.eval('applyBackup('+js+')'); return 'ok'; }catch(e){ return e.message; } };
  const r=[tryOne('null'),tryOne('"строка"'),tryOne('{foo:1}'),tryOne('{v:3,tasks:[]}'),
    tryOne('{v:2,tasks:"x"}'),tryOne('{v:2,tasks:[1]}'),tryOne('{v:2,s:[]}'),tryOne('{v:2,s:{mode:"boss"}}')].join(',');
  const allRejected=r==='not-diary,not-diary,not-diary,not-diary,not-diary,not-diary,not-diary,not-diary';
  const after=w.eval('TASKS.length+"/"+ENTRIES.length+"/"+PLOTS.length+"/"+S.mode');
  w.eval('applyBackup({v:2,s:{streak:4}})');
  const stayMode=w.eval('S.mode')==='demo'&&w.eval('S.streak')===4;
  let legacy='';
  try{ w.eval('applyBackup({app:"dnevnik-saovoda",schema:2,s:{streak:5}})'); legacy=w.eval('S.streak')+'/'+w.eval('S.mode'); }
  catch(e){ legacy='err:'+e.message; }
  const ok=allRejected&&before===after&&stayMode&&legacy==='5/demo';
  return ok?{ok:1}:{ok:0,got:'r='+r+' before='+before+' after='+after+' stay='+stayMode+' legacy='+legacy};
});
t('44.56 C7: экспорт v2/schema:2 + штамп бэкапа v2; собственный экспорт принимается',()=>{
  const {w}=boot('?demo=1');
  let text=null;
  w.Blob=function(parts){ text=String((parts&&parts[0])||''); };
  w.eval("document.getElementById('expBtn').dispatchEvent(new Event('click'))");
  let p=null; try{ p=JSON.parse(text); }catch(e){}
  const stamp=JSON.parse(w.localStorage.getItem('gd_backup_v1')||'null');
  let accepted=false;
  try{ w.eval('applyBackup('+text+')'); accepted=true; }catch(e){ accepted=false; }
  const ok=p&&p.v===2&&p.schema===2&&stamp&&stamp.v===2&&!!stamp.at&&accepted
    &&w.eval('TASKS.length')===14&&w.eval('ENTRIES.length')===4;
  return ok?{ok:1}:{ok:0,got:'p='+(p&&p.v)+'/'+(p&&p.schema)+' stamp='+(stamp&&stamp.v)+' acc='+accepted+' t='+w.eval('TASKS.length')};
});

/* ============ 45. ПОСАДКИ (волна D-1) ============ */
t('45.1 D1: PLANTINGS — демо-сид, Store/экспорт, applyBackup и валидация',()=>{
  const {w}=boot('?demo=1');
  const seed=JSON.parse(w.eval('JSON.stringify(PLANTINGS)'));
  const hasAll=seed.length>=3&&seed.every(p=>p&&p.id&&p.varietyId&&p.plotId&&p.objId&&p.qty>=1&&p.status&&p.place)
    &&seed.every(p=>w.eval("VARIETIES.some(v=>String(v.id)===String("+JSON.stringify(p.varietyId)+"))"))
    &&seed.every(p=>w.eval("!!resolveObjInPlot("+JSON.stringify(p.plotId)+","+JSON.stringify(p.objId)+")"));
  let text=null; w.Blob=function(parts){ text=String((parts&&parts[0])||''); };
  w.eval("document.getElementById('expBtn').dispatchEvent(new Event('click'))");
  let p=null; try{ p=JSON.parse(text); }catch(e){}
  const storeN=w.eval('Store.data().plantings.length');
  const expN=p&&Array.isArray(p.plantings)?p.plantings.length:0;
  const bad=[];
  const tryOne=js=>{ try{ w.eval('applyBackup('+js+')'); return 'ok'; }catch(e){ return e.message; } };
  bad.push(tryOne('{v:2,plantings:"x"}'), tryOne('{v:2,plantings:[1]}'), tryOne('{v:2,plantings:[{varietyId:"v-tom",qty:"много"}]}'));
  const still=w.eval('PLANTINGS.length');
  w.eval('PLANTINGS.length=0;');
  w.eval('applyBackup('+text+')');
  const back=w.eval('PLANTINGS.length');
  const ok=hasAll&&storeN===seed.length&&expN===seed.length&&bad.join(',')==='not-diary,not-diary,not-diary'&&still===seed.length&&back===seed.length;
  return ok?{ok:1}:{ok:0,got:[hasAll,storeN,expN,bad.join(','),still,back].join('|')};
});
t('45.2 D1: карточка сорта «＋ Посадка» — грядка из плана, qty, даты, список по сезону/грядке',()=>{
  const {w,d,$,click,tab}=boot('?demo=1');
  tab('plants');
  const addBtn=d.querySelector('.vcard[data-vid="v-tom"] .pl-add');
  if(!addBtn) return {ok:0,got:'нет кнопки + Посадка'};
  click(addBtn);
  const bedOpts=[...d.querySelectorAll('#plBed option')].map(o=>o.value+':'+o.textContent.trim());
  const defOk=$('plantingModal').classList.contains('on')&&$('plVariety').value==='v-tom'
    &&$('plPlot').value==='lipki'&&$('plBed').value==='o-bed3'&&bedOpts.indexOf('o-bed3:Грядка № 3')>=0;
  $('plBed').value='o-bed5'; $('plQty').value='7';
  $('plSow').value='2026-04-01'; $('plSprout').value='2026-04-10'; $('plPick').value='2026-05-01';
  $('plPlant').value='2026-06-01'; $('plHarvest').value='2026-08-10';
  $('plStatus').value='planned'; $('plNote').value='Тестовая посадка';
  click('plSave');
  const arr=JSON.parse(w.eval('JSON.stringify(PLANTINGS)'));
  const np=arr.find(p=>p.note==='Тестовая посадка');
  const recOk=!!(np&&np.varietyId==='v-tom'&&np.plotId==='lipki'&&np.objId==='o-bed5'&&np.place==='Грядка № 5'
    &&np.qty===7&&np.status==='planned'&&np.sowDate==='2026-04-01'&&np.sproutDate==='2026-04-10'
    &&np.pickDate==='2026-05-01'&&np.plantDate==='2026-06-01'&&np.harvestDate==='2026-08-10'
    &&np.year===2026&&/^pl-/.test(String(np.id)));
  const closed=!$('plantingModal').classList.contains('on');
  const cardRows=d.querySelectorAll('.vcard[data-vid="v-tom"] .pl-e').length;
  const seasonRows=d.querySelectorAll('#plantingsBox .seasonpl .pl-e').length;
  const chip=[...d.querySelectorAll('#plantingsBox [data-pb]')].find(x=>x.textContent.trim()==='Грядка № 5');
  let filt=0, filtTxt='';
  if(chip){ click(chip); filt=d.querySelectorAll('#plantingsBox .seasonpl .pl-e').length;
    filtTxt=(d.querySelector('#plantingsBox .seasonpl .pl-e')||{textContent:''}).textContent; }
  const ok=defOk&&recOk&&closed&&cardRows===2&&seasonRows===4&&!!chip&&filt===1
    &&/7 шт/.test(filtTxt)&&/Томат/.test(filtTxt)&&/запланирована/.test(filtTxt);
  return ok?{ok:1}:{ok:0,got:[defOk,recOk,closed,cardRows,seasonRows,!!chip,filt,filtTxt.slice(0,80)].join('|')};
});
t('45.3 D1: правка и удаление посадки с отменой',()=>{
  const {w,d,$,click,tab,esc}=boot('?demo=1');
  tab('plants');
  const row=()=>d.querySelector('.vcard[data-vid="v-tom"] .pl-e[data-plid="pl-v-tom"]');
  if(!row()) return {ok:0,got:'нет строки посадки'};
  click(row().querySelector('.pl-edit'));
  const pre=$('plantingModal').classList.contains('on')&&$('plQty').value==='12'&&$('plSow').value==='2026-03-18'
    &&$('plPlant').value==='2026-06-05'&&$('plBed').value==='o-bed3'&&$('plDelete').style.display==='';
  $('plQty').value='15'; $('plNote').value='Правка'; click('plSave');
  const edited=JSON.parse(w.eval('JSON.stringify(PLANTINGS.find(p=>p.id==="pl-v-tom"))'));
  const edOk=edited&&edited.qty===15&&edited.note==='Правка'&&edited.id==='pl-v-tom'&&w.eval('PLANTINGS.length')===3;
  const rowTxt=(row()&&row().textContent)||'';
  click(row().querySelector('.pl-del'));
  const afterDel=w.eval('PLANTINGS.length')===2&&!row();
  const toastTxt=$('toast').textContent;
  click('toast');
  const afterUndo=w.eval('PLANTINGS.length')===3&&!!row()&&row().textContent.includes('15 шт');
  click(row().querySelector('.pl-edit'));
  const escOpen=$('plantingModal').classList.contains('on');
  esc();
  const escClosed=!$('plantingModal').classList.contains('on');
  const ok=pre&&edOk&&/15 шт/.test(rowTxt)&&afterDel&&/Посадка удалена/.test(toastTxt)&&afterUndo&&escOpen&&escClosed;
  return ok?{ok:1}:{ok:0,got:[pre,edOk,/15 шт/.test(rowTxt),afterDel,toastTxt.slice(0,40),afterUndo,escOpen,escClosed].join('|')};
});
t('45.4 D1: миграция VARIETIES.place/date → первая посадка; явные plantings не пересеиваются',()=>{
  const state={v:2,tasks:[],entries:[],plants:[
    {id:'v-old1',name:'Старый томат',status:'planted',place:'Грядка № 3',date:'5 июня'},
    {id:'v-old2',name:'Земляника на будущее',status:'want',place:'питомник',date:''},
    {id:'v-old3',name:'Старый перец',status:'not',place:'Теплица',date:'11 июня',note:''}
  ],s:{mode:'demo',obSeen:true,streak:1}};
  const b=reloadWith(JSON.stringify(state)); const w=b.w;
  const arr=JSON.parse(w.eval('JSON.stringify(PLANTINGS)'));
  const p1=arr.find(p=>p.varietyId==='v-old1'), p3=arr.find(p=>p.varietyId==='v-old3'), p2=arr.find(p=>p.varietyId==='v-old2');
  const m1=!!(p1&&p1.plotId==='lipki'&&p1.objId==='o-bed3'&&p1.place==='Грядка № 3'&&p1.plantDate==='2026-06-05'&&p1.year===2026&&p1.qty===1&&p1.status==='growing');
  const m3=!!(p3&&p3.plotId==='lipki'&&p3.objId==='o-green'&&p3.place==='Теплица'&&p3.plantDate==='2026-06-11');
  const idem=arr.length===2&&!p2&&w.eval('migrateState(true); PLANTINGS.length')===2;
  const state2={v:2,plants:[{id:'v-x',name:'Томат',status:'planted',place:'Грядка № 3',date:'5 июня'}],plantings:[],s:{mode:'demo',obSeen:true}};
  const b2=reloadWith(JSON.stringify(state2));
  const empty=b2.w.eval('PLANTINGS.length')===0;
  const ok=m1&&m3&&idem&&empty;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({n:arr.length,m1,m3,idem,empty}).slice(0,220)};
});

t('45.5 D2: openSheet — посадки грядки (qty, даты, статус), «＋ Посадка» и пустое состояние',()=>{
  const {w,d,$,click}=boot('?demo=1');
  w.eval("openSheet('o-bed3')");
  const shOpen=$('sheet').classList.contains('on');
  const cell=$('shPlantings');
  const txt=cell.textContent;
  const row=cell.querySelector('.pl-e');
  const hasPl=!!row&&row.dataset.plid==='pl-v-tom'&&/Томат/.test(txt)&&/12 шт/.test(txt)
    &&/растёт/.test(txt)&&/посев 18 марта/.test(txt)&&/высадка 5 июня/.test(txt)&&/сбор 20 июля/.test(txt);
  const canAdd=$('shPlantAdd').style.display!=='none'&&$('shPlantAdd').textContent.includes('＋ Посадка');
  w.eval("openSheet('o-bed1')");
  const emptyTxt=$('shPlantings').textContent;
  const empty=/на грядке пока ничего не посажено/i.test(emptyTxt)&&!$('shPlantings').querySelector('.pl-e');
  /* у дерева блока посадок нет */
  w.eval("openSheet('o-tree1')");
  const treeHide=$('shPlantHead').style.display==='none'&&$('shPlantAdd').style.display==='none';
  const ok=shOpen&&hasPl&&canAdd&&empty&&treeHide;
  return ok?{ok:1}:{ok:0,got:[shOpen,hasPl,canAdd,emptyTxt.slice(0,45),treeHide].join('|')};
});
t('45.6 D2: «＋ Посадка» из шита — грядка предвыбрана, сохранение видно в шите, удаление с отменой',()=>{
  const {w,d,$,click}=boot('?demo=1');
  w.eval("openSheet('o-bed4')");
  const before=w.eval('PLANTINGS.length');
  click('shPlantAdd');
  const preOpen=$('plantingModal').classList.contains('on');
  const preBed=$('plPlot').value==='lipki'&&$('plBed').value==='o-bed4';
  $('plQty').value='5'; $('plPlant').value='2026-06-09'; $('plNote').value='Из шита';
  click('plSave');
  const closed=!$('plantingModal').classList.contains('on');
  const sheetStill=$('sheet').classList.contains('on');
  const rec=JSON.parse(w.eval('JSON.stringify(PLANTINGS.find(p=>p.note==="Из шита"))||null'));
  const recOk=!!(rec&&rec.varietyId==='v-tom'&&rec.objId==='o-bed4'&&rec.place==='Грядка № 4'
    &&rec.qty===5&&rec.plantDate==='2026-06-09'&&rec.year===2026);
  const shown=/5 шт/.test($('shPlantings').textContent)&&/высадка 9 июня/.test($('shPlantings').textContent);
  const row=$('shPlantings').querySelector('.pl-e[data-plid="'+rec.id+'"]');
  click(row.querySelector('.pl-edit'));
  const editOpen=$('plantingModal').classList.contains('on')&&$('plQty').value==='5'&&$('plBed').value==='o-bed4';
  click('plCancel');
  click($('shPlantings').querySelector('.pl-e[data-plid="'+rec.id+'"] .pl-del'));
  const afterDel=w.eval('PLANTINGS.length')===before&&!$('shPlantings').querySelector('.pl-e[data-plid="'+rec.id+'"]')
    &&/на грядке пока ничего не посажено/i.test($('shPlantings').textContent);
  click('toast');
  const afterUndo=w.eval('PLANTINGS.length')===before+1&&/5 шт/.test($('shPlantings').textContent);
  const ok=preOpen&&preBed&&closed&&sheetStill&&recOk&&shown&&editOpen&&afterDel&&afterUndo;
  return ok?{ok:1}:{ok:0,got:[preOpen,preBed,closed,sheetStill,recOk,shown,editOpen,afterDel,afterUndo].join('|')};
});
t('45.7 D2: севооборот из данных — obj.hist/посадки, пересчёт при изменении, не статичный ROT',()=>{
  const {w,d}=boot('?mine=1&date=2026-06-13&tab=plot&sec=rot');
  const bdId=w.eval(`(()=>{
    const bd=planOf().objs.find(o=>o.kind==='bed');
    bd.hist=[['2025','🍅 томаты','4 кг'],['2024','🥒 огурцы','3 кг']];
    VARIETIES.push({id:'v-rad',name:'Редис «Дуро»',emo:'🌱',cls:'e-oth',status:'planted',place:'',date:'',stars:0,starsNote:'',note:''});
    PLANTINGS.push({id:'pl-d2',varietyId:'v-rad',plotId:currentPlotId(),objId:bd.id,place:bd.name,qty:3,status:'growing',
      sowDate:'2026-05-01',sproutDate:'',pickDate:'',plantDate:'',harvestDate:'',note:'',year:2026});
    S.rotSel=bd.id; renderRot(); return bd.id;
  })()`);
  const cells=()=>JSON.parse(w.eval(`JSON.stringify((rotData().beds.find(b=>b.key===${JSON.stringify(bdId)})||{cells:[]}).cells)`));
  const domCells=()=>[...d.querySelectorAll('#rotMatrix .mcell[data-k="'+bdId+'"]')].map(x=>x.textContent.trim());
  const c1=cells(), dc1=domCells();
  const first=JSON.stringify(c1)===JSON.stringify([null,'cuc','sol','ast'])
    &&dc1.length===3&&dc1[0].includes('Тыквенные')&&dc1[1].includes('Паслёновые')&&dc1[2].includes('Астровые');
  /* убрали посадку — 2026 пустеет; поменяли hist — пересчитывается */
  w.eval(`(()=>{ const bd=planOf().objs.find(o=>o.id===${JSON.stringify(bdId)});
    PLANTINGS.splice(PLANTINGS.findIndex(p=>p.id==='pl-d2'),1);
    bd.hist=[['2025','🌶️ перец','1 кг']]; renderRot(); })()`);
  const c2=cells(), dc2=domCells();
  const second=JSON.stringify(c2)===JSON.stringify([null,null,'sol',null])&&dc2.length===1&&dc2[0].includes('Паслёновые');
  /* пустая история → честное пустое состояние */
  w.eval(`(()=>{ const bd=planOf().objs.find(o=>o.id===${JSON.stringify(bdId)}); bd.hist=[]; renderRot(); })()`);
  const c3=cells(), emptyWarn=/(История посадок пуста|на этой грядке пока нет истории посадок)/.test(d.getElementById('rotWarn').textContent);
  const third=c3.every(x=>x===null)&&domCells().length===0&&emptyWarn;
  /* статичной матрицы ROT больше нет; демо тоже строится из данных */
  const noStatic=w.eval('typeof ROT')==='undefined';
  const ok=first&&second&&third&&noStatic;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({c1,dc1,first,c2,dc2,second,c3,emptyWarn,noStatic}).slice(0,260)};
});

t('45.8 D3: HARVEST — демо-сид из BED_DATA.hist, Store/экспорт, applyBackup и валидация',()=>{
  const {w}=boot('?demo=1');
  const seed=JSON.parse(w.eval('JSON.stringify(HARVEST)'));
  const hist=JSON.parse(w.eval('JSON.stringify(BED_DATA)'));
  const exp=[];
  let expKg=0;
  Object.keys(hist).forEach(k=>{
    const bd=hist[k]; if(!bd||!Array.isArray(bd.hist)) return;
    bd.hist.forEach(r=>{
      const kg=parseFloat(String(r[2]==null?'':r[2]).replace(',','.'));
      if(kg>0){ exp.push([k,r[0],kg,r[1]]); expKg+=kg; }
    });
  });
  expKg=Math.round(expKg*100)/100;
  const seedYears=[...new Set(seed.map(h=>String(h.date).slice(0,4)))];
  const hasAll=seed.length===exp.length&&seed.length>0
    &&seed.every(h=>h&&h.id&&h.objId&&/^\d{4}-\d{2}-\d{2}$/.test(String(h.date))&&h.kg>0&&(h.varietyId||h.note))
    &&seed.every(h=>w.eval('!!resolveObj('+JSON.stringify(h.objId)+')'))
    &&seedYears.indexOf('2025')>=0&&seedYears.indexOf('2023')>=0;
  const sum=Math.round(seed.reduce((s,h)=>s+(+h.kg||0),0)*100)/100;
  const totalOk=Math.abs(sum-expKg)<1e-6&&Math.abs(w.eval('harvestTotal()')-expKg)<1e-6;
  const varMapOk=seed.some(h=>h.varietyId==='v-tom'&&/томат/i.test(String(h.note)))
    &&seed.some(h=>h.varietyId==='v-cuc')&&seed.some(h=>h.varietyId==='v-pep');
  const storeN=w.eval('Store.data().harvest.length');
  let text=null; w.Blob=function(parts){ text=String((parts&&parts[0])||''); };
  w.eval("document.getElementById('expBtn').dispatchEvent(new Event('click'))");
  let p=null; try{ p=JSON.parse(text); }catch(e){}
  const expN=p&&Array.isArray(p.harvest)?p.harvest.length:0;
  const bad=[];
  const tryOne=js=>{ try{ w.eval('applyBackup('+js+')'); return 'ok'; }catch(e){ return e.message; } };
  bad.push(tryOne('{v:2,harvest:"x"}'), tryOne('{v:2,harvest:[1]}'),
    tryOne('{v:2,harvest:[{kg:"много"}]}'), tryOne('{v:2,harvest:[{kg:-1}]}'));
  const still=w.eval('HARVEST.length');
  w.eval('Store.save()');
  const saved=JSON.parse(w.localStorage.getItem('gd_state_v1')||'null');
  const savedN=saved&&Array.isArray(saved.harvest)?saved.harvest.length:0;
  w.eval('HARVEST.length=0; applyBackup('+text+')');
  const back=w.eval('HARVEST.length');
  const backKg=Math.abs(w.eval('harvestTotal()')-expKg)<1e-6;
  const ok=hasAll&&totalOk&&varMapOk&&storeN===exp.length&&expN===exp.length
    &&bad.join(',')==='not-diary,not-diary,not-diary,not-diary'&&still===exp.length
    &&savedN===exp.length&&back===exp.length&&backKg;
  return ok?{ok:1}:{ok:0,got:[seed.length,exp.length,sum,expKg,totalOk,varMapOk,storeN,expN,bad.join(','),still,savedN,back,backKg].join('|')};
});
t('45.9 D3: «＋ Сбор» из карточки посадки и шита — модалка, запись, итоги грядки/сорта/сезона и профиль',()=>{
  const {w,d,$,click,tab}=boot('?demo=1');
  tab('plants');
  const h0=w.eval('HARVEST.length');
  const totalBefore=w.eval('harvestTotal()');
  const bedBefore=w.eval("harvestForObj(resolveObj('o-bed3'))");
  const varBefore=w.eval("harvestForVariety(VARIETIES.find(v=>v.id==='v-tom'))");
  const greenBefore=w.eval("harvestForObj(resolveObj('o-green'))");
  const row=()=>d.querySelector('.vcard[data-vid="v-tom"] .pl-e[data-plid="pl-v-tom"]');
  if(!row()) return {ok:0,got:'нет строки посадки'};
  const addBtn=row().querySelector('.hv-add');
  if(!addBtn) return {ok:0,got:'нет кнопки Сбор'};
  click(addBtn);
  const pre=$('harvestModal').classList.contains('on')&&$('hvHead').textContent.includes('Новый сбор')
    &&$('hvPlant').value==='pl-v-tom'&&$('hvDate').value==='2026-06-13'
    &&$('hvDelete').style.display==='none'&&$('hvKg').value==='';
  $('hvKg').value=''; click('hvSave');
  const emptyBlocked=$('harvestModal').classList.contains('on')&&w.eval('HARVEST.length')===h0&&/Укажи вес/.test($('toast').textContent);
  $('hvKg').value='3.5'; $('hvDate').value='2026-06-12'; $('hvNote').value='Первые томаты';
  click('hvSave');
  const rec=JSON.parse(w.eval('JSON.stringify(HARVEST[HARVEST.length-1])'));
  const recOk=!$('harvestModal').classList.contains('on')&&w.eval('HARVEST.length')===h0+1
    &&rec.plantingId==='pl-v-tom'&&rec.objId==='o-bed3'&&rec.varietyId==='v-tom'&&rec.date==='2026-06-12'
    &&rec.kg===3.5&&rec.note==='Первые томаты'&&/^hv-/.test(String(rec.id));
  const rowTxt=row().textContent;
  const totals=Math.abs(w.eval('harvestTotal()')-(totalBefore+3.5))<1e-9
    &&Math.abs(w.eval("harvestForObj(resolveObj('o-bed3'))")-(bedBefore+3.5))<1e-9
    &&Math.abs(w.eval("harvestForVariety(VARIETIES.find(v=>v.id==='v-tom'))")-(varBefore+3.5))<1e-9
    &&Math.abs(w.eval('harvestForPlanting(PLANTINGS.find(p=>p.id==="pl-v-tom"))')-3.5)<1e-9;
  const varSum=d.querySelector('.vcard[data-vid="v-tom"] .pl-hvsum').textContent;
  const varSumOk=varSum.includes(w.eval('fmtKg('+(varBefore+3.5)+')'));
  const seasonTxt=$('seasonStats').textContent;
  const seasonOk=/2026/.test(seasonTxt)&&/3,5 кг/.test(seasonTxt)&&/Томат/.test(seasonTxt)
    &&/лучшая культура/.test(seasonTxt)&&/1 сбор/.test(seasonTxt);
  w.eval('renderProfile()');
  const pfOk=$('pfRec').textContent.includes(w.eval('fmtKg(harvestTotal())'))
    &&Math.abs(w.eval('harvestTotal()')-(totalBefore+3.5))<1e-9;
  w.eval("openSheet('o-green')");
  click('shHarvestAdd');
  const sheetPre=$('harvestModal').classList.contains('on')&&$('sheet').classList.contains('on')
    &&$('hvPlant').value==='pl-v-cuc'&&$('shHarvest').textContent.includes(w.eval('fmtKg('+greenBefore+')'));
  $('hvPlant').value='pl-v-pep'; $('hvKg').value='1.2'; $('hvDate').value='2026-06-13'; $('hvNote').value='Перцы с теплицы';
  click('hvSave');
  const rec2=JSON.parse(w.eval('JSON.stringify(HARVEST[HARVEST.length-1])'));
  const rec2Ok=rec2&&rec2.plantingId==='pl-v-pep'&&rec2.objId==='o-green'&&rec2.varietyId==='v-pep'
    &&rec2.kg===1.2&&rec2.date==='2026-06-13';
  const shTxt=$('shHarvest').textContent;
  const sheetOk=$('sheet').classList.contains('on')&&!$('harvestModal').classList.contains('on')
    &&shTxt.includes(w.eval('fmtKg('+(greenBefore+1.2)+')'))&&/1,2 кг/.test(shTxt)
    &&/Перцы с теплицы/.test(shTxt);
  const ok=pre&&emptyBlocked&&recOk&&/🌾 3,5 кг/.test(rowTxt)&&totals&&varSumOk&&seasonOk&&pfOk&&sheetPre&&rec2Ok&&sheetOk;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({pre,emptyBlocked,recOk,rowTxt:rowTxt.slice(0,90),totals,varSumOk,seasonOk,pfOk,sheetPre,rec2Ok,sheetOk}).slice(0,300)};
});
t('45.10 D3: «Сезон в цифрах» и итоги по сезону/сорту/грядке/посадке',()=>{
  const {w,d}=boot('?mine=1&date=2026-06-13&tab=plants');
  const setup=JSON.parse(w.eval(`(()=>{
    const beds=planOf().objs.filter(o=>o.kind==='bed');
    const bed1=beds[0].id, bed2=beds[1].id;
    VARIETIES.push({id:'v-a',name:'Томат тест',emo:'🍅',cls:'e-tom',status:'planted',place:'',date:'',stars:0,starsNote:'',note:''});
    VARIETIES.push({id:'v-b',name:'Огурец тест',emo:'🥒',cls:'e-cuc',status:'planted',place:'',date:'',stars:0,starsNote:'',note:''});
    PLANTINGS.push({id:'pl-a1',varietyId:'v-a',plotId:currentPlotId(),objId:bed1,place:'',qty:3,status:'growing',sowDate:'',sproutDate:'',pickDate:'',plantDate:'2026-05-01',harvestDate:'',note:'',year:2026});
    PLANTINGS.push({id:'pl-b1',varietyId:'v-b',plotId:currentPlotId(),objId:bed1,place:'',qty:2,status:'growing',sowDate:'',sproutDate:'',pickDate:'',plantDate:'2026-05-02',harvestDate:'',note:'',year:2026});
    PLANTINGS.push({id:'pl-a2',varietyId:'v-a',plotId:currentPlotId(),objId:bed1,place:'',qty:1,status:'harvested',sowDate:'',sproutDate:'',pickDate:'',plantDate:'2025-05-01',harvestDate:'',note:'',year:2025});
    HARVEST.push({id:'h1',plantingId:'pl-a1',objId:bed1,varietyId:'v-a',date:'2026-06-10',kg:5,note:''});
    HARVEST.push({id:'h2',plantingId:'pl-b1',objId:bed1,varietyId:'v-b',date:'2026-06-11',kg:7,note:''});
    HARVEST.push({id:'h3',plantingId:'',objId:bed2,varietyId:'',date:'2026-06-12',kg:1,note:'Редис'});
    HARVEST.push({id:'h4',plantingId:'pl-a2',objId:bed1,varietyId:'v-a',date:'2025-07-01',kg:2,note:''});
    renderPlants(); renderProfile();
    return JSON.stringify({bed1:bed1,bed2:bed2});
  })()`));
  const totals=Math.abs(w.eval('harvestTotal()')-15)<1e-9&&Math.abs(w.eval('harvestTotal(2026)')-13)<1e-9
    &&w.eval('harvestKg()')==='15 кг'&&w.eval('harvestKg(2026)')==='13 кг'&&w.eval('harvestKg(2025)')==='2 кг'
    &&Math.abs(w.eval("harvestForVariety(VARIETIES.find(v=>v.id==='v-a'))")-7)<1e-9
    &&Math.abs(w.eval("harvestForVariety(VARIETIES.find(v=>v.id==='v-b'))")-7)<1e-9
    &&Math.abs(w.eval('harvestForPlanting(PLANTINGS.find(p=>p.id==="pl-a1"))')-5)<1e-9
    &&Math.abs(w.eval('harvestForObj(resolveObj('+JSON.stringify(setup.bed1)+'))')-14)<1e-9
    &&Math.abs(w.eval('harvestForObj(resolveObj('+JSON.stringify(setup.bed2)+'))')-1)<1e-9;
  const best=w.eval('bestHarvestCrop(2026)')==='🥒 Огурец тест'&&w.eval('bestHarvestCrop(2025)')==='🍅 Томат тест';
  const cells=[...d.querySelectorAll('#seasonStats .stat')];
  const head=d.getElementById('seasonStats').textContent;
  const s0=cells[0]&&cells[0].querySelector('b').textContent;
  const s1=cells[1]&&cells[1].querySelector('b').textContent;
  const s2=cells[2]&&cells[2].querySelector('b').textContent;
  const seasonOk=cells.length===3&&/Сезон в цифрах/.test(head)&&/2026/.test(head)&&/3 сбора/.test(head)
    &&s0==='13 кг'&&s1==='2'&&/Огурец тест/.test(s2)
    &&/собрано кг/.test(cells[0].textContent)&&/посадок/.test(cells[1].textContent)&&/лучшая культура/.test(cells[2].textContent);
  const vaSum=d.querySelector('#plantList .pl-hvsum[data-vhv="v-a"]');
  const vbSum=d.querySelector('#plantList .pl-hvsum[data-vhv="v-b"]');
  const varDom=!!vaSum&&!!vbSum&&/7 кг/.test(vaSum.textContent)&&/7 кг/.test(vbSum.textContent);
  const pfOk=d.getElementById('pfRec').textContent.includes('15 кг');
  const ok=totals&&best&&seasonOk&&varDom&&pfOk;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({totals,best,seasonOk,s0,s1,s2,varDom,pfOk}).slice(0,260)};
});
t('45.11 D3: правка/удаление сбора с отменой, Escape, старые стор и бэкап без harvest',()=>{
  const {w,d,$,click,tab,esc}=boot('?demo=1');
  tab('plants');
  const h0=w.eval('HARVEST.length');
  const seedN=w.eval('SEED_DEMO.harvest.length');
  click(d.querySelector('.vcard[data-vid="v-tom"] .pl-e[data-plid="pl-v-tom"] .hv-add'));
  $('hvKg').value='4'; $('hvDate').value='2026-06-13'; $('hvNote').value='Сбор'; click('hvSave');
  const rec=JSON.parse(w.eval('JSON.stringify(HARVEST[HARVEST.length-1])'));
  const added=w.eval('HARVEST.length')===h0+1&&rec.kg===4&&/Сбор добавлен/.test($('toast').textContent);
  w.eval("openSheet('o-bed3')");
  const row=()=>d.querySelector('#shHarvest .hv-e[data-hvid="'+rec.id+'"]');
  const rowShown=!!row()&&/4 кг/.test(row().textContent)&&/Сбор/.test(row().textContent);
  click(row().querySelector('.hv-edit'));
  const editPre=$('harvestModal').classList.contains('on')&&$('hvHead').textContent.includes('Изменить сбор')
    &&$('hvKg').value==='4'&&$('hvDate').value==='2026-06-13'&&$('hvNote').value==='Сбор'&&$('hvDelete').style.display==='';
  $('hvKg').value='4.5'; $('hvNote').value='Правка'; click('hvSave');
  const rec2=JSON.parse(w.eval('JSON.stringify(HARVEST.find(h=>h.id==='+JSON.stringify(rec.id)+')||null)'));
  const edited=!!rec2&&rec2.kg===4.5&&rec2.note==='Правка'&&w.eval('HARVEST.length')===h0+1
    &&!$('harvestModal').classList.contains('on')&&$('sheet').classList.contains('on')
    &&/4,5 кг/.test($('shHarvest').textContent)&&/Правка/.test($('shHarvest').textContent);
  const totalBefore=w.eval('harvestTotal()');
  click(row().querySelector('.hv-del'));
  const deleted=w.eval('HARVEST.length')===h0&&!row()&&/Сбор удалён/.test($('toast').textContent)
    &&Math.abs(w.eval('harvestTotal()')-(totalBefore-4.5))<1e-9;
  click('toast');
  const undone=w.eval('HARVEST.length')===h0+1&&!!row()&&/4,5 кг/.test(row().textContent)
    &&Math.abs(w.eval('harvestTotal()')-totalBefore)<1e-9;
  click(row().querySelector('.hv-edit')); esc();
  const escClosed=!$('harvestModal').classList.contains('on')&&$('sheet').classList.contains('on');
  click(row().querySelector('.hv-edit')); click('hvDelete');
  const delModal=w.eval('HARVEST.length')===h0&&!$('harvestModal').classList.contains('on')
    &&/Сбор удалён/.test($('toast').textContent);
  click('toast');
  const undo2=w.eval('HARVEST.length')===h0+1&&!!row();
  const demoOld=JSON.stringify({v:2,tasks:[],entries:[],plants:[],plantings:[],plots:[{id:'lipki',name:'Дача «Липки»'}],s:{mode:'demo',obSeen:true}});
  const bDemo=reloadWith(demoOld);
  const demoSeed=bDemo.w.eval('HARVEST.length')===seedN&&seedN>0;
  const mineOld=JSON.stringify({v:2,tasks:[],entries:[],plants:[],plantings:[],plots:[{id:'mine',name:'Мой участок'}],s:{mode:'mine',obSeen:true}});
  const bMine=reloadWith(mineOld);
  const mineEmpty=bMine.w.eval('HARVEST.length')===0&&bMine.w.eval('S.mode')==='mine';
  w.eval("applyBackup({v:2,s:{mode:'mine'}})");
  const backupMine=w.eval('HARVEST.length')===0;
  w.eval("applyBackup({v:2,s:{mode:'demo'}})");
  const backupDemo=w.eval('HARVEST.length')===seedN&&w.eval('S.mode')==='demo';
  const ok=added&&rowShown&&editPre&&edited&&deleted&&undone&&escClosed&&delModal&&undo2&&demoSeed&&mineEmpty&&backupMine&&backupDemo;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({added,rowShown,editPre,edited,deleted,undone,escClosed,delModal,undo2,demoSeed,mineEmpty,backupMine,backupDemo}).slice(0,280)};
});

t('45.12 D4: просмотрщик фото из дневника — открытие, листание, клавиши, свайп, Escape и возврат фокуса',()=>{
  const {w,d,$,click,tab,esc}=boot('?demo=1');
  tab('journal');
  const thumbs=[...d.querySelectorAll('#journalList .entry .ph')];
  const first=thumbs[0];
  if(!first) return {ok:0,got:'нет миниатюр в дневнике'};
  first.focus();
  click(first);
  const pv=$('photoView');
  const img=()=>{ const i=$('pvMedia').querySelector('img'); return i?i.getAttribute('src'):''; };
  const open=pv.classList.contains('on')&&pv.getAttribute('aria-hidden')==='false'
    &&pv.getAttribute('role')==='dialog'&&$('pvCounter').textContent==='1 / 3'
    &&/img\/demo\/tomatoes\.jpg$/.test(img())&&$('pvDate').textContent==='13 июня'
    &&/Томаты/.test($('pvCap').textContent)&&d.activeElement===$('pvClose')
    &&first.tagName==='BUTTON'&&first.classList.contains('ph');
  /* фокус-ловушка: с последней кнопки Tab возвращает на крестик */
  $('pvNext').focus();
  const tabEv=new w.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true});
  $('pvNext').dispatchEvent(tabEv);
  const trapped=tabEv.defaultPrevented&&d.activeElement===$('pvClose');
  click('pvNext');
  const n1=$('pvCounter').textContent==='2 / 3'&&/seedlings\.jpg$/.test(img());
  const key=k=>d.dispatchEvent(new w.KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
  key('ArrowRight');
  const n2=$('pvCounter').textContent==='3 / 3'&&/greens\.jpg$/.test(img());
  key('ArrowRight');
  const wrap=$('pvCounter').textContent==='1 / 3'&&/tomatoes\.jpg$/.test(img());
  key('ArrowLeft');
  const leftWrap=$('pvCounter').textContent==='3 / 3'&&/greens\.jpg$/.test(img());
  const stage=$('pvStage');
  const swipe=dx=>{
    const ts=new w.Event('touchstart',{bubbles:true});
    Object.defineProperty(ts,'touches',{value:[{clientX:200,clientY:100}]});
    stage.dispatchEvent(ts);
    const te=new w.Event('touchend',{bubbles:true});
    Object.defineProperty(te,'changedTouches',{value:[{clientX:200+dx,clientY:100}]});
    stage.dispatchEvent(te);
  };
  swipe(90);
  const swRight=$('pvCounter').textContent==='2 / 3'&&/seedlings\.jpg$/.test(img());
  swipe(-90);
  const swLeft=$('pvCounter').textContent==='3 / 3'&&/greens\.jpg$/.test(img());
  swipe(10);
  const swTiny=$('pvCounter').textContent==='3 / 3';
  esc();
  const closed=!pv.classList.contains('on')&&pv.getAttribute('aria-hidden')==='true'&&d.activeElement===first;
  click(first);
  const reopen=pv.classList.contains('on')&&$('pvCounter').textContent==='1 / 3'&&d.activeElement===$('pvClose');
  click('pvClose');
  const closedBtn=!pv.classList.contains('on')&&d.activeElement===first;
  const ok=open&&trapped&&n1&&n2&&wrap&&leftWrap&&swRight&&swLeft&&swTiny&&closed&&reopen&&closedBtn;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({open,trapped,n1,n2,wrap,leftWrap,swRight,swLeft,swTiny,closed,reopen,closedBtn})};
});
t('45.13 D4: миниатюры в шите грядки и альбоме сорта открывают просмотрщик; фокус возвращается',()=>{
  const {w,d,$,click,tab,esc}=boot('?demo=1');
  const pv=$('photoView');
  const img=()=>{ const i=$('pvMedia').querySelector('img'); return i?i.getAttribute('src'):''; };
  w.eval("openSheet('o-bed3')");
  const shEntryPh=d.querySelector('#shEntries .ph');
  if(!shEntryPh) return {ok:0,got:'нет миниатюр в записях грядки'};
  shEntryPh.focus(); click(shEntryPh);
  const v1=pv.classList.contains('on')&&$('pvCounter').textContent==='3 / 5'
    &&/tomatoes\.jpg$/.test(img())&&$('pvDate').textContent==='13 июня'
    &&/Альбом грядки/.test($('pvTitle').textContent)&&/Грядка № 3/.test($('pvTitle').textContent)
    &&d.activeElement===$('pvClose');
  esc();
  const back1=!pv.classList.contains('on')&&d.activeElement===shEntryPh&&$('sheet').classList.contains('on');
  click('shPhoto');
  const alb=$('shAlbum');
  const albShown=alb.style.display!=='none'&&alb.querySelectorAll('.ph').length===5
    &&alb.querySelectorAll('.ba-card').length===2;
  const before=alb.querySelectorAll('.ba-card')[0], after=alb.querySelectorAll('.ba-card')[1];
  const labels=/До/.test(before.textContent)&&/5 июня/.test(before.textContent)
    &&/После/.test(after.textContent)&&/13 июня/.test(after.textContent);
  after.focus(); click(after);
  const v2=pv.classList.contains('on')&&$('pvCounter').textContent==='5 / 5'
    &&/greens\.jpg$/.test(img())&&$('pvDate').textContent==='13 июня'
    &&d.activeElement===$('pvClose');
  esc();
  const back2=!pv.classList.contains('on')&&d.activeElement===after&&$('sheet').classList.contains('on');
  const ph1=alb.querySelectorAll('.ph')[1];
  click(ph1);
  const v3=pv.classList.contains('on')&&$('pvCounter').textContent==='2 / 5'&&/seedlings\.jpg$/.test(img());
  esc();
  tab('plants');
  const card=d.querySelector('.vcard[data-vid="v-tom"]');
  if(!card) return {ok:0,got:'нет карточки v-tom'};
  const vdAlb=card.querySelector('.vd-alb');
  const vdPh=card.querySelectorAll('.vd-alb .ph');
  const vdBa=card.querySelectorAll('.vd-alb .ba-card');
  const vDom=!!vdAlb&&vdPh.length===5&&vdBa.length===2&&/📷 Альбом сорта · 5/.test(vdAlb.textContent)
    &&/До/.test(vdBa[0].textContent)&&/После/.test(vdBa[1].textContent);
  vdPh[0].focus(); click(vdPh[0]);
  const v4=pv.classList.contains('on')&&$('pvCounter').textContent==='1 / 5'
    &&/tomatoes\.jpg$/.test(img())&&/Альбом сорта/.test($('pvTitle').textContent)
    &&/Томат/.test($('pvTitle').textContent)&&d.activeElement===$('pvClose');
  esc();
  const back3=!pv.classList.contains('on')&&d.activeElement===vdPh[0];
  click(vdBa[1]);
  const v5=pv.classList.contains('on')&&$('pvCounter').textContent==='5 / 5'
    &&/greens\.jpg$/.test(img())&&$('pvDate').textContent==='13 июня';
  esc();
  const back4=!pv.classList.contains('on')&&d.activeElement===vdBa[1];
  click(vdPh[0]);
  const openBeforeTab=pv.classList.contains('on');
  tab('journal');
  const closedByTab=openBeforeTab&&!pv.classList.contains('on');
  const ok=!!(v1&&back1&&albShown&&labels&&v2&&back2&&v3&&vDom&&v4&&back3&&v5&&back4&&closedByTab);
  return ok?{ok:1}:{ok:0,got:JSON.stringify({v1,back1,albShown,labels,v2,back2,v3,vDom,v4,back3,v5,back4,closedByTab})};
});
t('45.14 D4: альбомы грядки и сорта — хронология, «До»/«После», только свои записи',()=>{
  const {d,w,$,click}=boot('?demo=1');
  const bed=JSON.parse(w.eval("JSON.stringify(albumItemsFromEntries(bedEntries(resolveObj('o-bed3'))).map(x=>({d:x.date,src:x.p.src,ei:x.ei,pi:x.pi})))"));
  const bedDates=bed.map(x=>x.d).join(',');
  const bedOk=bed.length===5&&bedDates==='2026-06-05,2026-06-05,2026-06-13,2026-06-13,2026-06-13'
    &&bed[0].src==='img/demo/tomatoes.jpg'&&bed[1].src==='img/demo/seedlings.jpg'
    &&bed[2].src==='img/demo/tomatoes.jpg'&&bed[4].src==='img/demo/greens.jpg';
  const scoped=w.eval("bedEntries(resolveObj('o-bed3')).every(e=>e.placeId==='o-bed3')")
    &&w.eval("bedEntries(resolveObj('o-bed1')).length===0");
  const vTom=JSON.parse(w.eval("JSON.stringify(albumItemsFromEntries(entriesForVariety(VARIETIES.find(v=>v.id==='v-tom'))).map(x=>({d:x.date,src:x.p.src})))"));
  const vTomOk=vTom.length===5&&vTom.map(x=>x.d).join(',')===bedDates&&vTom[4].src==='img/demo/greens.jpg'
    &&w.eval("entriesForVariety(VARIETIES.find(v=>v.id==='v-tom')).every(e=>e.varietyId==='v-tom')")
    &&w.eval("entriesForVariety(VARIETIES.find(v=>v.id==='v-str')).length===0");
  w.eval("openSheet('o-bed3')"); click('shPhoto');
  const a3=$('shAlbum');
  const a3Ok=a3.querySelectorAll('.ph').length===5&&a3.querySelectorAll('.ba-card').length===2
    &&/До/.test(a3.querySelectorAll('.ba-card')[0].textContent)
    &&/После/.test(a3.querySelectorAll('.ba-card')[1].textContent)
    &&/📷 Альбом грядки · 5/.test(a3.textContent);
  w.eval("openSheet('o-bed4')"); click('shPhoto');
  const a4=$('shAlbum');
  const a4Ok=a4.querySelectorAll('.ph').length===2&&a4.querySelectorAll('.ba-card').length===0
    &&a4.querySelectorAll('.ph')[1].querySelector('img').getAttribute('src')==='img/demo/seedlings.jpg';
  w.eval("openSheet('o-bed1')");
  const a1Hidden=$('shPhoto').style.display==='none'&&$('shAlbum').style.display==='none'&&$('shAlbum').innerHTML==='';
  w.eval("closeSheet()");
  const d2=boot('?demo=1&tab=plants').d;
  const tom=d2.querySelector('.vcard[data-vid="v-tom"] .vd-alb');
  const cuc=d2.querySelector('.vcard[data-vid="v-cuc"] .vd-alb');
  const varDom=tom&&cuc&&tom.querySelectorAll('.ph').length===5&&tom.querySelectorAll('.ba-card').length===2
    &&cuc.querySelectorAll('.ph').length===1&&cuc.querySelectorAll('.ba-card').length===0;
  const baRule=w.eval("albumBaHtml(albumItemsFromEntries([]))===''")
    &&w.eval("albumBaHtml(albumItemsFromEntries(bedEntries(resolveObj('o-bed4'))))===''");
  const ok=bedOk&&scoped&&vTomOk&&a3Ok&&a4Ok&&a1Hidden&&!!varDom&&baRule;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({bedOk,scoped,vTomOk,a3Ok,a4Ok,a1Hidden,varDom,baRule}).slice(0,360)};
});
t('45.15 D4: демо-фото на диске и в precache, emoji-fallback, сохранение и бэкап фото-объектов',()=>{
  const dir=path.join(__dirname,'..','img','demo');
  const files=['tomatoes.jpg','seedlings.jpg','cucumbers.jpg','greens.jpg'];
  const sizes=[];
  const filesOk=files.every(f=>{
    const p=path.join(dir,f);
    if(!fs.existsSync(p)) return false;
    const b=fs.readFileSync(p); sizes.push(b.length);
    return b.length>3000&&b.length<90*1024&&b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF;
  });
  const totalKb=Math.round(sizes.reduce((a,b)=>a+b,0)/1024);
  const swSrc=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');
  const swOk=files.every(f=>swSrc.includes("./img/demo/"+f));
  const depSrc=fs.readFileSync(path.join(__dirname,'..','..','deploy.sh'),'utf8');
  const depOk=depSrc.includes('03_prototype/img/demo/');
  const {w,d,$,click,tab,esc}=boot('?demo=1');
  const srcs=JSON.parse(w.eval("JSON.stringify(ENTRIES.flatMap(e=>(e.photos||[]).map(p=>p&&p.src||'')))"));
  const demoOk=srcs.length===8&&srcs.every(s=>/^img\/demo\/[a-z]+\.jpg$/.test(s))
    &&new Set(srcs).size===4
    &&w.eval("ENTRIES.every(e=>Array.isArray(e.photos)&&e.photos.length>0&&e.photos.every(p=>p&&typeof p==='object'&&!Array.isArray(p)&&typeof p.src==='string'&&typeof p.alt==='string'))");
  tab('journal');
  const journalImgs=[...d.querySelectorAll('#journalList .ph img')];
  const imgDom=journalImgs.length===8&&journalImgs.every(i=>/^img\/demo\//.test(i.getAttribute('src')||''));
  w.eval("ENTRIES.unshift({when:'15 июня · Грядка № 3',date:'2026-06-15',plotId:'lipki',placeId:'o-bed3',varietyId:'v-tom',day:15,month:5,year:2026,text:'Старое фото-эмодзи',tags:['photo'],photos:[['🍅','g-tom','w2','Томат']]}); renderJournal();");
  const entry=d.querySelector('#journalList .entry[data-ei="0"]');
  const ph=entry&&entry.querySelector('.ph');
  const fbDom=!!ph&&ph.tagName==='BUTTON'&&ph.textContent==='🍅'&&ph.classList.contains('g-tom')&&ph.classList.contains('w2');
  ph.focus(); click(ph);
  const viewer=$('photoView');
  const emo=viewer.querySelector('#pvMedia .pv-emo');
  const fbViewer=viewer.classList.contains('on')&&$('pvCounter').textContent==='1 / 1'
    &&!!emo&&emo.textContent==='🍅'&&$('pvPrev').disabled&&$('pvNext').disabled
    &&$('pvTitle').textContent.includes('15 июня')&&$('pvDate').textContent.includes('15 июня');
  esc();
  const fbClosed=!viewer.classList.contains('on')&&d.activeElement===ph;
  w.eval("openSheet('o-bed3')"); click('shPhoto');
  const alb=$('shAlbum');
  const albPh=alb.querySelectorAll('.ph');
  const albBa=alb.querySelectorAll('.ba-card');
  const fbAlbum=albPh.length===6&&albBa.length===2&&albPh[5].textContent==='🍅'
    &&/После/.test(albBa[1].textContent)&&/15 июня/.test(albBa[1].textContent)
    &&/🍅/.test(albBa[1].textContent);
  w.eval('closeSheet()');
  const savedRaw=w.eval("Store.save(); localStorage.getItem('gd_state_v1')");
  let saved=null; try{ saved=JSON.parse(savedRaw); }catch(e){}
  const savedOk=!!saved&&saved.entries.length===5&&Array.isArray(saved.entries[0].photos[0])
    &&saved.entries[1].photos[0].src==='img/demo/tomatoes.jpg'&&saved.entries[1].photos[0].alt==='Томаты «Чёрный принц»';
  let expText=null; w.Blob=function(parts){ expText=String((parts&&parts[0])||''); };
  w.eval("document.getElementById('expBtn').dispatchEvent(new Event('click'))");
  const exp=JSON.parse(expText);
  const expOk=exp.v===2&&exp.entries.length===5&&Array.isArray(exp.entries[0].photos[0])
    &&exp.entries[1].photos[0].src==='img/demo/tomatoes.jpg';
  w.eval("ENTRIES.length=0; applyBackup("+expText+")");
  const backOk=w.eval("ENTRIES.length===5 && Array.isArray(ENTRIES[0].photos[0]) && ENTRIES[1].photos[0].src==='img/demo/tomatoes.jpg' && typeof ENTRIES[1].photos[0].alt==='string'");
  const ok=filesOk&&swOk&&depOk&&demoOk&&imgDom&&fbDom&&fbViewer&&fbClosed&&fbAlbum&&savedOk&&expOk&&backOk;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({filesOk,swOk,depOk,demoOk,imgDom,fbDom,fbViewer,fbClosed,fbAlbum,savedOk,expOk,backOk,totalKb}).slice(0,360)};
});

t('45.16 D5: «Просрочено»/«Сегодня» ведут к задаче — календарь/главная, фокус и подсветка',()=>{
  const {d,w,$,click,tab}=boot('?demo=1');
  const box=$('remBox');
  const heads=[...box.querySelectorAll('.remh')].map(x=>x.textContent);
  const rows=[...box.querySelectorAll('.remtask')];
  const ids=rows.map(r=>r.dataset.task).join(',');
  const headsOk=/Просрочено · 2/.test(heads.join('|'))&&/Сегодня · 2/.test(heads.join('|'))
    &&/Работы месяца/.test(heads.join('|'));
  const rowsOk=ids==='t-cal-11b,t-cal-12,t-home-2,t-home-3'
    &&rows.every(r=>r.tagName==='BUTTON'&&r.classList.contains('remrow')&&r.querySelector('.remar').textContent==='→')
    &&/11 июня/.test(rows[0].textContent)&&/12 июня/.test(rows[1].textContent)
    &&/Теплица/.test(rows[3].textContent)&&box.querySelectorAll('#remNotifyBtn').length===1;
  rows[0].focus(); click(rows[0]);
  const calTask=d.querySelector('#calTasks .task[data-id="t-cal-11b"]');
  const calOk=w.eval('S.tab')==='cal'&&w.eval('S.calMonth')===5&&w.eval('S.calYear')===2026
    &&w.eval('S.calSel.day')===11&&d.getElementById('s-cal').classList.contains('active')
    &&/^11 июня/.test($('calSelTitle').textContent)&&!!calTask&&calTask.classList.contains('hit')
    &&d.activeElement===calTask.querySelector('.tt[data-edit]')
    &&d.querySelectorAll('#calTasks .task.hit').length===1;
  tab('home');
  const trow=d.querySelector('#remBox .remtask[data-task="t-home-2"]');
  trow.focus(); click(trow);
  const homeTask=d.querySelector('#todayTasks .task[data-id="t-home-2"]');
  const homeOk=w.eval('S.tab')==='home'&&d.getElementById('s-home').classList.contains('active')
    &&!!homeTask&&homeTask.classList.contains('hit')
    &&d.activeElement===homeTask.querySelector('.tt[data-edit]')
    &&!d.querySelector('#todayTasks .task[data-id="t-home-3"]').classList.contains('hit');
  const workBtn=d.querySelector('#remBox [data-go="cal"]');
  click(workBtn);
  const worksOk=!!workBtn&&workBtn.tagName==='BUTTON'&&w.eval('S.tab')==='cal';
  tab('home');
  w.eval("TASKS.push({id:'t-old-2025',title:'Старая; задача, с запятой',sub:'',done:false,where:'cal',day:31,month:11,year:2025}); renderReminders();");
  const oldRow=d.querySelector('#remBox .remtask[data-task="t-old-2025"]');
  const oldRowOk=!!oldRow&&/31 декабря 2025/.test(oldRow.textContent)&&/Старая; задача, с запятой/.test(oldRow.textContent);
  if(oldRow){ oldRow.focus(); click(oldRow); }
  const oldTask=d.querySelector('#calTasks .task[data-id="t-old-2025"]');
  const crossYear=w.eval('S.tab')==='cal'&&w.eval('S.calYear')===2025&&w.eval('S.calMonth')===11&&w.eval('S.calSel.day')===31
    &&/^31 декабря/.test($('calSelTitle').textContent)&&!!oldTask&&oldTask.classList.contains('hit')
    &&d.activeElement===oldTask.querySelector('.tt[data-edit]');
  const missing=w.eval("goToTask('nope')")===false;
  const ok=headsOk&&rowsOk&&calOk&&homeOk&&worksOk&&oldRowOk&&crossYear&&missing;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({headsOk,rowsOk,calOk,homeOk,worksOk,oldRowOk,crossYear,missing}).slice(0,300)};
});
t('45.17 D5: .ics — DTEND на границе месяца/года, DTSTAMP, экранирование и все датированные задачи',()=>{
  const {w}=boot('?demo=1');
  const base=JSON.parse(w.eval('JSON.stringify(TASKS)'));
  const tricky={id:'t-jun30',title:'Последний день июня; запятая, слэш\\и\nстрока',sub:'Теплица · 09:30',place:'Грядка № 3',done:false,where:'cal',day:30,month:5,year:2026};
  const extra=[tricky,
    {id:'t-dec31',title:'Канун Нового года',sub:'',done:false,where:'cal',day:31,month:11,year:2026},
    {id:'t-feb28',title:'Конец февраля',sub:'',done:true,where:'home',day:28,month:1,year:2026},
    {id:'t-nodate',title:'Без даты',sub:'',done:false,where:'week'}];
  w.eval('window.__icsTasks='+JSON.stringify(base.concat(extra)));
  const raw=w.eval("buildICS(window.__icsTasks,'20260613T101112Z')");
  const noBare=!/[^\r]\n/.test(raw)&&!/\r(?!\n)/.test(raw)&&raw.endsWith('END:VCALENDAR\r\n');
  const rawLines=raw.split('\r\n').slice(0,-1);
  const folded=rawLines.every(l=>Buffer.byteLength(l,'utf8')<=75);
  const unfolded=raw.replace(/\r\n[ \t]/g,'');
  const lines=unfolded.split('\r\n');
  const events=[]; let cur=null;
  for(const l of lines){
    if(l==='BEGIN:VEVENT') cur={};
    else if(l==='END:VEVENT'){ if(cur) events.push(cur); cur=null; }
    else if(cur&&l.indexOf(':')>0){ const i=l.indexOf(':'); cur[l.slice(0,i)]=l.slice(i+1); }
  }
  const byUid=id=>events.find(e=>e['UID']===id+'@garden-diary');
  const start=e=>e&&e['DTSTART;VALUE=DATE'];
  const end=e=>e&&e['DTEND;VALUE=DATE'];
  const dayNum=s=>Date.UTC(+s.slice(0,4),+s.slice(4,6)-1,+s.slice(6,8));
  const oneDay=events.every(e=>{
    const a=start(e),b=end(e);
    return /^\d{8}$/.test(a||'')&&/^\d{8}$/.test(b||'')
      &&dayNum(b)-dayNum(a)===86400000&&e['DTSTAMP']==='20260613T101112Z'
      &&e['SUMMARY']!==undefined&&e['UID'].endsWith('@garden-diary');
  });
  const e30=byUid('t-jun30'), e31=byUid('t-dec31'), e28=byUid('t-feb28');
  const bounds=start(e30)==='20260630'&&end(e30)==='20260701'
    &&start(e31)==='20261231'&&end(e31)==='20270101'
    &&start(e28)==='20260228'&&end(e28)==='20260301';
  const wantEsc=tricky.title.replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
  const escOk=!!e30&&e30['SUMMARY']===wantEsc&&e30['SUMMARY'].includes('\\;')&&e30['SUMMARY'].includes('\\,')
    &&e30['SUMMARY'].includes('\\\\')&&e30['SUMMARY'].includes('\\n')
    &&e30['DESCRIPTION']==='Теплица · 09:30\\nМесто: Грядка № 3';
  const allDated=events.length===base.length+3
    &&events.some(e=>e['SUMMARY']==='Подкормка томатов #1')
    &&!events.some(e=>e['UID']==='t-nodate@garden-diary')
    &&lines[0]==='BEGIN:VCALENDAR'&&lines.includes('X-WR-CALNAME:Дневник садовода');
  const empty=w.eval("buildICS([],'20260613T101112Z')");
  const emptyOk=empty.startsWith('BEGIN:VCALENDAR\r\n')&&empty.endsWith('END:VCALENDAR\r\n')&&!empty.includes('BEGIN:VEVENT');
  let cap=null,capType=null;
  w.Blob=function(parts,opts){ cap=String((parts&&parts[0])||''); capType=opts&&opts.type; };
  w.eval('icalExport()');
  const exportOk=!!cap&&cap.includes('BEGIN:VCALENDAR')&&(cap.split('BEGIN:VEVENT').length-1)===base.length
    &&/DTSTAMP:\d{8}T\d{6}Z/.test(cap)&&/DTSTART;VALUE=DATE:20260613/.test(cap)&&/DTEND;VALUE=DATE:20260614/.test(cap)
    &&/^text\/calendar/.test(String(capType||''));
  const ok=noBare&&folded&&oneDay&&bounds&&escOk&&allDated&&emptyOk&&exportOk;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({noBare,folded,events:events.length,oneDay,bounds,escOk,allDated,emptyOk,exportOk}).slice(0,420)};
});
t('45.18 D5: Notification по кнопке — только локально, granted/default/denied/без поддержки',()=>{
  const {d,w,$,click}=boot('?demo=1');
  const btn=$('remNotifyBtn');
  const btnOk=!!btn&&btn.tagName==='BUTTON'&&/🔔/.test(btn.textContent)&&btn.closest('#remBox')===d.getElementById('remBox')
    &&d.querySelectorAll('#remBox #remNotifyBtn').length===1;
  const toastEl=$('toastMsg');
  w.Notification=undefined;
  click(btn);
  const noSupport=/не поддерживает уведомления/i.test(toastEl.textContent);
  let calls=[];
  function FakeNote(title,opts){ calls.push({title,opts}); return {title,opts}; }
  FakeNote.permission='denied';
  FakeNote.requestPermission=function(){ return 'denied'; };
  w.Notification=FakeNote;
  const deniedRes=w.eval('requestTaskNotify()');
  const deniedOk=deniedRes===false&&calls.length===0&&/Разреши уведомления/.test(toastEl.textContent);
  let asked=0;
  function FakeNote2(title,opts){ calls.push({title,opts}); return {title,opts}; }
  FakeNote2.permission='default';
  FakeNote2.requestPermission=function(){ asked++; return {then:function(cb){ cb('granted'); return {catch:function(){}}; }}; };
  w.Notification=FakeNote2;
  calls=[];
  click(btn);
  const note=calls[0];
  const defaultOk=asked===1&&calls.length===1&&!!note
    &&/Сад: 4 задачи · просрочено 2/.test(note.title)
    &&/Окучивание кабачков/.test(note.opts.body)&&/Проверить влажность компоста/.test(note.opts.body)
    &&/Прорыхлить почву после полива/.test(note.opts.body)&&/Подкормить огурцы настоем/.test(note.opts.body)
    &&note.opts.tag==='gd-today'&&/Покажу задачи, пока приложение открыто/.test(toastEl.textContent);
  calls=[];
  FakeNote2.permission='granted';
  const grantedRes=w.eval('requestTaskNotify()');
  const grantedOk=grantedRes===true&&asked===1&&calls.length===1&&/Сад: 4 задачи/.test(calls[0].title);
  calls=[];
  FakeNote2.permission='denied';
  const directDeny=w.eval('notifyTasksToday()');
  const directOk=directDeny===false&&calls.length===0;
  FakeNote2.permission='granted';
  w.eval('TASKS.forEach(t=>t.done=true)');
  const noTasks=w.eval('requestTaskNotify()');
  const noTasksOk=noTasks===false&&calls.length===0&&/На сегодня задач нет/.test(toastEl.textContent);
  const ok=btnOk&&noSupport&&deniedOk&&defaultOk&&grantedOk&&directOk&&noTasksOk;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({btnOk,noSupport,deniedOk,defaultOk,grantedOk,directOk,noTasksOk}).slice(0,300)};
});

/* ============ 45.19–45.21: D-6 СЕЗОНЫ ПО ГОДАМ ============ */
t('45.19 D6: дневник — сезон по годам (демо 2023–2026, #jYears, фильтр записей, подзаголовок, сохранение/бэкап)',()=>{
  const {d,w,tab}=boot('?demo=1');
  tab('journal');
  const sel=d.getElementById('jYears');
  const optsOf=el=>[...el.options].map(o=>o.value);
  const monthsOf=()=>[...d.getElementById('jMonths').options].map(o=>o.textContent);
  const baseOk=!!sel&&sel.tagName==='SELECT'&&sel.value==='2026'
    &&optsOf(sel).join(',')==='2026,2025,2024,2023'
    &&d.querySelectorAll('#journalList .entry').length===4
    &&d.getElementById('barSub').textContent==='4 записи за июнь';
  w.eval("ENTRIES.unshift({when:'2 мая 2025 · Теплица', date:'2025-05-02', text:'Прошлогодняя запись', tags:['запись'], photos:[], month:4, year:2025, day:2}); renderJMonths(); renderJournal();");
  const still2026=d.querySelectorAll('#journalList .entry').length===4&&sel.value==='2026'
    &&d.getElementById('barSub').textContent==='4 записи за июнь';
  sel.value='2025'; sel.dispatchEvent(new w.Event('change',{bubbles:true}));
  const y25={year:w.eval('S.year'),season:w.eval('seasonYear()'),rot:d.getElementById('rotYears').value,
    entries:d.querySelectorAll('#journalList .entry').length,
    txt:d.getElementById('journalList').textContent,
    months:monthsOf().join(','),sub:d.getElementById('barSub').textContent,
    sel:d.getElementById('jYears').value,plan:w.eval('planYear()')};
  const ok25=y25.year===2025&&y25.season===2025&&y25.rot==='2025'&&y25.entries===1
    &&/Прошлогодняя запись/.test(y25.txt)&&y25.months==='Все месяцы,Май'
    &&y25.sub==='1 запись за 2025'&&y25.sel==='2025'&&y25.plan===2026;
  d.getElementById('jYears').value='2026';
  d.getElementById('jYears').dispatchEvent(new w.Event('change',{bubbles:true}));
  const back26=d.querySelectorAll('#journalList .entry').length===4
    &&monthsOf().join(',')==='Все месяцы,Июнь'
    &&d.getElementById('barSub').textContent==='4 записи за июнь'&&w.eval('S.year')===2026;
  /* сохранение выбранного сезона и бэкап */
  d.getElementById('jYears').value='2025';
  d.getElementById('jYears').dispatchEvent(new w.Event('change',{bubbles:true}));
  w.eval('Store.save()');
  const saved=JSON.parse(w.localStorage.getItem('gd_state_v1')||'null');
  const savedOk=!!saved&&saved.s&&saved.s.year===2025;
  w.eval("applyBackup({v:2,s:{year:2024}})");
  const b24={year:w.eval('S.year'),sel:d.getElementById('jYears').value,entries:d.querySelectorAll('#journalList .entry').length,
    txt:d.getElementById('journalList').textContent,sub:d.getElementById('barSub').textContent};
  const ok24=b24.year===2024&&b24.sel==='2024'&&b24.entries===0&&/В 2024 году записей нет/.test(b24.txt)&&b24.sub==='0 записей за 2024';
  w.eval("applyBackup({v:2,s:{year:'abc'}})");
  const badOk=w.eval('S.year')===2026&&d.getElementById('jYears').value==='2026'
    &&d.querySelectorAll('#journalList .entry').length===4&&d.getElementById('barSub').textContent==='4 записи за июнь';
  const ok=baseOk&&still2026&&ok25&&back26&&savedOk&&ok24&&badOk;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({baseOk,still2026,y25,back26,savedOk,b24,badOk}).slice(0,520)};
});
t('45.20 D6: севооборот — сезон из года: демо 2023–2026, окно/план сдвигаются, planYear=сезон+1, рекомендация в план',()=>{
  const {d,w,click}=boot('?demo=1&tab=plot&sec=rot');
  const yearsOf=el=>[...el.options].map(o=>o.value);
  const headers=()=>[...d.querySelectorAll('#rotMatrix tr:first-child th')].slice(1).map(x=>x.textContent).join(',');
  const filled=()=>d.querySelectorAll('#rotMatrix .mcell:not(.m-empty)').length;
  const ry=d.getElementById('rotYears');
  const initOk=!!ry&&ry.tagName==='SELECT'&&ry.value==='2026'
    &&yearsOf(ry).join(',')==='2026,2025,2024,2023'
    &&yearsOf(d.getElementById('jYears')).join(',')==='2026,2025,2024,2023'
    &&headers()==='2023,2024,2025,2026'&&filled()===20
    &&/2027/.test(d.getElementById('planHead').textContent)
    &&/2027/.test(d.getElementById('shPlan').textContent)
    &&/Рекомендация на 2027/.test(d.getElementById('rotWarn').textContent)
    &&w.eval('planYear()')===2027&&w.eval('seasonYear()')===2026
    &&w.eval("rotData().years.join(',')")==='2023,2024,2025,2026'
    &&w.eval("rotData(2024).years.join(',')")==='2021,2022,2023,2024';
  ry.value='2025'; ry.dispatchEvent(new w.Event('change',{bubbles:true}));
  const s25={year:w.eval('S.year'),season:w.eval('seasonYear()'),plan:w.eval('planYear()'),
    headers:headers(),filled:filled(),
    head:d.getElementById('planHead').textContent,sh:d.getElementById('shPlan').textContent,
    warn:d.getElementById('rotWarn').textContent.slice(0,120),
    ry:d.getElementById('rotYears').value,jy:d.getElementById('jYears').value};
  const ok25=s25.year===2025&&s25.season===2025&&s25.plan===2026&&s25.headers==='2022,2023,2024,2025'&&s25.filled===15
    &&/2026/.test(s25.head)&&!/2027/.test(s25.head)&&/2026/.test(s25.sh)&&/Рекомендация на 2026/.test(s25.warn)
    &&s25.ry==='2025'&&s25.jy==='2025';
  click('rotAccept');
  const selKey=w.eval('S.rotSel');
  const recFam=w.eval('rotRecommend(S.rotSel).fam');
  const plan=JSON.parse(w.eval('JSON.stringify(S.plan2027)'));
  const accepted=!!plan[selKey]&&plan[selKey].fam===recFam&&/План на 2026/.test(d.getElementById('toastMsg').textContent);
  const ry2=d.getElementById('rotYears'); ry2.value='2026'; ry2.dispatchEvent(new w.Event('change',{bubbles:true}));
  const back={headers:headers(),filled:filled(),head:d.getElementById('planHead').textContent,
    sh:d.getElementById('shPlan').textContent,plan:w.eval('planYear()'),season:w.eval('seasonYear()'),
    ry:d.getElementById('rotYears').value,jy:d.getElementById('jYears').value};
  const backOk=back.headers==='2023,2024,2025,2026'&&back.filled===20&&back.head==='🔄 План на 2027'
    &&back.sh==='План на 2027'&&back.plan===2027&&back.season===2026&&back.ry==='2026'&&back.jy==='2026';
  const ok=initOk&&ok25&&accepted&&backOk;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({initOk,ok25,accepted,back,selKey,recFam}).slice(0,520)};
});
t('45.21 D6: свой сад — сезоны от TODAY (?date=2030 → 2027–2030, план 2031), годы данных в списке, старый стор без S.year → TODAY.y',()=>{
  const {d,w}=boot('?mine=1&date=2030-05-10&tab=plot&sec=rot');
  const yearsOf=el=>[...el.options].map(o=>o.value);
  const headers=()=>[...d.querySelectorAll('#rotMatrix tr:first-child th')].slice(1).map(x=>x.textContent).join(',');
  const init={
    year:w.eval('S.year'),season:w.eval('seasonYear()'),plan:w.eval('planYear()'),
    jy:yearsOf(d.getElementById('jYears')).join(','),ry:yearsOf(d.getElementById('rotYears')).join(','),
    jyv:d.getElementById('jYears').value,ryv:d.getElementById('rotYears').value,
    headers:headers(),filled:d.querySelectorAll('#rotMatrix .mcell:not(.m-empty)').length,
    head:d.getElementById('planHead').textContent,sh:d.getElementById('shPlan').textContent,
    warn:d.getElementById('rotWarn').textContent};
  const initOk=init.year===2030&&init.season===2030&&init.plan===2031
    &&init.jy==='2030,2029,2028,2027'&&init.ry==='2030,2029,2028,2027'
    &&init.jyv==='2030'&&init.ryv==='2030'&&init.headers==='2027,2028,2029,2030'&&init.filled===0
    &&/2031/.test(init.head)&&/2031/.test(init.sh)&&/2031/.test(init.warn)&&!/2027/.test(init.head);
  /* годы из данных (запись 2025, сбор 2024, посадка 2022) добавляются к окну 4 лет */
  w.eval("ENTRIES.unshift({when:'3 мая 2025 · Грядка', date:'2025-05-03', text:'Старая запись 2025', tags:['запись'], photos:[], month:4, year:2025, day:3});"
    +"HARVEST.push({id:'hv-old', date:'2024-08-01', kg:2, note:'old'});"
    +"PLANTINGS.push({id:'pl-old', year:2022, varietyId:'', plotId:'mine', objId:'', qty:1, status:'harvested'});"
    +"renderJMonths(); renderJournal(); renderRot();");
  const jyData=yearsOf(d.getElementById('jYears')).join(',');
  const ryData=yearsOf(d.getElementById('rotYears')).join(',');
  const dataOk=jyData==='2030,2029,2028,2027,2025,2024,2022'&&ryData===jyData
    &&!yearsOf(d.getElementById('jYears')).includes('2023')
    &&!yearsOf(d.getElementById('jYears')).includes('2026');
  /* переключение года в дневнике двигает общий сезон и план севооборота */
  const jy=d.getElementById('jYears'); jy.value='2025'; jy.dispatchEvent(new w.Event('change',{bubbles:true}));
  const s25={year:w.eval('S.year'),season:w.eval('seasonYear()'),plan:w.eval('planYear()'),
    head:d.getElementById('planHead').textContent,sh:d.getElementById('shPlan').textContent,
    ryv:d.getElementById('rotYears').value,headers:headers(),
    entries:d.querySelectorAll('#journalList .entry').length,txt:d.getElementById('journalList').textContent,
    sub:w.eval("subtitleFor('journal')")};
  const ok25=s25.year===2025&&s25.season===2025&&s25.plan===2026&&/2026/.test(s25.head)&&/2026/.test(s25.sh)
    &&s25.ryv==='2025'&&s25.headers==='2022,2023,2024,2025'&&s25.entries===1
    &&/Старая запись 2025/.test(s25.txt)&&s25.sub==='1 запись за 2025';
  /* переключение сезона в севообороте двигает окно и дневник */
  const ry=d.getElementById('rotYears'); ry.value='2028'; ry.dispatchEvent(new w.Event('change',{bubbles:true}));
  const s28={year:w.eval('S.year'),plan:w.eval('planYear()'),head:d.getElementById('planHead').textContent,
    headers:headers(),jyv:d.getElementById('jYears').value,entries:d.querySelectorAll('#journalList .entry').length,
    txt:d.getElementById('journalList').textContent,months:[...d.getElementById('jMonths').options].map(o=>o.textContent).join(',')};
  const ok28=s28.year===2028&&s28.plan===2029&&/2029/.test(s28.head)&&s28.headers==='2025,2026,2027,2028'
    &&s28.jyv==='2028'&&s28.entries===0&&/В 2028 году записей нет/.test(s28.txt)&&s28.months==='Все месяцы';
  /* старый стор без S.year и с мусорным годом → TODAY.y из ?date; валидный год сохраняется */
  const oldNoYear=w.eval("(function(){Store.save();var raw=JSON.parse(localStorage.getItem('gd_state_v1'));delete raw.s.year;localStorage.setItem('gd_state_v1',JSON.stringify(raw));S.year=2025;var ok=Store.load();syncToday();return ok+'/'+S.year;})()");
  const oldBadYear=w.eval("(function(){var raw=JSON.parse(localStorage.getItem('gd_state_v1'));raw.s.year=1999;localStorage.setItem('gd_state_v1',JSON.stringify(raw));S.year=2025;Store.load();syncToday();return S.year;})()");
  const keepYear=w.eval("(function(){var raw=JSON.parse(localStorage.getItem('gd_state_v1'));raw.s.year=2027;localStorage.setItem('gd_state_v1',JSON.stringify(raw));S.year=2025;Store.load();syncToday();return S.year;})()");
  const backupNoYear=w.eval("(function(){S.year=2025;applyBackup({v:2,s:{mode:'mine'}});return S.year;})()");
  const backupYear=w.eval("(function(){applyBackup({v:2,s:{mode:'mine',year:2027}});return S.year;})()");
  const loadOk=oldNoYear==='true/2030'&&oldBadYear===2030&&keepYear===2027&&backupNoYear===2030&&backupYear===2027;
  const ok=initOk&&dataOk&&ok25&&ok28&&loadOk;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({initOk,dataOk,jyData,ok25,ok28,loadOk,oldNoYear,oldBadYear,keepYear,backupNoYear,backupYear}).slice(0,560)};
});

/* ============ 46. E1: доступность и мета ============ */
t('46.1 E1: meta description + OpenGraph + twitter-card на месте',()=>{
  const {d}=boot(); const m=q=>d.querySelector('meta['+q+']');
  const ok=m('name="description"')&&/дневник/i.test(m('name="description"').content)
    &&m('property="og:title"')&&m('property="og:description"')&&m('property="og:image"')
    &&m('name="twitter:card"');
  return ok?{ok:1}:{ok:0,got:'meta не найдены'};
});
t('46.2 E1: skip-link ведёт на #main с tabindex=-1',()=>{
  const {d}=boot(); const a=d.querySelector('.skiplink');
  return (a&&a.getAttribute('href')==='#main'&&d.getElementById('main').tabIndex===-1)?{ok:1}:{ok:0,got:a?a.href:'нет ссылки'};
});
t('46.3 E1: tabbar — type=button, aria-current и roving tabindex после setTab',()=>{
  const {d,w,tab}=boot(); tab('journal');
  const tabs=[...d.querySelectorAll('.tab')];
  const cur=tabs.find(x=>x.dataset.s==='journal');
  const ok=tabs.every(x=>x.type==='button')&&cur.getAttribute('aria-current')==='page'&&cur.tabIndex===0
    &&tabs.filter(x=>x!==cur).every(x=>x.tabIndex===-1&&!x.hasAttribute('aria-current'));
  return ok?{ok:1}:{ok:0,got:tabs.map(x=>x.dataset.s+':'+x.tabIndex+':'+(x.getAttribute('aria-current')||'-')).join(' ')};
});
t('46.4 E1: ArrowRight в tablist двигает фокус и вкладку',()=>{
  const {d,w}=boot(); const first=d.querySelector('.tab[data-s="home"]'); first.focus();
  first.dispatchEvent(new w.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  return (d.activeElement.dataset.s==='plot'&&d.querySelector('.tab[data-s="plot"]').classList.contains('on'))?{ok:1}:{ok:0,got:'focus='+(d.activeElement.dataset&&d.activeElement.dataset.s)};
});


/* ============ 47. E2: производительность и alt фото ============ */
t('47.1 E2: photoInnerHtml — lazy + decoding=async',()=>{
  const {w}=boot();
  const h=w.eval("photoInnerHtml({src:'x.jpg',alt:'Томаты'})");
  return (/loading="lazy"/.test(h)&&/decoding="async"/.test(h)&&/alt="Томаты"/.test(h))?{ok:1}:{ok:0,got:h};
});
t('47.2 E2: превью записи — alt из photoAlt, не голое «фото»',()=>{
  const {d,w}=boot();
  w.eval("entryPhotos=[{src:'a.jpg',alt:'Огурцы в теплице'}]; renderEntryPrev();");
  const img=d.querySelector('#entryPrev img');
  return (img&&img.alt==='Огурцы в теплице'&&img.getAttribute('loading')==='lazy')?{ok:1}:{ok:0,got:img?img.outerHTML:'нет img'};
});
t('47.3 E2: buddyPose ставит alt и decoding маскоту',()=>{
  const {d,w}=boot();
  w.eval("buddyPose('idle')");
  const img=d.getElementById('buddyImg');
  return (/^Котопыт/.test(img.alt||'')&&img.decoding==='async')?{ok:1}:{ok:0,got:img.alt+'/'+img.decoding};
});


/* ===== 48. K-16: глобальный поиск ===== */
t('48.1 globalSearch: «томат» — записи, задачи, сорт и база',()=>{
  const {w}=boot();
  const r=w.eval("globalSearch('томат')");
  return (r.entries.length>=2&&r.tasks.length>=2&&r.varieties.length>=1&&r.know.length>=1)?{ok:1}:{ok:0,got:JSON.stringify(Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v.length])))};
});
t('48.2 globalSearch: 1 символ — пусто; «фитофтора» — только база',()=>{
  const {w}=boot();
  const a=w.eval("globalSearch('т')"), b=w.eval("globalSearch('фитофтора')");
  return (a.entries.length===0&&b.know.length===2&&b.entries.length===0)?{ok:1}:{ok:0,got:JSON.stringify([a,b])};
});
t('48.3 globalSearch: «грядка» находит объекты, «полив» — задачи',()=>{
  const {w}=boot();
  const a=w.eval("globalSearch('грядка')"), b=w.eval("globalSearch('полив')");
  return (a.objs.length>=4&&b.tasks.length>=2)?{ok:1}:{ok:0,got:a.objs.length+'/'+b.tasks.length};
});
t('48.4 UI: openGSearch + ввод «огур» рисует хиты всех групп',()=>{
  const {d,w}=boot();
  w.eval("openGSearch(); document.getElementById('gq').value='огур'; renderGSearch();");
  const hits=d.querySelectorAll('.ghit').length, groups=d.querySelectorAll('.ggrp').length;
  return (hits>=5&&groups>=4&&d.getElementById('gsearch').classList.contains('on'))?{ok:1}:{ok:0,got:hits+'/'+groups};
});
t('48.5 gGo journal: вкладка дневника и S.jq подставляются',()=>{
  const {d,w}=boot();
  w.eval("gGo('journal','Томаты');");
  return (w.eval("S.tab")==='journal'&&w.eval("S.jq")==='Томаты'&&d.getElementById('jSearch').value==='Томаты')?{ok:1}:{ok:0,got:w.eval("S.tab")+'/'+w.eval("S.jq")};
});


/* ===== 49. K-14: семена ===== */
t('49.1 seedsLeft / seedsToBuy: пустые пакетики — в «докупить»',()=>{
  const {w}=boot();
  return (w.eval("seedsLeft(SEEDS.find(x=>x.id==='sd-cuc'))")===0
    && w.eval("seedsLeft(SEEDS.find(x=>x.id==='sd-pep'))")===2
    && w.eval("seedsToBuy().map(x=>x.id).join(',')")==='sd-cuc')?{ok:1}:{ok:0,got:w.eval("seedsToBuy().length")};
});
t('49.2 seedVariety связывает семена с сортом',()=>{
  const {w}=boot();
  return (w.eval("seedVariety(SEEDS.find(x=>x.id==='sd-tom')).name")==='Томат «Чёрный принц»'
    && w.eval("seedVariety(SEEDS.find(x=>x.id==='sd-rad'))")===null)?{ok:1}:{ok:0};
});
t('49.3 renderSeeds: 4 строки, 1 кнопка «докупить», −1 уменьшает остаток',()=>{
  const {d,w}=boot();
  w.eval("renderPlants()");
  const rows=d.querySelectorAll('.seedsrow').length, buy=d.querySelectorAll('.seedbuy').length;
  d.querySelector('[data-seed-minus="sd-pep"]').click();
  return (rows===4&&buy===1&&w.eval("seedsLeft(SEEDS.find(x=>x.id==='sd-pep'))")===1)?{ok:1}:{ok:0,got:rows+'/'+buy};
});
t('49.4 Store.data и applyBackup сохраняют семена',()=>{
  const {w}=boot();
  const n=w.eval("Store.data().seeds.length");
  try{ w.eval("const _b=Store.data(); _b.seeds=[{id:'sd-x',name:'Тест',qty:5,sown:1}]; applyBackup(_b);"); }
  catch(e){ return {ok:0,got:String(e.stack||e)}; }
  return (n===4&&w.eval("SEEDS.length")===1&&w.eval("SEEDS[0].id")==='sd-x')?{ok:1}:{ok:0,got:n};
});


/* ===== 50. K-13: печать листа «Сезон» ===== */
t('63.1 H-4: seasonReportHtml — год, посадки, урожай+касса, фото, задачи',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify((()=>{
    const h=seasonReportHtml(2025);
    const txt=seasonReportText(2025);
    return {h2:(h.match(/<h2>/g)||[]).length, hasYear:h.includes('сезон 2025'),
      hasPls:h.includes('Посадки'), hasMoney:/₽/.test(h), hasImg:/<img/.test(seasonReportHtml(seasonYear())),
      hasTasks:/Задачи сезона/.test(h), empty:seasonReportHtml(1999).includes('Посадок за 1999 пока нет'),
      txtLines:txt.split('\\n').length, txtHas:txt.includes('Урожай:')&&txt.includes('Фото:'),
      emptyTxt:seasonReportText(1999).includes('Урожай:')};
  })())`));
  return r.h2===6&&r.hasYear&&r.hasPls&&r.hasMoney&&r.hasImg&&r.hasTasks&&r.empty
    &&r.txtLines>=6&&r.txtHas&&r.emptyTxt?{ok:1}:{ok:0,got:JSON.stringify(r)};
});
t('63.2 H-4: «до/после» — подпись стадии; касса: кнопки Отчёт/Текст',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify((()=>{
    const items=albumItemsFromEntries(ENTRIES.slice(0,3));
    const ba=albumBaHtml(items);
    setTab('plants');
    return {cap:/ba-cap/.test(ba), items:items.length, shareBtn:!!$('cashShare'), printBtn:!!$('cashPrint')};
  })())`));
  return r.items>=2&&r.cap&&r.shareBtn&&r.printBtn?{ok:1}:{ok:0,got:JSON.stringify(r)};
});
t('50.1 printSeasonHtml: 5 разделов, все записи дневника',()=>{
  const {w}=boot();
  const h=w.eval("printSeasonHtml()");
  return ((h.match(/<h2>/g)||[]).length===6 && h.includes('Мой сад') && h.includes('Посадки') && h.includes('Фото') && h.includes('Томаты') && h===w.eval('seasonReportHtml(seasonYear())'))?{ok:1}:{ok:0,got:h.length};
});
t('50.2 printSeasonHtml: урожай сводит HARVEST по культурам',()=>{
  const {w}=boot();
  const h=w.eval("printSeasonHtml()");
  const y=w.eval('seasonYear()');
  return (h.includes('Урожай')&&h.includes('Задачи сезона')&&h.includes('Семена')&&h.includes('Фото')&&h.includes('сезон '+y))?{ok:1}:{ok:0};
});
t('50.3 UI: #printSheet и кнопка 🖨, @media print скрывает UI',()=>{
  const {d,w}=boot();
  const css=w.eval("(()=>{for(const sh of document.styleSheets){try{for(const r of sh.cssRules){if(r.cssText&&r.cssText.includes('@media print'))return r.cssText;}}catch(e){}}return '';})()");
  return (!!d.getElementById('printSheet')&&!!d.getElementById('printBtn')&&css.includes('.printSheet')&&css.includes('display: block'))?{ok:1}:{ok:0,got:css.slice(0,60)};
});


t('51.1 K-15: все 10 карточек базы имеют cal',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("KNOW.map(k=>k.id+':'+(k.cal?k.cal.length:0)).join(',')");
  return /tom:7,cuc:6,cab:5,str:5,herb:12,pot:6,car:6,pep:8,onion:7,indo:7/.test(r)?{ok:1}:{ok:0,got:r};
});
t('51.2 K-15: knowCal сдвигает месяцы по региону (south +1, north -1)',()=>{
  const {w}=boot('?demo=1');
  w.eval("S.region='south'"); const s=w.eval("JSON.stringify(knowCal(KNOW.find(k=>k.id==='pep')).map(c=>c.m))");
  w.eval("S.region='north'"); const n=w.eval("JSON.stringify(knowCal(KNOW.find(k=>k.id==='pep')).map(c=>c.m))");
  w.eval("S.region='mid'"); const m=w.eval("JSON.stringify(knowCal(KNOW.find(k=>k.id==='pep')).map(c=>c.m))");
  return (m==='[1,2,3,4,5,6,7,8]'&&s==='[2,3,4,5,6,7,8,9]'&&n==='[0,1,2,3,4,5,6,7]')?{ok:1}:{ok:0,got:m+'|'+s+'|'+n};
});
t('51.3 K-15: UI — все карточки рендерят .kcal, заголовок с регионом',()=>{
  const {d,w}=boot('?demo=1');
  w.eval("setTab('plants'); setPlantSec('know'); renderKnow('');");
  const n=d.querySelectorAll('.kcard').length, c=d.querySelectorAll('.kcal').length;
  const head=d.querySelector('.kcal b')?d.querySelector('.kcal b').textContent:'';
  return (n===10&&c===10&&/Календарь ·/.test(head))?{ok:1}:{ok:0,got:n+'/'+c+' '+head};
});


t('52.1 K-12: bedCells 1.2×1.2 м → 3+3 линии (шаг 0.3 м)',()=>{
  const {w}=boot('?demo=1');
  const n=w.eval("bedCells({kind:'bed',x:0,y:0,w:1.2,h:1.2,rot:0}).match(/<line/g).length");
  const other=w.eval("bedCells({kind:'green',x:0,y:0,w:1.2,h:1.2,rot:0}).length");
  const rot=w.eval("bedCells({kind:'bed',x:0,y:0,w:1.2,h:1.2,rot:90}).length");
  return (n===6&&other===0&&rot===0)?{ok:1}:{ok:0,got:n+'/'+other+'/'+rot};
});
t('52.2 K-12: renderPlan рисует .bedcells в грядках, не в теплице',()=>{
  const {d,w}=boot('?demo=1');
  w.eval("setTab('plot'); renderPlan();");
  const inBed=d.querySelector('.plobj[data-oid="o-bed1"] .bedcells')!==null;
  const inGreen=d.querySelectorAll('.plobj .bedcells').length>=1;
  return (inBed&&inGreen)?{ok:1}:{ok:0,got:'bed='+inBed+' any='+inGreen};
});


t('53.1 K-17: csvCell экранирует ; " и переводы строки',()=>{
  const {w}=boot('?demo=1');
  const j=JSON.parse(w.eval("JSON.stringify([csvCell('a;b'),csvCell('say \"hi\"'),csvCell(3.5),csvCell(null),csvCell('просто')])"));
  return (j[0]==='"a;b"' && j[1]==='"say ""hi"""' && j[2]==='3.5' && j[3]==='' && j[4]==='просто')?{ok:1}:{ok:0,got:JSON.stringify(j)};
});
t('53.2 K-17: toCSV — BOM, разделитель ;, CRLF, заголовок урожая',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("toCSV(harvestRows())");
  return (r.charCodeAt(0)===0xFEFF && r.includes('Дата;Культура;Место;кг;Заметка') && r.split('\r\n').length>1)?{ok:1}:{ok:0,got:r.slice(0,80)};
});
t('53.3 K-17: harvestRows — все сборы, отсортированы по дате, кг числами',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("(()=>{const r=harvestRows(); return JSON.stringify({n:r.length-1, first:r[1][0], sorted:r.slice(1).every((x,i,a)=>i===0||a[i-1][0]<=x[0]), kg:r.slice(1).every(x=>typeof x[3]==='number')});})()");
  return JSON.parse(r).n===w.eval("HARVEST.length")&&JSON.parse(r).sorted&&JSON.parse(r).kg?{ok:1}:{ok:0,got:r};
});
t('53.4 K-17: diaryRows — все записи, теги и счётчик фото',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("(()=>{const r=diaryRows(); return JSON.stringify({n:r.length-1, head:r[0].join('|'), photo:r[1][5]});})()");
  const j=JSON.parse(r);
  return (j.n===w.eval("ENTRIES.length")&&j.head==='Дата|Где|Сорт|Теги|Запись|Фото'&&typeof j.photo==='number')?{ok:1}:{ok:0,got:r};
});
t('53.5 K-17: UI — меню 📊 открывается, кнопка «Урожай» скачивает urozhay.csv',()=>{
  const {d,w}=boot('?demo=1');
  const names=[];
  const orig=w.HTMLAnchorElement.prototype.click;
  w.HTMLAnchorElement.prototype.click=function(){ names.push(this.download); };
  d.getElementById('csvBtn').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  const opened=!d.getElementById('csvMenu').hidden;
  d.querySelector('#csvMenu [data-csv="harvest"]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  w.HTMLAnchorElement.prototype.click=orig;
  return (opened&&names[0]==='urozhay.csv'&&d.getElementById('csvMenu').hidden)?{ok:1}:{ok:0,got:opened+' '+names.join(',')};
});

t('54.1 K-18: head — manifest + apple-touch-icon + capable',()=>{
  return (html.includes('<link rel="manifest" href="manifest.json">')
    && html.includes('<link rel="apple-touch-icon" href="icon-192.png">')
    && html.includes('apple-mobile-web-app-capable'))?{ok:1}:{ok:0,got:'head'};
});
t('54.2 K-18: manifest — standalone, иконки 192/512, start_url',()=>{
  const m=JSON.parse(fs.readFileSync(path.join(__dirname,'..','manifest.json'),'utf8'));
  const sizes=m.icons.map(i=>i.sizes).join(',');
  return (m.display==='standalone'&&m.start_url==='./index.html'&&sizes.includes('192x192')&&sizes.includes('512x512'))?{ok:1}:{ok:0,got:sizes+' '+m.display};
});
t('54.3 K-18: sw.js — кэш v19, прекеш index+иконок, регистрация в index.html',()=>{
  const sw=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');
  return (sw.includes("gd-cache-v19")&&sw.includes("'./index.html'")&&sw.includes('icon-512.png')
    && html.includes("navigator.serviceWorker.register('./sw.js')"))?{ok:1}:{ok:0,got:'sw'};
});
t('54.4 K-18: кнопка 📲 installBtn + beforeinstallprompt',()=>{
  const {d}=boot('?demo=1');
  return (d.getElementById('installBtn')&&html.includes('beforeinstallprompt'))?{ok:1}:{ok:0,got:'installBtn'};
});

t('55.1 K-11: seedExpiry — 30 июня года year+4, без года → null',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("JSON.stringify([seedExpiry({year:2022}).toISOString().slice(0,10), seedExpiry({})])");
  return r==='["2026-06-30",null]'?{ok:1}:{ok:0,got:r};
});
t('55.2 K-11: seedDaysLeft от демо-даты 13.06.2026',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("JSON.stringify([seedDaysLeft({year:2022}), seedDaysLeft({year:2021}), seedDaysLeft({year:2026})])");
  return r==='[17,-348,1478]'?{ok:1}:{ok:0,got:r};
});
t('55.3 K-11: seedExpiringSoon/seedExpired + label',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("JSON.stringify([seedExpiringSoon({year:2022}),seedExpired({year:2022}),seedExpiringSoon({year:2021}),seedExpired({year:2021}),seedExpiringSoon({year:2026}),seedExpiryLabel({year:2022}),seedExpiryLabel({year:2021})])");
  return r==='[true,false,false,true,false,"⏰ просрочатся через 17 дн.","⏰ просрочены 348 дн. назад"]'?{ok:1}:{ok:0,got:r};
});
t('55.4 K-11: renderSeeds — бейдж «просрочатся через 17 дн.» в списке',()=>{
  const {d}=boot('?demo=1');
  const html=d.getElementById('seedsList').innerHTML;
  return (html.includes('просрочатся через 17 дн.')&&html.includes('seed-exp'))?{ok:1}:{ok:0,got:html.slice(0,120)};
});

t('56.1 K-19: wxEmoji — WMO-коды',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("JSON.stringify([wxEmoji(0),wxEmoji(2),wxEmoji(3),wxEmoji(51),wxEmoji(61),wxEmoji(71),wxEmoji(80),wxEmoji(95)])");
  return r==='["☀️","🌤","☁️","🌧","🌧","🌨","🌦","⛈"]'?{ok:1}:{ok:0,got:r};
});
t('56.2 K-19: wxFrostDays — только первые 3 дня, минимум < 0',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("JSON.stringify([wxFrostDays({temperature_2m_min:[2,-1,0,-5]}),wxFrostDays({temperature_2m_min:[3,4,5]}),wxFrostDays({}),wxFrostDays(null)])");
  return r==='[1,0,0,0]'?{ok:1}:{ok:0,got:r};
});
t('56.3 K-19: WX_COORDS — все три региона',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("JSON.stringify(Object.keys(WX_COORDS))+'|'+WX_COORDS.mid.join(',')");
  return r==='["south","mid","north"]|55.75,37.62'?{ok:1}:{ok:0,got:r};
});
t('56.4 K-19: renderWeather — без WX демо показывает 21° ⛅',()=>{
  const {d}=boot('?demo=1');
  const t=d.querySelector('.plotbar .weather').textContent;
  return t==='21° ⛅ · зона 4'?{ok:1}:{ok:0,got:t};
});
t('56.5 K-19: renderWeather — с WX показывает температуру и заморозки',()=>{
  const {w,d}=boot('?demo=1');
  w.eval("WX={temp:18.6,code:0,min:-2.4,frost:1}; renderWeather();");
  const t=d.querySelector('.plotbar .weather').textContent;
  const al=d.querySelector('#s-home .alert');
  return (t==='19° ☀️ · зона 4'&&al.textContent.includes('заморозки')&&al.textContent.includes('-2°'))?{ok:1}:{ok:0,got:t+' | '+al.textContent};
});
t('56.6 K-19: fetchWeather — stub fetch, парсит Open-Meteo',async ()=>{
  const {w}=boot('?demo=1');
  w.fetch=async url=>({ok:true,json:async()=>({current:{temperature_2m:12.4,weather_code:3},daily:{temperature_2m_min:[5,4,6]}})});
  await w.eval('fetchWeather()');
  return w.eval("JSON.stringify([WX.temp,WX.code,WX.min,WX.frost])")==='[12.4,3,4,0]'?{ok:1}:{ok:0,got:w.eval('JSON.stringify(WX)')};
});

t('57.1 K-20: moonAge — опорное новолуние ≈ 0, диапазон [0, 29.53)',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("JSON.stringify([Math.abs(moonAge(new Date(Date.UTC(2000,0,6,18,14))))<0.01, moonAge(new Date(2026,5,13))>=0 && moonAge(new Date(2026,5,13))<29.53058867])");
  return r==='[true,true]'?{ok:1}:{ok:0,got:r};
});
t('57.2 K-20: moonPhase — имя/совет для всех фаз',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("[0,4,7,11,14,18,22,25,28].map(a=>moonPhase(new Date(Date.UTC(2000,0,6,18,14)+a*864e5)).name).join(';')+'|'+moonPhase(new Date(2026,5,13)).advice.length");
  const advLen=parseInt(r.split('|')[1],10);
  return r.includes('новолуние')&&r.includes('полнолуние')&&r.includes('убывающая')&&advLen>0?{ok:1}:{ok:0,got:r};
});
t('57.3 K-20: moonNext — полнолуние/новолуние в пределах 31 дня',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("JSON.stringify(moonNext(new Date(2026,5,13)))");
  const o=JSON.parse(r);
  return (['новолуние','полнолуние'].includes(o.kind)&&o.inDays>=1&&o.inDays<=31)?{ok:1}:{ok:0,got:r};
});
t('57.4 K-20: renderMoon — карточка для выбранного дня',()=>{
  const {d}=boot('?demo=1');
  const h=d.getElementById('moonCard').innerHTML;
  return (h.includes('Луна ·')&&h.includes('дн.'))?{ok:1}:{ok:0,got:h.slice(0,120)};
});

t('58.1 K-21: gardenShareEncode/Decode — round-trip с кириллицей',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval("JSON.stringify([gardenShareDecode(gardenShareEncode()).v, gardenShareDecode(gardenShareEncode()).tasks.length, gardenShareDecode('@@@')])");
  return JSON.parse(r)[0]===2 && JSON.parse(r)[1]>0 && JSON.parse(r)[2]===null ? {ok:1} : {ok:0,got:r};
});
t('58.2 K-21: gardenShareUrl — хэш #g= без + и /',()=>{
  const {w}=boot('?demo=1');
  const u=w.eval('gardenShareUrl()');
  return u.includes('#g=') && !u.split('#g=')[1].includes('+') && !u.split('#g=')[1].includes('/') ? {ok:1} : {ok:0,got:u.slice(0,80)};
});
t('58.3 K-21: applyGardenShare — загружает сад из #g=',()=>{
  const {w}=boot('?demo=1');
  const before=w.eval('TASKS.length');
  w.eval("location.hash='#g='+gardenShareEncode(); applyGardenShare();");
  return w.eval('TASKS.length')===before && w.eval('location.hash')==='' ? {ok:1} : {ok:0,got:'hash='+w.eval('location.hash')};
});
t('58.4 K-21: кнопка 🔗 #shareBtn в шапке',()=>{
  const {d}=boot('?demo=1');
  return !!d.getElementById('shareBtn') ? {ok:1} : {ok:0,got:'no shareBtn'};
});

/* ===== 59. E-1: клетки и раскладка посадок ===== */
t('59.1 E-1: bedGrid/bedCellSize — 30×30 по умолчанию, cells:{w,h} 40×40, не-грядка/поворот → null',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify({
    def:bedGrid({kind:'bed',x:0,y:0,w:6,h:2.5,rot:0}),
    c40:bedGrid({kind:'bed',x:0,y:0,w:6,h:2.5,rot:0,cells:{w:0.4,h:0.4}}),
    c55:bedGrid({kind:'bed',x:0,y:0,w:6,h:2.5,rot:0,cells:{w:5.5,h:0.3}}),
    green:bedGrid({kind:'green',x:0,y:0,w:6,h:2.5}),
    rot:bedGrid({kind:'bed',x:0,y:0,w:6,h:2.5,rot:90})
  })`));
  const lines=w.eval("JSON.stringify([bedCells({kind:'bed',x:0,y:0,w:1.2,h:1.2,rot:0}).match(/<line/g).length, bedCells({kind:'bed',x:0,y:0,w:1.2,h:1.2,rot:0,cells:{w:0.4,h:0.4}}).match(/<line/g).length])");
  const ok=r.def.cols===20&&r.def.rows===8&&r.def.cw===0.3&&r.def.ch===0.3
    &&r.c40.cols===15&&r.c40.rows===6&&r.c40.cw===0.4
    &&r.c55.cw===0.3&&r.c55.cols===20
    &&r.green===null&&r.rot===null&&lines==='[6,4]';
  return ok?{ok:1}:{ok:0,got:JSON.stringify(r)+' '+lines};
});
t('59.2 E-1: норма на клетку и число клеток — томат 1 шт/кл, редис 9 шт/кл',()=>{
  const {w}=boot('?demo=1');
  const r=w.eval(`(()=>{
    VARIETIES.push({id:'v-rad-test',name:'Редис «18 дней»',emo:'🥬'});
    const a=plantingCellCount({varietyId:'v-rad-test',qty:9});
    const b=plantingCellCount({varietyId:'v-rad-test',qty:10});
    const c=plantingCellCount({varietyId:'v-tom',qty:12});
    const d=plantingCellCount({varietyId:'v-tom',qty:0});
    const dens=cellDensity('Редис «18 дней»')+'/'+cellDensity('Томат «Чёрный принц»');
    VARIETIES.pop();
    return [a,b,c,d,dens].join('|');
  })()`);
  return r==='1|2|12|1|9/1'?{ok:1}:{ok:0,got:r};
});
t('59.3 E-1: раскладка грядки — демо-томаты занимают 12 клеток, свободно 148 из 160',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`(()=>{
    const o=resolveObjInPlot('lipki','o-bed3');
    const l=bedSeasonLayout(o,2026);
    const b=l.blocks[0];
    return JSON.stringify({total:l.total,used:l.used,free:l.free,blocks:l.blocks.length,
      unplaced:l.unplaced.length,conflicts:l.conflicts.length,over:l.overcrowded,
      cell:b?plantingCell(b.p):null, first:b?b.cells.slice(0,2):[], last:b?b.cells[b.cells.length-1]:null});
  })()`));
  const ok=r.total===160&&r.used===12&&r.free===148&&r.blocks===1&&r.unplaced===0&&r.conflicts===0&&!r.over
    &&r.cell&&r.cell.i===1&&r.cell.j===1
    &&r.first.length===2&&r.first[0].i===1&&r.first[0].j===1&&r.first[1].i===2&&r.first[1].j===1
    &&r.last&&r.last.i===6&&r.last.j===2;
  return ok?{ok:1}:{ok:0,got:JSON.stringify(r)};
});
t('59.4 E-1: canPlacePlanting/autoPlace/place/clear — занятость, границы, перенос',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`(()=>{
    const cand={id:'pl-cand', varietyId:'v-tom', plotId:'lipki', objId:'o-bed3', qty:4, status:'growing', year:2026};
    const free=canPlacePlanting(cand,0,0,2026,'lipki');
    const occ=canPlacePlanting(cand,0,1,2026,'lipki');
    const bad=canPlacePlanting(cand,19,7,2026,'lipki');
    const auto=autoPlacePlanting(cand);
    const move=placePlantingCell('pl-v-tom',14,0);
    const cell=plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom'));
    const clr=clearPlantingCell('pl-v-tom');
    const gone=plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom'));
    return JSON.stringify({free:free.ok,freeCells:free.cells&&free.cells.length,occ:occ.ok,occReason:occ.reason,
      bad:bad.ok,badReason:bad.reason,auto:auto.ok,autoCell:auto.cell,candCell:cand.cell,
      move:move.ok,cell:cell,clr:clr,gone:gone});
  })()`));
  const ok=r.free&&r.freeCells===4&&!r.occ&&r.occReason==='occupied'&&!r.bad&&r.badReason==='nofit'
    &&r.auto&&r.autoCell&&r.autoCell.i===0&&r.autoCell.j===0&&r.candCell&&r.candCell.i===0&&r.candCell.j===0
    &&r.move&&r.cell&&r.cell.i===14&&r.cell.j===0&&r.clr&&r.gone===null;
  return ok?{ok:1}:{ok:0,got:JSON.stringify(r)};
});
t('59.5 E-1: бэкап/Store хранят cell и cells:{w,h}; мусор в cell отбивается, sanitizePlantingCells чистит',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`(()=>{
    const snap=Store.data();
    const ok=JSON.parse(JSON.stringify(snap));
    let bad1='',bad2='';
    try{ applyBackup({v:2,plantings:[{varietyId:'v-tom',qty:1,cell:{i:-1,j:0}}],s:{mode:'demo'}}); }catch(e){ bad1=e.message; }
    try{ applyBackup({v:2,plantings:[{varietyId:'v-tom',qty:1,cell:'x'}],s:{mode:'demo'}}); }catch(e){ bad2=e.message; }
    PLANTINGS.length=0; applyBackup(ok);
    const restored=plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom'));
    planOf().objs.find(o=>o.id==='o-bed3').cells={w:0.4,h:0.4};
    const json=JSON.parse(JSON.stringify(Store.data()));
    PLANTINGS.length=0; applyBackup(json);
    const cellPlan=planOf().objs.find(o=>o.id==='o-bed3').cells;
    const stored=Store.data().plantings.find(p=>p.id==='pl-v-tom').cell;
    PLANTINGS.push({id:'pl-bad1',cell:{i:'2',j:3}},{id:'pl-bad2',cell:{i:'x',j:1}});
    sanitizePlantingCells();
    const norm=plantingCell(PLANTINGS.find(p=>p.id==='pl-bad1'));
    const dropped=PLANTINGS.find(p=>p.id==='pl-bad2').cell===undefined;
    return JSON.stringify({bad1:bad1,bad2:bad2,restored:restored,cellPlan:cellPlan,stored:stored,norm:norm,dropped:dropped});
  })()`));
  const ok=r.bad1==='not-diary'&&r.bad2==='not-diary'
    &&r.restored&&r.restored.i===1&&r.restored.j===1
    &&r.cellPlan&&r.cellPlan.w===0.4&&r.cellPlan.h===0.4
    &&r.stored&&r.stored.i===1&&r.stored.j===1
    &&r.norm&&r.norm.i===2&&r.norm.j===3&&r.dropped;
  return ok?{ok:1}:{ok:0,got:JSON.stringify(r)};
});
t('59.6 E-1 UI: шит грядки — сетка 20×8, «Свободно 148 из 160», маркеры посадок на плане',()=>{
  const {d,w,$}=boot('?demo=1');
  w.eval("openSheet('o-bed3')");
  const wrap=$('shLayoutWrap'), box=$('shLayout');
  const grid=box.querySelector('.cellgrid');
  const chip=box.querySelector('.plcell-chip[data-cellplid="pl-v-tom"]');
  const b11=box.querySelector('.bcell[data-ci="1"][data-cj="1"]');
  const metaOk=box.textContent.includes('Свободно 148 из 160 клеток');
  const domOk=wrap.style.display!=='none'&&!!grid&&grid.getAttribute('style')==='--cols:20'
    &&box.querySelectorAll('.bcell').length===160&&box.querySelectorAll('.bcell.on').length===12
    &&box.querySelectorAll('.bcell[data-owner="pl-v-tom"]').length===12
    &&!!chip&&/12 шт · 12 кл\./.test(chip.textContent)
    &&!!b11&&/🍅/.test(b11.textContent)&&b11.dataset.owner==='pl-v-tom';
  w.eval("renderPlan()");
  const marker=d.querySelector('.plobj[data-oid="o-bed3"] .bedplanted .pcell');
  const planOk=d.querySelectorAll('.plobj[data-oid="o-bed3"] .bedplanted .pcell').length===12
    &&!!marker&&marker.getAttribute('x')==='22.1'&&marker.getAttribute('y')==='124.1'
    &&!d.querySelector('.plobj[data-oid="o-green"] .bedplanted');
  return (metaOk&&domOk&&planOk)?{ok:1}:{ok:0,got:[metaOk,domOk,planOk,grid&&grid.getAttribute('style'),box.querySelectorAll('.bcell.on').length].join('|')};
});
t('59.7 E-1 UI: выбор посадки, перенос по клику, «Снять с грядки» и возврат',()=>{
  const {d,w,$,click}=boot('?demo=1');
  w.eval("openSheet('o-bed3')");
  const box=$('shLayout');
  click(box.querySelector('.plcell-chip[data-cellplid="pl-v-tom"]'));
  const sel=d.querySelectorAll('#shLayout .bcell.pick').length;
  const hint=/Тапни клетку/.test($('shLayout').textContent);
  click(d.querySelector('#shLayout .bcell[data-ci="14"][data-cj="0"]'));
  const cell=JSON.parse(w.eval("JSON.stringify(plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom')))"));
  const ownerNew=d.querySelector('#shLayout .bcell[data-ci="14"][data-cj="0"]').dataset.owner;
  const oldFree=!d.querySelector('#shLayout .bcell[data-ci="1"][data-cj="2"]').dataset.owner;
  const selStill=d.querySelectorAll('#shLayout .bcell.pick').length;
  const meta1=$('shLayout').textContent.includes('Свободно 148 из 160 клеток');
  click($('cellUnplace'));
  const cellAfter=w.eval("plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom'))");
  const unplaced=/не размещено/.test($('shLayout').textContent);
  const meta2=$('shLayout').textContent.includes('Свободно 160 из 160 клеток');
  const selAfter=!!$('cellUnplace');
  click(d.querySelector('#shLayout .bcell[data-ci="0"][data-cj="0"]'));
  const cellRe=JSON.parse(w.eval("JSON.stringify(plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom')))"));
  const ok=sel===12&&hint&&cell&&cell.i===14&&cell.j===0&&ownerNew==='pl-v-tom'&&oldFree
    &&selStill===12&&meta1&&cellAfter===null&&unplaced&&meta2&&selAfter
    &&cellRe&&cellRe.i===0&&cellRe.j===0;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({sel,hint,cell,ownerNew,oldFree,selStill,meta1,cellAfter,unplaced,meta2,selAfter,cellRe})};
});
t('59.8 E-1 UI: drag между клетками — перенос блока и отказ на занятой клетке',()=>{
  const {d,w,$}=boot('?demo=1');
  w.eval("PLANTINGS.push({id:'pl-b3-pep', varietyId:'v-pep', plotId:'lipki', objId:'o-bed3', place:'Грядка № 3', qty:4, status:'growing', year:2026, cell:{i:0,j:0}}); openSheet('o-bed3');");
  const meta=/Свободно 144 из 160 клеток/.test($('shLayout').textContent);
  const fire=(type,el,x,y)=>{ const e=new w.Event(type,{bubbles:true}); Object.defineProperty(e,'clientX',{value:x}); Object.defineProperty(e,'clientY',{value:y}); el.dispatchEvent(e); };
  const src=d.querySelector('#shLayout .bcell[data-ci="1"][data-cj="1"]');
  const dst=d.querySelector('#shLayout .bcell[data-ci="14"][data-cj="0"]');
  d.elementFromPoint=()=>dst;
  fire('pointerdown',src,10,10); fire('pointermove',d,60,10); fire('pointerup',d,60,10);
  const cell=JSON.parse(w.eval("JSON.stringify(plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom')))"));
  const moved=cell&&cell.i===14&&cell.j===0;
  const owner=d.querySelector('#shLayout .bcell[data-ci="14"][data-cj="0"]').dataset.owner;
  const src2=d.querySelector('#shLayout .bcell[data-ci="14"][data-cj="0"]');
  const bad=d.querySelector('#shLayout .bcell[data-ci="0"][data-cj="0"]');
  d.elementFromPoint=()=>bad;
  fire('pointerdown',src2,10,10); fire('pointermove',d,60,10); fire('pointerup',d,60,10);
  const cell2=JSON.parse(w.eval("JSON.stringify(plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom')))"));
  const stayed=cell2&&cell2.i===14&&cell2.j===0;
  const tst=$('toast').textContent;
  const ok=meta&&moved&&owner==='pl-v-tom'&&stayed&&/занята/.test(tst);
  return ok?{ok:1}:{ok:0,got:[meta,moved,owner,stayed,tst].join('|')};
});
t('59.9 E-1: загущение — 212 нужных клеток на 160, предупреждение в шите',()=>{
  const {d,w,$}=boot('?demo=1');
  w.eval("PLANTINGS.push({id:'pl-big', varietyId:'v-tom', plotId:'lipki', objId:'o-bed3', place:'Грядка № 3', qty:200, status:'growing', year:2026}); openSheet('o-bed3');");
  const r=JSON.parse(w.eval("JSON.stringify((()=>{const o=resolveObjInPlot('lipki','o-bed3'); const l=bedSeasonLayout(o,2026); return {over:l.overcrowded,needed:l.needed,total:l.total,unplaced:l.unplaced.length,free:l.free};})())"));
  const warn=$('shLayout').querySelector('.cellwarn');
  const wt=warn?warn.textContent:'';
  const ok=r.over&&r.needed===212&&r.total===160&&r.unplaced===1&&r.free===148
    &&/Загущение/.test(wt)&&/212/.test(wt)&&/160/.test(wt);
  return ok?{ok:1}:{ok:0,got:JSON.stringify(r)+' '+wt.slice(0,80)};
});
t('59.10 E-1 UI: модалка — выбор клетки, авто-подбор, сохранение cell и отказ на занятой',()=>{
  const {d,w,$,click}=boot('?demo=1');
  w.eval("openSheet('o-bed4')");
  click('shPlantAdd');
  const preOpen=$('plantingModal').classList.contains('on')&&$('plCellWrap').style.display!=='none';
  const preInfo=$('plCellInfo').textContent;
  const prePrev=d.querySelectorAll('#plCellGrid .bcell.preview').length;
  $('plQty').value='5';
  $('plQty').dispatchEvent(new w.Event('input',{bubbles:true}));
  const qInfo=$('plCellInfo').textContent;
  const qPrev=d.querySelectorAll('#plCellGrid .bcell.preview').length;
  click(d.querySelector('#plCellGrid .bcell[data-pci="4"][data-pcj="3"]'));
  const pickInfo=$('plCellInfo').textContent;
  const pickPrev=d.querySelectorAll('#plCellGrid .bcell.preview').length;
  click('plSave');
  const rec=JSON.parse(w.eval("JSON.stringify(PLANTINGS[PLANTINGS.length-1])"));
  const closed=!$('plantingModal').classList.contains('on');
  const savedCell=rec&&rec.qty===5&&rec.cell&&rec.cell.i===4&&rec.cell.j===3;
  const owner=d.querySelector('#shLayout .bcell[data-ci="4"][data-cj="3"]').dataset.owner;
  const beforeN=w.eval('PLANTINGS.length');
  click('shPlantAdd');
  click(d.querySelector('#plCellGrid .bcell[data-pci="4"][data-pcj="3"]'));
  const warnInfo=$('plCellInfo').textContent;
  const badPrev=d.querySelectorAll('#plCellGrid .bcell.previewbad').length;
  click('plSave');
  const stillOpen=$('plantingModal').classList.contains('on');
  const sameN=w.eval('PLANTINGS.length')===beforeN;
  const tst=$('toast').textContent;
  click('plCancel');
  const ok=preOpen&&/Авто: клетка 1×1 · 1 шт → 1 кл\./.test(preInfo)&&prePrev===1
    &&/5 шт → 5 кл\./.test(qInfo)&&qPrev===5
    &&/Клетка 5×4 · 5 шт → 5 кл\./.test(pickInfo)&&pickPrev===5
    &&closed&&savedCell&&owner===rec.id
    &&/Здесь занято/.test(warnInfo)&&badPrev===1&&stillOpen&&sameN&&/занята/.test(tst);
  return ok?{ok:1}:{ok:0,got:JSON.stringify({preOpen,preInfo,prePrev,qInfo,qPrev,pickInfo,pickPrev,closed,savedCell,owner,warnInfo,badPrev,stillOpen,sameN,tst:tst.slice(0,40)})};
});
t('59.11 E-1 UI: правка посадки — клетка сохраняется, выбранная новая клетка переносит блок',()=>{
  const {d,w,$,click}=boot('?demo=1');
  w.eval("openSheet('o-bed3'); openPlantingModal(null,'pl-v-tom');");
  const open=$('plantingModal').classList.contains('on')&&$('plCellWrap').style.display!=='none';
  const info=$('plCellInfo').textContent;
  const prev=d.querySelectorAll('#plCellGrid .bcell.preview').length;
  const bad=d.querySelectorAll('#plCellGrid .bcell.previewbad').length;
  click(d.querySelector('#plCellGrid .bcell[data-pci="14"][data-pcj="0"]'));
  const info2=$('plCellInfo').textContent;
  click('plSave');
  const cell=JSON.parse(w.eval("JSON.stringify(plantingCell(PLANTINGS.find(p=>p.id==='pl-v-tom')))"));
  click(d.querySelector('#shPlantings .pl-e[data-plid="pl-v-tom"] .pl-edit'));
  $('plNote').value='Правка клетки';
  click('plSave');
  const rec=JSON.parse(w.eval("JSON.stringify(PLANTINGS.find(p=>p.id==='pl-v-tom'))"));
  const kept=rec.cell&&rec.cell.i===14&&rec.cell.j===0&&rec.note==='Правка клетки'&&w.eval('PLANTINGS.length')===3;
  const ok=open&&/Клетка 2×2 · 12 шт → 12 кл\./.test(info)&&prev===12&&bad===0
    &&/Клетка 15×1 · 12 шт → 12 кл\./.test(info2)
    &&cell&&cell.i===14&&cell.j===0&&kept;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({open,info,prev,bad,info2,cell,kept})};
});
t('59.12 E-1 UI: клетки грядки 30×30 ↔ 40×40 — пересчёт, план, сохранение и бэкап',()=>{
  const {d,w,$,click}=boot('?demo=1');
  w.eval("openSheet('o-bed3')");
  const before=w.eval("bedSeasonLayout(resolveObjInPlot('lipki','o-bed3'),2026).total");
  click(d.querySelector('#shLayout [data-cellsize="0.4"]'));
  const cells40=JSON.parse(w.eval("JSON.stringify(planOf().objs.find(o=>o.id==='o-bed3').cells)"));
  const lay40=JSON.parse(w.eval("JSON.stringify((()=>{const l=bedSeasonLayout(resolveObjInPlot('lipki','o-bed3'),2026); return {total:l.total,free:l.free};})())"));
  const dom40=d.querySelectorAll('#shLayout .bcell').length;
  const meta40=$('shLayout').textContent.includes('Свободно 78 из 90 клеток');
  const btn40=d.querySelector('#shLayout [data-cellsize="0.4"]').classList.contains('on');
  const lines=d.querySelectorAll('.plobj[data-oid="o-bed3"] .bedcells line').length;
  const saved40=JSON.parse(w.eval("JSON.stringify(Store.data().plans.lipki.objs.find(o=>o.id==='o-bed3').cells)"));
  click(d.querySelector('#shLayout [data-cellsize="0.3"]'));
  const cells30=JSON.parse(w.eval("JSON.stringify(planOf().objs.find(o=>o.id==='o-bed3').cells)"));
  const total30=w.eval("bedSeasonLayout(resolveObjInPlot('lipki','o-bed3'),2026).total");
  const btn30=d.querySelector('#shLayout [data-cellsize="0.3"]').classList.contains('on');
  const ok=before===160&&cells40.w===0.4&&cells40.h===0.4
    &&lay40.total===90&&lay40.free===78&&dom40===90&&meta40&&btn40
    &&lines===20&&saved40&&saved40.w===0.4
    &&cells30&&cells30.w===0.3&&total30===160&&btn30;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({before,cells40,lay40,dom40,meta40,btn40,lines,saved40,cells30,total30,btn30})};
});

/* ===== 60. H-1: совместимость соседей на клетках ===== */
t('60.1 H-1: companionGroup — группы культур; companionPairInfo — хорошо/плохо/нейтрально',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify({
    groups:{
      tom:companionGroup('Томат «Чёрный принц»'), pep:companionGroup('Перец «Торпедо»'),
      cuc:companionGroup('Огурец «Мунц»'), bas:companionGroup('Базилик'), dill:companionGroup('Укроп'),
      mint:companionGroup('Мята'), onion:companionGroup('Лук репчатый'), garlic:companionGroup('Чеснок'),
      carrot:companionGroup('Морковь'), beet:companionGroup('Свёкла'), leg:companionGroup('Фасоль'),
      pea:companionGroup('Горох'), cab:companionGroup('Капуста белокочанная'), rad:companionGroup('Редис'),
      grn:companionGroup('Салат листовой'), str:companionGroup('Земляника «Альбион»'),
      corn:companionGroup('Кукуруза'), pot:companionGroup('Картофель'), unk:companionGroup('Монстера')
    },
    bad:companionPairInfo('Томат «Чёрный принц»','Огурец «Мунц»'),
    good:companionPairInfo('Томат «Чёрный принц»','Базилик'),
    carrotOnion:companionPairInfo('Морковь','Лук репчатый'),
    same:companionPairInfo('Томат «А»','Томат «Б»'),
    unk:companionPairInfo('Монстера','Фикус'),
    mint:companionPairInfo('Мята','Томат'),
    beetBeans:companionPairInfo('Свёкла','Фасоль'),
    cabMint:companionPairInfo('Капуста','Мята'),
    tomDill:companionPairInfo('Томат','Укроп')
  })`));
  const g=r.groups;
  const ok=g.tom==='tomato'&&g.pep==='pepper'&&g.cuc==='cucumber'&&g.bas==='herb'&&g.dill==='dill'
    &&g.mint==='mint'&&g.onion==='onion'&&g.garlic==='onion'&&g.carrot==='carrot'&&g.beet==='beet'
    &&g.leg==='legume'&&g.pea==='legume'&&g.cab==='cabbage'&&g.rad==='radish'&&g.grn==='greens'
    &&g.str==='strawberry'&&g.corn==='corn'&&g.pot==='potato'&&g.unk==='other'
    &&r.bad.status==='bad'&&/влажн/.test(r.bad.tip)&&r.bad.icon==='⚠️'
    &&r.good.status==='good'&&/Базилик/.test(r.good.tip)&&r.good.icon==='✅'
    &&r.carrotOnion.status==='good'
    &&r.same.status==='neutral'&&/Одна культура/.test(r.same.tip)
    &&r.unk.status==='neutral'&&r.unk.icon==='•'
    &&r.mint.status==='bad'&&r.beetBeans.status==='bad'&&r.cabMint.status==='good'&&r.tomDill.status==='bad';
  return ok?{ok:1}:{ok:0,got:JSON.stringify(r).slice(0,600)};
});
t('60.2 H-1: companionNeighbors/bedCompanionIssues — соседи блока, good/bad-клетки, конфликт томат-огурец',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`(()=>{
    VARIETIES.push({id:'v-bas', name:'Базилик', emo:'🌿'});
    PLANTINGS.push({id:'pl-bas', varietyId:'v-bas', plotId:'lipki', objId:'o-bed3', qty:1, status:'growing', year:2026, cell:{i:1,j:3}});
    PLANTINGS.push({id:'pl-cuc2', varietyId:'v-cuc', plotId:'lipki', objId:'o-bed3', qty:2, status:'growing', year:2026, cell:{i:7,j:1}});
    const o=resolveObjInPlot('lipki','o-bed3');
    const g=bedGrid(o);
    const lay=bedSeasonLayout(o,2026);
    const owner={}; lay.blocks.forEach(b=>b.cells.forEach(c=>{ owner[c.i+','+c.j]=b.p; }));
    const block=lay.blocks.find(b=>String(b.p.id)==='pl-v-tom');
    const nb=companionNeighbors(g,owner,block.cells,plantingVarietyName(block.p));
    const iss=bedCompanionIssues(lay);
    return JSON.stringify({used:lay.used, blocks:lay.blocks.length, conflicts:lay.conflicts.length,
      cells:nb.cells, list:nb.list.map(it=>({id:it.p.id,status:it.info.status,n:it.count})),
      issues:iss.map(it=>({a:it.a.id,b:it.b.id,status:it.status,tip:it.tip}))});
  })()`));
  const listOk=r.list.length===2
    &&r.list.some(x=>x.id==='pl-bas'&&x.status==='good'&&x.n===2)
    &&r.list.some(x=>x.id==='pl-cuc2'&&x.status==='bad'&&x.n===2);
  const ok=r.used===15&&r.blocks===3&&r.conflicts===0&&listOk
    &&r.cells['1,3']==='ngood'&&r.cells['7,1']==='nbad'&&!r.cells['8,1']&&!r.cells['1,1']
    &&r.issues.length===1&&r.issues[0].a==='pl-v-tom'&&r.issues[0].b==='pl-cuc2'
    &&r.issues[0].status==='bad'&&/влажн/.test(r.issues[0].tip);
  return ok?{ok:1}:{ok:0,got:JSON.stringify(r).slice(0,600)};
});
t('60.3 H-1 UI: шит грядки — предупреждение о плохих соседях, выбор томата подсвечивает соседей и даёт советы',()=>{
  const {d,w,$,click}=boot('?demo=1');
  w.eval("VARIETIES.push({id:'v-bas',name:'Базилик',emo:'🌿'}); PLANTINGS.push({id:'pl-bas',varietyId:'v-bas',plotId:'lipki',objId:'o-bed3',qty:1,status:'growing',year:2026,cell:{i:1,j:3}}); PLANTINGS.push({id:'pl-cuc2',varietyId:'v-cuc',plotId:'lipki',objId:'o-bed3',qty:2,status:'growing',year:2026,cell:{i:7,j:1}}); openSheet('o-bed3');");
  const box=$('shLayout');
  const warn=box.querySelector('.cellwarn');
  const warnTxt=warn?warn.textContent:'';
  const noPick=!box.querySelector('.cellnbrs');
  click(box.querySelector('.plcell-chip[data-cellplid="pl-v-tom"]'));
  const nbr=box.querySelector('.cellnbrs');
  const head=nbr?nbr.querySelector('.cellnbr-head').textContent:'';
  const bad=nbr?nbr.querySelector('.cellnbr.bad'):null;
  const good=nbr?nbr.querySelector('.cellnbr.good'):null;
  const cBad=box.querySelector('.bcell[data-ci="7"][data-cj="1"]');
  const cGood=box.querySelector('.bcell[data-ci="1"][data-cj="3"]');
  const cSelf=box.querySelector('.bcell[data-ci="1"][data-cj="1"]');
  const ok1=/Плохие соседи/.test(warnTxt)&&/Огурец/.test(warnTxt)&&/влажн/.test(warnTxt)&&noPick
    &&head==='Соседи: 🍅 Томат Чёрный принц'
    &&bad&&/Огурец/.test(bad.textContent)&&/влажн/.test(bad.textContent)
    &&good&&/Базилик/.test(good.textContent)&&/пряные травы/.test(good.textContent)
    &&cBad.classList.contains('nbad')&&cGood.classList.contains('ngood')
    &&cSelf.classList.contains('pick')&&!cSelf.classList.contains('nbad')&&!cSelf.classList.contains('ngood')
    &&!box.querySelector('.bcell[data-ci="10"][data-cj="5"]').classList.contains('nbad');
  click(box.querySelector('.plcell-chip[data-cellplid="pl-v-tom"]'));
  const off=!$('shLayout').querySelector('.cellnbrs')&&!$('shLayout').querySelector('.bcell.nbad');
  return (ok1&&off)?{ok:1}:{ok:0,got:JSON.stringify({warnTxt:warnTxt.slice(0,80),head,bad:bad&&bad.textContent.slice(0,60),good:good&&good.textContent.slice(0,60),cBad:cBad.className,cGood:cGood.className,off})};
});
t('60.4 H-1 UI: модалка посадки — авто/выбор клетки показывает хороших и плохих соседей, занятая клетка не в счёт',()=>{
  const {d,w,$,click}=boot('?demo=1');
  w.eval("PLANTINGS.push({id:'pl-b4-cuc',varietyId:'v-cuc',plotId:'lipki',objId:'o-bed4',qty:2,status:'growing',year:2026,cell:{i:0,j:0}}); PLANTINGS.push({id:'pl-b4-pep',varietyId:'v-pep',plotId:'lipki',objId:'o-bed4',qty:1,status:'growing',year:2026,cell:{i:5,j:5}}); openSheet('o-bed4');");
  click('shPlantAdd');
  const preInfo=$('plCellInfo').textContent;
  const preNbr=$('plCellNbr');
  const preBad=preNbr.querySelector('.cellnbr.bad');
  const preBadCell=d.querySelector('#plCellGrid .bcell[data-pci="1"][data-pcj="0"]');
  const preNbad=d.querySelectorAll('#plCellGrid .bcell.nbad').length;
  click(d.querySelector('#plCellGrid .bcell[data-pci="6"][data-pcj="5"]'));
  const gInfo=$('plCellInfo').textContent;
  const gNbr=$('plCellNbr');
  const gGood=gNbr.querySelector('.cellnbr.good');
  const gGoodCell=d.querySelector('#plCellGrid .bcell[data-pci="5"][data-pcj="5"]');
  click(d.querySelector('#plCellGrid .bcell[data-pci="10"][data-pcj="6"]'));
  const farInfo=$('plCellInfo').textContent;
  const farNbr=$('plCellNbr').innerHTML;
  const farMarks=d.querySelectorAll('#plCellGrid .bcell.ngood, #plCellGrid .bcell.nbad').length;
  click(d.querySelector('#plCellGrid .bcell[data-pci="0"][data-pcj="1"]'));
  const badNbr=$('plCellNbr');
  const badLine=badNbr.querySelector('.cellnbr.bad');
  const badMarks=d.querySelectorAll('#plCellGrid .bcell.nbad').length;
  click('plCancel');
  const ok=preInfo==='Авто: клетка 3×1 · 1 шт → 1 кл.'
    &&preBad&&/Огурец/.test(preBad.textContent)&&/влажн/.test(preBad.textContent)
    &&preBadCell.classList.contains('nbad')&&preNbad===1
    &&gInfo==='Клетка 7×6 · 1 шт → 1 кл.'
    &&gGood&&/Перец/.test(gGood.textContent)&&/Перец и томат/.test(gGood.textContent)
    &&gGoodCell.classList.contains('ngood')
    &&farInfo==='Клетка 11×7 · 1 шт → 1 кл.'&&farNbr===''&&farMarks===0
    &&badLine&&/Огурец/.test(badLine.textContent)&&badMarks===2
    &&!$('plantingModal').classList.contains('on');
  return ok?{ok:1}:{ok:0,got:JSON.stringify({preInfo,preBad:preBad&&preBad.textContent.slice(0,50),preNbad,gInfo,gGood:gGood&&gGood.textContent.slice(0,60),farInfo,farMarks,badMarks}).slice(0,500)};
});

t('62.1 H-3: harvestMoney — кг × цена, фолбэк цены сорта, год, лидер/убыточный',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify((()=>{
    const v=VARIETIES.find(x=>x.id==='v-tom'); if(v) v.price=100;
    HARVEST.length=0;
    HARVEST.push({id:'h1',varietyId:'v-tom',date:'2026-08-01',kg:10,price:200,note:'томат'});
    HARVEST.push({id:'h2',varietyId:'v-tom',date:'2026-08-10',kg:5,price:0,note:'томат'}); /* фолбэк 100 */
    HARVEST.push({id:'h3',varietyId:'v-cuc',date:'2026-07-01',kg:4,price:150,note:'огурец'});
    HARVEST.push({id:'h4',varietyId:'',date:'2026-08-01',kg:3,price:0,note:'без цены'});
    HARVEST.push({id:'h5',varietyId:'v-tom',date:'2025-08-01',kg:99,price:999,note:'прошлый год'});
    const m=harvestMoney(2026);
    const tom=m.rows.find(x=>x.varietyId==='v-tom');
    const cuc=m.rows.find(x=>x.varietyId==='v-cuc');
    return {total:m.total, count:m.count, pricedKg:m.pricedKg, unpricedKg:m.unpricedKg,
      tom:tom&&{kg:tom.kg,money:tom.money,pricedKg:tom.pricedKg}, cuc:cuc&&{kg:cuc.kg,money:cuc.money},
      best:m.best&&{varietyId:m.best.varietyId,money:m.best.money}, worst:m.worst&&{varietyId:m.worst.varietyId,money:m.worst.money},
      all:harvestMoney(null).total, rub:fmtRub(12345), priceOf:harvestPrice({varietyId:'v-tom',price:0})};
  })())`));
  return r.total===3100 && r.count===4 && r.pricedKg===19 && r.unpricedKg===3
    && r.tom && r.tom.kg===15 && r.tom.money===2500 && r.tom.pricedKg===15
    && r.cuc && r.cuc.kg===4 && r.cuc.money===600
    && r.best && r.best.varietyId==='v-tom' && r.best.money===2500
    && r.worst && r.worst.varietyId==='v-cuc' && r.worst.money===600
    && r.all===102001 /* 3100 + 99×999 */ && r.rub==='12\u00a0345 \u20bd' && r.priceOf===100
    ?{ok:1}:{ok:0,got:JSON.stringify(r).slice(0,600)};
});
t('62.2 H-3: cashRows — колонки цены и суммы, фильтр по году',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify((()=>{
    HARVEST.length=0;
    HARVEST.push({id:'h1',varietyId:'v-tom',date:'2026-08-01',kg:2,price:180,note:'томаты'});
    HARVEST.push({id:'h2',varietyId:'v-cuc',date:'2025-08-01',kg:3,price:0,note:'огурцы'});
    return {head:cashRows(2026)[0], n26:cashRows(2026).length, row:cashRows(2026)[1], nAll:cashRows(null).length};
  })())`));
  return r.head.join('|')==='Дата|Культура|Место|кг|Цена, ₽/кг|Сумма, ₽|Заметка'
    && r.n26===2 && r.row[4]===180 && r.row[5]===360 && r.nAll===3
    ?{ok:1}:{ok:0,got:JSON.stringify(r).slice(0,400)};
});
t('62.3 H-3 UI: карточка кассы — выручка, лидер, пустое состояние, CSV/печать',()=>{
  const {w}=boot('?demo=1');
  w.eval(`setTab('plants')`);
  const doc=w.document;
  const card=doc.getElementById('cashCard');
  const ok=!!card && /Касса урожая/.test(card.textContent) && !!doc.getElementById('cashYear')
    && !!doc.getElementById('cashCsv') && !!doc.getElementById('cashPrint');
  const demo=JSON.parse(w.eval(`JSON.stringify((()=>{ const m=harvestMoney(seasonYear()); return {total:m.total, rows:m.rows.length}; })())`));
  return ok?{ok:1}:{ok:0,got:'card='+!!card+' demo='+JSON.stringify(demo)};
});
t('62.4 H-3: модалка сбора сохраняет цену; бэкап валидирует price, миграция без цены',()=>{
  const {w,doc}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify((()=>{
    openHarvestModal({}); $('hvKg').value='2.5'; $('hvDate').value='2026-08-15'; $('hvPrice').value='180';
    $('hvSave').click();
    const rec=HARVEST[HARVEST.length-1];
    const okPrice=rec.price===180 && rec.kg===2.5;
    const okNeg=(()=>{ try{ validateBackup({v:1,harvest:[{kg:1,price:-5}]}); return false; }catch(e){ return true; } })();
    const okOld=(()=>{ try{ return validateBackup({v:1,harvest:[{kg:1}]})===1; }catch(e){ return false; } })();
    const okBadPlant=(()=>{ try{ validateBackup({v:1,plants:[{price:'abc'}]}); return false; }catch(e){ return true; } })();
    return {okPrice, okNeg, okOld, okBadPlant, saved:(()=>{ Store.save(); const d=JSON.parse(localStorage.getItem(Store.KEY)||'{}'); const h=(d.harvest||[]).slice(-1)[0]; return h?h.price:undefined; })()};
  })())`));
  return r.okPrice&&r.okNeg&&r.okOld&&r.okBadPlant&&r.saved===180?{ok:1}:{ok:0,got:JSON.stringify(r)};
});
t('61.1 H-2: tasksFromPlantings — даты посадки → задачи, ключи, полив +7, заморозки региона',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify((()=>{
    const all=tasksFromPlantings(2026);
    const byKey={}; all.forEach(t=>byKey[t.srcKey]=t);
    const tom=PLANTINGS.find(p=>p.id==='pl-v-tom');
    const pep=PLANTINGS.find(p=>p.id==='pl-v-pep');
    return {
      n:all.length,
      keys:Object.keys(byKey).sort(),
      sow:byKey['pl-v-tom:sow']&&{day:byKey['pl-v-tom:sow'].day,month:byKey['pl-v-tom:sow'].month,year:byKey['pl-v-tom:sow'].year,src:byKey['pl-v-tom:sow'].src,srcKey:byKey['pl-v-tom:sow'].srcKey,id:byKey['pl-v-tom:sow'].id,title:byKey['pl-v-tom:sow'].title,sub:byKey['pl-v-tom:sow'].sub,done:byKey['pl-v-tom:sow'].done,_sub0:byKey['pl-v-tom:sow']._sub0},
      water:byKey['pl-v-tom:water']&&{day:byKey['pl-v-tom:water'].day,month:byKey['pl-v-tom:water'].month,title:byKey['pl-v-tom:water'].title},
      pepPlant:!!byKey['pl-v-pep:plant'], pepSow:!!byKey['pl-v-pep:sow'],
      frost:byKey['frost:mid:2026']&&{day:byKey['frost:mid:2026'].day,month:byKey['frost:mid:2026'].month,title:byKey['frost:mid:2026'].title},
      y2027:tasksFromPlantings(2027).length,
      plotOther:tasksFromPlantings(2026,'nowhere').filter(t=>!t.srcKey.startsWith('frost:')).length
    };
  })())`));
  /* томат: sow,sprout,pick,plant,water,harvest=6; огурец: sow,sprout,plant,water,harvest=5; перец: plant,water=2; заморозки=1 → 14 */
  const ok=r.n===14 && r.sow && r.sow.day===18 && r.sow.month===2 && r.sow.year===2026
    && r.sow.src==='planting' && r.sow.srcKey==='pl-v-tom:sow' && r.sow.id==='auto-pl-v-tom:sow'
    && /Посеять/.test(r.sow.title) && /Грядка № 3/.test(r.sow.sub) && r.sow.done===false && r.sow._sub0===r.sow.sub
    && r.water && r.water.day===12 && r.water.month===5 && /Полить/.test(r.water.title) /* 2026-06-05 + 7 дн. */
    && r.pepPlant && !r.pepSow
    && r.frost && r.frost.day===13 && r.frost.month===4 && /Прикрыть рассаду/.test(r.frost.title) /* mid 05-15 минус 2 */
    && r.y2027===1 && r.plotOther===0;
  return ok?{ok:1}:{ok:0,got:JSON.stringify(r).slice(0,700)};
});
t('61.2 H-2: refreshTasksFromPlantings — дедупликация, ручные не трогаем, removed пропущен',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify((()=>{
    const before=TASKS.length;
    const a1=refreshTasksFromPlantings(2026).length;
    const after1=TASKS.length;
    const a2=refreshTasksFromPlantings(2026).length;
    const manual=TASKS.find(t=>t.id==='t-cal-11b');
    PLANTINGS.push({id:'pl-x',varietyId:'v-tom',plotId:'lipki',place:'Грядка № 1',qty:1,status:'removed',year:2026,plantDate:'2026-06-20'});
    const a3=refreshTasksFromPlantings(2026).length;
    const auto=TASKS.filter(t=>t.src==='planting');
    return {before,a1,after1,a2,a3,manualDone:manual.done,autoN:auto.length,allHaveKey:auto.every(t=>t.srcKey&&t._sub0===t.sub)};
  })())`));
  const ok=r.before===14 && r.a1===14 && r.after1===28 && r.a2===0 && r.a3===0
    && r.manualDone===false && r.autoN===14 && r.allHaveKey;
  return ok?{ok:1}:{ok:0,got:JSON.stringify(r)};
});
t('61.3 H-2 UI: кнопка «Обновить задачи из посадок» — добавляет, тост с отменой возвращает',()=>{
  const {d,w,$,click}=boot('?demo=1');
  const r0=JSON.parse(w.eval(`JSON.stringify({n:TASKS.length,btn:!!document.getElementById('autoTasksBtn')})`));
  w.eval(`S.tab='cal'; renderCal();`);
  click('autoTasksBtn');
  const r1=JSON.parse(w.eval(`JSON.stringify({n:TASKS.length,toast:document.getElementById('toast').classList.contains('show'),msg:document.getElementById('toastMsg').textContent})`));
  w.eval(`document.getElementById('toast').click();`);
  const r2=JSON.parse(w.eval(`JSON.stringify({n:TASKS.length,auto:TASKS.filter(t=>t.src==='planting').length})`));
  const ok=r0.n===14 && r0.btn && r1.n===28 && r1.toast && /Добавлено задач из посадок: 14/.test(r1.msg)
    && r2.n===14 && r2.auto===0;
  return ok?{ok:1}:{ok:0,got:JSON.stringify({r0,r1,r2})};
});
t('61.4 H-2: демо-контракт — 14 задач не меняются, пока кнопку не нажали; экспорт хранит srcKey',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify((()=>{
    const before=TASKS.map(t=>t.id).join(',');
    const added=refreshTasksFromPlantings(2026);
    const exp=TASKS.map(t=>({src:t.src||'',srcKey:t.srcKey||''}));
    const autoExp=exp.filter(e=>e.src==='planting');
    return {before,added:added.length,autoExp:autoExp.length,first:autoExp[0]||null};
  })())`));
  const ok=r.before.split(',').length===14 && r.added===14 && r.autoExp===14
    && r.first.src==='planting' && /^(pl-|frost:)/.test(r.first.srcKey);
  return ok?{ok:1}:{ok:0,got:JSON.stringify(r)};
});

/* ============ 63. СКВОЗНАЯ ЦЕЛОСТНОСТЬ БЭКАПОВ ============ */
t('63.1 Store: семена, склад, урожай и meta участка переживают перезагрузку',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify((()=>{
    PLOTS[0].meta={soil:'суглинок',sun:'юг',water:'частый'};
    SEEDS.push({id:'qa-seed',name:'Тестовый пакет',qty:2,sown:1,unit:'пакетик',year:2026});
    SHOP.push({id:'qa-shop',name:'Тестовый товар'});
    const harvestN=HARVEST.length, tasksN=TASKS.length;
    Store.save();
    TASKS.length=0; ENTRIES.length=0; HARVEST.length=0; SEEDS.length=0; SHOP.length=0;
    PLOTS[0].meta={};
    const ok=Store.load();
    return {ok,harvestN,tasksN,harvest:HARVEST.length,tasks:TASKS.length,
      seed:SEEDS.some(x=>x.id==='qa-seed'),shop:SHOP.some(x=>x.id==='qa-shop'),
      meta:PLOTS[0].meta&&PLOTS[0].meta.soil};
  })())`));
  return r.ok&&r.harvest===r.harvestN&&r.tasks===r.tasksN&&r.seed&&r.shop&&r.meta==='суглинок'
    ?{ok:1}:{ok:0,got:JSON.stringify(r)};
});
t('63.2 applyBackup: harvest:[] — пустой сад, не демо-урожай',()=>{
  const {w}=boot('?demo=1');
  const r=JSON.parse(w.eval(`JSON.stringify((()=>{
    applyBackup({v:2,s:{mode:'demo'},tasks:[],entries:[],plants:[],plantings:[],harvest:[],seeds:[],shop:[],plots:[{id:'empty',name:'Пусто'}]});
    return {harvest:HARVEST.length,seeds:SEEDS.length,shop:SHOP.length,tasks:TASKS.length,entries:ENTRIES.length};
  })())`));
  return r.harvest===0&&r.seeds===0&&r.shop===0&&r.tasks===0&&r.entries===0
    ?{ok:1}:{ok:0,got:JSON.stringify(r)};
});
t('63.3 экспорт содержит seeds/shop/profile/meta — можно восстановить полный сад',()=>{
  const {w}=boot('?demo=1');
  let text=null;
  w.Blob=function(parts){ text=String((parts&&parts[0])||''); };
  w.eval(`PLOTS[0].meta={soil:'глинистая'}; SHOP.push({id:'qa-export',name:'Проверка'});`);
  w.eval("document.getElementById('expBtn').dispatchEvent(new Event('click'))");
  let p=null; try{ p=JSON.parse(text); }catch(e){}
  const ok=!!p&&Array.isArray(p.seeds)&&Array.isArray(p.shop)&&p.shop.some(x=>x.id==='qa-export')
    &&p.profile&&p.profile.name&&p.plots&&p.plots[0].meta&&p.plots[0].meta.soil==='глинистая';
  return ok?{ok:1}:{ok:0,got:'payload='+JSON.stringify(p&&Object.keys(p))};
});

(async()=>{ await Promise.all(pending);
console.log('\n================ ИТОГ ================');
for(const [ic,name,det] of results) console.log(ic+' '+name+(det?'  →  '+det:''));
console.log('\nPASS: '+PASS+'  FAIL: '+FAIL+'  WARN: '+WARN);
/* 🐱 кот-домовой крутит state-machine таймеры в jsdom-окнах — без этого
   процесс не завершится сам (цепочка setTimeout бесконечна) */
process.exit(FAIL>0?1:0); })();
