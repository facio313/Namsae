import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,harvest,water,plant} from '../src/farm.js';
import {restoreVolcanicGarden,enterVolcanicGarden,plantVolcanicFruit,advanceVolcanicGarden,harvestVolcanicFruit} from '../src/volcanic-garden.js';
import {restoreGrafts,cutScion,attachScion,advanceGrafts,harvestGraft} from '../src/orchard-grafts.js';
import {restorePaddy,harvestRice} from '../src/rice-paddy.js';
import {restoreOrchard,harvestTree,pruneTree} from '../src/orchard.js';
import {tendTrellis} from '../src/trellis.js';
import {restoreBorders,discoverBorderFlower,plantBorder,advanceFarmWithBorders} from '../src/flower-borders.js';
import {restoreBasket,gatherBed} from '../src/harvest-basket.js';
import {restoreTransplant,liftSeedling,plantSeedling} from '../src/transplant.js';
import {emptyPlantCare,validPlantCare} from '../src/plant-care-state.js';
import {careIdeal,careSelection,inspectPlantCare,applyPlantCare,previewPlantCare} from '../src/plant-care.js';
import {createJournal} from '../src/journal.js';
import {exportGame,parseGameFile} from '../src/save-game.js';

const bed='bed/meadow/0/0';
const rounded=n=>Math.round(n*10)/10;
const current=(ctx,k)=>inspectPlantCare(ctx,k).targets[0];
const treat=(ctx,k,id,d=2)=>{const r=applyPlantCare(ctx,k,id,d);assert.ok(r.ok,r.message);return r;};
const backup=(ctx,extensions={})=>{
  const saved=exportGame({farm:ctx.farm,journal:createJournal(),extensions});
  assert.ok(saved.ok,saved.message);const loaded=parseGameFile(saved.text);assert.ok(loaded.ok,loaded.message);
  return loaded.data;
};
test('the receipt counts actual pre-care moments, takes a harvest reading before depletion, and survives a backup',()=>{
  const ctx={farm:createFarm()},farm=ctx.farm;
  const start=current(ctx,bed);
  treat(ctx,bed,'water',2);treat(ctx,bed,'removePests');
  assert.equal(farm.plantCare.harvests,undefined);
  advanceFarm(farm,12);water(farm,0,0);
  const end=current(ctx,bed);treat(ctx,bed,'feedP');
  const final=current(ctx,bed).readings,receipt=harvest(farm,0,0);
  assert.equal(receipt.careHarvest,farm.plantCare.harvests[0]);
  const {plants,quantity,at}=receipt.careHarvest,h=plants[0];
  assert.equal(quantity,receipt.quantity);assert.equal(at,12);
  assert.deepEqual([h.key,h.originKey,h.since,h.lastAt,h.actions,h.observations],[bed,bed,0,12,3,2]);
  const samples=[start,end],dry=samples.filter(r=>r.readings.moisture<careIdeal('moisture',r.cropId,r.varietyId,r.growth)[0]);
  assert.equal(h.dry,dry.length);assert.equal(h.wet,1);
  assert.equal(h.rootMin,34);assert.equal(h.rootMax,100);assert.equal(h.diseaseFirst,rounded(start.readings.disease));
  for(const id of ['moisture','disease','nitrogen','phosphorus','potassium'])assert.equal(h.final[id],rounded(final[id]),id);
  assert.deepEqual(backup(ctx).farm.plantCare,farm.plantCare);
  assert.equal(farm.plantCare.plants[bed],undefined);assert.equal(harvest(farm,0,0).ok,false);
  plant(farm,0,0,'carrot');farm.regions.meadow.beds[0][0].growth=1;
  assert.equal(harvest(farm,0,0).careHarvest,undefined);assert.equal(farm.plantCare.harvests.length,1);
});
test('a full storage basket and a preview never create observations or a false harvest; the pollinated yield is the stored quantity',()=>{
  const farm=createFarm(),ctx={farm},borders=restoreBorders(null,farm),basket=restoreBasket({mode:'store'});
  assert.ok(previewPlantCare(ctx,bed,'compost').ok);
  assert.equal(gatherBed(basket,borders,farm,0,0).careHarvest,undefined);assert.equal(farm.plantCare,undefined);
  discoverBorderFlower(borders,farm,'springNursery');plantBorder(borders,farm,0,'daisy');borders.gardens.meadow[0].growth=1;
  assert.ok(plant(farm,0,0,'strawberry','early').ok);water(farm,0,0);treat(ctx,bed,'removePests');
  advanceFarmWithBorders(borders,farm,110);
  basket.stock.strawberry.early=Number.MAX_SAFE_INTEGER-1;
  const snapshot=structuredClone(farm);
  assert.equal(gatherBed(basket,borders,farm,0,0).ok,false);assert.deepEqual(farm,snapshot);
  basket.stock.strawberry.early=0;const r=gatherBed(basket,borders,farm,0,0);
  assert.deepEqual(r.careHarvest.bonuses,{pollination:1});
  assert.ok(r.ok);assert.equal(r.quantity,2);assert.equal(r.careHarvest.quantity,r.stored);assert.equal(r.coins,0);
});
test('carried seedlings retain their trail through a real save and placement; the original bed keeps its soil',()=>{
  const farm=createFarm(),ctx={farm},source='bed/meadow/0/2',destination='bed/meadow/0/5',cargo=restoreTransplant(null,farm);
  treat(ctx,source,'water');assert.ok(liftSeedling(cargo,farm,null,0,2).ok);
  const loaded=backup(ctx,{transplant:cargo}),copy=loaded.farm,hand=restoreTransplant(loaded.extensions.transplant,copy);
  assert.ok(plantSeedling(hand,copy,null,0,5).ok);
  advanceFarm(copy,9);treat({farm:copy},destination,'loosen');copy.regions.meadow.beds[0][5].growth=1;
  const r=harvest(copy,0,5),p=r.careHarvest.plants[0];
  assert.deepEqual([r.careHarvest.key,p.key,p.originKey,p.actions,p.observations],[destination,destination,source,2,2]);
  assert.ok(copy.plantCare.soils[source]);assert.ok(validPlantCare(copy.plantCare,copy.elapsed));
});
test('a whole terrace gives a single crop receipt, including only individually worked hills and the original whole-terrace work',()=>{
  const farm=createFarm(),paddy=restorePaddy(null,farm),ctx={farm,paddy},terrace='rice/meadow/0',plot=paddy.plots[0];
  farm.plantCare={...emptyPlantCare(),xp:43};Object.assign(plot,{varietyId:'yeoul',growth:.18,water:.42});
  treat(ctx,terrace,'shade');const addresses=[terrace+'/8',terrace+'/15'];
  treat(ctx,careSelection(ctx,addresses[0],2,addresses),'water');
  const b=backup(ctx,{paddy}),copy={farm:b.farm,paddy:restorePaddy(b.extensions.paddy,b.farm)};
  const p=copy.paddy.plots[0];p.growth=1;p.hills=Array(28).fill(1);
  const r=harvestRice(copy.paddy,copy.farm,0,p.revision,restoreBasket());
  assert.ok(r.ok,r.message);assert.equal(copy.farm.plantCare.harvests.length,1);assert.equal(r.careHarvest.quantity,1);
  assert.deepEqual(r.careHarvest.plants.map(v=>v.key).sort(),[terrace,...addresses].sort());
  for(const v of r.careHarvest.plants)assert.equal(v.final.moisture,rounded(p.water*100));
  assert.equal(copy.paddy.harvests.yeoul,1);assert.equal(Object.keys(copy.farm.plantCare.plants).length,0);
  assert.deepEqual(backup(copy,{paddy:copy.paddy}).farm.plantCare.harvests,copy.farm.plantCare.harvests);
});
test('a perennial starts a new observation window after each yield and retains the most recent 16 receipts',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm),ctx={farm,orchard},key='tree/meadow/0',tree=orchard.gardens.meadow[0];
  farm.coins=1000;
  treat(ctx,key,'shade',1);tree.ripeness=1;const first=harvestTree(orchard,farm,0);
  assert.equal(first.quantity,first.careHarvest.quantity);assert.equal(farm.plantCare.plants[key].history,undefined);
  tree.ripeness=1;assert.equal(harvestTree(orchard,farm,0).careHarvest,undefined);
  for(let i=1;i<=18;i++){
    advanceFarm(farm,1);treat(ctx,key,'shade',i%2?2:1);tree.ripeness=1;
    const r=harvestTree(orchard,farm,0);
    assert.deepEqual([r.careHarvest.plants[0].since,r.careHarvest.plants[0].actions],[i,1]);
  }
  assert.equal(farm.plantCare.harvests.length,16);assert.equal(farm.plantCare.harvests[0].at,3);
  assert.ok(validPlantCare(farm.plantCare,farm.elapsed));
  const broken=structuredClone(farm.plantCare);broken.harvests[0].plants[0].observations=99;
  assert.equal(validPlantCare(broken,farm.elapsed),false);
});
test('a harvested trained vine or pruned tree records the actual extra unit and old totals stay readable',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm),ctx={farm,orchard};farm.coins=200;
  assert.ok(plant(farm,0,5,'pea','early').ok);
  const plantAt=farm.regions.meadow.beds[0][5];plantAt.growth=.24;
  assert.ok(tendTrellis(farm,0,5,'install').ok);assert.ok(tendTrellis(farm,0,5,'train').ok);
  treat(ctx,'bed/meadow/0/5','loosen');plantAt.growth=1;
  const pea=harvest(farm,0,5).careHarvest;assert.equal(pea.quantity,2);assert.deepEqual(pea.bonuses,{trellis:1});
  const tree=orchard.gardens.meadow[0];tree.ripeness=0;
  assert.ok(pruneTree(orchard,farm,0).ok);treat(ctx,'tree/meadow/0','loosen');tree.ripeness=1;
  const fruit=harvestTree(orchard,farm,0).careHarvest;assert.deepEqual(fruit.bonuses,{pruning:1});
  treat(ctx,'tree/meadow/0','shade');tree.ripeness=1;
  const plain=harvestTree(orchard,farm,0).careHarvest;
  assert.equal(fruit.quantity,plain.quantity+1);assert.deepEqual(plain.bonuses,{});
  assert.deepEqual(backup(ctx,{orchard}).farm.plantCare.harvests,farm.plantCare.harvests);
  const old=structuredClone(farm.plantCare);delete old.harvests[0].bonuses;assert.ok(validPlantCare(old,farm.elapsed));
  for(const impossible of [{pollination:1},{trellis:1,pollination:1},{trellis:2},{pruning:1},[]]){
    old.harvests[0].bonuses=impossible;assert.equal(validPlantCare(old,farm.elapsed),false);
  }
});

test('picking fruit after prolonged treatment leaves the mother’s existing scars in place and only the payable harvest depletes the roots',()=>{
  const farm=createFarm();farm.regionId='coast';farm.coins=300;
  const volcanicGarden=restoreVolcanicGarden(null,farm),ctx={farm,volcanicGarden},k='island/island/0';
  assert.ok(enterVolcanicGarden(volcanicGarden,farm).ok);assert.ok(plantVolcanicFruit(volcanicGarden,farm,0,'grape','early').ok);
  advanceFarm(farm,1700);advanceVolcanicGarden(volcanicGarden,farm);
  for(let i=0;i<3;i++)treat(ctx,k,'feedN',3);treat(ctx,k,'screen',2);
  advanceFarm(farm,210);advanceVolcanicGarden(volcanicGarden,farm);
  const a=current(ctx,k),r=harvestVolcanicFruit(volcanicGarden,farm,0);assert.ok(r.ok);const b=current(ctx,k);
  for(const id of ['pests','disease'])assert.equal(a.readings[id],b.readings[id]);
  assert.equal(r.careHarvest.plants[0].final.nitrogen,rounded(a.readings.nitrogen));
  assert.ok(b.readings.nitrogen<a.readings.nitrogen);assert.equal(b.leaf.at,farm.elapsed);
  assert.equal(b.growth,1);assert.equal(b.fruitProgress,0);assert.equal(b.leaf.history,undefined);
  assert.equal(harvestVolcanicFruit(volcanicGarden,farm,0).ok,false);assert.equal(farm.plantCare.harvests.length,1);
});
test('trunk and scion retain distinct previously observed crowns when fruit is picked from their common rootstock',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm),grafts=restoreGrafts(null,orchard,farm),ctx={farm,orchard,grafts};
  farm.coins=250;const tree=orchard.gardens.meadow[0],key='tree/meadow/0',twig='graft/meadow/0';orchard.gardens.meadow[1]={...tree,varietyId:'early'};
  assert.ok(cutScion(grafts,orchard,farm,1,grafts.revision).ok);assert.ok(attachScion(grafts,orchard,farm,0,grafts.revision).ok);
  treat(ctx,twig,'removePests',2);advanceFarm(farm,1200);advanceGrafts(grafts,orchard,farm);
  const fromBranch=current(ctx,twig),picked=harvestTree(orchard,farm,0);assert.ok(picked.ok);assert.equal(picked.careHarvest,undefined);
  assert.equal(current(ctx,twig).leaf.pests,fromBranch.leaf.pests);assert.deepEqual(current(ctx,twig).leaf.history,fromBranch.leaf.history);
  assert.ok(farm.plantCare.soils[key].harvest);assert.equal(farm.plantCare.plants[key],undefined);
  for(let i=0;i<3;i++)treat(ctx,key,'feedN',3);
  advanceFarm(farm,220);advanceGrafts(grafts,orchard,farm);
  const prior=[key,twig].map(k=>current(ctx,k)),receipt=harvestGraft(grafts,orchard,farm,restoreBasket(),0,grafts.revision);
  assert.ok(receipt.ok);assert.deepEqual(receipt.careHarvest.plants.map(p=>p.key),[twig]);
  for(const [i,k] of [key,twig].entries())for(const id of ['pests','disease'])assert.equal(current(ctx,k).readings[id],prior[i].readings[id]);
  assert.deepEqual(current(ctx,key).leaf.history,prior[0].leaf.history);
  assert.equal(current(ctx,twig).leaf.history,undefined);
});
