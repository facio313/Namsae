import test from 'node:test';
import assert from 'node:assert/strict';
import {CROPS, DAY_SECONDS, GREENHOUSE_CLIMATE, REGIONS, SOIL_RULES, advanceFarm, createFarm, getConditions, restoreFarm, travel, water} from '../src/farm.js';
import {GREENHOUSE_PRICE, bedConditions, greenhouseStatus, setGreenhouseBed} from '../src/greenhouse.js';
import {donateSeed, nativeCrops, restoreArchive} from '../src/seed-archive.js';
import {restoreJournal} from '../src/journal.js';
import {fillBarrels, installFixture, irrigateBed, restoreHomestead} from '../src/homestead.js';
import {YEAR_DAYS} from '../src/seasons.js';

const planted = (cropId, moisture) => ({cropId, varietyId:'standard', growth:0, moisture});
const close = (x,y) => assert.ok(Math.abs(x-y)<1e-9, String(x)+' and '+String(y));

test('six local cultivar donations unlock one movable glasshouse in that region',()=>{
  const farm=createFarm(),book=restoreArchive(),journal=restoreJournal();
  assert.equal(setGreenhouseBed(farm,book,1).ok,false);
  // The fixed cabinet stores the six original local seed lines. Separately
  // bred selections belong in the observation book.
  journal.harvests.meadow.pea.heirloom=1;
  assert.equal(donateSeed(book,farm,journal,'pea','heirloom').ok,false);
  assert.equal(greenhouseStatus(farm,book).donated,0);
  let donated=0;
  for(const crop of nativeCrops('meadow')){
    for(const varietyId of ['standard','early']){
      journal.harvests.meadow[crop.id][varietyId]=1;
      farm.seeds[crop.id]=1;
      assert.equal(donateSeed(book,farm,journal,crop.id,varietyId).ok,true);
      donated++;
      const s=greenhouseStatus(farm,book);
      assert.equal(s.donated,donated);assert.equal(s.unlocked,donated===6);
    }
  }
  assert.equal(donated,6);
  assert.equal(setGreenhouseBed(farm,book,4).ok,false);
  assert.equal(setGreenhouseBed(farm,book,0).ok,true);
  const original=structuredClone(farm.regions.meadow.beds);
  assert.equal(setGreenhouseBed(farm,book,2).ok,true);
  assert.equal(greenhouseStatus(farm,book).bedIndex,2);
  assert.equal(bedConditions(farm,0).sheltered,false);
  assert.equal(bedConditions(farm,2).sheltered,true);
  assert.deepEqual(farm.regions.meadow.beds,original);
  travel(farm,'coast');assert.equal(setGreenhouseBed(farm,book,1).ok,false);
  travel(farm,'meadow');assert.equal(setGreenhouseBed(farm,book,null).ok,true);
  assert.equal(bedConditions(farm,2).sheltered,false);
});

test('sheltered soil dries during rain or snow; warm and cool crops use the same mild climate in each garden',()=>{
  for(const region of Object.keys(REGIONS)){
    for(const weather of region==='highland'?['rain','snow']:['rain']){
      const f=createFarm();travel(f,region);
      for(let d=0;d<YEAR_DAYS;d++){f.elapsed=d*DAY_SECONDS;if(getConditions(f).weatherId===weather)break;}
      assert.equal(getConditions(f).weatherId,weather);
      const garden=f.regions[region];garden.greenhouseBed=1;
      for(const i of [0,1])garden.beds[i].splice(0,2,planted('carrot',.64),planted('eggplant',.64));
      advanceFarm(f,15);
      for(let i=0;i<2;i++){
        const inside=garden.beds[1][i],outside=garden.beds[0][i];
        close(inside.moisture,.64-15*GREENHOUSE_CLIMATE.evaporation);
        close(inside.growth,15*GREENHOUSE_CLIMATE.growth/CROPS[inside.cropId].growSeconds);
        assert.ok(outside.moisture>.64);
      }
      assert.equal(bedConditions(f,1).temperature,20);assert.equal(bedConditions(f,1).humidity,64);
      assert.equal(bedConditions(f,0).weatherId,weather);
    }
  }
});

test('watering can and barrel both rehydrate a sheltered bed while rainfall cannot',()=>{
  const f=createFarm(),g=f.regions.meadow;g.greenhouseBed=0;
  g.beds[0][0]=planted('corn',.18);advanceFarm(f,9*DAY_SECONDS);
  assert.equal(g.beds[0][0].growth,0);assert.equal(g.beds[0][0].moisture,0);
  assert.equal(water(f,0,0).ok,true);advanceFarm(f,8);assert.ok(g.beds[0][0].growth>0);
  const home=restoreHomestead();
  assert.equal(installFixture(home,f,'west','barrel').ok,true);
  fillBarrels(home,0,9*DAY_SECONDS);
  assert.equal(irrigateBed(home,f,'west',0).ok,true);
  assert.ok(g.beds[0].every(c=>c.moisture===1));
});

test('a sheltered plot conserves moisture through clear, cloudy and foggy days in every season',()=>{
  for(const region of Object.keys(REGIONS)){
    const seen=new Set();
    for(let d=0;d<YEAR_DAYS;d++){
      const farm=createFarm(),garden=farm.regions[region];farm.elapsed=d*DAY_SECONDS;
      const c=getConditions(farm,region);if(['rain','snow'].includes(c.weatherId))continue;
      seen.add(c.seasonId+'/'+c.weatherId);
      garden.greenhouseBed=1;
      for(const i of [0,1])garden.beds[i][0]=planted('lettuce',.76);
      advanceFarm(farm,16);
      const inside=garden.beds[1][0];
      assert.ok(inside.moisture>garden.beds[0][0].moisture,region+' '+c.seasonId+' '+c.weatherId);
      close(inside.growth,16*GREENHOUSE_CLIMATE.growth/CROPS.lettuce.growSeconds);
      assert.equal(bedConditions(farm,1,region).temperature,20);
    }
    assert.equal(seen.size,12);
  }
});

test('multi-year jumps integrate initial greenhouse moisture once, including mulch expiry and compost',()=>{
  const f=createFarm();
  for(const region of Object.keys(REGIONS)){
    const garden=f.regions[region];garden.greenhouseBed=0;
    garden.beds[0][0]=planted('pumpkin',.285);
    garden.care[0]={mulchUntil:37,compostHarvests:2};
  }
  const fromSteps=structuredClone(f);
  const duration=YEAR_DAYS*DAY_SECONDS*8+91;
  advanceFarm(f,duration);
  for(let left=duration;left>0;left-=97)advanceFarm(fromSteps,Math.min(left,97));
  const wetSeconds=37+(.285-SOIL_RULES.minGrowingMoisture-37*GREENHOUSE_CLIMATE.evaporation*SOIL_RULES.mulchedEvaporation)/GREENHOUSE_CLIMATE.evaporation;
  const expectedGrowth=wetSeconds*GREENHOUSE_CLIMATE.growth*SOIL_RULES.compostGrowth/CROPS.pumpkin.growSeconds;
  for(const id of Object.keys(REGIONS)){
    const g=f.regions[id],other=fromSteps.regions[id];
    close(g.beds[0][0].growth,expectedGrowth);
    assert.ok(expectedGrowth>0 && expectedGrowth<1);
    assert.equal(g.care[0].mulchUntil,0);
    for(let b=0;b<4;b++)for(let c=0;c<6;c++){
      close(g.beds[b][c].growth,other.beds[b][c].growth);
      close(g.beds[b][c].moisture,other.beds[b][c].moisture);
    }
  }
});

test('old farms have no glasshouse; valid saved bed indices survive a round trip',()=>{
  const f=createFarm();delete f.regions.meadow.greenhouseBed;f.regions.highland.greenhouseBed=3;
  const next=restoreFarm(JSON.stringify(f));
  assert.equal(next.regions.meadow.greenhouseBed,null);
  assert.equal(next.regions.highland.greenhouseBed,3);assert.deepEqual(next.seeds,f.seeds);
});

test('sale proceeds buy one movable house for this region without completing the seed collection',()=>{
  const farm=createFarm(),archive=restoreArchive();farm.coins=GREENHOUSE_PRICE-1;
  const buy=bed=>setGreenhouseBed(farm,archive,bed,null,null,{purchase:true});
  const before=structuredClone({farm,archive});
  assert.equal(buy(0).ok,false);assert.deepEqual({farm,archive},before);
  farm.coins=GREENHOUSE_PRICE+1;
  assert.equal(buy(4).ok,false);assert.equal(buy(null).ok,false);
  assert.equal(buy(1).ok,true);
  assert.equal(farm.coins,1);assert.equal(bedConditions(farm,1).sheltered,true);
  assert.equal(buy(1).ok,false);assert.equal(buy(2).ok,false);
  const resumed=restoreFarm(farm),saves=restoreArchive(archive);
  assert.equal(greenhouseStatus(resumed,saves).purchased,true);
  assert.equal(greenhouseStatus(resumed,saves).donated,0);
  assert.equal(setGreenhouseBed(resumed,saves,2).ok,true);assert.equal(resumed.coins,1);
  assert.equal(bedConditions(resumed,1).sheltered,false);
  travel(resumed,'coast');assert.equal(greenhouseStatus(resumed,saves).unlocked,false);
  travel(resumed,'meadow');assert.equal(setGreenhouseBed(resumed,saves,null).ok,true);
  assert.equal(bedConditions(resumed,2).sheltered,false);
});
