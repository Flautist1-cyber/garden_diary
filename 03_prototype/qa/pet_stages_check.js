const fs=require('fs'),path=require('path');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{url:'https://app.local/index.html?demo=1&buddy=1',runScripts:'dangerously',pretendToBeVisual:true,
  beforeParse(w){ w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
    w.URL.createObjectURL=()=>'blob:x'; w.URL.revokeObjectURL=()=>{};
    w.Element.prototype.scrollIntoView=function(){}; }});
const w=dom.window,d=w.document;
setTimeout(()=>{
  // 1) все 12 стадий: ставим streak и смотрим имя
  const names=[];
  for(let st=0;st<12;st++){ w.eval(`S.streak=${st};renderPet();`); names.push(st+':'+d.getElementById('petName').textContent); }
  console.log('стадии:', names.join(' | '));
  // 2) sprite-ссылки: у каждой стадии img есть в BUDDY_IMG
  const miss=w.eval(`PET.stages.filter(s=>s.img&&!BUDDY_IMG[s.img]).map(s=>s.img)`);
  console.log('нет спрайта у:', JSON.stringify(miss));
  // 3) панель стадий: 12 плиток
  w.eval('renderPetStages();');
  console.log('плиток pfStages:', d.querySelectorAll('#pfStages .pstage').length);
  // 4) ?stage=N предпросмотр
  const dom2=new JSDOM(html,{url:'https://app.local/index.html?demo=1&stage=11',runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w2){ w2.matchMedia=w2.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
      w2.URL.createObjectURL=()=>'blob:x'; w2.Element.prototype.scrollIntoView=function(){}; }});
  setTimeout(()=>{ console.log('?stage=11 →', dom2.window.document.getElementById('petName').textContent); process.exit(0); },400);
},400);
