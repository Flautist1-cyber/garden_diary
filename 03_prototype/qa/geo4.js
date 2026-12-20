const {chromium}=require('playwright-core');
(async()=>{
const b=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--no-sandbox']});
const ctx=await b.newContext({viewport:{width:430,height:932}});
const p=await ctx.newPage();
await p.goto('http://127.0.0.1:8080/index.html?mine=1&ob=1',{waitUntil:'load'});
await p.waitForTimeout(1000);
// тапаем по грядке №3 на плане (открывает шит)
await p.evaluate(()=>{const b=[...document.querySelectorAll('#planBeds .pbed,#plan svg [data-bed],.pbed')].find(x=>x.textContent.includes('№ 3')); if(b)b.dispatchEvent(new MouseEvent('click',{bubbles:true}));});
await p.waitForTimeout(500);
const on=await p.evaluate(()=>document.getElementById('sheet').className);
console.log('sheet после тапа по грядке:',on);
// теперь кликаем вкладку Главная
const tabs=await p.evaluate(()=>[...document.querySelectorAll('.tab')].map(t=>t.id||t.dataset.tab||'?'));
console.log('tabs:',tabs.join(','));
await p.evaluate(()=>{setTab('home');});
await p.waitForTimeout(500);
const after=await p.evaluate(()=>({sheet:document.getElementById('sheet').className, tf:getComputedStyle(document.getElementById('sheet')).transform, active:document.querySelector('.screen.active').id}));
console.log('после setTab(home):',JSON.stringify(after));
// кликаем Участок обратно
await p.evaluate(()=>setTab('plot'));
await p.waitForTimeout(500);
const after2=await p.evaluate(()=>({sheet:document.getElementById('sheet').className, tf:getComputedStyle(document.getElementById('sheet')).transform, active:document.querySelector('.screen.active').id}));
console.log('после setTab(plot):',JSON.stringify(after2));
await p.screenshot({path:'/tmp/geo4.png'});
await b.close();
})();
