// Begin in a new results folder or use --resume with a saved checkpoint.
import assert from 'node:assert/strict';
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {resolve,join} from 'node:path';
import {getConditions,DAY_SECONDS} from '../../src/garden-weather.js';
import {OLIVE,OLIVE_LAND_PRICE,OLIVE_YIELD} from '../../src/olive-terrace.js';
import {parseGameFile} from '../../src/save-game.js';

const folder=process.argv[2],mode=process.argv[3]??'--start';
if(!folder||!['--start','--resume','--check'].includes(mode))
  throw new Error('node watch-olive-year.mjs <결과 폴더> [--start|--resume|--check]');
const dir=resolve(folder),checkpointPath=join(dir,'olive-year-resume.json');
const base=process.env.NAMSAE_GARDEN_URL??new URL('../../dist/남새.html',import.meta.url).href;
const sample=JSON.parse(await readFile(new URL('../../src/gardens/spring-harvest.json',import.meta.url),'utf8'));
const resume=mode==='--start'?null:JSON.parse(await readFile(checkpointPath,'utf8'));
if(mode==='--start'&&(existsSync(checkpointPath)||existsSync(join(dir,'olive-year-trace.json'))))
  throw new Error('새 실험에는 다른 결과 폴더를 쓰거나 --resume으로 이어서 진행하세요.');
const fixture=resume?.garden??sample;
const parsed=parseGameFile(JSON.stringify(fixture));assert.ok(parsed.ok,parsed.message);
if(mode==='--check'||resume?.trace.finished){
  const trace=resume.trace;
  assert.equal(fixture.farm.coins,trace.picks.at(-1)?.coins??trace.initial.coins);
  assert.deepEqual(fixture.extensions.basket.stock.olive,trace.picks.at(-1)?.stock??trace.initial.stock);
  console.log(JSON.stringify({complete:Boolean(trace.finished),game:fixture.farm.elapsed,coins:fixture.farm.coins,
    visits:trace.visits.length,picks:trace.picks.length,photos:parsed.data.extensions.photoAlbum.entries.length}));
  process.exit(0);
}
if(!resume){
  fixture.prefs.quality='light';fixture.farm.regionId='coast';fixture.positions.coast={...fixture.positions.coast,x:18.35,z:6.12};
}
await mkdir(dir,{recursive:true});
const require=createRequire(import.meta.url);
function loadWebKit(){
  if(process.env.PLAYWRIGHT_CORE_PATH)return require(process.env.PLAYWRIGHT_CORE_PATH).webkit;
  try{return require('playwright-core').webkit;}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}
  return require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core')).webkit;
}
const browser=await loadWebKit().launch();
const context=await browser.newContext({viewport:{width:820,height:530},locale:'ko-KR'});
const page=await context.newPage();
const trace=resume?.trace??{started:new Date().toISOString(),build:'올리브 완숙8',visits:[],picks:[],reloaded:[],breaks:[],errors:[]};
const traceFile=dir+'/olive-year-trace.json';
async function checkpoint(){
  await writeFile(traceFile+'.tmp',JSON.stringify(trace));
  await rename(traceFile+'.tmp',traceFile);
}
const cmd=(name,id)=>page.locator('[data-cmd="'+name+'"]'+(id===undefined?'':'[data-id="'+id+'"]')+':visible').first();
const saved=async()=>page.evaluate(()=>JSON.parse(localStorage.getItem('namsae.garden.v1')));
async function portableSnapshot(){
  const portable=await page.evaluate(()=>{
    const key='namsae.garden.v1',garden=JSON.parse(localStorage.getItem(key));
    if(garden.format==='namsae.garden.local'){
      for(const [i,ref] of garden.photoRefs)garden.extensions.photoAlbum.entries[i].image=localStorage.getItem(key+'.photo.'+ref)??localStorage.getItem(key+'.photo-copy.'+ref);
      delete garden.photoRefs;garden.format='namsae.garden';garden.version=2;
    }
    return garden;
  });
  assert.ok(parseGameFile(JSON.stringify(portable)).ok);return portable;
}
const ready=()=>page.waitForFunction(()=>{
  const loading=document.querySelector('#loading'),hud=document.querySelector('#hud'),region=document.querySelector('#region-name');
  return loading&&hud&&!hud.hidden&&getComputedStyle(loading).display==='none'&&region?.textContent.trim();
},{},{timeout:240000});
const opened=()=>page.locator('#panel[open] #panel-body').getByText('미션올리브 ·', {exact:false}).first();
const year=32*DAY_SECONDS;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
page.setDefaultTimeout(30000);
page.on('pageerror',e=>trace.errors.push(e.message));page.on('crash',()=>trace.errors.push('브라우저 중단'));
async function visitTree(){
  if(await opened().isVisible())return;
  const prompt=await page.locator('#interact-text').innerText();
  if(prompt.includes('올리브')&&await page.locator('#interact').isVisible())await page.keyboard.press('e');
  else{
    await page.locator('summary[aria-label="정원 메뉴 더보기"]').click();
    await page.getByRole('button',{name:'현재 지역 지도'}).click();await cmd('walk-landmark','oliveTerrace').click();
    await page.waitForFunction(()=>document.querySelector('#interact-text')?.textContent.includes('올리브'),{},{timeout:150000});
    await page.locator('#interact').click();
  }
  try{await opened().waitFor({state:'visible',timeout:8000});}
  catch(error){
    const snapshot=(await page.locator('body').innerText()).slice(-420);
    trace.retries??=[];trace.retries.push({at:new Date().toISOString(),snapshot});
    if(await page.locator('#panel[open]').isVisible())throw error;
    await page.locator('#interact').click();
    await opened().waitFor({state:'visible',timeout:8000});
  }
}
try{
  await page.addInitScript(raw=>{
    if(!sessionStorage.getItem('fixture-loaded')){
      localStorage.setItem('namsae.garden.v1',raw);sessionStorage.setItem('fixture-loaded','1');
    }
  },JSON.stringify(fixture));
  await page.goto(base+'#/garden',{waitUntil:'domcontentloaded'});await ready();await visitTree();
  if(!resume){
    await cmd('olive-buy').click();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('namsae.garden.v1')).extensions.oliveTerrace?.owned===true);
  }
  const initial=await saved();
  if(!resume){
    assert.equal(initial.farm.coins,fixture.farm.coins-OLIVE_LAND_PRICE);
    trace.initial={game:initial.farm.elapsed,coins:initial.farm.coins,stock:initial.extensions.basket.stock.olive};
  }
  const t0=trace.initial.game;
  let expectedWallet=initial.farm.coins,nextReload=(trace.reloaded.length+1)*8*DAY_SECONDS;
  const expectedStock={...initial.extensions.basket.stock.olive},harvests={...initial.extensions.oliveTerrace.harvests};
  await checkpoint();
  await cmd('close').click();
  while(true){
    await sleep(45000);
    await visitTree();
    const state=await saved(),game=state.farm.elapsed,age=game-t0;
    assert.ok(state.extensions.oliveTerrace.owned);
    assert.equal(state.farm.coins,expectedWallet);
    assert.deepEqual(state.extensions.basket.stock.olive,expectedStock);
    const {day,season,year:yearNumber}=getConditions(state.farm,'coast');
    const label=await page.locator('#panel-body h3').first().innerText();
    trace.visits.push({wall:new Date().toISOString(),game,day,season,year:yearNumber,label});
    const ripe=await cmd('olive-pick-ripe').isVisible(),green=await cmd('olive-pick-green').isVisible();
    const grade=ripe?'ripe':green&&trace.picks.length%2===0?'green':null;
    if(grade){
      const mode=trace.picks.length%3===0?'store':'sell';
      if(state.extensions.basket.mode!==mode)await cmd('basket-mode',mode).click();
      await cmd('olive-pick-'+grade).click();
      harvests[grade]+=OLIVE_YIELD;
      if(mode==='store')expectedStock[grade]+=OLIVE_YIELD;
      else expectedWallet+=OLIVE_YIELD*OLIVE.varieties[grade].unitValue;
      await page.waitForFunction(({grade,count})=>JSON.parse(localStorage.getItem('namsae.garden.v1')).extensions.oliveTerrace.harvests[grade]===count,{grade,count:harvests[grade]});
      const after=await saved();
      assert.equal(after.farm.coins,expectedWallet);
      assert.deepEqual(after.extensions.basket.stock.olive,expectedStock);
      trace.picks.push({game:after.farm.elapsed,day,grade,mode,coins:expectedWallet,stock:{...expectedStock}});
    }else if(await cmd('olive-water').isVisible())await cmd('olive-water').click();
    assert.deepEqual(trace.errors,[]);
    await cmd('close').click();
    if(age>=nextReload){
      const before=await saved();
      await page.reload({waitUntil:'domcontentloaded'});await ready();await visitTree();
      const after=await saved();
      assert.deepEqual(after.extensions.oliveTerrace.harvests,before.extensions.oliveTerrace.harvests);
      assert.deepEqual(after.extensions.basket.stock.olive,expectedStock);assert.equal(after.farm.coins,expectedWallet);
      trace.reloaded.push({game:after.farm.elapsed,season,picks:trace.picks.length});nextReload+=8*DAY_SECONDS;
      await cmd('close').click();
    }
    if(existsSync(dir+'/olive-year-yield')){
      const garden=await portableSnapshot();
      trace.breaks.push({at:new Date().toISOString(),game:garden.farm.elapsed});
      await writeFile(checkpointPath+'.tmp',JSON.stringify({trace,garden}));
      await rename(checkpointPath+'.tmp',checkpointPath);break;
    }
    const resumeGarden=await portableSnapshot();
    await writeFile(dir+'/olive-year-resume.json.tmp',JSON.stringify({trace,garden:resumeGarden}));
    await rename(dir+'/olive-year-resume.json.tmp',dir+'/olive-year-resume.json');
    await checkpoint();
    if(age>=year){
      trace.finished=new Date().toISOString();trace.gameSeconds=age;
      assert.equal(new Set(trace.visits.map(v=>v.season)).size,4);
      assert.ok(trace.picks.some(p=>p.grade==='green')&&trace.picks.some(p=>p.grade==='ripe'));
      assert.ok(trace.visits.some(v=>v.label.includes('겨울')));
      await writeFile(checkpointPath+'.tmp',JSON.stringify({trace,garden:resumeGarden}));
      await rename(checkpointPath+'.tmp',checkpointPath);break;
    }
  }
}catch(e){
  trace.errors.push(String(e.stack));
  if(!page.isClosed()){
    trace.screen=(await page.locator('body').innerText({timeout:2000}).catch(()=>'')).slice(-1200);
    await page.screenshot({path:dir+'/olive-year-failure.png',timeout:5000}).catch(()=>{});
  }
  process.exitCode=1;
}finally{
  await checkpoint();
  console.log(JSON.stringify({visits:trace.visits.length,picks:trace.picks.length,reloads:trace.reloaded.length,errors:trace.errors,screen:trace.screen}));
  await browser.close();
}
