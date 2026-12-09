import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,travel,DAY_SECONDS,START_SECONDS,SOIL_RULES,harvest,plant,advanceFarm} from '../src/farm.js';
import {YEAR_DAYS} from '../src/seasons.js';
import {COVER_SPECIES,restoreCoverCrops,getCoverBeds,coverBlocksPlanting,sowCoverCrop,waterCoverCrop,turnCoverCrop,clearCoverCrop,advanceCoverCrops} from '../src/cover-crops.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' and '+b);
function setup(region='coast',elapsed=0){
  const farm=createFarm();travel(farm,region);advanceFarm(farm,elapsed);
  return {farm,cover:restoreCoverCrops(null,farm)};
}
function step(farm,cover,seconds){advanceFarm(farm,seconds);advanceCoverCrops(cover,farm);}
const row=(cover,farm,bed=0)=>getCoverBeds(cover,farm)[bed];
const year=YEAR_DAYS*DAY_SECONDS;

test('legacy games stay unchanged; full beds, a single remaining crop and greenhouse roofs protect their six cells',()=>{
  const farm=createFarm(),original=structuredClone(farm),cover=restoreCoverCrops(undefined,farm);
  for(const id of ['meadow','coast','highland']){
    const beds=getCoverBeds(cover,farm,id);assert.equal(beds.length,4);
    assert.ok(beds.every((r,i)=>r.bed===i&&r.species===null&&r.stage==='empty'));
  }
  assert.equal(sowCoverCrop(cover,farm,0,'clover').ok,false);
  travel(farm,'coast');assert.equal(sowCoverCrop(cover,farm,1,'rye').ok,false);
  farm.regions.coast.greenhouseBed=2;assert.equal(sowCoverCrop(cover,farm,2,'buckwheat').ok,false);
  for(const b of [-1,4,'1',2.5])assert.equal(sowCoverCrop(cover,farm,b,'clover').ok,false);
  assert.equal(sowCoverCrop(cover,farm,0,'__proto__').ok,false);assert.deepEqual(getCoverBeds(cover,farm,'island'),[]);
  assert.deepEqual(original.regions.meadow,farm.regions.meadow);
  assert.deepEqual(original.seeds,farm.seeds);assert.deepEqual(original.harvests,farm.harvests);assert.equal(farm.coins,original.coins);
  assert.equal(Object.values(farm.regions).flatMap(g=>g.beds.flat()).length,72);
});

test('free seed, irrigation, premature removal and stale commands keep history and inventory exact',()=>{
  const {farm,cover}=setup(),original=structuredClone(farm);
  for(const cell of farm.regions.coast.beds[0])cell.moisture=.20;
  const before=row(cover,farm);assert.ok(before.canSow);
  assert.ok(sowCoverCrop(cover,farm,0,'clover',before.revision).ok);
  assert.equal(row(cover,farm).stage,'sprout');assert.ok(coverBlocksPlanting(cover,'coast',0));assert.equal(coverBlocksPlanting(cover,'highland',0),false);
  const rev=row(cover,farm).revision;assert.equal(waterCoverCrop(cover,farm,0,before.revision).ok,false);
  const watered=waterCoverCrop(cover,farm,0,rev);assert.ok(watered.ok);
  assert.equal(watered.appliedMl,14400);close(row(cover,farm).moisture,.60);
  assert.equal(waterCoverCrop(cover,farm,0).ok,false);assert.equal(turnCoverCrop(cover,farm,0).ok,false);
  assert.ok(clearCoverCrop(cover,farm,0).ok);assert.equal(clearCoverCrop(cover,farm,0).ok,false);
  assert.equal(row(cover,farm).canSow,true);assert.equal(row(cover,farm).stage,'empty');
  assert.deepEqual(cover.history.coast.clover,{sown:1,turned:0});assert.ok(sowCoverCrop(cover,farm,0,'rye').ok);
  assert.equal(clearCoverCrop(cover,farm,0,rev).ok,false);assert.equal(row(cover,farm).species,'rye');
  for(const cell of original.regions.coast.beds[0])cell.moisture=row(cover,farm).moisture;
  assert.deepEqual(farm,original);
});

test('a mature stand feeds its own soil, speeds subsequent food crops and is consumed by actual harvests only',()=>{
  const {farm,cover}=setup(),original=structuredClone(farm);
  assert.ok(sowCoverCrop(cover,farm,0,'buckwheat').ok);assert.equal(waterCoverCrop(cover,farm,0).ok,false);
  step(farm,cover,3*DAY_SECONDS);const ripe=row(cover,farm);assert.equal(ripe.stage,'ripe');assert.ok(ripe.canTurn);
  const snapshot=structuredClone(farm),turned=turnCoverCrop(cover,farm,0,ripe.revision);
  assert.equal(turned.compostHarvests,3);assert.equal(turnCoverCrop(cover,farm,0,ripe.revision).ok,false);
  assert.equal(coverBlocksPlanting(cover,'coast',0),false);
  const stubble=row(cover,farm);assert.equal(stubble.stage,'stubble');assert.equal(stubble.species,'buckwheat');assert.ok(stubble.canSow);
  assert.deepEqual(cover.history.coast.buckwheat,{sown:1,turned:1});
  assert.equal(farm.coins,original.coins);assert.deepEqual(farm.seeds,original.seeds);assert.deepEqual(farm.harvests,original.harvests);
  for(const cell of snapshot.regions.coast.beds[0])cell.moisture=ripe.moisture;
  assert.deepEqual(farm.regions.coast.beds,snapshot.regions.coast.beds);assert.equal(farm.regions.coast.care[2].compostHarvests,0);
  assert.equal(restoreCoverCrops(structuredClone(cover),farm).gardens.coast[0].stage,'stubble');
  for(const [b,c] of [[0,0],[0,1],[0,2],[2,0]]){
    farm.regions.coast.beds[b][c].moisture=1;assert.ok(plant(farm,b,c,'carrot').ok);
  }
  step(farm,cover,20);const gardens=farm.regions.coast;
  assert.equal(harvest(farm,0,0).ok,false);close(gardens.beds[0][0].growth,SOIL_RULES.compostGrowth*gardens.beds[2][0].growth);
  assert.equal(row(cover,farm).stage,'empty');assert.equal(row(cover,farm).canSow,false);
  step(farm,cover,2*DAY_SECONDS);
  for(let c=0;c<3;c++){assert.ok(harvest(farm,0,c).ok);assert.equal(gardens.care[0].compostHarvests,2-c);assert.equal(harvest(farm,0,c).ok,false);}
  assert.ok(row(cover,farm).canSow);
});

test('the first turnable stage offers two harvest charges and protects existing compost and mulch',()=>{
  const {farm,cover}=setup();sowCoverCrop(cover,farm,0,'rye');waterCoverCrop(cover,farm,0);
  let bed=row(cover,farm);
  for(let i=0;i<600&&bed.stage!=='stand';i++){step(farm,cover,1);bed=row(cover,farm);}
  assert.equal(bed.stage,'stand');assert.equal(bed.turnCharges,2);
  const care=farm.regions.coast.care[0];care.mulchUntil=farm.elapsed+360;const mulchUntil=care.mulchUntil;
  care.compostHarvests=2;assert.equal(row(cover,farm).canTurn,false);assert.equal(turnCoverCrop(cover,farm,0).ok,false);
  assert.equal(row(cover,farm).species,'rye');care.compostHarvests=1;
  assert.equal(turnCoverCrop(cover,farm,0).compostHarvests,2);assert.equal(care.mulchUntil,mulchUntil);assert.equal(care.compostHarvests,2);
  assert.ok(sowCoverCrop(cover,farm,0,'clover').ok);assert.equal(cover.history.coast.rye.turned,1);
});

test('region, root moisture, seasons, dry spells and rain determine actual growth while the player travels',()=>{
  const calendar=(region,species,day,moisture)=>{
    const {farm,cover}=setup(region,(day-1)*DAY_SECONDS-START_SECONDS);const b=region==='highland'?1:0;
    for(const cell of farm.regions[region].beds[b])cell.moisture=moisture;
    assert.ok(sowCoverCrop(cover,farm,b,species).ok);travel(farm,'meadow');step(farm,cover,45);
    return getCoverBeds(cover,farm,region)[b];
  };
  assert.ok(calendar('coast','buckwheat',9,1).growth>calendar('coast','buckwheat',25,1).growth*4);
  assert.equal(calendar('highland','buckwheat',26,1).growth,0);
  assert.ok(calendar('highland','rye',26,1).growth>0);
  assert.ok(calendar('coast','clover',3,1).growth>calendar('coast','clover',3,.1).growth);
  const dry=calendar('coast','clover',3,.1);assert.equal(dry.growth,0);assert.ok(dry.moisture<.1);
  const rain=calendar('coast','clover',2,.1);assert.ok(rain.growth>0);assert.ok(rain.moisture>.35);
  for(const species of Object.values(COVER_SPECIES)){assert.ok(species.name&&species.description&&species.regionId);}
});

test('small slices, sleep-sized jumps, mid-growth reload and huge calendar catch-up agree across all regions',()=>{
  const {farm,cover}=setup();
  for(const [r,b,s] of [['coast',0,'clover'],['highland',2,'rye'],['meadow',0,'buckwheat']]){
    travel(farm,r);if(r==='meadow')for(const c of farm.regions.meadow.beds[0])c.cropId=null;
    sowCoverCrop(cover,farm,b,s);waterCoverCrop(cover,farm,b);
  }
  const a=structuredClone(farm),b=structuredClone(farm),batched=structuredClone(cover);let sliced=structuredClone(cover);
  step(a,batched,411);for(let t=0;t<411;t++){step(b,sliced,1);if(t===61)sliced=restoreCoverCrops(JSON.parse(JSON.stringify(sliced)),b);}
  const equivalent=(left,right)=>{for(const id of Object.keys(left.gardens))for(let i=0;i<4;i++){const x=left.gardens[id][i],y=right.gardens[id][i];assert.equal(x.stage,y.stage);assert.equal(x.species,y.species);close(x.moisture,y.moisture);close(x.growth,y.growth);}};
  equivalent(batched,sliced);assert.deepEqual(batched.history,sliced.history);
  step(a,batched,year*50000+1331);step(b,sliced,year*3+1331);equivalent(batched,sliced);
  assert.ok(batched.gardens.meadow[0].growth===1&&batched.gardens.coast[0].growth===1&&batched.gardens.highland[2].growth===1);
});

test('restore drops conflicting cover instead of changing older food crops and roofs, and handles partial values',()=>{
  const {farm,cover}=setup();const garden=farm.regions.coast;
  for(const b of [0,2,3])sowCoverCrop(cover,farm,b,'clover');assert.ok(plant(farm,0,0,'pea').ok);garden.greenhouseBed=2;
  const raw=structuredClone(cover);raw.elapsed=10000;raw.gardens.coast[3].growth=Infinity;raw.history.coast.clover.turned=90;
  const before=structuredClone(farm),back=restoreCoverCrops(raw,farm);
  assert.equal(back.elapsed,farm.elapsed);assert.ok(back.gardens.coast.every(row=>row.stage==='empty'));
  assert.equal(back.history.coast.clover.turned,back.history.coast.clover.sown);assert.deepEqual(before,farm);
  const partial=restoreCoverCrops({gardens:{coast:[null]}},farm);assert.equal(partial.gardens.coast.length,4);
  assert.deepEqual(advanceCoverCrops(partial,farm),undefined);assert.deepEqual(restoreCoverCrops(structuredClone(partial),farm),partial);
});

test('only a successful turn or clearing gives root-zone water to the six cells, preserving other gardens, crops, roofs and bed history',()=>{
  for(const finish of [turnCoverCrop,clearCoverCrop]){
    const {farm,cover}=setup(),g=farm.regions.coast;
    g.beds[0].forEach((cell,i)=>Object.assign(cell,{moisture:i/10,lastCropId:'carrot'}));
    g.greenhouseBed=3;g.care[0].mulchUntil=700;
    assert.ok(sowCoverCrop(cover,farm,0,'rye').ok);assert.ok(waterCoverCrop(cover,farm,0).ok);
    // A young stand cannot be turned. A command with an old revision cannot clear it.
    const before=structuredClone(farm);
    assert.equal(turnCoverCrop(cover,farm,0).ok,false);assert.equal(clearCoverCrop(cover,farm,0,0).ok,false);
    assert.deepEqual(farm,before);
    if(finish===turnCoverCrop)step(farm,cover,DAY_SECONDS*3);
    const roots=row(cover,farm,0).moisture,expected=structuredClone(farm);
    for(const cell of expected.regions.coast.beds[0])cell.moisture=roots;
    if(finish===turnCoverCrop)expected.regions.coast.care[0].compostHarvests=3;
    assert.ok(finish(cover,farm,0).ok);assert.deepEqual(farm,expected);
    assert.ok(plant(farm,0,0,'pea').ok);assert.equal(g.beds[0][0].moisture,roots);
    const planted=structuredClone(farm);assert.equal(finish(cover,farm,0).ok,false);assert.deepEqual(farm,planted);
    assert.ok(sowCoverCrop(cover,farm,2,'clover').ok);g.greenhouseBed=2;
    const roofed=structuredClone(farm);assert.equal(finish(cover,farm,2).ok,false);assert.deepEqual(farm,roofed);
  }
});
