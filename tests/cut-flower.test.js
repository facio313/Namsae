import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFarm,DAY_SECONDS,getConditions} from '../src/farm.js';
import {restoreBorders} from '../src/flower-borders.js';
import {SEASON_DAYS} from '../src/seasons.js';
import {flowerVaseCard,rainGardenPanel} from '../src/rain-garden-ui.js';
import {createSaveSlot,exportGame,parseGameFile,prepareSaveSnapshot,SAVE_KEY} from '../src/save-game.js';
import {advanceRainGarden,rainGardenView,restoreRainGarden,serializeRainGarden,workRainGarden,
  cutStemView,workFlowerVase} from '../src/rain-garden.js';

function garden(){
  const farm=createFarm(),borders=restoreBorders(null,farm),state=restoreRainGarden(null,farm);
  const work=(cmd,i=0,id='',rev=state.revision)=>workRainGarden(state,farm,borders,cmd,i,id,rev);
  const vase=(cmd,rev=state.revision)=>workFlowerVase(state,farm,cmd,rev);
  const tick=t=>{farm.elapsed+=t;advanceRainGarden(state,farm);};
  farm.coins=28;assert.ok(work('build').ok);assert.ok(work('plant',0,'iris').ok);assert.ok(work('plant',1,'daisy').ok);
  return {farm,borders,state,work,vase,tick};
}

test('one flowering stem travels from its bed and leaves the original perennial to regrow in its season',()=>{
  const {farm,state,work,vase,tick}=garden();
  assert.equal(work('cut',0).ok,false);assert.equal(vase('arrange').ok,false);
  tick(SEASON_DAYS*DAY_SECONDS);assert.equal(rainGardenView(state,farm).beds[0].stage,'bloom');
  const rev=state.revision,plantedAt=state.beds[0].plant.plantedAt;
  const other=structuredClone(state.beds[1]),coins=farm.coins;
  assert.equal(work('cut',1).ok,false);assert.ok(work('cut',0).ok);
  const stem=structuredClone(state.carriedStem);
  assert.deepEqual(stem,{species:'iris',bed:0,cutAt:farm.elapsed,cutRevision:rev+1});
  assert.equal(work('cut',0,'',rev).ok,false);assert.equal(work('cut',0).ok,false);
  assert.deepEqual(state.beds[1],other);assert.equal(state.beds[0].plant.plantedAt,plantedAt);
  assert.equal(rainGardenView(state,farm).beds[0].stage,'leaf');assert.equal(work('divide').ok,false);
  const g=state.beds[0].plant.growth;
  assert.ok(work('lift').ok);tick(90);assert.equal(state.bench.growth,g);
  assert.ok(work('replant',0).ok);assert.equal(state.beds[0].plant.growth,g);
  const display=()=>cutStemView(state.vaseStem,farm);
  assert.ok(vase('arrange').ok);assert.equal(state.carriedStem,null);assert.deepEqual(state.vaseStem,stem);
  assert.equal(vase('arrange').ok,false);assert.equal(display().status,'fresh');
  assert.equal(display().source,'낮은 물받이');assert.equal(display().day,getConditions({elapsed:stem.cutAt},'meadow').day);
  const oneSecond=structuredClone(state),oneFarm=structuredClone(farm);
  tick(DAY_SECONDS*3-90);
  while(oneFarm.elapsed<farm.elapsed){oneFarm.elapsed++;advanceRainGarden(oneSecond,oneFarm);}
  assert.deepEqual(oneSecond,state);assert.equal(display().status,'wilted');assert.equal(display().hoursLeft,0);
  assert.equal(rainGardenView(state,farm).beds[0].stage,'bloom');assert.equal(farm.coins,coins);
  assert.deepEqual(state.vaseStem,stem);
  tick(SEASON_DAYS*DAY_SECONDS);
  assert.equal(work('cut',0).ok,false);assert.ok(work('cut',1).ok);
  assert.equal(work('cut',1).ok,false);
  const daisy=structuredClone(state.carriedStem),ticket=state.revision;
  assert.ok(vase('arrange').ok);assert.deepEqual(state.vaseStem,daisy);assert.equal(state.carriedStem,null);
  assert.equal(vase('clear',ticket).ok,false);assert.equal(cutStemView(state.vaseStem,farm).source,'볕 드는 둑');
  assert.ok(vase('clear').ok);assert.equal(vase('clear').ok,false);assert.equal(state.vaseStem,null);
});

test('empty v1 vases migrate, carried stems survive JSON transport, future or malformed displays retain exact originals',()=>{
  const {farm,state,work,vase,tick}=garden();
  const old=structuredClone(state);old.version=1;delete old.carriedStem;delete old.vaseStem;
  const migrated=restoreRainGarden(old,farm);assert.equal(migrated.carriedStem,null);assert.equal(migrated.vaseStem,null);
  assert.deepEqual(migrated.beds,state.beds);
  tick(SEASON_DAYS*DAY_SECONDS);assert.ok(work('cut').ok);
  assert.deepEqual(restoreRainGarden(JSON.parse(JSON.stringify(serializeRainGarden(state))),farm),state);
  farm.regionId='coast';assert.equal(vase('arrange').ok,false);farm.regionId='meadow';
  assert.ok(vase('arrange').ok);
  assert.deepEqual(restoreRainGarden(JSON.parse(JSON.stringify(serializeRainGarden(state))),farm),state);
  for(const raw of [{...state,version:9},{...state,carriedStem:state.vaseStem},{...state,vaseStem:{species:'iris',bed:3,cutAt:farm.elapsed}},
    {...state,vaseStem:{species:'daisy',bed:0,cutAt:farm.elapsed+1}}]){
    const locked=restoreRainGarden(raw,farm);assert.ok(rainGardenView(locked,farm).locked);
    assert.equal(workFlowerVase(locked,farm,'clear',locked.revision).ok,false);
    assert.deepEqual(serializeRainGarden(locked),raw);
  }
});

test('at the precise season change the first visible rebloom is already recorded for division or another cutting',()=>{
  const {state,farm,work,vase,tick}=garden();
  tick(2*SEASON_DAYS*DAY_SECONDS-84-10);assert.ok(work('cut').ok);assert.ok(vase('arrange').ok);
  tick((4*SEASON_DAYS*DAY_SECONDS)-(SEASON_DAYS*DAY_SECONDS)+10);
  assert.equal(getConditions(farm).seasonDay,1);assert.equal(getConditions(farm).hour,0);
  const iris=rainGardenView(state,farm).beds[0];assert.equal(iris.stage,'bloom');assert.equal(iris.canDivide,true);
  assert.ok(iris.plant.flowered);assert.ok(work('cut').ok);
});

test('the existing garden and cottage exhibit pass a real stem through the save file and its physical actions',async()=>{
  const {farm,borders,state,tick}=garden(),scene={place:{id:'rainGarden'}};
  const walks=[],ctx={changed(){},close(){},refresh(){},hint(){}};
  const panel=rainGardenPanel({farm,borders,scene,rainGarden:state,goShelf(...args){walks.push(args);}});
  assert.match(flowerVaseCard(state,farm),/빈 화병/);assert.doesNotMatch(panel.render(),/한 줄기 자르기/);
  tick(SEASON_DAYS*DAY_SECONDS);assert.match(panel.render(),/꽃창포 한 줄기 자르기/);
  panel.handle('rain-cut',`0//${state.revision}`,ctx);
  assert.match(panel.render(),/손에 든 꽃창포/);assert.match(panel.render(),/오두막 화병으로 걸어가기/);
  panel.handle('rain-vase-walk',`0//${state.revision}`,ctx);assert.deepEqual(walks,[[true,'cottage-exhibit']]);
  panel.handle('vase-arrange',String(state.revision),ctx);assert.ok(state.carriedStem);
  scene.place.id='cottage-exhibit';scene.indoor=true;scene.building='cottage';
  assert.match(flowerVaseCard(state,farm),/꽃창포 한 줄기 꽂기/);
  panel.handle('vase-arrange',String(state.revision),ctx);assert.equal(state.carriedStem,null);
  assert.match(flowerVaseCard(state,farm),/낮은 물받이에서 1년 차 여름 1일에 자름/);
  const old=readFileSync(new URL('../src/gardens/spring-harvest.json',import.meta.url),'utf8');
  const {data}=parseGameFile(old);data.farm=farm;data.extensions.rainGarden=serializeRainGarden(state);
  const file=exportGame(data);assert.ok(file.ok,file.message);const imported=parseGameFile(file.text);assert.ok(imported.ok,imported.message);
  assert.deepEqual(restoreRainGarden(imported.data.extensions.rainGarden,imported.data.farm),state);
  const records=new Map(),storage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)};
  const slot=createSaveSlot({storage,withLock:work=>work(),makeWorker:()=>({postMessage({id,snapshot}){
    const copy=structuredClone(snapshot);setImmediate(()=>this.onmessage({data:{id,result:prepareSaveSnapshot(copy)}}));
  }})});
  const savedGarden=()=>JSON.parse(storage.getItem(SAVE_KEY)).extensions.rainGarden;
  assert.equal((await slot.save(data)).revision,1);assert.equal(savedGarden().vaseStem.species,'iris');
  tick(3*DAY_SECONDS);assert.match(flowerVaseCard(state,farm),/시든 줄기/);
  scene.place.id='cottage-shelf';panel.handle('vase-clear',String(state.revision),ctx);assert.ok(state.vaseStem);
  scene.place.id='cottage-exhibit';panel.handle('vase-clear',String(state.revision),ctx);assert.equal(state.vaseStem,null);
  const saving=slot.save(data);assert.equal(savedGarden().vaseStem.species,'iris');
  assert.equal((await saving).revision,2);assert.deepEqual(restoreRainGarden(slot.load().data.extensions.rainGarden,farm),state);
});
