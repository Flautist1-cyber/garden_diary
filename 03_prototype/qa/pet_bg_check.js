const fs=require('fs'); const {JSDOM}=require('jsdom');
const html=fs.readFileSync('index.html','utf8');
const dom=new JSDOM(html,{url:'https://app.local/index.html?demo=1&buddy=1&stage=11',runScripts:'dangerously',pretendToBeVisual:true,
  beforeParse(w){ w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
    w.URL.createObjectURL=()=>'blob:x'; w.URL.revokeObjectURL=()=>{};
    w.Element.prototype.scrollIntoView=function(){}; }});
const W=dom.window;
let errs=[];
W.addEventListener('error',e=>errs.push(e.message));
setTimeout(()=>{
  const D=W.document;
  const img=D.getElementById('buddyImg');
  const src=img?img.getAttribute('src')||'':'';
  const dec=decodeURIComponent(src.replace(/^data:image\/svg\+xml,/,''));
  console.log('stage=',W.PET?W.PET.stage():'?');
  console.log('buddyImg src starts:', src.slice(0,40));
  console.log('buddyImg bg:', dec.includes('ellipse cx="64" cy="66"')?'ellipse':'???');
  console.log('buddyImg xml ok:', dec.endsWith('</svg>'));
  console.log('buddyImg label text:', /<text/.test(dec));
  // panel tiles
  const tiles=[...D.querySelectorAll('.pstage')];
  console.log('tiles:', tiles.length, 'locked:', tiles.filter(t=>t.classList.contains('lock')).length);
  // every BUDDY_IMG entry decodes clean
  const bad=[];
  for(const [k,u] of Object.entries((W.BUDDY_IMG||{}))){
    const d=decodeURIComponent(u.replace(/^data:image\/svg\+xml,/,''));
    if(!d.startsWith('<svg')||!d.endsWith('</svg>')||d.includes('"data:')) bad.push(k);
  }
  console.log('bad BUDDY_IMG entries:', bad.length? bad.join(','):'none');
  console.log('window errors:', errs.length? errs.join(' | '):'none');
  process.exit(errs.length||bad.length?1:0);
},400);
