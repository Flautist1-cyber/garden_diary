/* qa/run_section.js N — гоняет один блок «N. …» из test_suite.js.
   Хелперы (boot / plotBoot / reboot2 / reloadWith) режем по MARKE-заголовкам
   секций, а не по телу функций: body-срезы резали код посередине. */
const fs=require('fs'),path=require('path');
const N=process.argv[2]||'0';
const s=fs.readFileSync(path.join(__dirname,'test_suite.js'),'utf8');
const at=x=>s.indexOf('/* ============ '+x+'. ');
const nextOf=n=>{ let best=-1;
  for(let k=1;k<99;k++){ const i=at(String(n+k)); if(i>-1&&(best===-1||i<best)) best=i; }
  return best; };
const from=at(N);
let to=nextOf(+N); if(to===-1) to=s.indexOf("console.log('\\n=======");
const body=s.slice(from,to);
const helpers=[
  s.slice(0, at(0)),                                  /* 1. prelude: fs/jsdom/t/has */
  s.slice(at(0), at(29)),                             /* 0.+…+28: boot, reloadWith, … */
  s.slice(at(29), at(30))                             /* 29: plotBoot, reboot2 */
].join('\n');
const out = helpers+'\n'+body+
 "\nfor(const r of results)console.log(r[0]+' '+r[1]+(r[2]?'  \u2192  '+r[2]:''));\n"+
 "console.log('СЕКЦИЯ '+process.argv[2]+':  PASS='+PASS+'  FAIL='+FAIL+'  WARN='+WARN);process.exit(0);\n";
fs.writeFileSync(path.join(__dirname,'_sN.js'),out);
