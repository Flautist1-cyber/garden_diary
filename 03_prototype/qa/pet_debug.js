const fs=require('fs'),path=require('path');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const dom=new JSDOM(html,{url:'https://app.local/index.html?demo=1&buddy=1',runScripts:'dangerously',pretendToBeVisual:true,
  beforeParse(w){ w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
    w.URL.createObjectURL=()=>'blob:x'; w.URL.revokeObjectURL=()=>{};
    w.Element.prototype.scrollIntoView=function(){}; }});
dom.window.addEventListener('error',e=>{ console.log('WIN ERROR:', e.message, e.filename, e.lineno+':'+e.colno); if(e.error) console.log(e.error.stack); });
setTimeout(()=>{ console.log('S.streak=',dom.window.S? dom.window.S.streak:'?'); process.exit(0); },300);
