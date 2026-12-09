import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFarm} from '../src/farm.js';
import {restoreBasket,sellStored} from '../src/harvest-basket.js';
import {POTATO_LAND_PRICE,restorePotatoes,serializePotatoes,potatoView,workPotatoes,advancePotatoes} from '../src/potato-field.js';
import {potatoPanel} from '../src/potato-field-ui.js';
import {exportGame,parseGameFile} from '../src/save-game.js';

function garden(){
  const farm=createFarm(),field=restorePotatoes(null,farm),basket=restoreBasket(null);
  return {farm,field,basket,work:(action,index=0,revision=field.revision)=>workPotatoes(field,farm,basket,index,action,revision),
    wait(seconds){farm.elapsed+=seconds;advancePotatoes(field,farm);}};
}
test('a player can reserve seed, sell both ways, and buy a second simultaneous ridge from two harvests',()=>{
  const g=garden(),{farm,field,basket,work,wait}=g;
  assert.equal(work('plant').ok,false);
  assert.ok(work('buy-seed').ok);assert.equal(farm.coins,7);
  for(let i=0;i<2;i++){
    assert.ok(work('plant').ok);
    assert.equal(work('hill').ok,false);
    wait(35);assert.equal(potatoView(field,0).canHill,true);
    assert.ok(work('hill').ok);assert.equal(work('hill').ok,false);
    assert.ok(work('water').ok);
    wait(91);assert.equal(potatoView(field,0).stage,'ripe');
    const prior=field.revision,coins=farm.coins;
    if(i===1)basket.mode='store';
    assert.deepEqual(work('reserve').quantity,4);
    assert.equal(work('reserve',0,prior).ok,false);
    assert.equal(field.seeds,1);
    if(i===0){assert.equal(farm.coins,coins+9);assert.equal(basket.stock.potato.standard,0);}
    else{assert.equal(basket.stock.potato.standard,3);assert.equal(farm.coins,coins);assert.ok(sellStored(basket,farm,'potato','standard',3,basket.revision).ok);}
  }
  assert.equal(field.harvested,8);assert.equal(farm.coins,25);
  assert.equal(work('plant',1).ok,false);assert.equal(work('buy-land',0).ok,false);
  assert.equal(work('buy-land',1).ok,true);assert.equal(farm.coins,25-POTATO_LAND_PRICE);
  assert.equal(work('buy-land',1).ok,false);
  assert.ok(work('plant',1).ok);assert.equal(work('buy-seed').ok,false);
  wait(35);assert.ok(work('hill',1).ok);assert.ok(work('water',1).ok);wait(91);
  basket.mode='sell';assert.ok(work('reserve',1).ok);
  assert.ok(work('plant',1).ok);assert.ok(work('buy-seed').ok);assert.ok(work('plant').ok);
  assert.ok(field.plots.every(p=>p.planted));
});

test('dry growth waits for water, rain can finish an unattended smaller crop, and long rests match individual ticks',()=>{
  const daily=garden(),stepped=garden();
  for(const g of [daily,stepped]){g.work('buy-seed');g.work('plant');}
  daily.wait(80);const stalled=daily.field.plots[0].growth;daily.wait(50);
  assert.equal(daily.field.plots[0].growth,stalled);
  assert.equal(potatoView(daily.field,0).dry,true);
  daily.farm.regionId='coast';daily.wait(700);
  for(let i=0;i<830;i++)stepped.wait(1);
  assert.deepEqual(daily.field,stepped.field);assert.equal(potatoView(stepped.field,0).stage,'ripe');
  assert.equal(daily.work('harvest').ok,false);daily.farm.regionId='meadow';
  assert.equal(daily.work('harvest').quantity,2);assert.equal(daily.field.seeds,0);
  daily.farm.elapsed=Number.MAX_SAFE_INTEGER-500;advancePotatoes(daily.field,daily.farm);
  assert.equal(daily.field.elapsed,daily.farm.elapsed);
});
test('insufficient money, full storage and stale input leave the whole harvest and reserve untouched',()=>{
  const {farm,field,basket,work,wait}=garden();
  assert.equal(work('buy-land',1).ok,false);assert.equal(farm.coins,12);
  assert.ok(work('buy-seed').ok);assert.ok(work('plant').ok);wait(830);
  const before=structuredClone(field);basket.mode='store';basket.stock.potato.standard=Number.MAX_SAFE_INTEGER;
  assert.equal(work('reserve').ok,false);assert.deepEqual(field,before);assert.equal(basket.revision,0);
  basket.mode='sell';farm.coins=Number.MAX_SAFE_INTEGER;
  assert.equal(work('harvest').ok,false);assert.deepEqual(field,before);
  farm.coins=0;assert.ok(work('reserve').ok);assert.equal(field.seeds,1);assert.equal(farm.coins,3);
});
test('portable saves predate the two potato landmarks and preserve live or unrecognized planting records',()=>{
  const file=readFileSync(new URL('../src/gardens/spring-harvest.json',import.meta.url),'utf8');
  const garden=parseGameFile(file);assert.equal(garden.ok,true);
  assert.equal(garden.data.fieldwork.places.meadow.potatoHome.seen,false);
  const {farm}=garden.data,field=restorePotatoes(null,farm),basket=restoreBasket(null);
  for(const action of ['buy-seed','plant'])assert.ok(workPotatoes(field,farm,basket,0,action,field.revision).ok);
  farm.elapsed+=33;advancePotatoes(field,farm);
  garden.data.extensions={...garden.data.extensions,potatoes:serializePotatoes(field)};
  const raw=exportGame(garden.data);assert.equal(raw.ok,true);
  const parsed=parseGameFile(raw.text);assert.deepEqual(restorePotatoes(parsed.data.extensions.potatoes,parsed.data.farm),field);
  const oldSeeds=structuredClone(parsed.data.farm.seeds),oldCoins=farm.coins;
  for(const unknown of [{...field,version:3,seeds:21},{...field,plots:[null,{}]},'future']){
    const preserved=restorePotatoes(unknown,farm);
    assert.equal(potatoView(preserved,0).locked,true);
    assert.equal(workPotatoes(preserved,farm,basket,0,'buy-seed',preserved.revision).ok,false);
    assert.deepEqual(serializePotatoes(preserved),unknown);assert.equal(farm.coins,oldCoins);
  }
  assert.deepEqual(farm.seeds,oldSeeds);
});
test('only the matching outdoor station can perform a displayed action',()=>{
  const {farm,field,basket}=garden(),scene={place:{id:'potatoAnnex'}},panel=potatoPanel({potatoes:field,farm,basket,scene});
  const events={changed(){},hint(){},refresh(){}};
  assert.match(panel.render(0),/씨감자 한 알 심기/);assert.match(panel.render(1),/곁이랑 매입/);
  panel.handle('potato-buy-seed','0',0,events);assert.equal(farm.coins,12);
  scene.place.id='potatoHome';panel.handle('potato-buy-seed','0',0,events);assert.equal(farm.coins,7);
  scene.indoor=true;panel.handle('potato-plant','1',0,events);assert.equal(field.plots[0].planted,false);
});

test('one stored potato becomes one seed after one game day without minting a seed or reversing a later sale',()=>{
  const {farm,field,basket,wait,work}=garden();
  basket.mode='store';basket.stock.potato.standard=2;
  const sprout=(rev,bRev)=>workPotatoes(field,farm,basket,0,'sprout',rev,bRev);
  const beforeBasket=basket.revision,beforeField=field.revision;
  assert.ok(sellStored(basket,farm,'potato','standard',1,basket.revision).ok);
  assert.equal(sprout(beforeField,beforeBasket).ok,false);
  assert.equal(basket.stock.potato.standard,1);assert.equal(field.sproutReadyAt,null);
  const acceptedBasket=basket.revision,coins=farm.coins;
  assert.ok(sprout(beforeField,acceptedBasket).ok);
  assert.equal(sprout(beforeField,acceptedBasket).ok,false);assert.equal(basket.stock.potato.standard,0);
  assert.equal(farm.coins,coins);assert.equal(field.seeds,0);assert.equal(field.harvested,0);
  assert.equal(sellStored(basket,farm,'potato','standard',1,acceptedBasket).ok,false);
  wait(239);assert.equal(field.seeds,0);
  const restored=restorePotatoes(structuredClone(serializePotatoes(field)),farm);
  wait(1);advancePotatoes(restored,farm);assert.deepEqual(restored,field);
  assert.equal(field.seeds,1);advancePotatoes(field,farm);assert.equal(field.seeds,1);
  assert.ok(work('plant').ok);assert.equal(field.seeds,0);assert.equal(field.sproutReadyAt,null);
  const legacy=structuredClone(field);delete legacy.sproutReadyAt;
  assert.equal(restorePotatoes(legacy,farm).sproutReadyAt,null);
});
