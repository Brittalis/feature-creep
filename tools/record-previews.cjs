// Records the short hover-preview clips in previews/<id>.webm for every prompt card.
// Usage: THREE=/path/to/three.min.js node tools/record-previews.mjs [id ...]
// (Run with NODE_PATH pointing at the global node_modules if playwright is global.) (THREE is only needed when cdnjs is unreachable. Needs playwright and ffmpeg on PATH.)
const {chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
const {mkdirSync,readdirSync,rmSync,readFileSync}=require('node:fs');
const {pathToFileURL}=require('node:url');
const path=require('node:path');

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
  await page.evaluate(i=>{const f=window.__fc;f.startRun('code',{seed:7,cards:[{id:i,mods:{}}]})},id);
  await page.waitForTimeout(600);
  const t1=Date.now();
  await page.evaluate(i=>{const f=window.__fc;if(f.FIRE[i])f.FIRE[i]()},id);
  await page.waitForTimeout(3600);
  await ctx.close();
  const src=path.join(tmp,readdirSync(tmp).find(f=>f.endsWith('.webm')));
  // the recording starts at page creation; skip to just before the prompt fires
  const ss=((t1-t0)/1000+0.4).toFixed(2);
  execFileSync('ffmpeg',['-y','-v','error','-ss',ss,'-i',src,'-t','3','-vf','fps=24,scale=480:270','-an','-c:v','libvpx-vp9','-b:v','0','-crf','38','-deadline','good','-cpu-used','4',path.join(out,id+'.webm')]);
  rmSync(tmp,{recursive:true,force:true});
}
const prompts=all||(await (async()=>{const p=await browser.newPage();await p.route(/cdnjs.*three/,r=>three?r.fulfill({body:three,contentType:'text/javascript'}):r.continue());await p.route(/fonts\.|supabase/,r=>r.abort());await p.goto(page_url);await p.waitForFunction(()=>window.__fc);const l=await p.evaluate(()=>window.__fc.CARDS.filter(c=>c.type==='prompt').map(c=>c.id));await p.close();return l})());
for(const id of prompts){console.log('recording',id);try{await record(id)}catch(e){console.log('FAILED',id,e.message)}}
await browser.close();
})();
