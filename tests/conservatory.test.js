import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceFarm, createFarm, DAY_SECONDS, START_SECONDS, travel } from '../src/farm.js';
import { createJournal } from '../src/journal.js';
import { restoreBorders } from '../src/flower-borders.js';
import { restUntilMorning } from '../src/fieldwork.js';
import { restoreSeedTrays, sowTray, liftTray } from '../src/seed-trays.js';
import { restoreTransplant, liftSeedling, plantSeedling, recordWalkedTrail } from '../src/transplant.js';
import { exportGame, parseGameFile } from '../src/save-game.js';
import { advanceConservatory, finishExhibit, liftExhibit, plantExhibit, recordExhibit, restoreConservatory, waterWing } from '../src/conservatory.js';
import { conservatoryPanel } from '../src/conservatory-ui.js';

const stocked=()=>({cropId:'pea',varietyId:'early',source:'tray',originRegion:'meadow',growth:.21,trails:['pass']});
function setup(){
  const farm=createFarm(),transfer=restoreTransplant(null,farm);
  travel(farm,'highland');
  return {farm,transfer,hall:restoreConservatory(null,farm)};
}
const same=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);

test('a carried seedling moves between its bed, a conservatory and an outdoor bed, preserving provenance and growth',()=>{
  const farm=createFarm(),pot=restoreTransplant(null,farm),borders=restoreBorders(null,farm);
  const hall=restoreConservatory(null,farm);
  assert.ok(liftSeedling(pot,farm,borders,0,2).ok);assert.ok(recordWalkedTrail(pot,'meadow','highland'));
  const carried=structuredClone(pot.held);
  assert.equal(plantExhibit(hall,farm,pot,'coast',0).ok,false);
  travel(farm,'highland');
  assert.ok(plantExhibit(hall,farm,pot,'coast',0).ok);
  assert.equal(plantExhibit(hall,farm,pot,'coast',0).ok,false);assert.equal(pot.held,null);
  const plant=hall.wings.coast.plots[0];assert.equal(plant.growth,carried.growth);
  assert.deepEqual(plant.trails,['pass']);assert.equal(plant.originRegion,'meadow');assert.equal(plant.varietyId,'early');
  assert.ok(liftExhibit(hall,farm,pot,'coast',0).ok);assert.deepEqual(pot.held,carried);
  assert.equal(liftExhibit(hall,farm,pot,'coast',0).ok,false);
  assert.ok(plantSeedling(pot,farm,borders,1,4).ok);assert.equal(pot.held,null);
  assert.deepEqual(pot.placements.highland['1:4'].trails,['pass']);
});

test('an actual cottage tray feeds a wing and an occupied carrying pot cannot replace or duplicate a specimen',()=>{
  const {farm,transfer,hall}=setup();travel(farm,'coast');
  const trays=restoreSeedTrays(null,farm);
  assert.ok(sowTray(trays,farm,1,'tomato','early').ok);advanceFarm(farm,30);
  assert.ok(liftTray(trays,farm,transfer,1).ok);
  const input=structuredClone(transfer.held);assert.ok(recordWalkedTrail(transfer,'coast','highland'));travel(farm,'highland');
  assert.ok(plantExhibit(hall,farm,transfer,'coast',1).ok);
  assert.equal(hall.wings.coast.plots[1].source,'tray');assert.equal(hall.wings.coast.plots[1].growth,input.growth);
  transfer.held=stocked();
  assert.equal(plantExhibit(hall,farm,transfer,'coast',1).ok,false);
  assert.equal(liftExhibit(hall,farm,transfer,'coast',1).ok,false);
  assert.deepEqual(transfer.held,stocked());
  assert.ok(plantExhibit(hall,farm,transfer,'meadow',1).ok);
  assert.equal(plantExhibit(hall,farm,transfer,'meadow',2).ok,false);
});

test('day and weather changes, dry soil and offline sleep are independent of step sizes',()=>{
  const {farm,transfer,hall}=setup();
  farm.elapsed=DAY_SECONDS-START_SECONDS-4;
  for(const id of Object.keys(hall.wings)){
    transfer.held=stocked();assert.ok(plantExhibit(hall,farm,transfer,id,0).ok);
    hall.wings[id].moisture=.281;
  }
  const copied=structuredClone(hall),otherFarm=structuredClone(farm),start=farm.elapsed;
  farm.elapsed+=280;advanceConservatory(hall,farm);
  for(let i=1;i<=280;i++){otherFarm.elapsed=start+i;advanceConservatory(copied,otherFarm);}
  for(const id of Object.keys(hall.wings)){
    same(hall.wings[id].moisture,copied.wings[id].moisture);
    same(hall.wings[id].plots[0].growth,copied.wings[id].plots[0].growth);
  }
  assert.notEqual(hall.wings.meadow.plots[0].growth,hall.wings.coast.plots[0].growth);
  const dry=hall.wings.coast.plots[0].growth;
  restUntilMorning(farm,(f,dt)=>{advanceFarm(f,dt);advanceConservatory(hall,f);});
  assert.equal(hall.wings.coast.plots[0].growth,dry);
  assert.ok(waterWing(hall,farm,'coast').ok);assert.equal(waterWing(hall,farm,'coast').ok,false);
  otherFarm.elapsed=farm.elapsed+3_000_000*DAY_SECONDS;
  advanceConservatory(hall,otherFarm);
  assert.equal(hall.wings.coast.moisture,0);assert.ok(hall.wings.coast.plots[0].growth>dry);
  assert.equal(hall.last,otherFarm.elapsed);
});

test('matching climate, seasons and actual regional weather change the growth rate',()=>{
  function growth(wing,day){
    const {farm,transfer,hall}=setup();farm.elapsed=(day-1)*DAY_SECONDS;
    transfer.held=stocked();plantExhibit(hall,farm,transfer,wing,0);waterWing(hall,farm,wing);
    farm.elapsed+=12;advanceConservatory(hall,farm);return hall.wings[wing].plots[0].growth;
  }
  assert.ok(growth('meadow',1)>growth('coast',1)); // pea in its temperate climate
  assert.ok(growth('meadow',1)>growth('meadow',25)); // same weather, winter
  assert.ok(growth('meadow',1)>growth('meadow',3));  // spring sun versus rain
});

test('manual cataloguing is unique per wing and cultivar, survives clearing, and grants no external rewards',()=>{
  const {farm,transfer,hall}=setup(),rewards=()=>JSON.stringify([farm.coins,farm.seeds,farm.harvests,farm.bred,transfer.ledger,transfer.lastAdaptation]);
  const before=rewards();transfer.held=stocked();plantExhibit(hall,farm,transfer,'meadow',0);
  assert.equal(recordExhibit(hall,farm,'meadow',0).ok,false);
  waterWing(hall,farm,'meadow');restUntilMorning(farm,(f,dt)=>{advanceFarm(f,dt);advanceConservatory(hall,f);});
  assert.equal(hall.wings.meadow.plots[0].growth,1);assert.deepEqual(hall.catalog,{});
  assert.equal(liftExhibit(hall,farm,transfer,'meadow',0).ok,false);
  assert.equal(finishExhibit(hall,farm,'meadow',0).ok,false);
  assert.ok(recordExhibit(hall,farm,'meadow',0).ok);assert.equal(recordExhibit(hall,farm,'meadow',0).ok,false);
  const saved=structuredClone(hall.catalog['meadow:pea:early']);assert.equal(saved.originRegion,'meadow');
  assert.ok(finishExhibit(hall,farm,'meadow',0).ok);assert.equal(finishExhibit(hall,farm,'meadow',0).ok,false);
  transfer.held={...stocked(),originRegion:'coast',trails:['headland']};plantExhibit(hall,farm,transfer,'meadow',0);
  waterWing(hall,farm,'meadow');farm.elapsed+=100;advanceConservatory(hall,farm);
  assert.ok(recordExhibit(hall,farm,'meadow',0).ok);
  assert.deepEqual(hall.catalog['meadow:pea:early'],saved);assert.equal(Object.keys(hall.catalog).length,1);
  assert.equal(before,rewards());
});

test('file export/import and previous save envelopes retain current exhibits or start with six empty spaces',()=>{
  const {farm,transfer,hall}=setup();transfer.held=stocked();plantExhibit(hall,farm,transfer,'coast',1);
  transfer.held={...stocked(),source:'bed',originRegion:'coast',trails:['headland']};
  plantExhibit(hall,farm,transfer,'highland',1);
  farm.elapsed+=180;advanceConservatory(hall,farm);
  assert.ok(recordExhibit(hall,farm,'coast',1).ok);
  const file=exportGame({farm,journal:createJournal(),extensions:{conservatory:hall,transplant:transfer}});assert.ok(file.ok);
  const loaded=parseGameFile(file.text).data;assert.deepEqual(restoreConservatory(loaded.extensions.conservatory,loaded.farm),hall);
  const old=parseGameFile(JSON.stringify({version:1,farm,journal:createJournal()}));assert.ok(old.ok);
  const empty=restoreConservatory(old.data.extensions?.conservatory,old.data.farm);
  assert.deepEqual(Object.values(empty.wings).flatMap(w=>w.plots),Array(6).fill(null));assert.equal(empty.last,farm.elapsed);
  const malformed=structuredClone(hall);malformed.wings.coast.plots[1].trails=['made-up'];malformed.wings.meadow.moisture=2;
  malformed.catalog['coast:pea:early'].recordedDay=1e12;
  const clean=restoreConservatory(malformed,farm);
  assert.equal(clean.wings.coast.plots[1],null);assert.equal(clean.wings.meadow.moisture,.6);assert.deepEqual(clean.catalog,{});
  assert.deepEqual(clean.wings.highland.plots[1],hall.wings.highland.plots[1]);
});

test('live controls reject wrong/stale station commands and keep the first recorded plant until removal is confirmed',()=>{
  const {farm,transfer,hall}=setup(),ui=conservatoryPanel({farm,conservatory:hall,transplant:transfer});
  let changes=0;const hooks={changed(){changes++;},render(){},hint(){}};
  const act=(cmd,id,wing='hall-meadow')=>ui.handle(cmd,id,wing,hooks);
  transfer.held=stocked();
  assert.equal(act('hall-walk','hall-coast'),false);assert.match(ui.guide(),/hall-door/);
  assert.ok(act('hall-plant','coast:0'));assert.ok(act('hall-plant','meadow:2'));assert.equal(changes,0);assert.ok(transfer.held);
  act('hall-plant','meadow:0');act('hall-water','meadow');let matured=hall.wings.meadow.plots[0];
  farm.elapsed+=170;advanceConservatory(hall,farm);assert.equal(matured.growth,1);
  assert.match(ui.wing('meadow'),/hall-record/);act('hall-record','meadow:0');assert.equal(changes,3);
  act('hall-finish','meadow:0');assert.equal(hall.wings.meadow.plots[0],matured);
  act('hall-clear','meadow:0');assert.match(ui.wing('meadow'),/계속 전시/);act('hall-keep','meadow:0');
  act('hall-finish','meadow:0');assert.equal(hall.wings.meadow.plots[0],matured);
  act('hall-clear','meadow:0');act('hall-finish','meadow:0');assert.equal(hall.wings.meadow.plots[0],null);
  assert.match(ui.guide(),/걸어온 길/);assert.equal(changes,4);
});

test('the seed archive reads the same provenance and offers a single return route in empty and populated books',()=>{
  const {farm,transfer,hall}=setup(),ui=conservatoryPanel({farm,conservatory:hall,transplant:transfer});
  const empty=ui.catalog();assert.match(empty,/바람의 돌문에서/);
  assert.deepEqual([...empty.matchAll(/data-cmd="([^"]+)"/g)].map(m=>m[1]),['go-conservatory']);
  transfer.held=stocked();plantExhibit(hall,farm,transfer,'highland',1);waterWing(hall,farm,'highland');
  advanceFarm(farm,160);advanceConservatory(hall,farm);assert.ok(recordExhibit(hall,farm,'highland',1).ok);
  travel(farm,'meadow');const before=structuredClone(hall),outside=ui.catalog();
  assert.deepEqual([...outside.matchAll(/data-cmd="([^"]+)"/g)].map(m=>m[1]),['go-conservatory']);
  for(const text of ['샘가 화단 · 0건','모래 화단 · 0건','돌담 화단 · 1건','오두막 육묘상자','걸어온 길','일째 수록']){
    assert.ok(outside.includes(text));assert.ok(ui.guide().includes(text));
  }
  assert.ok(!outside.includes('바람의 돌문에서'));assert.deepEqual(hall,before);
});
