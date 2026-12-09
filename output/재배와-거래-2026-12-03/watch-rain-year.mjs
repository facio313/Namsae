// Use --check for a CPU-only preflight, --run for one real year, --pause to release WebKit.
// All runtime writes stay in the neighboring 빗물정원-사계절 directory.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {existsSync,readFileSync,writeFileSync,openSync,closeSync,fsyncSync,linkSync,renameSync,unlinkSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import {DAY_SECONDS,START_SECONDS,getConditions} from '../../src/farm.js';
import {SEASON_DAYS,YEAR_DAYS} from '../../src/seasons.js';
import {advanceRainGarden,cutStemView,pressedFlowerSpecimens,rainGardenView,restoreRainGarden,workFlowerVase,workRainGarden} from '../../src/rain-garden.js';
import {createSaveSlot,exportGame,parseGameFile,SAVE_KEY} from '../../src/save-game.js';

const dir=fileURLToPath(new URL('./빗물정원-사계절/',import.meta.url));
const project=fileURLToPath(new URL('../../',import.meta.url));
const startFile=join(dir,'시작정원.json'),manifest=join(dir,'진행.json'),lock=join(dir,'.실행중'),pauseFile=join(dir,'.멈춤요청');
const hash=text=>createHash('sha256').update(text).digest('hex');
const read=path=>readFileSync(path,'utf8');
const now=()=>new Date().toISOString();
const checkpointFile=i=>join(dir,'재개정원-'+i+'.json');

function atomic(path,text){
  const tmp=path+'.'+process.pid+'.tmp',fd=openSync(tmp,'w');
  try{writeFileSync(fd,text);fsyncSync(fd);}finally{closeSync(fd);}
  renameSync(tmp,path);
}
function checked(text){
  const file=parseGameFile(text);assert.ok(file.ok,file.message);
  const images=file.data.extensions?.photoAlbum?.entries??[];
  for(const entry of images)assert.match(entry.image,/^data:image\/(jpeg|webp);base64,/);
  return file.data;
}
function storageFrom(entries){
  const records=new Map(entries);
  return {get length(){return records.size;},key(i){return [...records.keys()][i]??null;},
    getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,String(v)),removeItem:k=>records.delete(k)};
}
function portableFrom(entries){
  const storage=storageFrom(entries);
  const slot=createSaveSlot({storage,withLock:work=>work()});
  const saved=slot.load();assert.ok(saved.ok,saved.message);
  const portable=exportGame(saved.data);assert.ok(portable.ok,portable.message);
  checked(portable.text);return portable.text;
}
function roots(data){
  const garden=restoreRainGarden(data.extensions.rainGarden,data.farm);
  const view=rainGardenView(garden,data.farm);
  assert.equal(data.farm.regionId,'meadow');assert.equal(view.locked,false);assert.equal(view.expanded,true);
  return view.beds.map(b=>({bed:b.name,species:b.plant?.species,plantedAt:b.plant?.plantedAt}));
}
function report(data){
  const f=data.farm,g=data.extensions.rainGarden,c=getConditions(f,'meadow');
  const v=rainGardenView(g,f);
  return {elapsed:f.elapsed,day:c.day,year:c.year,season:c.season,seasonDay:c.seasonDay,clock:[c.hour,c.minute],
    beds:v.beds.map(b=>({name:b.name,species:b.plant.species,stage:b.stage,growth:b.plant.growth,moisture:b.moisture,plantedAt:b.plant.plantedAt})),
    held:cutStemView(g.carriedStem,f),vase:cutStemView(g.vaseStem,f),drying:g.flowerPress?.active??null,specimens:pressedFlowerSpecimens(g),coins:f.coins,photos:data.extensions.photoAlbum?.entries?.length??0};
}
const first=checked(read(startFile)),start=first.farm.elapsed,startYear=getConditions(first.farm,'meadow').year;
const expectedRoots=roots(first),target=start+YEAR_DAYS*DAY_SECONDS;
function invariant(data){
  assert.equal(data.prefs.clockSpeed,'regular');
  assert.deepEqual(roots(data),expectedRoots);assert.equal(data.farm.coins,first.farm.coins);
  assert.equal(data.extensions.rainGarden.divisions,first.extensions.rainGarden.divisions);
}
function resume(){
  if(!existsSync(manifest))return {progress:{version:1,start,target,startYear,startedAt:null,events:{},elapsed:start,slot:null,complete:false},text:read(startFile)};
  const progress=JSON.parse(read(manifest));
  assert.equal(progress.start,start);assert.equal(progress.target,target);assert.ok([0,1].includes(progress.slot));
  const text=read(checkpointFile(progress.slot));
  assert.equal(hash(text),progress.sha256);const data=checked(text);invariant(data);assert.equal(data.farm.elapsed,progress.elapsed);
  return {progress,text};
}
function commit(progress,text){
  const data=checked(text);invariant(data);assert.ok(data.farm.elapsed>=progress.elapsed,'clock regressed');
  if(progress.photo){
    const photo=data.extensions.photoAlbum?.entries?.find(p=>p.id===progress.photo.id);
    assert.equal(photo&&hash(photo.image),progress.photo.sha256,'the in-game garden photo was not preserved');
  }
  const slot=progress.slot===0?1:0;
  atomic(checkpointFile(slot),text);
  Object.assign(progress,{slot,sha256:hash(text),elapsed:data.farm.elapsed,savedAt:now()});
  atomic(manifest,JSON.stringify(progress,null,2)+'\n');
  return data;
}
function ownerAlive(){
  if(!existsSync(lock))return false;
  const pid=Number(read(lock));if(!Number.isSafeInteger(pid)||pid<1)return false;
  try{process.kill(pid,0);return true;}catch(error){if(error.code==='ESRCH')return false;throw error;}
}
function commandPause(){
  if(!ownerAlive()){console.log('실행 중인 사계절 검증이 없습니다.');return;}
  atomic(pauseFile,read(lock));console.log('다음 확인 시 전체 정원을 보관하고 WebKit을 닫습니다.');
}
async function preflight(){
  invariant(first);const last=resume();checked(last.text);
  // An actual four-photo, portable garden becomes a split local slot. Restore its
  // portable photos even with one primary photo missing (the browser has a mirror).
  const fixture=checked(read(join(project,'src/gardens/spring-harvest.json')));
  const storage=storageFrom([]);const slot=createSaveSlot({storage,withLock:work=>work()});
  await slot.save(fixture);const local=JSON.parse(storage.getItem(SAVE_KEY));
  assert.equal(local.format,'namsae.garden.local');assert.ok(local.photoRefs.length);
  storage.removeItem(SAVE_KEY+'.photo.'+local.photoRefs[0][1]);
  const entries=Array.from({length:storage.length},(_,i)=>{const k=storage.key(i);return [k,storage.getItem(k)];});
  assert.deepEqual(checked(portableFrom(entries)).extensions.photoAlbum,fixture.extensions.photoAlbum);
  const model=structuredClone(first),farm=model.farm,garden=model.extensions.rainGarden,borders=model.extensions.borders;
  const observed=new Set();
  for(let at=start;at<=target;at+=8){
    farm.elapsed=at;advanceRainGarden(garden,farm);
    const c=getConditions(farm,'meadow'),tag=c.year+'/'+c.seasonId,view=rainGardenView(garden,farm);
    if(c.year===startYear+1&&c.seasonId==='summer'&&observed.has(tag)){
      if(!garden.flowerPress&&view.beds[0].canCut){
        assert.ok(workRainGarden(garden,farm,borders,'cut',0,'',garden.revision).ok);
        assert.ok(workFlowerVase(garden,farm,'press',garden.revision).ok);
      }else if(garden.flowerPress?.active&&farm.elapsed-garden.flowerPress.active.pressedAt>=DAY_SECONDS){
        assert.ok(workFlowerVase(garden,farm,'collect-press',garden.revision).ok);
      }
    }
    if(observed.has(tag))continue;
    if(['summer','autumn'].includes(c.seasonId)){
      const i=c.seasonId==='summer'?2:1;
      if(!view.beds[i].canCut)continue;
      assert.ok(workRainGarden(garden,farm,borders,'cut',i,'',garden.revision).ok);
      assert.ok(workFlowerVase(garden,farm,'arrange',garden.revision).ok);
    }else assert.ok(view.beds.every(b=>b.stage===(c.seasonId==='winter'?'dormant':'clump')));
    observed.add(tag);
  }
  assert.equal(observed.size,5);invariant(model);
  const [pressed]=pressedFlowerSpecimens(garden);assert.equal(pressed.bed,0);assert.equal(garden.vaseStem.bed,2);
  console.log(JSON.stringify({start,target,rootCount:expectedRoots.length,photoMirrorRoundTrip:local.photoRefs.length,
    modelSeasons:[...observed],modelPressed:pressed,resumeElapsed:last.progress.elapsed,complete:last.progress.complete},null,2));
}
function loadWebKit(){
  const require=createRequire(import.meta.url);
  if(process.env.PLAYWRIGHT_CORE_PATH)return require(process.env.PLAYWRIGHT_CORE_PATH).webkit;
  try{return require('playwright-core').webkit;}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}
  return require(join(homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core')).webkit;
}
async function captureStorage(page){
  const entries=await page.evaluate(key=>Object.keys(localStorage).filter(k=>k===key||k.startsWith(key+'.')).map(k=>[k,localStorage.getItem(k)]),SAVE_KEY);
  return portableFrom(entries);
}
function controls(page){
  const button=(name,scope=page)=>scope.getByRole('button',{name,exact:true});
  const interact=page.locator('#interact'),guide=page.locator('#cottage-guide');
  const close=async()=>{const b=page.locator('#panel [data-cmd="close"]');if(await b.isVisible())await b.click();};
  const near=label=>page.waitForFunction(x=>{const b=document.querySelector('#interact');return b&&!b.hidden&&b.innerText.includes(x);},label);
  async function leave(){
    await close();
    if(await guide.isVisible()){
      await guide.click();await page.locator('[data-cmd="cottage-walk"][data-id="cottage-door"]').click();
      await guide.waitFor({state:'hidden'});
    }
  }
  async function garden(){
    await leave();
    await page.waitForFunction(()=>!document.querySelector('#game').classList.contains('in-cottage'));
    if(!await interact.isVisible()||!(await interact.innerText()).includes('빗물정원')){
      await page.locator('summary[aria-label="정원 메뉴 더보기"]').click();
      await button('현재 지역 지도').click();await page.locator('[data-cmd="walk-landmark"][data-id="rainGarden"]').click();await near('빗물정원');
    }
    const shelf=page.getByRole('region',{name:'반그늘 돌단'});
    for(let attempt=0;attempt<3;attempt++){
      if(await shelf.isVisible())return;
      await near('빗물정원');await interact.click();
      try{await shelf.waitFor({timeout:5000});return;}
      catch(error){
        const debug=await page.evaluate(()=>({at:document.querySelector('#interact')?.innerText,panel:document.querySelector('#panel')?.innerText?.slice(0,140),room:document.querySelector('#game')?.className}));
        console.warn('garden interaction still pending',JSON.stringify(debug));
        if(attempt===2)throw error;
        await close();await page.locator('summary[aria-label="정원 메뉴 더보기"]').click();
        await button('현재 지역 지도').click();await page.locator('[data-cmd="walk-landmark"][data-id="rainGarden"]').click();
      }
    }
  }
  async function exhibit(){
    await close();
    if(await guide.isVisible()){
      if(await interact.isVisible()&&(await interact.innerText()).includes('전시대'))await interact.click();
      else{await guide.click();await page.locator('[data-cmd="cottage-walk"][data-id="cottage-exhibit"]').click();}
    }else{
      await garden();const walk=button('오두막 화병으로 걸어가기');
      if(await walk.isVisible())await walk.click();
      else{
        await close();await page.locator('summary[aria-label="정원 메뉴 더보기"]').click();
        await button('현재 지역 지도').click();await page.locator('[data-cmd="walk-landmark"][data-id="cottage"]').click();
        await near('오두막');await interact.click();await page.locator('[data-cmd="enter-cottage"]').click();
        await guide.waitFor();await guide.click();await page.locator('[data-cmd="cottage-walk"][data-id="cottage-exhibit"]').click();
      }
    }
    const card=page.locator('section.specimen').filter({has:page.getByRole('heading',{name:'한 송이 화병'})});await card.waitFor();return card;
  }
  async function exportUI(){
    await close();await page.locator('#hud nav [data-panel="book"]').click();
    const save=page.locator('[data-cmd="book-tab"][data-id="save"]');
    if(!await save.isVisible())await page.locator('.book-index-toggle').click();
    await save.click();const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-cmd="export-file"]').click()]);
    const text=read(await download.path());checked(text);await download.delete();await close();return text;
  }
  return {button,close,garden,exhibit,exportUI,
    ready:async()=>{await page.locator('#loading').waitFor({state:'hidden',timeout:155000});await page.locator('#hud nav [data-panel="book"]').waitFor({state:'visible'});},
    snapshot:(name)=>page.screenshot({path:join(dir,name+'.png'),timeout:65000})};
}

async function singleSession(progress,text){
  const {preview}=await import('vite');
  const server=await preview({root:project,logLevel:'error',preview:{host:'127.0.0.1',port:0,strictPort:true,open:false}});
  const origin='http://127.0.0.1:'+server.httpServer.address().port;
  let browser,page,anchor=performance.now(),halt=false,crashed=false;
  const stop=()=>{halt=true;};
  process.on('SIGTERM',stop);process.on('SIGINT',stop);
  let clockReading={elapsed:progress.elapsed,wall:performance.now()};
  const errors=[];
  try{
    browser=await loadWebKit().launch({headless:true});
    const context=await browser.newContext({viewport:{width:960,height:720},deviceScaleFactor:.65,acceptDownloads:true});
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      return url.origin===origin||['data:','blob:'].includes(url.protocol)?route.continue():route.abort();
    });
    await context.addInitScript(({origin,key,text})=>{
      if(location.origin===origin&&!localStorage.getItem(key))localStorage.setItem(key,text);
    },{origin,key:SAVE_KEY,text});
    page=await context.newPage();page.setDefaultTimeout(90000);
    page.on('pageerror',e=>{errors.push(e.message);console.error('page error',e.message);});
    page.on('crash',()=>{crashed=true;});
    await page.goto(origin+'/#/garden');const ui=controls(page);await ui.ready();
    const state=async()=>page.evaluate(key=>{
      const f=JSON.parse(localStorage.getItem(key));
      return {farm:{regionId:f.farm.regionId,elapsed:f.farm.elapsed,coins:f.farm.coins},prefs:f.prefs,extensions:{rainGarden:f.extensions.rainGarden}};
    },SAVE_KEY);
    const persisted=rev=>page.waitForFunction(({key,rev})=>JSON.parse(localStorage.getItem(key)).extensions.rainGarden.revision>=rev,{key:SAVE_KEY,rev});
    async function store(portable){
      const t=performance.now();progress.activeMs=(progress.activeMs??0)+(t-anchor);anchor=t;
      const saved=commit(progress,portable??await captureStorage(page));return saved;
    }
    async function milestone(id,data,extra={}){
      if(progress.events[id])return;
      const full=checked(data);
      progress.events[id]={at:now(),...report(full),...extra};await store(data);
      console.log(id,full.farm.elapsed,progress.events[id].season+' '+progress.events[id].seasonDay+'일');
    }
    async function arrange(id,species,index){
      let current=await state(),g=current.extensions.rainGarden;
      const seasonStart=id==='summer'?start:id==='autumn'?((startYear-1)*YEAR_DAYS+2*SEASON_DAYS)*DAY_SECONDS-START_SECONDS:
        (startYear*YEAR_DAYS+SEASON_DAYS)*DAY_SECONDS-START_SECONDS;
      const matches=s=>s&&s.species===species&&s.bed===index&&s.cutAt>=seasonStart;
      if(!matches(g.vaseStem)){
        if(!matches(g.carriedStem)){
          assert.equal(g.carriedStem,null);const view=rainGardenView(g,current.farm).beds[index];if(!view.canCut)return false;
          await ui.garden();const bed=page.getByRole('region',{name:view.name});
          const flower=species==='iris'?'꽃창포':'구절초';await ui.button(flower+' 한 줄기 자르기',bed).click();
          await persisted(g.revision+1);current=await state();g=current.extensions.rainGarden;assert.ok(matches(g.carriedStem));
          assert.equal(g.beds[index].plant.growth,600);await store();
        }
        const card=await ui.exhibit();
        const held=cutStemView(g.carriedStem,current.farm),old=cutStemView(g.vaseStem,current.farm);
        const label=old?old.name+' 거두고 '+held.name+' 꽂기':held.name+' 한 줄기 꽂기';
        assert.ok((await card.innerText()).includes(held.source));
        await ui.button(label,card).click();await persisted(g.revision+1);
        assert.ok(matches((await state()).extensions.rainGarden.vaseStem));
        assert.ok((await card.innerText()).includes(held.date));
        await ui.close();await ui.snapshot({summer:'여름-꽃창포-전시',autumn:'가을-구절초-전시',nextSummer:'이듬해-꽃창포-전시'}[id]);
        await store();
      }
      if(id==='autumn'){
        await page.reload();await ui.ready();const restored=await state();
        assert.ok(matches(restored.extensions.rainGarden.vaseStem));invariant(restored);
        const card=await ui.exhibit();assert.match(await card.innerText(),/구절초/);await ui.close();
      }
      await ui.garden();await ui.close();
      await milestone(id,await ui.exportUI(),{cutBed:index,restoredInRoom:id==='autumn'});
      return true;
    }
    async function pressFlower(){
      let current=await state(),g=current.extensions.rainGarden;
      assert.ok(g.vaseStem?.species==='iris'&&g.vaseStem.bed===2);
      if(!g.flowerPress?.specimens.iris){
        if(!g.flowerPress?.active){
          if(!g.carriedStem){
            if(!rainGardenView(g,current.farm).beds[0].canCut)return;
            await ui.garden();const bed=page.getByRole('region',{name:'낮은 물받이'});
            await ui.button('꽃창포 한 줄기 자르기',bed).click();await persisted(g.revision+1);
            current=await state();g=current.extensions.rainGarden;await store();
          }
          assert.equal(g.carriedStem.bed,0);assert.equal(g.carriedStem.species,'iris');
          const offlineStart=await ui.exportUI();assert.equal(checked(offlineStart).extensions.rainGarden.carriedStem.bed,0);
          atomic(join(dir,'말리기-전-실제-절화정원.json'),offlineStart);
          await ui.exhibit();await page.locator('[data-cmd="vase-press"]').click();await persisted(g.revision+1);
          current=await state();g=current.extensions.rainGarden;
        }
        assert.equal(g.flowerPress.active.stem.bed,0);
        if(!progress.events.pressStarted){
          await ui.close();await milestone('pressStarted',await ui.exportUI());
          await page.reload();await ui.ready();const restored=(await state()).extensions.rainGarden;
          assert.deepEqual(restored.flowerPress.active,g.flowerPress.active);
        }
        if(current.farm.elapsed-g.flowerPress.active.pressedAt<DAY_SECONDS)return;
        await ui.exhibit();await page.locator('[data-cmd="vase-collect-press"]').click();await persisted(g.revision+1);
        await store();
      }
      await ui.exhibit();await page.locator('[data-cmd="open-herbarium"]').click();
      const flowers=page.locator('.herbarium-flowers');await flowers.waitFor();
      const saved=await state(),specimen=pressedFlowerSpecimens(saved.extensions.rainGarden).find(f=>f.species==='iris');
      const label=await flowers.innerText();
      assert.ok(label.includes(specimen.name)&&label.includes(specimen.source)&&label.includes(specimen.date),label);
      assert.equal(specimen.bed,0);assert.equal(saved.extensions.rainGarden.vaseStem.bed,2);
      await page.locator('[data-herbarium-file]').waitFor({state:'visible'});await ui.snapshot('이듬해-첫-압화-표본첩');
      await page.locator('[data-cmd="herbarium-rain-garden"]').click();
      await page.getByRole('region',{name:'반그늘 돌단'}).waitFor();
      assert.equal(await page.locator('#cottage-guide').isVisible(),false);
      const field=await page.getByRole('region',{name:'낮은 물받이'}).innerText();assert.match(field,/꽃창포/);
      await ui.close();await milestone('pressed',await ui.exportUI(),{specimen,walkedBackToGarden:true});
    }
    async function observeSeason(id,expected){
      await ui.garden();const labels=[];
      for(const root of expectedRoots){
        const body=await page.getByRole('region',{name:root.bed}).innerText();
        assert.ok(body.includes(expected),body);assert.ok(!body.includes('한 줄기 자르기'),body);labels.push(root.bed);
      }
      await ui.close();if(id==='winter')await ui.snapshot('겨울-세-자리-휴면');
      await milestone(id,await captureStorage(page),{visibleStage:expected,verifiedBeds:labels});
    }
    if(!progress.startedAt)progress.startedAt=now();
    if(!progress.events.opened){
      await ui.garden();await ui.close();
      await page.locator('summary[aria-label="정원 메뉴 더보기"]').click();await ui.button('풍경 카메라').click();
      await page.locator('[data-photo="album"]').click();
      const initialPhotos=first.extensions?.photoAlbum?.entries?.length??0;
      await page.waitForFunction(({key,n})=>(JSON.parse(localStorage.getItem(key)).extensions.photoAlbum?.entries?.length??0)>n,{key:SAVE_KEY,n:initialPhotos});
      await page.locator('[data-photo="close"]').click();
      const active=await ui.exportUI(),inGame=checked(active);invariant(inGame);
      const photo=inGame.extensions.photoAlbum.entries.find(p=>!(first.extensions.photoAlbum?.entries??[]).some(old=>old.id===p.id));
      assert.ok(photo);progress.photo={id:photo.id,sha256:hash(photo.image)};
      atomic(join(dir,'본편-첫-내보내기.json'),active);
      await milestone('opened',active);await ui.garden();await ui.close();
    }
    let lastClockChange=performance.now();
    while(!halt&&!existsSync(pauseFile)){
      if(crashed)throw Error('WebKit page crashed');if(errors.length)throw Error(errors.join('; '));
      const current=await state(),f=current.farm;
      invariant(current);
      const t=performance.now(),delta=f.elapsed-clockReading.elapsed;
      assert.ok(delta>=0&&delta<=(t-clockReading.wall)/1000+13,'unexpected garden-clock jump: '+delta);
      if(delta){lastClockChange=t;clockReading={elapsed:f.elapsed,wall:t};}
      if(t-lastClockChange>140000)throw Error('Garden clock did not advance for 140 seconds on the visible page.');
      const c=getConditions(f,'meadow');
      if(c.year===startYear&&c.seasonId==='summer'&&!progress.events.summer)await arrange('summer','iris',2);
      else if(c.year===startYear&&c.seasonId==='autumn'&&!progress.events.autumn)await arrange('autumn','daisy',1);
      else if(c.year===startYear&&c.seasonId==='winter'&&!progress.events.winter)await observeSeason('winter','겨울 휴면');
      else if(c.year===startYear+1&&c.seasonId==='spring'&&!progress.events.spring)await observeSeason('spring','잎이 우거진 포기');
      else if(c.year===startYear+1&&c.seasonId==='summer'&&!progress.events.nextSummer)await arrange('nextSummer','iris',2);
      else if(c.year===startYear+1&&c.seasonId==='summer'&&!progress.events.pressed)await pressFlower();
      if(f.elapsed>=target){
        for(const key of ['opened','summer','autumn','winter','spring','nextSummer','pressStarted','pressed'])assert.ok(progress.events[key],key+' missing');
        const final=await ui.exportUI();invariant(checked(final));assert.ok(checked(final).farm.elapsed>=target);
        atomic(join(dir,'완주정원.json'),final);progress.complete=true;await milestone('finished',final);return;
      }
      if(f.elapsed-progress.elapsed>=DAY_SECONDS)await store();
      // Queries use the last normal autosave. The simulation remains open and visible between checks.
      await sleep(8000);
    }
    await ui.close();await store(await ui.exportUI());console.log('paused after portable checkpoint',progress.elapsed);
  }catch(error){
    if(page&&!page.isClosed()){
      const status=await page.evaluate(()=>({room:document.querySelector('#game')?.className,interaction:document.querySelector('#interact')?.innerText,panel:document.querySelector('#panel')?.innerText?.slice(0,190),title:document.title})).catch(()=>null);
      console.error('last UI before resume',JSON.stringify(status));
    }
    throw error;
  }finally{
    process.off('SIGTERM',stop);process.off('SIGINT',stop);
    await browser?.close();await new Promise(resolve=>server.httpServer.close(resolve));
    console.log('WebKit and local preview closed');
  }
}

async function run(){
  const claim=lock+'.'+process.pid;writeFileSync(claim,String(process.pid));
  try{
    try{linkSync(claim,lock);}catch(error){
      if(error.code!=='EEXIST')throw error;
      if(ownerAlive())throw Error('Another rain-garden observation is active.');
      unlinkSync(lock);linkSync(claim,lock);
    }
  }finally{unlinkSync(claim);}
  if(existsSync(pauseFile))unlinkSync(pauseFile);
  try{
    let last;
    for(let attempt=0;attempt<3;attempt++){
      const {progress,text}=resume();
      if(progress.complete){console.log('completed',progress.elapsed);return;}
      const index=hash(read(join(project,'dist/index.html')));
      if(progress.buildIndex)assert.equal(progress.buildIndex,index,'the verified build changed since the checkpoint');
      else progress.buildIndex=index;
      try{await singleSession(progress,text);return;}
      catch(error){
        last=error;console.error('attempt',attempt+1,'failed:',error.stack||error.message);
        if(existsSync(pauseFile))return;
        if(attempt<2)await sleep(5000);
      }
    }
    throw last;
  }finally{
    if(existsSync(pauseFile))unlinkSync(pauseFile);if(existsSync(lock)&&read(lock)===String(process.pid))unlinkSync(lock);
  }
}

async function offlinePress(){
  assert.ok(!ownerAlive(),'the annual WebKit run still owns this GPU slot');
  const text=read(join(dir,'말리기-전-실제-절화정원.json'));
  const initial=checked(text);invariant(initial);const held=initial.extensions.rainGarden.carriedStem;
  assert.equal(held.bed,0);assert.equal(held.species,'iris');
  const browser=await loadWebKit().launch({headless:true});
  try{
    const context=await browser.newContext({viewport:{width:900,height:660},deviceScaleFactor:.64,acceptDownloads:true});
    const external=[];
    // Leave local file navigation to WebKit. Its offline emulator rejects file:// main frames too.
    // Deny HTTP(S) itself and record any attempted outgoing origin.
    await context.route(/^https?:\/\//,route=>{
      external.push(new URL(route.request().url()).origin);return route.abort();
    });
    await context.addInitScript(({key,text})=>{
      if(location.protocol==='file:'&&!localStorage.getItem(key))localStorage.setItem(key,text);
    },{key:SAVE_KEY,text});
    const page=await context.newPage();page.setDefaultTimeout(90000);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(pathToFileURL(join(project,'dist/남새.html')).href+'#/garden',{timeout:155000});
    const ui=controls(page);await ui.ready();console.log('single file ready');await ui.exhibit();
    await page.locator('[data-cmd="vase-press"]').click();
    await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).extensions.rainGarden.flowerPress?.active?.stem?.bed===0,SAVE_KEY);
    const active=checked(await ui.exportUI());invariant(active);
    const readyAt=active.extensions.rainGarden.flowerPress.active.pressedAt+DAY_SECONDS;console.log('pressed',active.farm.elapsed,'ready at',readyAt);
    await page.reload();await ui.ready();const restored=checked(await captureStorage(page));
    assert.deepEqual(restored.extensions.rainGarden.flowerPress.active,active.extensions.rainGarden.flowerPress.active);
    await page.waitForFunction(({key,at})=>JSON.parse(localStorage.getItem(key)).farm.elapsed>=at,{key:SAVE_KEY,at:readyAt},{timeout:390000,polling:3000});
    await ui.exhibit();await page.locator('[data-cmd="vase-collect-press"]').click();
    await page.waitForFunction(key=>!!JSON.parse(localStorage.getItem(key)).extensions.rainGarden.flowerPress.specimens.iris,SAVE_KEY);
    await page.locator('[data-cmd="open-herbarium"]').click();
    const flowers=page.locator('.herbarium-flowers');await flowers.waitFor();
    const textAfter=await flowers.innerText();assert.match(textAfter,/꽃창포/);assert.match(textAfter,/낮은 물받이/);
    await page.locator('[data-herbarium-file]').waitFor({state:'visible'});
    await ui.snapshot('단일HTML-압화');const portable=await ui.exportUI();const end=checked(portable);invariant(end);
    assert.deepEqual(end.extensions.rainGarden.vaseStem,initial.extensions.rainGarden.vaseStem);
    assert.deepEqual(pressedFlowerSpecimens(end.extensions.rainGarden).map(s=>s.cutAt),[held.cutAt]);
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    atomic(join(dir,'단일HTML-압화-검증.json'),JSON.stringify({at:now(),file:'남새.html',external,errors,
      input:hash(text),activeElapsed:active.farm.elapsed,readyAt,end:report(end),portableHash:hash(portable)},null,2)+'\n');
    console.log('offline single-file harvest press verified',readyAt,end.farm.elapsed);
  }finally{await browser.close();console.log('Offline WebKit closed');}
}

const cmd=process.argv[2];
if(cmd==='--check')await preflight();
else if(cmd==='--run')await run();
else if(cmd==='--pause')commandPause();
else if(cmd==='--offline')await offlinePress();
else console.log('node watch-rain-year.mjs --check | --run | --pause | --offline');
