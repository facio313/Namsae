import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,travel} from '../src/farm.js';
import {restoreTransplant,liftSeedling,plantSeedling} from '../src/transplant.js';
import {restorePotYard,placePot,advancePotYard} from '../src/pot-yard.js';
import {restoreSeedTrays,sowTray,liftTray,advanceTrays,waterTray} from '../src/seed-trays.js';
import {restoreRunners,runnerWork,advanceRunners} from '../src/strawberry-runners.js';
import {restoreConservatory,plantExhibit} from '../src/conservatory.js';
import {restoreTravelPlants,travelPlantWork,advanceTravelPlants} from '../src/travel-plants.js';
import {setGreenhouseBed} from '../src/greenhouse.js';
import {createJournal} from '../src/journal.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
import {emptyPlantCare} from '../src/plant-care-state.js';
import {keepCareReading} from '../src/care-observations.js';
import {applyPlantCare,careSelection,forecastPlantCare,inspectPlantCare} from '../src/plant-care.js';
const read=(ctx,k)=>inspectPlantCare(ctx,k).targets[0];
function preserve(before,after){
  for(const key of ['pests','disease','naturalPests','naturalDisease','prune'])
    assert.ok(Math.abs(before[key]-after[key])<1e-10,key+' '+before[key]+' ≠ '+after[key]);
  assert.deepEqual(after.history,before.history);
}
test('a field note alone preserves the actual leaves at lift, whereas a soil note stays with its original cup',()=>{
  for(const metric of ['pests','disease','moisture']){
    const farm=createFarm(),runners=restoreRunners(null,farm),held=restoreTransplant(null,farm),ctx={farm,runners};
    const source='runner/meadow/3/0',dest='bed/meadow/3/5',cup=runners.gardens.meadow[3];
    assert.ok(runnerWork(runners,{farm},'pin',3,0,cup.revision).ok);
    assert.ok(runnerWork(runners,{farm},'water',3,null,cup.revision,'full').ok);
    advanceFarm(farm,95);advanceRunners(runners,farm);
    const measured=inspectPlantCare(ctx,source),p=measured.targets[0],m=measured.metrics.find(m=>m.id===metric);
    farm.plantCare=emptyPlantCare();
    const note={key:source,cropId:p.cropId,varietyId:p.varietyId,label:p.label,metric,metricLabel:m.label,ideal:m.ideal,at:farm.elapsed,value:p.readings[metric]};
    assert.ok(keepCareReading(farm.plantCare,note,farm.elapsed).ok);
    const still=structuredClone(ctx);
    for(const c of [ctx,still]){advanceFarm(c.farm,4);advanceRunners(c.runners,c.farm);}
    const before=read(still,source);
    assert.ok(runnerWork(runners,{farm,transplant:held},'lift',3,null,cup.revision).ok);
    const carrying=farm.plantCare.plants['carry/transplant'];
    if(metric==='moisture'){assert.equal(carrying,undefined);assert.equal(note.endedAt,farm.elapsed);}
    else {preserve(before.leaf,carrying);assert.equal(carrying.history,undefined);}
    const file=exportGame({farm,journal:createJournal(),extensions:{transplant:held,strawberryRunners:runners}});
    assert.ok(file.ok,file.message);const data=parseGameFile(file.text).data,hand=restoreTransplant(data.extensions.transplant,data.farm);
    advanceFarm(data.farm,75);assert.ok(plantSeedling(hand,data.farm,null,3,5).ok);
    const after=read({farm:data.farm},dest);
    if(metric!=='moisture'){
      preserve(before.leaf,after.leaf);assert.equal(data.farm.plantCare.readings[0].currentKey,dest);
      assert.equal(data.farm.plantCare.readings[0].value,note.value);
      assert.notEqual(before.readings.diseaseRisk,after.readings.diseaseRisk);
    }else assert.equal(data.farm.plantCare.plants[dest],undefined);
    assert.equal(data.farm.plantCare.xp,0);assert.equal(data.farm.plantCare.log.length,0);
    assert.equal(data.farm.plantCare.harvests,undefined);
  }
});
test('tray limits and runner roots match native transplant eligibility in the forecast, carry pot and glasshouse',()=>{
  const farm=createFarm(),seedTrays=restoreSeedTrays(null,farm),runners=restoreRunners(null,farm);
  const ctx={farm,seedTrays,runners,conservatory:restoreConservatory(null,farm)},held=restoreTransplant(null,farm);
  const tray='tray/meadow/0',runner='runner/meadow/3/0',cup=runners.gardens.meadow[3];
  farm.coins=200;assert.ok(sowTray(seedTrays,farm,0,'pea','early').ok);assert.ok(waterTray(seedTrays,farm).ok);
  assert.ok(runnerWork(runners,{farm},'pin',3,0,cup.revision).ok);
  assert.ok(runnerWork(runners,{farm},'water',3,null,cup.revision,'full').ok);
  assert.equal(read(ctx,tray).propagation.canLift,false);assert.equal(read(ctx,runner).propagation.canLift,false);
  assert.ok(applyPlantCare(ctx,runner,'removePests',2).ok);
  farm.plantCare.xp=6;
  const paired=careSelection(ctx,runner,2),mixed=forecastPlantCare(ctx,paired,'shade',1,{seconds:30});
  assert.ok(mixed.ok);assert.equal(mixed.targets.length,2);
  const initial=mixed.points[0].untreated;
  assert.equal(initial.growth,farm.regions.meadow.beds[3][0].growth*100);assert.equal(initial.runnerRoots,0);
  const tr=forecastPlantCare(ctx,tray,'feedP',1,{seconds:160}),ru=forecastPlantCare(ctx,runner,'shade',1,{seconds:160});
  assert.equal(tr.metrics[0].label,'육묘상자 모종 생장');assert.equal(ru.metrics[0].label,'번식컵 뿌리내림');
  advanceFarm(farm,160);advanceTrays(seedTrays,farm);advanceRunners(runners,farm);
  const sapling=read(ctx,tray).propagation,roots=read(ctx,runner);
  assert.deepEqual(tr.points.at(-1).untreatedByTarget[0].propagation,sapling);
  assert.deepEqual(ru.points.at(-1).untreatedByTarget[0].propagation,roots.propagation);
  assert.equal(sapling.progress,sapling.limit);assert.equal(sapling.canLift,true);
  assert.equal(roots.propagation.stage,'rooted');assert.equal(roots.propagation.progress,1);
  assert.ok(liftTray(seedTrays,farm,held,0).ok);assert.equal(held.held.growth,sapling.transplantGrowth);
  assert.ok(plantSeedling(held,farm,null,3,5).ok);
  assert.ok(runnerWork(runners,{farm,transplant:held},'lift',3,null,cup.revision).ok);
  assert.equal(held.held.growth,roots.propagation.transplantGrowth);preserve(roots.leaf,farm.plantCare.plants['carry/transplant']);
  travel(farm,'highland');assert.ok(plantExhibit(ctx.conservatory,farm,held,'coast',0).ok);
  const exhibit=read(ctx,'hall/highland/coast/0');assert.equal(exhibit.growth,.18);
  preserve(roots.leaf,exhibit.leaf);assert.equal(exhibit.propagation,undefined);
});
test('a seedling retains the observed canopy at lift, through a saved trip, and on arrival in different water and weather',()=>{
  const farm=createFarm();travel(farm,'coast');const ctx={farm},transplant=restoreTransplant(null,farm);
  const key='bed/coast/0/2';farm.regions.coast.greenhouseBed=0;
  Object.assign(farm.regions.coast.beds[0][2],{cropId:'carrot',varietyId:'standard',growth:.2,moisture:.05});
  assert.ok(applyPlantCare(ctx,key,'removePests',2).ok);advanceFarm(farm,500);
  const source=read(ctx,key);assert.ok(liftSeedling(transplant,farm,null,0,2).ok);
  preserve(source.leaf,farm.plantCare.plants['carry/transplant']);assert.equal(farm.plantCare.plants['carry/transplant'].at,500);
  advanceFarm(farm,320);travel(farm,'highland');
  const file=exportGame({farm,journal:createJournal(),extensions:{transplant}});assert.ok(file.ok);
  const data=parseGameFile(file.text).data,held=restoreTransplant(data.extensions.transplant,data.farm);
  assert.ok(plantSeedling(held,data.farm,null,3,0).ok);
  const arrival=read({farm:data.farm},'bed/highland/3/0');preserve(source.leaf,arrival.leaf);
  assert.notEqual(arrival.readings.diseaseRisk,source.readings.diseaseRisk);
  assert.equal(arrival.leaf.at,820);assert.equal(data.farm.plantCare.log.length,1);
});
test('lifting a tray seedling samples the shared reservoir at that very moment before the plant is detached',()=>{
  const farm=createFarm(),seedTrays=restoreSeedTrays(null,farm),ctx={farm,seedTrays},key='tray/meadow/0',transplant=restoreTransplant(null,farm);
  assert.ok(sowTray(seedTrays,farm,0,'pea','early').ok);assert.ok(applyPlantCare(ctx,key,'removePests',1).ok);
  advanceFarm(farm,240);advanceTrays(seedTrays,farm);
  const tray=seedTrays.gardens.meadow;assert.ok(tray.cells[0].growth>=.12);assert.notEqual(tray.moisture,.55);
  const source=read(ctx,key).leaf;assert.ok(liftTray(seedTrays,farm,transplant,0).ok);preserve(source,farm.plantCare.plants['carry/transplant']);
});
test('opening a glass case, lifting a glasshouse and moving a sunny pot change current exposure while preserving earlier observations',()=>{
  const farm=createFarm(),yard=restorePotYard(null,farm),travelPlants=restoreTravelPlants(null,farm);
  const ctx={farm,potYard:yard,travelPlants,site:{kind:'cottage',regionId:'meadow'}};
  const box=travelPlants.cases.meadow,k='case/meadow',p='pot/meadow/0',b='bed/meadow/0/1';
  box.plant={id:1,cropId:'cactus',varietyId:'standard',origin:'island',maturity:.3,ripeness:0,harvests:0};
  box.moisture=.89;box.lid='closed';
  assert.ok(placePot(yard,farm,4.5,13.5).ok);Object.assign(yard.gardens.meadow[0],{cropId:'tomato',varietyId:'standard',growth:.4,moisture:.7});
  farm.regions.meadow.greenhouseBed=0;
  for(const key of [k,p,b])assert.ok(applyPlantCare(ctx,key,'removePests',1).ok);
  advanceFarm(farm,240);advancePotYard(yard,farm);advanceTravelPlants(travelPlants,farm);
  assert.ok(applyPlantCare(ctx,p,'sprinkle',2).ok);advanceFarm(farm,1);advancePotYard(yard,farm);advanceTravelPlants(travelPlants,farm);
  const previous=[k,p,b].map(key=>read(ctx,key)),xp=farm.plantCare.xp;assert.ok(previous[1].infiltration.pending>0);
  assert.ok(travelPlantWork(travelPlants,ctx,{kind:'lid',lid:'open'},travelPlants.revision).ok);
  assert.ok(placePot(yard,farm,4.5,11,0).ok);assert.ok(setGreenhouseBed(farm,null,null).ok);
  const next=[k,p,b].map(key=>read(ctx,key));
  for(const [i,t] of next.entries()){
    preserve(previous[i].leaf,t.leaf);
    assert.ok(Math.abs(previous[i].readings.surfaceMoisture-t.readings.surfaceMoisture)<1e-8);
    assert.deepEqual(t.infiltration,previous[i].infiltration);
  }
  assert.notEqual(previous[0].readings.humidity,next[0].readings.humidity);assert.notEqual(previous[1].readings.shade,next[1].readings.shade);
  assert.notEqual(previous[2].readings.wind,next[2].readings.wind);assert.equal(farm.plantCare.log.length,4);assert.equal(farm.plantCare.xp,xp);
});

test('a clear case lid slows the drying of freshly sprinkled growing medium and uses its actual six-hour window air in the forecast',()=>{
  const farm=createFarm(),travelPlants=restoreTravelPlants(null,farm),key='case/meadow';
  const opened={farm,travelPlants,site:{kind:'cottage',regionId:'meadow'}},box=travelPlants.cases.meadow;
  travelPlants.revision=1;box.plant={id:1,origin:'mist',cropId:'taro',varietyId:'early',maturity:.1,ripeness:0,harvests:0};
  box.moisture=.58;farm.coins=200;
  assert.ok(applyPlantCare(opened,key,'sprinkle',2).ok);
  const sealed=structuredClone(opened);
  assert.ok(travelPlantWork(sealed.travelPlants,sealed,{kind:'lid',lid:'closed'},sealed.travelPlants.revision).ok);
  const before=read(opened,key),shut=read(sealed,key);
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);
  assert.deepEqual([shut.travelCase.origin,shut.travelCase.stage,shut.travelCase.harvests,shut.travelCase.optimalMoisture,shut.travelCase.preferredLid],
    ['mist','sprout',0,80,'closed']);
  close(shut.travelCase.lidGrowth,113);close(before.travelCase.lidGrowth,75);
  assert.equal(before.travelCase.lid,'open');assert.equal(shut.travelCase.lid,'closed');
  assert.equal(shut.travelCase.window.hour,6);close(shut.readings.temperature,shut.travelCase.window.temperature+3.5);
  close(shut.readings.temperature-before.readings.temperature,3.5);
  close(shut.readings.humidity-before.readings.humidity,8);
  close(shut.readings.wind/before.readings.wind,.56);
  close(shut.readings.shade,before.readings.shade);close(shut.readings.surfaceMoisture,before.readings.surfaceMoisture);
  const q=forecastPlantCare(sealed,key,'vent',1,{seconds:240,step:30});assert.ok(q.ok,q.message);
  assert.equal(q.metrics.find(m=>m.id==='fruitProgress').label,'땅속줄기 비대');
  const worked=structuredClone(sealed);assert.ok(applyPlantCare(worked,key,'vent',1).ok);
  for(const point of q.points){
    while(opened.farm.elapsed<point.offset)for(const c of [opened,sealed,worked]){
      advanceFarm(c.farm,1);advanceTravelPlants(c.travelPlants,c.farm);
    }
    for(const [c,curve] of [[sealed,point.untreatedByTarget[0]],[worked,point.treatedByTarget[0]]]){
      const row=read(c,key);close(row.growth*100,curve.growth);assert.deepEqual(row.travelCase,curve.travelCase);
      assert.deepEqual(row.development,curve.development);
      if(row.travelCase.stage==='sprout')assert.equal(row.development.nutrientPhase,'root');
      if(row.travelCase.stage==='bulking'||row.travelCase.stage==='ripe')assert.equal(row.development.nutrientPhase,'storage');
      for(const id of ['surfaceMoisture','moisture','temperature','humidity','wind','diseaseRisk','disease'])close(row.readings[id],curve[id]);
    }
    if(point.offset===60){
      const a=read(opened,key),b=read(sealed,key);
      assert.ok(b.moisture>a.moisture+.1);assert.ok(b.readings.surfaceMoisture>a.readings.surfaceMoisture+9);
      assert.ok(b.growth>a.growth+.1);
    }
  }
});
