import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CROPS,DAY_SECONDS,REGIONS,createFarm,plant,water,harvest,advanceFarm} from '../src/farm.js';
import {CALENDAR_SECONDS,getCropCalendar} from '../src/crop-calendar.js';
import {getSeason,SEASON_DAYS} from '../src/seasons.js';
import {installFixture,restoreHomestead} from '../src/homestead.js';
import {connectDrip,pauseDrip,restoreIrrigation} from '../src/irrigation.js';
import {restoreBorders} from '../src/flower-borders.js';
import {advanceGarden} from '../src/garden-clock.js';
import {HEIRLOOMS,crossFlowers} from '../src/seed-selection.js';
import {applyPlantCare} from '../src/plant-care.js';
import {restoreCoverCrops,sowCoverCrop,clearCoverCrop} from '../src/cover-crops.js';

function seedTrial(farm,b,c,row,varietyId,watered){
  const copy=structuredClone(farm);
  copy.discoveries[row.cropId]=true;copy.seeds[row.cropId]=1;
  if(varietyId==='heirloom')(copy.bred??={})[row.cropId]=true;
  assert.equal(plant(copy,b,c,row.cropId,varietyId).ok,true);
  if(watered)water(copy,b,c);
  return copy;
}

test('nine local planting comparisons match real seeds across all regions and seasons, including midnight',()=>{
  for(const regionId of Object.keys(REGIONS))for(let season=0;season<4;season++){
    const farm=createFarm();farm.regionId=regionId;
    farm.elapsed=(season+1)*SEASON_DAYS*DAY_SECONDS-84-4;
    farm.fraction=.45;
    const garden=farm.regions[regionId],cell=garden.beds[1][5];
    cell.moisture=.253;cell.lastCropId='pea';
    garden.care[1]={mulchUntil:farm.elapsed+3,compostHarvests:2};
    const earlier=structuredClone(farm),row=getCropCalendar(farm,{b:1,c:5});
    assert.equal(row.conditions.seasonId,getSeason((season+1)*SEASON_DAYS).id);
    assert.notEqual(row.end.seasonId,row.conditions.seasonId);
    assert.equal(row.rows.length,Object.keys(CROPS).length);
    assert.equal(row.rows.find(r=>r.cropId==='lettuce').available,false);
    for(const candidate of row.rows)for(const cultivar of Object.keys(CROPS[candidate.cropId].varieties)){
      const sim=seedTrial(farm,1,5,candidate,cultivar,false);
      advanceFarm(sim,CALENDAR_SECONDS);
      assert.equal(candidate.gains[cultivar],sim.regions[regionId].beds[1][5].growth);
    }
    assert.deepEqual(farm,earlier);
  }
});

test('dry greenhouse, pre-watering, rotation and shared seed stock are independent inputs',()=>{
  const farm=createFarm(),garden=farm.regions.meadow;
  garden.greenhouseBed=0;garden.beds[0][5].moisture=.03;garden.beds[0][5].lastCropId='pea';
  garden.care[0].compostHarvests=2;
  const dry=getCropCalendar(farm,{b:0,c:5}),wet=getCropCalendar(farm,{b:0,c:5,watered:true});
  for(const row of wet.rows){
    assert.equal(row.bestSeasons.length,4);assert.equal(row.rotation,row.cropId==='pea'?0:12);
    for(const v of Object.keys(CROPS[row.cropId].varieties)){
      assert.equal(dry.rows.find(r=>r.cropId===row.cropId).gains[v],0);
      const probe=seedTrial(farm,0,5,row,v,true);advanceFarm(probe,CALENDAR_SECONDS);
      assert.equal(row.gains[v],probe.regions.meadow.beds[0][5].growth);
    }
  }
  assert.equal(garden.beds[0][5].moisture,.03);
  const open=getCropCalendar(farm);
  assert.equal(open.conditions.sheltered,false);
  assert.deepEqual(open.rows.find(r=>r.cropId==='carrot').bestSeasons.map(s=>s.id),['autumn']);
  assert.deepEqual(open.rows.find(r=>r.cropId==='tomato').bestSeasons.map(s=>s.id),['summer']);
});

test('seasonal greenhouse weather stays outdoors; a full bed falls back to named reference soil',()=>{
  const farm=createFarm(),garden=farm.regions.meadow;
  assert.equal(getCropCalendar(farm,{b:0,c:0}).c,5);
  garden.beds[0][5]={...garden.beds[0][0]};
  const full=getCropCalendar(farm,{b:0,c:0,watered:true});
  assert.equal(full.c,null);assert.equal(full.soilMoisture,null);assert.equal(full.moisture,1);
  assert.equal(full.previous,null);assert.equal(full.watered,false);
});

test('active irrigation shares limited water with actual neighbours while every cultivar is previewed separately',()=>{
  const farm=createFarm(),home=restoreHomestead(),irrigation=restoreIrrigation(null,farm);
  farm.coins=60;farm.elapsed=14;farm.fraction=.25;
  assert.ok(installFixture(home,farm,'west','barrel').ok);
  assert.ok(connectDrip(irrigation,home,farm,'west',0).ok);
  home.sites.meadow.west.rain=1.2;
  const bed=farm.regions.meadow.beds[0];
  bed[1].moisture=.21;bed[2].moisture=.24;bed[5].moisture=.22;
  const source=structuredClone({farm,home,irrigation});
  const dry=getCropCalendar(farm,{b:0,c:5});
  const fed=getCropCalendar(farm,{b:0,c:5},{home,irrigation});
  assert.equal(dry.drip,false);assert.equal(fed.drip,true);
  for(const row of fed.rows)for(const v of Object.keys(CROPS[row.cropId].varieties)){
    const actual=seedTrial(farm,0,5,row,v,false),h=structuredClone(home),line=structuredClone(irrigation);
    advanceGarden(actual,restoreBorders(null,actual),h,line,CALENDAR_SECONDS);
    assert.equal(h.sites.meadow.west.rain,0);
    assert.ok(row.gains[v]>0);
    assert.equal(row.gains[v],actual.regions.meadow.beds[0][5].growth);
    assert.equal(dry.rows.find(r=>r.cropId===row.cropId).gains[v],0);
  }
  assert.deepEqual({farm,home,irrigation},source);
});

test('local cultivars can be previewed before crossing and equipped after the marked parent ripens',()=>{
  for(const [cropId,local] of Object.entries(HEIRLOOMS)){
    const farm=createFarm();farm.regionId=local.regionId;
    const seasonIndex=['spring','summer','autumn','winter'].indexOf(local.season);
    farm.elapsed=seasonIndex*SEASON_DAYS*DAY_SECONDS;
    const lookup=(selection={})=>getCropCalendar(farm,selection).rows.find(r=>r.cropId===cropId);
    const locked=lookup();assert.equal(locked.heirloom.available,false);
    assert.equal(locked.heirloom.localFactor,1.4);assert.deepEqual(locked.heirloom.bestSeasons.map(s=>s.id),[local.season]);
    const expected=locked.gains.standard*CROPS[cropId].varieties.standard.growSeconds/local.growSeconds*1.4;
    assert.ok(Math.abs(locked.gains.heirloom-expected)<1e-12);
    const otherRegion=Object.keys(REGIONS).find(r=>r!==local.regionId);
    assert.equal(lookup({regionId:otherRegion}).heirloom.localFactor,1);
    const garden=farm.regions[farm.regionId];garden.greenhouseBed=0;
    assert.equal(lookup({b:0}).heirloom.localFactor,1);assert.equal(lookup({b:0}).heirloom.bestSeasons.length,4);
    for(const [i,varietyId] of ['standard','early'].entries()){
      garden.beds[1][i]={cropId,varietyId,growth:.58,moisture:1};
    }
    assert.ok(crossFlowers(farm,1,0,1).ok);
    assert.equal(lookup().heirloom.available,false);
    advanceFarm(farm,DAY_SECONDS);
    assert.ok(harvest(farm,1,0).ok);assert.equal(lookup().heirloom.available,true);
    assert.equal(getCropCalendar(farm).rows.find(r=>r.cropId==='carrot').heirloom,null);
  }
});

test('trial seedlings in a previously tended cell use its real soil, shade and arriving surface water without inheriting the previous leaves or consuming stock',()=>{
  const farm=createFarm(),ctx={farm},key='bed/meadow/0/0';farm.coins=250;
  for(let i=0;i<3;i++)assert.ok(applyPlantCare(ctx,key,'feedN',3).ok);
  assert.ok(applyPlantCare(ctx,key,'shade',3).ok);assert.ok(applyPlantCare(ctx,key,'sprinkle',2).ok);assert.ok(harvest(farm,0,0).ok);
  const soil=farm.plantCare.soils[key];assert.ok(soil.surface.pending>0);assert.equal(farm.plantCare.plants[key],undefined);
  const original=structuredClone(farm);
  for(const watered of [false,true]){
    const trial=getCropCalendar(farm,{b:0,c:0,watered});assert.ok(trial.managed);
    for(const candidate of trial.rows)for(const cultivar of Object.keys(CROPS[candidate.cropId].varieties)){
      const planted=seedTrial(farm,0,0,candidate,cultivar,watered);
      advanceFarm(planted,CALENDAR_SECONDS);
      assert.equal(candidate.gains[cultivar],planted.regions.meadow.beds[0][0].growth);
    }
    const plain=structuredClone(farm);delete plain.plantCare;
    assert.ok(trial.rows.find(r=>r.cropId==='carrot').gains.standard<getCropCalendar(plain,{b:0,c:0,watered}).rows.find(r=>r.cropId==='carrot').gains.standard-.015);
  }
  assert.deepEqual(farm,original);
});

test('living green manure occupies all six actual planting places in the calendar until the stand is cleared',()=>{
  const farm=createFarm();farm.regionId='highland';const cover=restoreCoverCrops(null,farm),bed=3;
  assert.ok(sowCoverCrop(cover,farm,bed,'rye').ok);const live=structuredClone(cover);
  const blocked=getCropCalendar(farm,{b:bed,c:4,watered:true},{cover});
  assert.equal(blocked.coverCrop,'호밀');assert.deepEqual(blocked.empty,[]);assert.equal(blocked.c,null);
  assert.equal(blocked.soilMoisture,null);assert.equal(blocked.watered,false);assert.equal(blocked.drip,false);assert.deepEqual(cover,live);
  assert.ok(clearCoverCrop(cover,farm,bed).ok);
  const next=getCropCalendar(farm,{b:bed,c:4},{cover});assert.equal(next.coverCrop,null);assert.equal(next.c,4);
  assert.equal(next.empty.length,6);assert.equal(next.soilMoisture,farm.regions.highland.beds[bed][4].moisture);
});

test('recommended post-sowing doses and forecast growth match the actual crop on plain and recently sprinkled soil',()=>{
  for(const withSurfaceWater of [false,true]){
    const farm=createFarm(),bed=farm.regions.meadow.beds[0];
    if(withSurfaceWater){
      farm.coins=60;assert.ok(applyPlantCare({farm},'bed/meadow/0/0','sprinkle',2).ok);
    }
    assert.ok(harvest(farm,0,0).ok);bed[0].moisture=.33;
    const unchanged=structuredClone(farm);
    const forecast=getCropCalendar(farm,{b:0,c:0,waterMode:'recommended'});
    for(const row of forecast.rows)for(const variety of Object.keys(CROPS[row.cropId].varieties)){
      const copy=seedTrial(farm,0,0,row,variety,false);
      const receipt=water(copy,0,0,'recommended');
      assert.equal(row.doses[variety],receipt.appliedMl);
      advanceFarm(copy,CALENDAR_SECONDS);
      assert.equal(row.gains[variety],copy.regions.meadow.beds[0][0].growth);
    }
    const lavender=forecast.rows.find(row=>row.cropId==='lavender');
    assert.equal(lavender.doses.standard,0);
    assert.deepEqual(farm,unchanged);
  }
});

test('a calendar seed at the branch competes with a cover crop on the main outlet of the same barrel',()=>{
  const farm=createFarm(),home=restoreHomestead(),irrigation=restoreIrrigation(null,farm);
  farm.regionId='highland';farm.coins=80;farm.elapsed=14;farm.fraction=.25;
  const cover=restoreCoverCrops(null,farm);
  assert.ok(sowCoverCrop(cover,farm,3,'rye').ok);cover.gardens.highland[3].moisture=.08;
  const bed=farm.regions.highland.beds[1];bed[5].moisture=.22;
  assert.ok(installFixture(home,farm,'west','barrel').ok);
  assert.ok(connectDrip(irrigation,home,farm,'west',3).ok);
  assert.ok(connectDrip(irrigation,home,farm,'west',1,true).ok);
  home.sites.highland.west.rain=1;
  const context={home,irrigation,cover},prior=structuredClone({farm,...context});
  const shared=getCropCalendar(farm,{b:1,c:5},context);
  assert.ok(shared.drip);
  for(const row of shared.rows){
    const actual=seedTrial(farm,1,5,row,'standard',false),h=structuredClone(home),line=structuredClone(irrigation);
    advanceGarden(actual,restoreBorders(null,actual),h,line,CALENDAR_SECONDS,structuredClone(cover));
    assert.equal(row.gains.standard,actual.regions.highland.beds[1][5].growth);
    assert.ok(line.gardens.highland.lastMl>line.gardens.highland.branch.lastMl);
  }
  assert.deepEqual({farm,...context},prior);
  pauseDrip(irrigation,farm,'west');
  const alone=getCropCalendar(farm,{b:1,c:5},context);
  assert.ok(alone.rows.some((row,i)=>row.gains.standard>shared.rows[i].gains.standard));
});
