import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,DAY_SECONDS} from '../src/farm.js';
import {restoreBorders} from '../src/flower-borders.js';
import {gatherBed,restoreBasket,sellStored} from '../src/harvest-basket.js';
import {advanceRainGarden,cutStemView,rainGardenView,restoreRainGarden,serializeRainGarden,workRainGarden,workFlowerVase} from '../src/rain-garden.js';
import {rainGardenPanel} from '../src/rain-garden-ui.js';

function plot(){
  const farm=createFarm(),borders=restoreBorders(null,farm),state=restoreRainGarden(null,farm);
  const act=(name,i=0,choice='',rev=state.revision)=>workRainGarden(state,farm,borders,name,i,choice,rev);
  const view=()=>rainGardenView(state,farm),next=t=>{farm.elapsed=t;advanceRainGarden(state,farm);};
  return {farm,borders,state,act,view,next};
}

test('a paid third shelf accepts one real division while both established crowns and the open vase survive',()=>{
  const {farm,state,act,view,next,borders}=plot();
  farm.coins=39;assert.equal(view().extensionPrice,null);assert.equal(act('expand').ok,false);
  assert.ok(act('build').ok);assert.ok(act('plant',0,'iris').ok);assert.ok(act('plant',1,'daisy').ok);
  assert.equal(view().extensionPrice,12);assert.equal(act('expand').ok,false);assert.equal(farm.coins,11);
  assert.equal(act('plant',2,'iris').ok,false);next(8*DAY_SECONDS);assert.ok(act('cut',0).ok);
  assert.ok(workFlowerVase(state,farm,'arrange',state.revision).ok);const displayed=structuredClone(state.vaseStem);
  next(16*DAY_SECONDS);const mothers=state.beds.map(b=>b.plant),unchanged=structuredClone(state.beds);
  const basket=restoreBasket({mode:'store'});assert.ok(gatherBed(basket,borders,farm,0,0).ok);assert.equal(farm.coins,11);
  assert.equal(sellStored(basket,farm,'carrot','standard',1,basket.revision).coins,3);
  const rev=state.revision;assert.ok(act('expand').ok);assert.equal(farm.coins,2);
  assert.equal(view().extensionPrice,null);assert.equal(view().beds[2].name,'반그늘 돌단');
  assert.deepEqual(state.beds.slice(0,2),unchanged);assert.equal(state.irises,0);assert.equal(borders.seedlings.daisy,0);
  assert.equal(act('expand',0,'',rev).ok,false);assert.equal(act('expand').ok,false);assert.equal(farm.coins,2);
  assert.equal(act('divide-into',1,'0').ok,false);assert.equal(act('divide-into',1,'1').ok,false);
  assert.ok(act('divide-into',1,'2').ok);assert.equal(state.beds[1].plant,mothers[1]);assert.equal(state.beds[0].plant,mothers[0]);
  assert.equal(state.beds[1].plant.plantedAt,0);assert.ok(state.beds[1].plant.growth<1000);
  assert.equal(state.beds[2].plant.plantedAt,farm.elapsed);assert.equal(state.beds[2].plant.growth,0);assert.equal(state.divisions,1);
  assert.equal(act('divide-into',1,'2').ok,false);assert.equal(borders.seedlings.daisy,0);
  next(18*DAY_SECONDS);assert.equal(view().beds[2].stage,'bloom');assert.ok(act('cut',2).ok);
  assert.equal(cutStemView(state.carriedStem,farm).source,'반그늘 돌단');assert.deepEqual(state.vaseStem,displayed);
  assert.deepEqual(restoreRainGarden(JSON.parse(JSON.stringify(serializeRainGarden(state))),farm),state);
  const child=state.beds[2].plant;assert.ok(act('move',2,'0').ok);assert.equal(state.beds[0].plant,child);
  assert.ok(act('lift',2).ok);assert.equal(state.bench,mothers[0]);assert.ok(act('replant',2).ok);
  assert.equal(state.beds[2].plant,mothers[0]);assert.equal(act('move',2,'2').ok,false);
  assert.equal(act('move',2,'nope').ok,false);assert.equal(act('move',2,'').ok,false);
  assert.equal(farm.coins,2);assert.equal(basket.stock.carrot.standard,0);
});

test('v1/v2 gardens stay two beds wide and future or inconsistent expansions preserve their original save',()=>{
  const {farm,state,act,next}=plot();farm.coins=50;act('build');act('plant',0,'iris');next(8*DAY_SECONDS);act('cut',0);
  const v2={...structuredClone(state),version:2},v1={...v2,version:1};delete v1.vaseStem;delete v1.carriedStem;
  const legacy=restoreRainGarden(v1,farm),withFlower=restoreRainGarden(v2,farm);
  assert.deepEqual(legacy.beds,state.beds);assert.equal(legacy.carriedStem,null);assert.deepEqual(withFlower.carriedStem,state.carriedStem);
  assert.equal(rainGardenView(withFlower,farm).extensionPrice,12);
  for(const bad of [{...v2,version:4},{...v2,carriedStem:{...v2.carriedStem,bed:2}},
    {...state,owned:false,beds:[...state.beds,{moisture:480,plant:null}]},{...v2,beds:[...v2.beds,{moisture:480,plant:null}]}]){
    const locked=restoreRainGarden(bad,farm);assert.equal(rainGardenView(locked,farm).locked,true);
    assert.equal(rainGardenView(locked,farm).extensionPrice,null);assert.deepEqual(serializeRainGarden(locked),bad);
  }
});

test('the local sign offers the paid bed once and names every destination when a third bed exists',()=>{
  const {farm,state,borders,act,next}=plot();farm.coins=39;act('build');act('plant',0,'iris');act('plant',1,'daisy');
  const scene={place:{id:'rainGarden'}},panel=rainGardenPanel({farm,borders,rainGarden:state,scene});
  const ctx={changed(){},hint(){},refresh(){}};
  assert.match(panel.render(),/data-cmd="rain-expand"[^>]+disabled[^>]*>12동전/);assert.doesNotMatch(panel.render(),/aria-label="반그늘 돌단"/);
  farm.coins=12;scene.place.id='apiary';panel.handle('rain-expand','0//'+state.revision,ctx);assert.equal(farm.coins,12);
  scene.place.id='rainGarden';panel.handle('rain-expand','0//'+state.revision,ctx);assert.equal(farm.coins,0);
  next(8*DAY_SECONDS);const ui=panel.render();assert.match(ui,/aria-label="반그늘 돌단"/);assert.doesNotMatch(ui,/data-cmd="rain-expand"/);
  assert.match(ui,/바깥 포기 나눠 반그늘 돌단에 심기/);assert.match(ui,/볕 드는 둑 포기와 자리 바꾸기/);
  panel.handle('rain-divide-into','0/2/'+state.revision,ctx);assert.equal(state.beds[2].plant.species,'iris');
});
