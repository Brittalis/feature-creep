// Regression check: with Double Draft, a modifier whose last copy was just taken must not stay on offer for the second pick.
// Run: [THREE=/path/to/three.min.js] node tools/test-double-draft.cjs   (Playwright; serves index.html from file://)
const {chromium}=require('playwright'),path=require('path'),fs=require('fs');
(async()=>{
  const b=await chromium.launch(),p=await b.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));
  if(process.env.THREE)await p.route('**/three.min.js',r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(process.env.THREE)})); // only when cdnjs is unreachable
  await p.goto('file://'+path.resolve(__dirname,'../index.html'));
  await p.waitForFunction(()=>window.__fc);
  const r=await p.evaluate(()=>{const {S,MODS,CARDS,choose,startRun}=__fc;startRun('normal');
    const gold=MODS.find(m=>m.id==='score'),cnt=MODS.find(m=>m.id==='count'),h=CARDS.filter(c=>c.type==='prompt').slice(0,3);
    S.mcop.score=1;S.mcop.count=3;S.pickLeft=2;S.phase='pick';
    S.offers=[{type:'mod',mod:gold,host:h[0],k:'score'},{type:'mod',mod:gold,host:h[1],k:'score'},{type:'mod',mod:cnt,host:h[2],k:'count'}];
    choose(0);return {left:S.offers.map(o=>o.k),pool:S.mcop.score}});
  await b.close();
  const ok=!errs.length&&r.pool===0&&!r.left.includes('score')&&r.left.includes('count');
  console.log(ok?'PASS':'FAIL',JSON.stringify(r),errs.join('; '));process.exit(ok?0:1);
})();
