const fs=require('fs'),{JSDOM}=require('jsdom');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const dom=new JSDOM(html,{url:'https://app.local/index.html?demo=1',runScripts:'dangerously',pretendToBeVisual:true,
 beforeParse(w){ w.matchMedia=w.matchMedia||(()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}}));
  w.URL.createObjectURL=()=>'blob:x'; w.URL.revokeObjectURL=()=>{}; w.Element.prototype.scrollIntoView=function(){}; }});
const w=dom.window,d=w.document,$=id=>d.getElementById(id);
const BUDDY_IMG=Object.keys(w.BUDDY_IMG||{});
console.log('BUDDY_IMG keys:',BUDDY_IMG.length);
const PET=w.PET||w.window.PET;
console.log('PET stages:',PET.stages.length);
PET.stages.forEach((s,i)=>console.log(' ',i,s.img,'inBUDDY_IMG=',!!(w.BUDDY_IMG&&w.BUDDY_IMG[s.img])));
w.S.streak=7; w.renderPet(); w.renderPetStages();
console.log('--- pfStages html ---');
console.log($('pfStages').innerHTML.replace(/style="[^"]*"/g,'').slice(0,1200));
console.log('--- petEmo ---'); console.log($('petEmo').innerHTML.slice(0,300));
