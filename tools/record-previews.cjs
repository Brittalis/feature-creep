// Records the short hover-preview clips in previews/<id>.webm for every prompt card.
// Usage: THREE=/path/to/three.min.js node tools/record-previews.mjs [id ...]
// (Run with NODE_PATH pointing at the global node_modules if playwright is global.) (THREE is only needed when cdnjs is unreachable. Needs playwright and ffmpeg on PATH.)
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const {mkdirSync,readdirSync,rmSync,readFileSync}=require('node:fs');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

// Rule-card scenarios: extra cards to own with the rule, and what the player does on camera.
// Steps run in the page (f = window.__fc). Anything not listed here is recorded as a prompt.
const J='await f.jump();await sleep(350);await f.jump();await sleep(900);';
const SC={
  orbs:{},sumo:{},hill:{},tag:{},courier:{},
  air:{go:`for(let i=0;i<3;i++){f.jump();await sleep(900)}`},
  pogo:{},big:{},medkit:{},
  dash:{go:`for(let i=0;i<3;i++){await roam(500,0);f.dash();await sleep(500)}`},
  slam:{go:`for(let i=0;i<2;i++){${J}}`},
  blaster:{cards:['chasers']},orbit:{cards:['chasers']},magnet:{cards:['orbs']},
  ice:{},moon:{go:`f.jump();await sleep(1800);f.jump();await sleep(1000)`},tilt:{},bumpers:{},tiny:{},night:{},bouncy:{},boom:{cards:['orbs']},
  top:{},dizzy:{},worm:{},
  djump:{go:`for(let i=0;i<2;i++){${J}}`},
  grapple:{cards:['chasers'],go:`await sleep(900);f.act('grapple');await sleep(1200);f.act('grapple');await sleep(900)`},
  bomb:{cards:['chasers'],go:`await sleep(900);f.act('bomb');await sleep(1500);f.act('bomb');await sleep(600)`},
  blink:{go:`for(let i=0;i<3;i++){await roam(550,0);f.act('blink');await sleep(300)}`},
  paint:{},juggle:{},crates:{go:`for(let i=0;i<3;i++){await roam(550,0);f.dash();await sleep(500)}`,cards:['dash']},
  katamari:{},
  square:{},donut:{},islands:{},runway:{},twin:{},bowl:{},dome:{},satellite:{},mega:{},bonusdisk:{},mezzanine:{},
  sticky:{},turntable:{},conveyor:{},crumble:{},seesaw:{},wobble:{},fence:{},wrap:{},rim:{},daynight:{},fog:{},storm:{},
  lap:{},bank:{},combo:{},momentum:{},
  rocket:{cards:['pogo','lava'],go:`f.FIRE.lava();await roam(3200,0)`},
  glider:{cards:['gust','moon'],go:`f.jump();await sleep(500);f.jump();await sleep(2600)`},
  triple:{cards:['djump','air'],go:`await f.jump();for(let i=0;i<3;i++){await sleep(330);await f.jump()}await sleep(1500)`},
  chainblast:{cards:['bomb','crates'],go:`await sleep(700);f.act('bomb');await sleep(2000)`},
  polarity:{cards:['magnet','mines'],go:`f.FIRE.mines();await roam(3200,0)`},
  phase:{cards:['blink','tag'],go:`for(let i=0;i<3;i++){await roam(550,0);f.act('blink');await sleep(300)}`},
  paintbomb:{cards:['paint','bomb'],go:`await roam(600,0);f.act('bomb');await sleep(2200)`},
  skywriter:{cards:['paint','djump'],go:`for(let i=0;i<2;i++){${J}}`},
  tidalwave:{cards:['flood','gust'],go:`f.FIRE.flood();await roam(3200,0)`},
  slipstream:{cards:['dash','ice'],go:`for(let i=0;i<3;i++){await roam(500,0);f.dash();await sleep(500)}`},
  pinwiz:{cards:['bowl','stampede'],go:`f.FIRE.stampede();await roam(3200,0)`},
  assembly:{cards:['conveyor','crates']},zerog:{cards:['juggle','moon']},freshcoat:{cards:['crumble','paint']},
  surfer:{cards:['slam','stampede'],go:`f.FIRE.stampede();await sleep(900);${J}`},
  strike:{cards:['dash','sumo'],go:`for(let i=0;i<3;i++){await roam(500,0);f.dash();await sleep(500)}`},
  skyfall:{go:`f.spawnPickup&&f.spawnPickup();await sleep(3000)`},
  runaway:{go:`f.spawnPickup&&f.spawnPickup();await roam(3000,0)`},
};
const root=path.resolve(__dirname,'..');
const out=path.join(root,'previews'),tmp=path.join(root,'.preview-tmp');
mkdirSync(out,{recursive:true});
const page_url=pathToFileURL(path.join(root,'index.html')).href;
const three=process.env.THREE&&readFileSync(process.env.THREE);
(async()=>{
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const ids=process.argv.slice(2);
const probe=await browser.newPage();await probe.route('**/*',r=>r.abort());await probe.goto(page_url).catch(()=>{});
const all=ids.length?ids:null;await probe.close();

async function record(id){
  rmSync(tmp,{recursive:true,force:true});
  const ctx=await browser.newContext({viewport:{width:960,height:540},recordVideo:{dir:tmp,size:{width:960,height:540}}});
  const page=await ctx.newPage();
  await page.route(/cdnjs.*three/,r=>three?r.fulfill({body:three,contentType:'text/javascript'}):r.continue());
  await page.route(/fonts\.(googleapis|gstatic)/,r=>r.abort());
  await page.route(/supabase/,r=>r.abort());
  await page.goto(page_url);
  await page.waitForFunction(()=>window.__fc);
  const t0=Date.now();
  const sc=SC[id];
  await page.evaluate(([i,cards])=>{const f=window.__fc;f.startRun('code',{seed:7,cards:[i,...cards].map(id=>({id,mods:{}}))})},[id,(sc&&sc.cards)||[]]);
  await page.waitForTimeout(600);
  const t1=Date.now();
  const t2=Date.now();
  await page.evaluate(async([i,isRule,go])=>{const f=window.__fc,sleep=ms=>new Promise(r=>setTimeout(r,ms));
    // roam: steer in a slow circle for ms (dir 0 = circle); the camera-relative stick drives the ball.
    const roam=async(ms,_)=>{const t=performance.now();while(performance.now()-t<ms){const a=(performance.now()-t)/450;f.stick.x=Math.cos(a)*.8;f.stick.y=Math.sin(a)*.8;await sleep(30)}f.stick.x=f.stick.y=0};
    if(!isRule&&f.FIRE[i])f.FIRE[i]();
    if(go)await new Function('f','sleep','roam','return (async()=>{'+go+'})()')(f,sleep,roam);
    else if(isRule)await roam(3600);
  },[id,!!sc,sc&&sc.go]);
  const left=3600-(Date.now()-t2);if(left>0)await page.waitForTimeout(left);
  await ctx.close();
  const src=path.join(tmp,readdirSync(tmp).find(f=>f.endsWith('.webm')));
  // the recording starts at page creation; skip to just before the prompt fires
  const ss=((t1-t0)/1000+0.4).toFixed(2);
  execFileSync('ffmpeg',['-y','-v','error','-ss',ss,'-i',src,'-t','3','-vf','fps=24,scale=480:270','-an','-c:v','libvpx-vp9','-b:v','0','-crf','38','-deadline','good','-cpu-used','4',path.join(out,id+'.webm')]);
  rmSync(tmp,{recursive:true,force:true});
}
// Tried and dropped: nothing visible happens in 3 s, so these cards say No preview.
const DROPPED=new Set('combo momentum medkit daynight katamari ice rim mega lap sticky tilt seesaw wobble storm turntable tiny slam wrap big bouncy glider'.split(' '));
const prompts=all||Object.keys(SC).filter(i=>!DROPPED.has(i)); // no args: rules only (prompt clips: pass their ids)
for(const id of prompts){console.log('recording',id);try{await record(id)}catch(e){console.log('FAILED',id,e.message)}}
await browser.close();
})();
