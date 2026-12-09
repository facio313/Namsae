import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,plant,travel} from '../src/farm.js';
import {createJournal} from '../src/journal.js';
import {restoreBasket} from '../src/harvest-basket.js';
import {restoreArchive} from '../src/seed-archive.js';
import {restoreOrchard} from '../src/orchard.js';
import {restoreTransplant,liftSeedling,plantSeedling} from '../src/transplant.js';
import {restoreCoverCrops,sowCoverCrop,coverBlocksPlanting} from '../src/cover-crops.js';
import {restoreConservatory} from '../src/conservatory.js';
import {projectAdvice} from '../src/garden-projects.js';

function garden(){
  const farm=createFarm();
  return {farm,conservatory:restoreConservatory(null,farm),journal:createJournal(),basket:restoreBasket(),archive:restoreArchive(),orchard:restoreOrchard(null,farm),transplant:restoreTransplant(null,farm)};
}

test('a tracked breeding plan follows actual flowering and tagging through the three regions',()=>{
  const ctx=garden(),bed=ctx.farm.regions.meadow.beds[2];
  bed[1].growth=.55;bed[2].growth=.35;
  let task=projectAdvice('selection',ctx);
  assert.equal(task.action,'cell');assert.equal(task.b,2);assert.match(task.hint,/꽃필/);
  bed[1].crossed=true;bed[1].growth=1;
  task=projectAdvice('selection',ctx);assert.equal(task.c,1);assert.match(task.hint,/수확/);
  ctx.farm.bred={pea:true};task=projectAdvice('selection',ctx);
  assert.equal(task.count,1);assert.equal(task.action,'map');
  ctx.farm.bred={pea:true,tomato:true,pumpkin:true};
  assert.equal(projectAdvice('selection',ctx).action,'done');
});

test('a seasonal plan points to the basket, keeper or a neighbouring garden as supplies change',()=>{
  const ctx=garden();
  assert.equal(projectAdvice('exchange',ctx).action,'basket');
  ctx.basket.mode='store';ctx.basket.stock.carrot.standard=2;ctx.basket.stock.pea.standard=1;
  assert.equal(projectAdvice('exchange',ctx).action,'keeper');
  ctx.basket.deliveries.meadow={last:1,total:1,seasons:1};
  let task=projectAdvice('exchange',ctx);
  assert.equal(task.count,1);assert.equal(task.action,'map');
  for(const id of ['coast','highland'])ctx.basket.deliveries[id]={last:1,total:1,seasons:1};
  assert.equal(projectAdvice('exchange',ctx).action,'forecast');
});

test('an adaptation plan distinguishes carrying at home, transplanting abroad and growing in the destination',()=>{
  const ctx=garden();assert.equal(projectAdvice('transfer',ctx).action,'habitat');
  ctx.transplant.held={cropId:'pea',varietyId:'early',originRegion:'meadow'};
  assert.equal(projectAdvice('transfer',ctx).action,'map');
  ctx.farm.regionId='coast';assert.equal(projectAdvice('transfer',ctx).action,'cell');
  ctx.transplant.placements.coast['1:0']={originRegion:'meadow'};ctx.transplant.held=null;
  assert.equal(projectAdvice('transfer',ctx).b,1);
});

test('a seedling carried to another climate is guided to a plantable cell beyond the cover crop',()=>{
  const ctx=garden(),{farm,transplant}=ctx;
  ctx.cover=restoreCoverCrops(null,farm);
  assert.ok(plant(farm,0,5,'pea').ok);
  assert.ok(liftSeedling(transplant,farm,null,0,5).ok);
  assert.ok(travel(farm,'coast').ok);
  assert.ok(sowCoverCrop(ctx.cover,farm,0,'buckwheat').ok);
  const task=projectAdvice('transfer',ctx);
  assert.equal(task.action,'cell');
  assert.equal(coverBlocksPlanting(ctx.cover,'coast',task.b),false);
  assert.equal(farm.regions.coast.beds[task.b][task.c].cropId,null);
  assert.ok(plantSeedling(transplant,farm,null,task.b,task.c).ok);
  assert.equal(transplant.placements.coast[task.b+':'+task.c].originRegion,'meadow');
});

test('a living exhibition plan follows the held seedling, the exhibit and its first catalogue record',()=>{
  const ctx=garden();
  assert.equal(projectAdvice('exhibition',ctx).action,'habitat');
  ctx.transplant.held={cropId:'pea',varietyId:'standard'};
  let task=projectAdvice('exhibition',ctx);
  assert.equal(task.action,'hall');assert.equal(task.wing,'meadow');
  ctx.transplant.held=null;ctx.conservatory.wings.coast.plots[0]={cropId:'tomato',varietyId:'early',growth:.56};
  task=projectAdvice('exhibition',ctx);assert.equal(task.wing,'coast');assert.match(task.hint,/수분/);
  ctx.conservatory.wings.coast.plots[0].growth=1;
  assert.match(projectAdvice('exhibition',ctx).hint,/도감/);
  for(const wingId of ['coast','highland','meadow'])ctx.conservatory.catalog[wingId+':tomato:early']={wingId};
  task=projectAdvice('exhibition',ctx);assert.equal(task.count,3);assert.equal(task.action,'done');
});

test('the five-climate project counts each harvested variety once and guides to a real candidate in the current garden',()=>{
  const ctx=garden(),start=projectAdvice('collection',ctx);assert.equal(start.count,0);assert.equal(start.total,40);
  assert.equal(start.action,'cell');assert.equal(ctx.farm.regions.meadow.beds[start.b][start.c].growth,1);
  ctx.journal.harvests.meadow.carrot.standard=2;ctx.journal.harvests.coast.carrot.standard=7;
  ctx.scene={outdoorKind:'mist'};ctx.travelPlants={harvests:{coast:{taro:{standard:3}}}};
  const inForest=projectAdvice('collection',ctx);assert.equal(inForest.count,2);assert.equal(inForest.action,'cultivars');
  assert.equal(inForest.entry,'taro/early');assert.match(inForest.hint,/비안개숲/);
});

test('the collection plan points at a real ripe cultivar in the current forest before suggesting a new planting',()=>{
  const ctx=garden();
  ctx.scene={outdoorKind:'mist'};
  ctx.mistGarden={version:1,visited:true,plots:[
    {cropId:'taro',varietyId:'early',growth:.7,moisture:.8},
    {cropId:'ginger',varietyId:'standard',growth:1,moisture:.5},
    null
  ]};
  const ripe=projectAdvice('collection',ctx);
  assert.equal(ripe.entry,'ginger/standard');assert.match(ripe.hint,/대숲 두둑/);
  ctx.mistGarden.harvests={ginger:{standard:3}};
  const next=projectAdvice('collection',ctx);
  assert.equal(next.entry,'taro/early');assert.match(next.hint,/샘안 두둑/);
});

test('a personally tracked variety follows its live pot across climates and stays selected after its first harvest',()=>{
  const ctx=garden(),pot={id:1,x:5,z:12,cropId:'tomato',varietyId:'heirloom',growth:.43,moisture:.12};
  ctx.prefs={project:'collection',followCultivar:'tomato/heirloom'};
  ctx.potYard={version:1,gardens:{highland:[pot]}};
  const live=projectAdvice('collection',ctx);
  assert.equal(live.focusName,'금빛방울토마토');assert.equal(live.entry,ctx.prefs.followCultivar);
  assert.match(live.hint,/구름재.*2번 토분.*물 필요/);
  ctx.journal.harvests.highland.tomato.heirloom=1;ctx.potYard.gardens.highland=[];
  const picked=projectAdvice('collection',ctx);
  assert.equal(picked.count,1);assert.equal(picked.entry,ctx.prefs.followCultivar);assert.match(picked.hint,/파도곶.*처음 기르는 법/);
  ctx.prefs.followCultivar='future/tree';assert.equal(projectAdvice('collection',ctx).focusName,undefined);
});

test('the original 37 and the following two harvests carry forward and the 40th cultivar opens the herbarium while a personal crop can still be followed',()=>{
  const ctx=garden();
  const both=()=>({standard:1,early:1});
  for(const records of [ctx.journal.harvests.meadow,ctx.orchard.harvests]){
    for(const key of Object.keys(records))records[key]=both();
  }
  for(const crop of ['pea','tomato','pumpkin'])ctx.journal.harvests.meadow[crop].heirloom=1;
  ctx.paddy={harvests:{yeoul:1,noeul:1}};
  ctx.volcanicGarden={harvests:{cactus:both(),grape:both()}};
  ctx.mistGarden={harvests:{taro:both(),ginger:{standard:1,early:0}}};
  const before=projectAdvice('collection',ctx);
  assert.equal(before.count,36);assert.notEqual(before.action,'herbarium');
  ctx.mistGarden.harvests.ginger.early=1;
  const legacy=projectAdvice('collection',ctx);
  assert.equal(legacy.count,37);assert.notEqual(legacy.action,'herbarium');
  ctx.windowBasil={gardens:{coast:{harvests:2}}};
  assert.equal(projectAdvice('collection',ctx).count,38);
  ctx.potatoes={harvested:4};
  assert.equal(projectAdvice('collection',ctx).count,39);assert.notEqual(projectAdvice('collection',ctx).action,'herbarium');
  ctx.oliveTerrace={version:1,harvests:{green:3,ripe:3}};
  const complete=projectAdvice('collection',ctx);
  assert.equal(complete.count,40);assert.equal(complete.action,'herbarium');
  ctx.prefs={project:'collection',followCultivar:'ginger/early'};
  assert.equal(projectAdvice('collection',ctx).action,'cultivars');
});

test('tracking selects the ripe rice paddy even when its water level is part of the status',()=>{
  const ctx=garden();
  ctx.prefs={project:'collection',followCultivar:'rice/yeoul'};
  ctx.paddy={version:1,plots:[{varietyId:'yeoul',growth:.7,water:.6},{varietyId:'yeoul',growth:1,water:.2}]};
  const choice=projectAdvice('collection',ctx);
  assert.equal(choice.entry,'rice/yeoul');assert.match(choice.hint,/윗논.*벼 베기 가능.*20%/);
});

test('the first-harvest project finds basil at an actual cottage, potatoes at an owned ridge and a preferred jar',()=>{
  const ctx=garden();
  ctx.windowBasil={version:1,gardens:{meadow:{slots:[{shoot:100,waterMl:20}],cutting:null}}};
  ctx.potatoes={version:1,ownsAnnex:false,plots:[{planted:true,growth:12000,moisture:0,hilled:true},null]};
  assert.equal(projectAdvice('collection',ctx).entry,'basil/standard');
  ctx.windowBasil.gardens.meadow.harvests=1;
  assert.equal(projectAdvice('collection',ctx).entry,'potato/standard');
  ctx.prefs={project:'collection',followCultivar:'basil/standard'};
  ctx.windowBasil.gardens.meadow.slots=[null];ctx.windowBasil.gardens.meadow.cutting={rooted:90};
  assert.match(projectAdvice('collection',ctx).hint,/이슬골.*물꽂이 병.*옮겨 심기 가능/);
});
