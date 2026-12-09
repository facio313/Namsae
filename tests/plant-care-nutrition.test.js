import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,DAY_SECONDS,harvest,plant,travel,water} from '../src/farm.js';
import {restoreOrchard,plantTree} from '../src/orchard.js';
import {restoreGrafts,cutScion,attachScion,advanceGrafts} from '../src/orchard-grafts.js';
import {restoreRunners,runnerWork,advanceRunners} from '../src/strawberry-runners.js';
import {restoreTransplant,liftSeedling,plantSeedling} from '../src/transplant.js';
import {applyPlantCare,inspectPlantCare,forecastPlantCare,previewPlantCare,careSelection} from '../src/plant-care.js';
import {validPlantCare} from '../src/plant-care-state.js';
import {createJournal} from '../src/journal.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b);
const view=(ctx,key)=>inspectPlantCare(ctx,key).targets[0];
const apply=(ctx,key,id,d=2)=>{const r=applyPlantCare(ctx,key,id,d);assert.ok(r.ok,r.message);return r;};

test('watering and feeding phosphorus do not renew the organic matter, potassium or old soil cleanup in a coastal bed',()=>{
  const ctx={farm:createFarm()},key='bed/coast/0/0';
  travel(ctx.farm,'coast');assert.ok(plant(ctx.farm,0,0,'tomato').ok);ctx.farm.coins=100;
  for(const id of ['clean','rinse','compost'])apply(ctx,key,id,3);
  const ordinary=structuredClone(ctx),fertilized=structuredClone(ctx),baseline=structuredClone(ctx);
  let watered=0;
  for(let day=1;day<=20;day++){
    for(const world of [ctx,ordinary,fertilized,baseline])advanceFarm(world.farm,DAY_SECONDS);
    if(water(ordinary.farm,0,0).ok)watered++;
    if(day%2===0){
      apply(ctx,key,'sprinkle',1);
      apply(fertilized,key,'feedP',1);
    }
    if(day===8){
      const file=exportGame({farm:fertilized.farm,journal:createJournal()});assert.ok(file.ok,file.message);
      const loaded=parseGameFile(file.text);assert.ok(loaded.ok);fertilized.farm=loaded.data.farm;
      const raw=structuredClone(fertilized.farm.plantCare),record=raw.soils[key];
      assert.equal(record.retained.organic[0],0);
      record.retained.organic[0]=record.at;assert.equal(validPlantCare(raw,fertilized.farm.elapsed),false);
      record.retained.organic=[0,101];assert.equal(validPlantCare(raw,fertilized.farm.elapsed),false);
    }
    for(const [world,didFeed] of [[ordinary,false],[ctx,false],[fertilized,true]]){
      const reading=view(world,key).readings,reference=view(baseline,key).readings;
      for(const id of ['organic','nitrogen','potassium','pollution',...(didFeed?[]:['phosphorus','salinity'])])close(reading[id],reference[id]);
      if(didFeed&&day>1)assert.ok(reading.phosphorus>reference.phosphorus);
    }
  }
  assert.ok(watered>6);
});

test('a fully rooted strawberry daughter still needs root nutrition while its mother fills fruit on the same day',()=>{
  const farm=createFarm(),runners=restoreRunners(null,farm),ctx={farm,runners},cup=runners.gardens.meadow[3];
  const runner='runner/meadow/3/0',bed='bed/meadow/3/0';
  assert.ok(runnerWork(runners,{farm},'pin',3,0,cup.revision).ok);
  assert.ok(runnerWork(runners,{farm},'water',3,null,cup.revision,'full').ok);
  advanceFarm(farm,100);advanceRunners(runners,farm);
  assert.equal(view(ctx,runner).growth,1);assert.equal(view(ctx,bed).growth,1);
  for(const k of [runner,bed]){
    apply(ctx,k,'mulch',1);farm.plantCare.soils[k].values.potassium=48;
  }
  farm.plantCare.xp=6;const group=careSelection(ctx,runner,2);
  const q=previewPlantCare(ctx,group,'feedK',1,{scope:'needed'});
  assert.deepEqual(q.affectedTargets.map(t=>t.key),[bed]);
  assert.deepEqual(q.excludedTargets.map(t=>t.key),[runner]);
  const n=apply(ctx,runner,'feedP').affectedTargets[0].nutrition.phosphorus;
  assert.equal(n.phase,'root');assert.equal(n.growth,1);assert.equal(n.ideal[0],42);
  assert.equal(n.growthLabel,'번식컵 뿌리내림');
});

test('fruiting, dormant and just-harvested crowns use their actual phase, preserving the historical band of older feedings',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm),grafts=restoreGrafts(null,orchard,farm),ctx={farm,orchard,grafts};
  const root='tree/meadow/0',scion='graft/meadow/0',tree=orchard.gardens.meadow[0];
  farm.coins=200;assert.ok(plantTree(orchard,farm,1,'plum','early').ok);orchard.gardens.meadow[1].maturity=1;
  assert.ok(cutScion(grafts,orchard,farm,1,grafts.revision).ok);assert.ok(attachScion(grafts,orchard,farm,0,grafts.revision).ok);
  tree.maturity=1;tree.ripeness=.04;
  const branch=grafts.gardens.meadow[0];branch.union=1;branch.ripeness=.55;
  apply(ctx,root,'mulch',1);farm.plantCare.soils[root].values.potassium=42;farm.plantCare.xp=6;
  const group=careSelection(ctx,root,2),quote=previewPlantCare(ctx,group,'feedK',1,{scope:'needed'});
  assert.deepEqual(quote.affectedTargets.map(t=>t.key),[scion]);assert.deepEqual(quote.excludedTargets.map(t=>t.key),[root]);
  const f=forecastPlantCare(ctx,group,'feedK',1,{scope:'needed',seconds:240,step:30}),actual=structuredClone(ctx);
  assert.ok(applyPlantCare(actual,group,'feedK',1,{scope:'needed'}).ok);
  for(const p of f.points){
    advanceFarm(actual.farm,p.offset-actual.farm.elapsed);advanceGrafts(actual.grafts,actual.orchard,actual.farm);
    const rows=inspectPlantCare(actual,group).targets;
    for(const [i,row] of rows.entries()){
      assert.deepEqual(row.development,p.treatedByTarget[i].development);
      close(100*row.fruitProgress,p.treatedByTarget[i].fruitProgress);
    }
  }
  assert.equal(view(actual,scion).nutrition.potassium.phase,'fruit');
  const note=apply(ctx,root,'feedK').affectedTargets[0].nutrition.potassium;
  assert.equal(note.phase,'leaf');assert.equal(note.growth,1);assert.equal(note.ideal[0],40);
  const legacy=structuredClone(ctx);delete legacy.farm.plantCare.plants[root].feedings.potassium.phase;
  assert.ok(validPlantCare(legacy.farm.plantCare,legacy.farm.elapsed));
  assert.equal(view(legacy,root).nutrition.potassium.ideal[0],45);
  const raw=structuredClone(farm.plantCare);
  raw.plants[root].feedings.potassium.phase={toString:null};assert.equal(validPlantCare(raw,farm.elapsed),false);
  advanceFarm(farm,24*240);advanceGrafts(grafts,orchard,farm);tree.ripeness=.04;
  assert.equal(view(ctx,root).development.nutrientPhase,'rest');
  assert.equal(view(ctx,root).nutrition.potassium.phase,'leaf');
});

test('identical soil and dose produce a stage-specific response in both the observed band and actual root growth',()=>{
  const key='bed/meadow/0/1',improvements=[];
  for(const growth of [.18,.47]){
    const farm=createFarm(),ctx={farm},cell=farm.regions.meadow.beds[0][1];cell.growth=growth;
    const untreated=structuredClone(farm);
    const r=apply(ctx,key,'feedP'),note=r.affectedTargets[0].nutrition.phosphorus;
    close(note.growth,growth);assert.equal(note.ideal[0],growth<.3?53:49);close(note.after-note.before,14);
    close(r.rates[0].after-r.rates[0].before,note.rateChange);
    advanceFarm(farm,20);advanceFarm(untreated,20);
    improvements.push([note.rateChange,cell.growth-untreated.regions.meadow.beds[0][1].growth]);
    assert.ok(validPlantCare(farm.plantCare,farm.elapsed));
  }
  assert.ok(improvements[0][0]>improvements[1][0]+1);
  assert.ok(improvements[0][1]>improvements[1][1]*2);
});
test('a later fruit stage responds to its potassium band, while surplus dosing lowers the native growth component',()=>{
  const key='bed/meadow/1/1',responses=[];
  for(const growth of [.45,.76]){
    const ctx={farm:createFarm()};ctx.farm.coins=80;ctx.farm.regions.meadow.beds[1][1].growth=growth;
    const r=apply(ctx,key,'feedK');
    const note=r.affectedTargets[0].nutrition.potassium;assert.equal(note.ideal[0],growth>.62?54:49);
    responses.push(note.rateChange);
    apply(ctx,key,'feedK',3);const over=apply(ctx,key,'feedK',3).affectedTargets[0].nutrition.potassium;
    assert.ok(over.after>over.ideal[1]);assert.ok(over.rateChange<0);assert.deepEqual(view(ctx,key).nutrition.potassium,over);
  }
  assert.ok(responses[1]>responses[0]+1);
});
test('a portable reload retains the measured feeding stage; a one-day forecast matches both actual frame and rest advancement',()=>{
  const key='bed/meadow/0/1',ctx={farm:createFarm()};ctx.farm.regions.meadow.beds[0][1].growth=.19;
  const forecast=forecastPlantCare(ctx,key,'compost',3);assert.ok(forecast.ok);
  const action=apply(ctx,key,'compost',3);
  assert.deepEqual(Object.keys(action.affectedTargets[0].nutrition),['nitrogen','phosphorus','potassium']);
  const backup=exportGame({farm:ctx.farm,journal:createJournal()});assert.ok(backup.ok);
  const loaded={farm:parseGameFile(backup.text).data.farm};assert.deepEqual(view(loaded,key).nutrition,view(ctx,key).nutrition);
  const steps=structuredClone(loaded);
  for(let n=0;n<240;n++)advanceFarm(steps.farm,1);
  advanceFarm(loaded.farm,240);
  const after=view(loaded,key),frame=view(steps,key),expected=forecast.points.at(-1).treated;
  close(after.growth*100,expected.growth);close(after.readings.moisture,expected.moisture);
  close(after.growth,frame.growth);close(after.readings.phosphorus,frame.readings.phosphorus);
});
test('moving a seedling keeps its observation history and leaves the nutrient dose in the original soil',()=>{
  const ctx={farm:createFarm()},key='bed/meadow/0/2',dest='bed/meadow/0/5',crop=ctx.farm.regions.meadow.beds[0][2];
  crop.growth=.2;apply(ctx,key,'feedP');
  const cargo=restoreTransplant(null,ctx.farm);
  assert.ok(liftSeedling(cargo,ctx.farm,null,0,2).ok);
  assert.equal(ctx.farm.plantCare.plants['carry/transplant'].feedings,undefined);
  assert.ok(plantSeedling(cargo,ctx.farm,null,0,5).ok);
  assert.deepEqual(view(ctx,dest).nutrition,{});
  assert.equal(ctx.farm.plantCare.plants[dest].history.originKey,key);
  ctx.farm.regions.meadow.beds[0][5].growth=1;assert.ok(harvest(ctx.farm,0,5).careHarvest);
  assert.ok(plant(ctx.farm,0,2,'carrot','early').ok);
  assert.deepEqual(view(ctx,key).nutrition,{});assert.ok(ctx.farm.plantCare.soils[key].values.phosphorus>60);
});
