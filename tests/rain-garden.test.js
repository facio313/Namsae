import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFarm,DAY_SECONDS,getConditions} from '../src/farm.js';
import {restoreBorders,discoverBorderFlower,plantBorder} from '../src/flower-borders.js';
import {parseGameFile,exportGame} from '../src/save-game.js';
import {rainGardenPanel} from '../src/rain-garden-ui.js';
import {RAIN_GARDEN_PRICE,restoreRainGarden,serializeRainGarden,advanceRainGarden,rainGardenView,workRainGarden} from '../src/rain-garden.js';

function garden(){
  const farm=createFarm(),borders=restoreBorders(null,farm),state=restoreRainGarden(null,farm);
  const work=(cmd,i=0,id='',rev=state.revision)=>workRainGarden(state,farm,borders,cmd,i,id,rev);
  return {farm,borders,state,work};
}

test('a visited site purchases two shelves once and shares real daisy starts with the border nursery',()=>{
  const {farm,borders,state,work}=garden(),scene={place:{id:'springNursery'}};
  const panel=rainGardenPanel({farm,borders,rainGarden:state,scene}),ctx={changed(){},refresh(){},hint(){}};
  assert.match(panel.render(),/28동전/);assert.equal(work('build').ok,false);
  farm.coins=RAIN_GARDEN_PRICE;
  panel.handle('rain-build','0//0',ctx);assert.equal(farm.coins,RAIN_GARDEN_PRICE);
  scene.place.id='rainGarden';panel.handle('rain-build','0//0',ctx);panel.handle('rain-build','0//0',ctx);
  assert.equal(farm.coins,0);assert.equal(state.irises,1);assert.equal(borders.seedlings.daisy,1);
  assert.ok(discoverBorderFlower(borders,farm,'springNursery').ok);
  assert.ok(plantBorder(borders,farm,0,'daisy').ok);
  assert.ok(work('plant',1,'daisy').ok);assert.equal(borders.seedlings.daisy,0);
  assert.equal(work('plant',0,'daisy').ok,false);
  assert.ok(work('plant',0,'iris').ok);assert.equal(state.irises,0);
  assert.equal(work('divide').ok,false);
  const before=structuredClone(state);assert.equal(work('move',0,'',0).ok,false);assert.deepEqual(state,before);
});

test('rain fills a basin more deeply than its rim, and a moved or potted clump keeps age and growth',()=>{
  const {farm,state,work}=garden();farm.coins=30;
  work('build');work('plant',0,'daisy');work('plant',1,'iris');
  farm.elapsed=70;advanceRainGarden(state,farm);
  const daisy=structuredClone(state.beds[0].plant),iris=structuredClone(state.beds[1].plant);
  const moisture=state.beds.map(b=>b.moisture);assert.ok(moisture[0]>moisture[1]);
  work('move');assert.deepEqual(state.beds.map(b=>b.plant),[iris,daisy]);assert.deepEqual(state.beds.map(b=>b.moisture),moisture);
  work('lift',1);farm.elapsed+=36;advanceRainGarden(state,farm);
  assert.deepEqual(state.bench,daisy);assert.equal(state.beds[1].plant,null);
  work('replant',1);assert.deepEqual(state.beds[1].plant,daisy);
  const rainStart=2*DAY_SECONDS-84;
  farm.elapsed=rainStart+200;advanceRainGarden(state,farm);
  assert.equal(getConditions(farm).weatherId,'rain');
  assert.deepEqual(state.beds.map(b=>b.moisture),[1000,830]);
  assert.equal(work('water').ok,false);
});

test('a full year away and per-second gardening produce identical moisture, seasonal flowers, and reusable divisions',()=>{
  const {farm,borders,state,work}=garden();farm.coins=28;work('build');work('plant',0,'iris');work('plant',1,'daisy');
  const original=structuredClone(state);
  farm.regionId='coast';farm.elapsed=DAY_SECONDS*9;
  advanceRainGarden(state,farm);
  assert.equal(rainGardenView(state,farm).beds[0].stage,'bloom');
  assert.equal(rainGardenView(state,farm).beds[1].stage,'clump');
  assert.equal(work('divide').ok,false);
  farm.regionId='meadow';farm.elapsed=DAY_SECONDS*17;
  advanceRainGarden(state,farm);
  assert.equal(rainGardenView(state,farm).beds[1].stage,'bloom');
  const clock=structuredClone(farm);
  for(clock.elapsed=1;clock.elapsed<=farm.elapsed;clock.elapsed++)advanceRainGarden(original,clock);
  assert.deepEqual(original,state);
  const rev=state.revision;assert.ok(work('divide',1).ok);assert.equal(borders.seedlings.daisy,2);
  assert.equal(state.beds[1].plant,null);assert.equal(work('divide',1,'',rev).ok,false);
  assert.ok(work('plant',1,'daisy').ok);assert.equal(state.beds[1].plant.growth,0);assert.equal(borders.seedlings.daisy,1);
  farm.elapsed=DAY_SECONDS*25;advanceRainGarden(state,farm);
  assert.equal(rainGardenView(state,farm).beds[0].stage,'dormant');
  const winterGrowth=state.beds[1].plant.growth;farm.elapsed+=DAY_SECONDS;advanceRainGarden(state,farm);
  assert.equal(state.beds[1].plant.growth,winterGrowth);
  const fast=structuredClone(state);
  for(let i=0;i<3*32;i++){farm.elapsed+=DAY_SECONDS;advanceRainGarden(state,farm);}
  advanceRainGarden(fast,farm);assert.deepEqual(fast,state);
});

test('old garden files, growing clumps and a future garden record survive save import',()=>{
  const old=readFileSync(new URL('../src/gardens/spring-harvest.json',import.meta.url),'utf8');
  const parsed=parseGameFile(old);assert.equal(parsed.ok,true,parsed.message);
  const {data}=parsed,{farm}=data;
  assert.equal(data.fieldwork.places.meadow.rainGarden.seen,false);
  const state=restoreRainGarden(null,farm),borders=restoreBorders(data.extensions.borders,farm);
  const work=(action,i=0,id='')=>workRainGarden(state,farm,borders,action,i,id,state.revision);
  work('build');work('plant',1,'iris');farm.elapsed+=52;advanceRainGarden(state,farm);work('lift',1);
  data.extensions={...data.extensions,borders,rainGarden:serializeRainGarden(state)};
  const file=exportGame(data);assert.ok(file.ok,file.message);
  const reopened=parseGameFile(file.text);assert.ok(reopened.ok,reopened.message);
  assert.deepEqual(restoreRainGarden(reopened.data.extensions.rainGarden,reopened.data.farm),state);
  const future={version:4,beds:[]},locked=restoreRainGarden(future,farm);
  assert.ok(rainGardenView(locked,farm).locked);assert.equal(workRainGarden(locked,farm,borders,'build',0,'',0).ok,false);
  assert.deepEqual(serializeRainGarden(locked),future);
});
