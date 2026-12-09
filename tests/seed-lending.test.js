import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,plant,harvest,water,advanceFarm,travel,CROPS} from '../src/farm.js';
import {createJournal,recordGardenAction} from '../src/journal.js';
import {restoreArchive,archiveTotal,donateSeed,withdrawSeeds} from '../src/seed-archive.js';
import {borrowSeed,returnSeed,seedLending,loanCanReturn} from '../src/seed-lending.js';

const localHarvest=(j,region,crop,variety)=>recordGardenAction(j,{type:'harvest',regionId:region,cropId:crop,varietyId:variety});
test('a grower without money or seeds can borrow, grow the requested variety, sell it and conserve its seed',()=>{
  const farm=createFarm(),journal=createJournal();let archive=restoreArchive();
  farm.coins=0;farm.seeds.carrot=0;
  assert.equal(borrowSeed(archive,farm,journal,'meadow','carrot','early',0).ok,true);
  assert.equal(farm.seeds.carrot,1);assert.equal(farm.coins,0);
  assert.equal(plant(farm,0,5,'carrot','early').ok,true);
  const cell=farm.regions.meadow.beds[0][5];
  while(cell.growth<1){water(farm,0,5);advanceFarm(farm,15);}
  assert.equal(harvest(farm,0,5).ok,true);localHarvest(journal,'meadow','carrot','early');
  archive=restoreArchive(JSON.parse(JSON.stringify(archive)));
  assert.equal(loanCanReturn(seedLending(archive).active,farm,journal),true);
  assert.equal(returnSeed(archive,farm,journal,'meadow',1,true).ok,true);
  assert.equal(farm.coins,CROPS.carrot.varieties.early.value);assert.equal(farm.seeds.carrot,0);assert.equal(archiveTotal(archive,'meadow'),1);
  assert.equal(returnSeed(archive,farm,journal,'meadow',1,true).ok,false);
  assert.equal(borrowSeed(archive,farm,journal,'meadow','carrot','early',2).ok,false);
  assert.equal(withdrawSeeds(archive,farm,'carrot','early').ok,true);assert.equal(farm.seeds.carrot,2);
  assert.equal(Object.keys(seedLending(archive).returns).length,1);
});
test('only the borrowed home and variety count after the loan, with one open record and a reversible unused seed',()=>{
  const f=createFarm(),j=createJournal(),a=restoreArchive();
  localHarvest(j,'meadow','carrot','early');
  assert.equal(borrowSeed(a,f,j,'meadow','lettuce','early',0).ok,false);
  assert.equal(borrowSeed(a,f,j,'meadow','tomato','standard',0).ok,false);
  assert.equal(borrowSeed(a,f,j,'meadow','carrot','early',0).ok,true);
  assert.equal(borrowSeed(a,f,j,'meadow','pea','standard',0).ok,false);
  assert.equal(donateSeed(a,f,j,'carrot','early').ok,false);
  assert.equal(returnSeed(a,f,j,'meadow',1,true).ok,false);
  localHarvest(j,'coast','carrot','early');localHarvest(j,'meadow','carrot','standard');
  assert.equal(returnSeed(a,f,j,'meadow',1,true).ok,false);
  travel(f,'coast');assert.equal(borrowSeed(a,f,j,'coast','tomato','standard',1).ok,false);
  assert.equal(returnSeed(a,f,j,'coast',1,false).ok,false);
  travel(f,'meadow');assert.equal(returnSeed(a,f,j,'meadow',1,false).ok,true);
  assert.equal(f.seeds.carrot,5);assert.deepEqual(seedLending(a).returns,{});
  assert.equal(borrowSeed(a,f,j,'meadow','carrot','early',2).ok,true);
  assert.equal(returnSeed(a,f,j,'meadow',1,false).ok,false);
  assert.equal(f.seeds.carrot,6);
});
test('future library records survive archive restoration and arithmetic failures do not edit existing balances',()=>{
  const f=createFarm(),j=createJournal(),raw={version:8,active:{future:'other'},returns:[]};
  const a=restoreArchive({seedLending:raw});
  assert.equal(seedLending(a),null);assert.equal(borrowSeed(a,f,j,'meadow','carrot','early',0).ok,false);
  assert.deepEqual(a.seedLending,raw);
  const before=restoreArchive();
  f.seeds.carrot=Number.MAX_SAFE_INTEGER;
  assert.equal(borrowSeed(before,f,j,'meadow','carrot','early',0).ok,false);
  assert.equal(before.seedLending,undefined);
});
