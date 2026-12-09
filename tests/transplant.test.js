import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,plant,water,harvest,travel,DAY_SECONDS,discoverLocalCrop} from '../src/farm.js';
import {restoreBorders} from '../src/flower-borders.js';
import {restoreTransplant,liftSeedling,plantSeedling,transplantAt,recordWalkedTrail,finishTransplantHarvest,receiveSeedling,NURSERY_GROWTH} from '../src/transplant.js';
import {transplantPanel} from '../src/transplant-ui.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
import {createJournal} from '../src/journal.js';

function setup(){
  const farm=createFarm(),borders=restoreBorders(null,farm),pot=restoreTransplant(null,farm);
  return {farm,borders,pot};
}
function finances(farm){return structuredClone({coins:farm.coins,harvests:farm.harvests,seeds:farm.seeds});}

test('the plant alone travels; the two soils, treatments, seed stocks and harvest records stay with their owners',()=>{
  const {farm,borders,pot}=setup(),a=farm.regions.meadow.beds[3][2],b=farm.regions.highland.beds[1][0];
  a.lastCropId='carrot';a.moisture=.42;a.growth=.34;
  b.lastCropId='pea';b.moisture=.18;
  const from={...a},money=finances(farm),care=structuredClone(farm.regions.meadow.care);
  const mark={cropId:a.cropId,varietyId:a.varietyId,lastGrowth:a.growth,seconds:3};
  borders.visits.meadow[3][2]=mark;borders.visits.highland[1][0]={...mark};
  assert.ok(liftSeedling(pot,farm,borders,3,2).ok);assert.equal(borders.visits.meadow[3][2],null);
  assert.deepEqual(a,{cropId:null,varietyId:'standard',growth:0,moisture:.42,lastCropId:'carrot'});
  assert.equal(liftSeedling(pot,farm,borders,0,2).ok,false);assert.equal(plantSeedling(pot,farm,borders,0,1).ok,false);
  const held=structuredClone(pot.held);
  advanceFarm(farm,DAY_SECONDS*5);assert.deepEqual(pot.held,held);
  travel(farm,'highland');farm.regions.highland.greenhouseBed=1;b.moisture=.18;
  assert.ok(plantSeedling(pot,farm,borders,1,0).ok);assert.equal(borders.visits.highland[1][0],null);
  assert.deepEqual(b,{cropId:from.cropId,varietyId:from.varietyId,growth:.34,moisture:.18,lastCropId:'pea'});
  assert.equal(plantSeedling(pot,farm,borders,1,1).ok,false);assert.deepEqual(finances(farm),money);
  assert.deepEqual(farm.regions.meadow.care,care);
  advanceFarm(farm,10);assert.equal(b.growth,.34);water(farm,1,0);advanceFarm(farm,10);
  assert.ok(b.growth>.34);
});

test('55% is excluded, tied plants and marked parents stay in place, zero and just under 55% can move',()=>{
  const {farm,borders,pot}=setup(),cell=farm.regions.meadow.beds[0][1];
  for(const [growth,field] of [[.55,null],[1,null],[.31,'trained'],[.51,'crossed']]){
    Object.assign(cell,{cropId:'tomato',varietyId:'early',growth});if(field)cell[field]=true;
    const before=structuredClone(cell);assert.equal(liftSeedling(pot,farm,borders,0,1).ok,false);
    assert.deepEqual(cell,before);assert.equal(pot.held,null);if(field)delete cell[field];
  }
  for(const growth of [0,.5499]){
    cell.growth=growth;assert.ok(liftSeedling(pot,farm,borders,0,1).ok);assert.equal(pot.held.growth,growth);
    assert.ok(plantSeedling(pot,farm,borders,0,1).ok);
  }
});

test('an heirloom keeps its origin and walked paths through reloads, repeat transplants and the final harvest',()=>{
  const {farm,borders,pot}=setup();farm.bred={pea:true};
  const cell=farm.regions.meadow.beds[0][5];assert.ok(plant(farm,0,5,'pea','heirloom').ok);
  cell.growth=.38;assert.ok(liftSeedling(pot,farm,borders,0,5).ok);
  assert.equal(recordWalkedTrail(pot,'meadow','meadow'),false);
  assert.ok(recordWalkedTrail(pot,'meadow','coast'));assert.equal(recordWalkedTrail(pot,'coast','meadow'),false);
  travel(farm,'coast');assert.ok(plantSeedling(pot,farm,borders,0,0).ok);
  assert.equal(finishTransplantHarvest(pot,farm,0,0,'pea','heirloom'),null);
  let file=exportGame({farm,journal:createJournal(),extensions:{transplant:pot}});
  assert.ok(file.ok);let loaded=parseGameFile(file.text).data;
  const restored=restoreTransplant(loaded.extensions.transplant,loaded.farm);
  assert.deepEqual(transplantAt(restored,loaded.farm,0,0).trails,['estuary']);
  assert.ok(liftSeedling(restored,loaded.farm,borders,0,0).ok);
  assert.equal(transplantAt(restored,loaded.farm,0,0),null);
  assert.ok(recordWalkedTrail(restored,'coast','highland'));
  file=exportGame({farm:loaded.farm,journal:loaded.journal,extensions:{transplant:restored}});
  loaded=parseGameFile(file.text).data;
  const final=restoreTransplant(loaded.extensions.transplant,loaded.farm),f=loaded.farm;
  assert.deepEqual(final.held.trails,['estuary','headland']);assert.equal(final.held.originRegion,'meadow');
  travel(f,'highland');assert.ok(plantSeedling(final,f,borders,2,1).ok);
  water(f,2,1);advanceFarm(f,DAY_SECONDS*5);assert.ok(harvest(f,2,1).ok);
  assert.equal(finishTransplantHarvest(final,f,2,1,'pea','early'),null);
  const receipt=finishTransplantHarvest(final,f,2,1,'pea','heirloom');
  assert.equal(receipt.destinationRegion,'highland');assert.equal(receipt.originRegion,'meadow');
  assert.deepEqual(final.lastAdaptation,receipt);
  assert.deepEqual(restoreTransplant(final,f).lastAdaptation,receipt);
  assert.equal(finishTransplantHarvest(final,f,2,1,'pea','heirloom'),null);
  assert.equal(recordWalkedTrail(final,'highland','meadow'),false);
});

test('learn the local crop before a nursery gift; a global garden-day limit prevents hopping or reload claims',()=>{
  const {farm,borders,pot}=setup();
  assert.equal(receiveSeedling(pot,farm,'tidePool').ok,false);
  assert.equal(receiveSeedling(pot,farm,'springNursery').ok,false);
  assert.ok(discoverLocalCrop(farm,'springNursery').ok);
  const before=finances(farm);
  assert.ok(receiveSeedling(pot,farm,'springNursery').ok);assert.equal(pot.held.growth,NURSERY_GROWTH);
  assert.deepEqual(finances(farm),before);assert.equal(receiveSeedling(pot,farm,'springNursery').ok,false);
  assert.ok(plantSeedling(pot,farm,borders,0,5).ok);assert.equal(harvest(farm,0,5).ok,false);
  travel(farm,'coast');discoverLocalCrop(farm,'tidePool');
  const r=restoreTransplant(pot,farm);assert.equal(receiveSeedling(r,farm,'tidePool').ok,false);
  advanceFarm(farm,DAY_SECONDS);assert.ok(receiveSeedling(r,farm,'tidePool').ok);
  assert.equal(r.held.cropId,'eggplant');assert.equal(r.held.varietyId,'standard');
  travel(farm,'highland');discoverLocalCrop(farm,'alpineTerrace');advanceFarm(farm,DAY_SECONDS);
  assert.equal(receiveSeedling(r,farm,'alpineTerrace').ok,false);
  assert.ok(plantSeedling(r,farm,borders,1,2).ok);assert.ok(receiveSeedling(r,farm,'alpineTerrace').ok);
});

test('old or malformed extension data cannot create mature, locked or unearned seedlings or stale field history',()=>{
  const {farm,pot}=setup();assert.deepEqual(restoreTransplant(undefined,farm),pot);
  const sample={cropId:'pea',varietyId:'early',growth:.3,source:'bed',originRegion:'meadow',trails:[]};
  for(const changes of [{growth:-1},{growth:.55},{growth:NaN},{originRegion:'sea'},{trails:['fake']},{trails:['pass','pass']},
    {cropId:'eggplant'},{source:'nursery'},{varietyId:'heirloom'}]){
    assert.equal(restoreTransplant({...pot,held:{...sample,...changes}},farm).held,null);
  }
  pot.placements.meadow['0:5']=sample;assert.deepEqual(restoreTransplant(pot,farm).placements.meadow,{});
});

test('the inspector validates context on each click and only shows the journal card during travel',()=>{
  const {farm,borders,pot}=setup(),ui=transplantPanel(pot,farm,borders);
  const calls=[],ctx={bed:{b:0,c:2},placeId:null,changed(){calls.push('changed');},refresh(){},hint(){},worked(kind){calls.push(kind);}};
  assert.equal(ui.summary(),'');assert.ok(ui.bed(0,2).includes('transplant-lift'));
  ui.handle('transplant-lift','0:3',ctx);assert.equal(pot.held,null);
  ui.handle('transplant-lift','0:2',ctx);assert.match(ui.summary(),/운반 중인 포기/);
  ctx.bed={b:0,c:5};ui.handle('transplant-plant','0:5',ctx);assert.equal(ui.summary(),'');
  assert.deepEqual(calls,['changed','lift','changed','plant']);
  assert.match(ui.bed(0,5),/출신/);
});

test('different-climate harvests accumulate once per direction, with real walked paths and migration from a single receipt',()=>{
  const {farm,pot,borders}=setup();
  const one=(from,to,cropId,paths=[])=>{
    travel(farm,from);
    const origin=farm.regions[from].beds[3][5];
    assert.ok(plant(farm,3,5,cropId).ok);
    origin.growth=.2;assert.ok(liftSeedling(pot,farm,borders,3,5).ok);
    for(const [a,b] of paths)recordWalkedTrail(pot,a,b);
    travel(farm,to);assert.ok(plantSeedling(pot,farm,borders,3,5).ok);
    water(farm,3,5);advanceFarm(farm,DAY_SECONDS*3);assert.ok(harvest(farm,3,5).ok);
    return finishTransplantHarvest(pot,farm,3,5,cropId,'standard');
  };
  const first=one('meadow','coast','carrot',[['meadow','coast']]);
  one('coast','meadow','tomato');const last=one('meadow','coast','pumpkin',[['meadow','highland'],['highland','coast']]);
  assert.deepEqual(Object.keys(pot.ledger).sort(),['coast:meadow','meadow:coast']);
  assert.deepEqual(pot.ledger['meadow:coast'],{originRegion:'meadow',destinationRegion:'coast',cropId:'pumpkin',varietyId:'standard',
    firstDay:first.day,lastDay:last.day,count:2,trails:['estuary','pass','headland']});
  assert.deepEqual(pot.ledger['coast:meadow'].trails,[]);
  assert.deepEqual(restoreTransplant(pot,farm).ledger,pot.ledger);
  const {ledger,...old}=pot;
  const migrated=restoreTransplant(old,farm);assert.equal(migrated.ledger['meadow:coast'].count,1);
  assert.equal(migrated.ledger['meadow:coast'].firstDay,last.day);assert.equal(migrated.ledger['coast:meadow'],undefined);
  assert.match(transplantPanel(pot,farm,borders).history(),/갈대나루길/);
  assert.equal(restoreTransplant({...old,ledger},farm).ledger['meadow:coast'].count,2);
});
