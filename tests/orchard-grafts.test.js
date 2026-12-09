import assert from 'node:assert/strict';
import test from 'node:test';
import {DAY_SECONDS,START_SECONDS,advanceFarm,createFarm,getConditions,travel} from '../src/farm.js';
import {YEAR_DAYS} from '../src/seasons.js';
import {FRUIT_TREES,advanceOrchard,buySapling,plantTree,pruneTree,restoreOrchard,waterTree} from '../src/orchard.js';
import {gatherTree,restoreBasket} from '../src/harvest-basket.js';
import {GRAFT_RECOVERY_SECONDS,GRAFT_UNDO_SECONDS,advanceGrafts,attachScion,cutScion,discardScion,getGraftView,harvestGraft,restoreGrafts,undoGraft} from '../src/orchard-grafts.js';
import {applyPlantCare,inspectPlantCare} from '../src/plant-care.js';
import {keepCareReading,savedReadingId} from '../src/care-observations.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
import {createJournal} from '../src/journal.js';
import {emptyPlantCare} from '../src/plant-care-state.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' differs from '+b);

test('an untreated apple eye carries its measured spots to the next graft without starting a harvest history',()=>{
  const g=pair('apple'),{farm,orchard,grafts,slot,destination}=g,key='graft/'+destination+'/'+slot;
  const v=inspectPlantCare(g,key),row=v.targets[0],m=v.metrics.find(m=>m.id==='disease');
  farm.plantCare=emptyPlantCare();
  assert.ok(keepCareReading(farm.plantCare,{key,cropId:row.cropId,varietyId:row.varietyId,label:row.label,
    metric:m.id,metricLabel:m.label,value:row.readings.disease,ideal:m.ideal,at:farm.elapsed},farm.elapsed).ok);
  step(g,20);const before=inspectPlantCare(g,key).targets[0];
  assert.ok(undoGraft(grafts,orchard,farm,slot,grafts.revision).ok);
  assert.equal(farm.plantCare.readings[0].currentKey,'carry/scion');
  assert.equal(farm.plantCare.plants['carry/scion'].history,undefined);
  step(g,160);assert.ok(attachScion(grafts,orchard,farm,slot,grafts.revision).ok);
  const after=inspectPlantCare(g,key).targets[0];
  near(after.readings.pests,before.readings.pests);near(after.readings.disease,before.readings.disease);
  assert.equal(farm.plantCare.xp,0);assert.equal(farm.plantCare.log.length,0);
  assert.equal(farm.plantCare.readings[0].currentKey,undefined);
});

test('the same recently attached eye keeps its measured foliage through undo, travel, a saved hand and reattachment',()=>{
  const g=pair('plum',true),{farm,grafts,orchard,slot,destination}=g;
  const key='graft/'+destination+'/'+slot,soil='tree/'+destination+'/'+slot,hand='carry/scion';
  assert.ok(applyPlantCare(g,key,'removePests',2).ok);
  assert.ok(applyPlantCare(g,key,'feedN',2).ok);
  step(g,18);
  const view=inspectPlantCare(g,key),row=view.targets[0],visible=row.leaf,ground=structuredClone(farm.plantCare.soils[soil]);
  const metric=view.metrics.find(m=>m.id==='disease'),note=keepCareReading(farm.plantCare,{key,label:row.label,cropId:row.cropId,
    varietyId:row.varietyId,metric:metric.id,metricLabel:metric.label,value:row.readings.disease,ideal:metric.ideal,at:farm.elapsed},farm.elapsed);
  assert.ok(note.ok);
  assert.ok(undoGraft(grafts,orchard,farm,slot,grafts.revision).ok);
  assert.equal(farm.plantCare.readings[0].currentKey,hand);
  const taken=farm.plantCare.plants[hand];assert.ok(taken);
  near(taken.pests,visible.pests);near(taken.disease,visible.disease);near(taken.naturalDisease,visible.naturalDisease);
  assert.deepEqual(taken.history,visible.history);assert.equal(taken.feedings,undefined);
  assert.deepEqual(farm.plantCare.soils[soil],ground);assert.equal(farm.plantCare.plants[key],undefined);
  const exported=exportGame({farm,journal:createJournal(),extensions:{orchard,grafts}});
  assert.ok(exported.ok,exported.message);
  const data=parseGameFile(exported.text).data,loaded=data.farm,trees=restoreOrchard(data.extensions.orchard,loaded);
  const branches=restoreGrafts(data.extensions.grafts,trees,loaded),dest={farm:loaded,orchard:trees,grafts:branches};
  assert.deepEqual(loaded.plantCare.plants[hand],taken);
  travel(loaded,'highland');step(dest,480);travel(loaded,destination);
  assert.ok(attachScion(branches,trees,loaded,slot,branches.revision).ok);
  assert.equal(loaded.plantCare.readings[0].currentKey,undefined);
  assert.equal(savedReadingId(loaded.plantCare.readings[0]),note.id);
  const returned=inspectPlantCare(dest,key).targets[0].leaf;
  near(returned.pests,visible.pests);near(returned.disease,visible.disease);assert.deepEqual(returned.history,visible.history);
  assert.equal(returned.identity,String(loaded.elapsed));assert.equal(loaded.plantCare.plants[hand],undefined);
  assert.ok(undoGraft(branches,trees,loaded,slot,branches.revision).ok);
  const stale=branches.revision;assert.ok(discardScion(branches,loaded,stale).ok);
  assert.equal(loaded.plantCare.readings[0].endedAt,loaded.elapsed);
  assert.equal(loaded.plantCare.plants[hand],undefined);
  assert.equal(discardScion(branches,loaded,stale).ok,false);
});
function step(g,sec){advanceFarm(g.farm,sec);advanceGrafts(g.grafts,g.orchard,g.farm);}
const view=(g,id=g.farm.regionId,slot=g.slot)=>getGraftView(g.grafts,g.orchard,g.farm,id,slot);
function pair(fruit='plum',early=false){
  const farm=createFarm(),orchard=restoreOrchard(null,farm),grafts=restoreGrafts(null,orchard,farm);
  const native=FRUIT_TREES[fruit].regionId,other=native==='coast'?'highland':'coast';
  const g={farm,orchard,grafts,store:restoreBasket(null),slot:early?0:1,destination:early?native:other,donor:early?other:native,donorSlot:early?1:0};
  travel(farm,other);if(orchard.saplings[fruit]===0)assert.ok(buySapling(orchard,farm,fruit).ok);
  assert.ok(plantTree(orchard,farm,1,fruit,'early').ok);
  for(let i=0;orchard.gardens[other][1].maturity<1&&i<20;i++)step(g,DAY_SECONDS);
  assert.equal(orchard.gardens[other][1].maturity,1);travel(farm,g.donor);waterTree(orchard,farm,g.donorSlot);
  assert.ok(cutScion(grafts,orchard,farm,g.donorSlot,grafts.revision,g.donor).ok);
  travel(farm,g.destination);assert.ok(attachScion(grafts,orchard,farm,g.slot,grafts.revision,g.destination).ok);return g;
}
const pick=g=>harvestGraft(g.grafts,g.orchard,g.farm,g.store,g.slot,g.grafts.revision,g.farm.regionId);

test('legacy orchards contain no free branches or cuttings; the donor must be a real, watered mature trunk',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm),before=structuredClone(orchard),g=restoreGrafts({version:2},orchard,farm);
  assert.equal(g.held,null);assert.ok(Object.values(g.gardens).flat().every(b=>b===null));assert.deepEqual(orchard,before);
  assert.equal(cutScion(g,orchard,farm,3,g.revision).ok,false);assert.equal(cutScion(g,orchard,farm,1,g.revision).ok,false);
  assert.ok(plantTree(orchard,farm,1,'plum','early').ok);assert.equal(cutScion(g,orchard,farm,1,g.revision).ok,false);
  orchard.gardens.meadow[0].moisture=.1;assert.equal(cutScion(g,orchard,farm,0,g.revision).ok,false);waterTree(orchard,farm,0);
  const donor=structuredClone(orchard.gardens.meadow[0]);assert.ok(cutScion(g,orchard,farm,0,0).ok);assert.equal(g.held.fruitId,'plum');assert.deepEqual(orchard.gardens.meadow[0],donor);
  assert.equal(cutScion(g,orchard,farm,0,g.revision).ok,false);assert.equal(attachScion(g,orchard,farm,0,g.revision).ok,false);
  assert.equal(attachScion(g,orchard,farm,1,g.revision).ok,false);travel(farm,'coast');assert.equal(attachScion(g,orchard,farm,0,g.revision).ok,false);
  assert.ok(discardScion(g,farm,g.revision).ok);assert.equal(discardScion(g,farm,g.revision).ok,false);travel(farm,'meadow');
  assert.equal(cutScion(g,orchard,farm,0,g.revision).ok,false);advanceFarm(farm,GRAFT_RECOVERY_SECONDS-1);advanceGrafts(g,orchard,farm);waterTree(orchard,farm,0);
  assert.equal(cutScion(g,orchard,farm,0,g.revision).ok,false);advanceFarm(farm,1);assert.ok(cutScion(g,orchard,farm,0,g.revision).ok);
});

test('transport, early undo, retry, cross-region stale buttons and partial restore never duplicate the source cutting',()=>{
  const g=pair(),{farm,orchard,grafts,slot,donor,destination}=g,old=grafts.revision;
  assert.equal(view(g).branch.stage,'union');assert.ok(view(g).canUndo);assert.equal(grafts.held,null);
  assert.equal(undoGraft(grafts,orchard,farm,slot,old-1).ok,false);assert.equal(undoGraft(grafts,orchard,farm,slot,old,donor).ok,false);
  step(g,10);assert.ok(undoGraft(grafts,orchard,farm,slot,grafts.revision).ok);assert.equal(grafts.held.fromRegion,donor);assert.equal(grafts.gardens[destination][slot],null);
  const carried=restoreGrafts(JSON.parse(JSON.stringify(grafts)),orchard,farm);assert.deepEqual(carried.held,grafts.held);assert.equal(undoGraft(grafts,orchard,farm,slot,old).ok,false);
  assert.ok(attachScion(grafts,orchard,farm,slot,grafts.revision).ok);step(g,GRAFT_UNDO_SECONDS+1);assert.equal(undoGraft(grafts,orchard,farm,slot,grafts.revision).ok,false);
  const damaged=structuredClone(grafts);damaged.held=carried.held;damaged.lastCuts={};const copy=restoreGrafts(damaged,orchard,farm);
  assert.equal(copy.held,null);assert.ok(copy.gardens[destination][slot]);assert.equal(copy.lastCuts[donor][0],carried.held.cutAt);
  const invalid=structuredClone(grafts);invalid.gardens[destination][slot].fromSlot=8;assert.equal(restoreGrafts(invalid,orchard,farm).gardens[destination][slot],null);
});

test('standard and early grafts of all three fruit species use their own price and ledger while leaving main fruit, pruning, and seed inventory intact',()=>{
  for(const fruit of ['plum','satsuma','apple'])for(const early of [false,true]){
    const g=pair(fruit,early),{farm,orchard,grafts,store,slot,destination}=g;
    travel(farm,destination);step(g,9*DAY_SECONDS);const branch=view(g).branch;assert.equal(branch.stage,'ripe');
    if(orchard.gardens[destination][slot].ripeness===1)gatherTree(store,orchard,farm,slot);
    assert.ok(pruneTree(orchard,farm,slot).ok);
    const trunk=structuredClone(orchard.gardens[destination][slot]),base=structuredClone(farm),ledger=structuredClone(orchard.harvests);
    const qty=early?1:2,v=early?'early':'standard',unit=FRUIT_TREES[fruit].varieties[v].unitValue,rev=grafts.revision;
    const sale=pick(g);assert.deepEqual([sale.ok,sale.quantity,sale.coins],[true,qty,qty*unit]);assert.equal(farm.coins,base.coins+sale.coins);
    assert.deepEqual(orchard.gardens[destination][slot],trunk);assert.deepEqual(farm.seeds,base.seeds);assert.deepEqual(farm.harvests,base.harvests);
    ledger[fruit][v]+=qty;assert.deepEqual(orchard.harvests,ledger);assert.equal(harvestGraft(grafts,orchard,farm,store,slot,rev).ok,false);assert.equal(pick(g).ok,false);
    step(g,10*DAY_SECONDS);store.mode='store';const wallet=farm.coins,stock=store.stock[fruit][v],basketRev=store.revision;
    const stored=pick(g);assert.equal(stored.stored,qty);assert.equal(store.stock[fruit][v],stock+qty);assert.equal(store.revision,basketRev+1);assert.equal(farm.coins,wallet);
    assert.equal(orchard.harvests[fruit][v],ledger[fruit][v]+qty);assert.equal(view(g).branch.batches,2);
  }
});

test('irrigating the original roots benefits the attached cultivar; unvisited sites, long sleep and already-advanced restored trunks match live ticking',()=>{
  const original=pair(),g=structuredClone(original),d=structuredClone(original),wet=structuredClone(original);
  const id=g.destination,slot=g.slot;
  for(const x of [g,d,wet]){x.orchard.gardens[id][slot].moisture=.1;advanceGrafts(x.grafts,x.orchard,x.farm);}
  waterTree(wet.orchard,wet.farm,slot);for(const x of [wet,d])step(x,30);assert.ok(view(wet).branch.union>view(d).branch.union);
  const slow=structuredClone(g),fast=structuredClone(g),restored=structuredClone(g);
  for(const x of [slow,fast,restored])travel(x.farm,'highland');
  const delta=277;for(let i=0;i<delta;i++)step(slow,1);step(fast,delta);
  advanceFarm(restored.farm,delta);advanceOrchard(restored.orchard,restored.farm);
  const trunk=structuredClone(restored.orchard);restored.grafts=restoreGrafts(restored.grafts,restored.orchard,restored.farm);assert.deepEqual(restored.orchard,trunk);
  for(const x of [fast,restored]){
    const b=x.grafts.gardens[id][slot],ref=slow.grafts.gardens[id][slot];near(b.union,ref.union);near(b.ripeness,ref.ripeness);near(b.moisture,ref.moisture);
  }
  step(fast,DAY_SECONDS*YEAR_DAYS*50000+97);step(slow,DAY_SECONDS*YEAR_DAYS*3+97);
  near(fast.grafts.gardens[id][slot].moisture,slow.grafts.gardens[id][slot].moisture);assert.equal(fast.grafts.gardens[id][slot].ripeness,1);
});

test('winter rests deciduous buds, ripens fruit already set, and allows a coastal satsuma union to grow',()=>{
  for(const [fruit,early,rests] of [['plum',true,true],['satsuma',true,false],['apple',true,true]]){
    const g=pair(fruit,early),{farm,orchard,grafts,destination,slot}=g;
    // Prepare a newly placed scion on actual mature stock on winter's first morning.
    const winter=24*DAY_SECONDS-START_SECONDS;step(g,winter-farm.elapsed);
    const raw=structuredClone(grafts),b=raw.gardens[destination][slot];b.union=0;b.ripeness=0;b.attachedAt=winter;b.batches=0;
    g.grafts=restoreGrafts(raw,orchard,farm);assert.equal(getConditions(farm).seasonId,'winter');
    assert.equal(view(g).branch.stage,rests?'dormant':'union');step(g,60);
    assert.equal(view(g).branch.union===0,rests);if(!rests)continue;
    const set=g.grafts.gardens[destination][slot];set.union=1;set.ripeness=.55;step(g,60);
    assert.ok(view(g).branch.ripeness>.55);assert.equal(view(g).branch.stage,'fruit');
    set.ripeness=1;assert.equal(view(g).branch.stage,'ripe');assert.ok(view(g).canHarvest);
  }
});

test('a full wallet or basket leaves the ripe branch and ledgers unchanged for a later harvest',()=>{
  const g=pair(),{farm,orchard,grafts,store}=g;step(g,10*DAY_SECONDS);
  farm.coins=Number.MAX_SAFE_INTEGER;const before=structuredClone(grafts),ledger=structuredClone(orchard.harvests);assert.equal(pick(g).ok,false);
  assert.deepEqual(grafts,before);assert.deepEqual(orchard.harvests,ledger);
  store.mode='store';store.stock.plum.standard=Number.MAX_SAFE_INTEGER;assert.equal(pick(g).ok,false);assert.deepEqual(grafts,before);
  store.stock.plum.standard=0;assert.ok(pick(g).ok);assert.equal(farm.coins,Number.MAX_SAFE_INTEGER);assert.equal(store.stock.plum.standard,2);
});
