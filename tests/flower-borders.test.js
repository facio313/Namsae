import assert from 'node:assert/strict';
import test from 'node:test';
import {CROPS, DAY_SECONDS, advanceFarm, createFarm, getConditions, plant, restoreFarm, travel, water} from '../src/farm.js';
import {BORDER_FLOWERS, POLLINATION_SECONDS, advanceFarmWithBorders, buyBorderSeedling, discoverBorderFlower, getBorders, getPollination, harvestWithBorder, liftBorder, plantBorder, restoreBorders, waterBorder} from '../src/flower-borders.js';

const copy=value=>JSON.parse(JSON.stringify(value));
function near(a,b){assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);}
function fixture({elapsed=0,bed=0,mature=true}={}){
  const farm=createFarm();advanceFarm(farm,elapsed);
  const borders=restoreBorders(null,farm);
  discoverBorderFlower(borders,farm,'springNursery');plantBorder(borders,farm,bed,'daisy');
  waterBorder(borders,farm,bed);
  if(mature)borders.gardens.meadow[bed].growth=1;
  return {farm,borders};
}
function sow(farm,b,c,id,variety='standard',growth=.2){
  assert.ok(plant(farm,b,c,id,variety).ok);
  const cell=farm.regions[farm.regionId].beds[b][c];
  cell.growth=growth;water(farm,b,c);
  return cell;
}

test('each local flower is discovered at its habitat once; planting, lifting and replacing leave six crop cells intact',()=>{
  const farm=createFarm(), borders=restoreBorders(null,farm), originals=copy(farm.regions);
  assert.equal(discoverBorderFlower(borders,farm,'tidePool').ok,false);
  for(const [id,flower] of Object.entries(BORDER_FLOWERS)){
    travel(farm,flower.regionId);
    assert.deepEqual(getBorders(borders,farm),[null,null,null,null]);
    assert.equal(buyBorderSeedling(borders,farm,id).ok,false);
    assert.ok(discoverBorderFlower(borders,farm,flower.habitatId).ok);
    assert.equal(discoverBorderFlower(borders,farm,flower.habitatId).ok,false);
    assert.equal(borders.seedlings[id],1);
    assert.ok(plantBorder(borders,farm,3,id).ok);
    assert.equal(plantBorder(borders,farm,3,id).ok,false);
    assert.equal(borders.seedlings[id],0);
    const coins=farm.coins,rev=borders.purchaseRevision;
    assert.ok(buyBorderSeedling(borders,farm,id,rev).ok);
    assert.equal(buyBorderSeedling(borders,farm,id,rev).ok,false);
    assert.equal(farm.coins,coins-flower.price);
  }
  assert.equal(farm.coins,0);
  assert.equal(buyBorderSeedling(borders,farm,'pink').ok,false);
  assert.ok(plantBorder(borders,farm,3,'pink').ok);
  assert.equal(borders.seedlings.gentian,2);
  assert.equal(borders.seedlings.pink,0);
  assert.ok(liftBorder(borders,farm,3).ok);
  assert.equal(liftBorder(borders,farm,3).ok,false);
  assert.equal(borders.seedlings.pink,1);
  assert.deepEqual(farm.regions,originals);
});

test('a seedling matures while away; watering, rain and the passing seasons reopen bloom',()=>{
  const {farm,borders}=fixture({mature:false});
  assert.equal(getBorders(borders,farm)[0].stage,'sprout');
  travel(farm,'coast');
  advanceFarmWithBorders(borders,farm,45);
  assert.equal(getBorders(borders,farm,'meadow')[0].stage,'leaf');
  advanceFarmWithBorders(borders,farm,60);
  assert.equal(getBorders(borders,farm,'meadow')[0].stage,'bud');
  advanceFarmWithBorders(borders,farm,45);
  assert.equal(getBorders(borders,farm,'meadow')[0].stage,'bloom');
  advanceFarmWithBorders(borders,farm,180);
  assert.equal(getBorders(borders,farm,'meadow')[0].stage,'bud');
  travel(farm,'meadow');assert.ok(waterBorder(borders,farm,0).ok);
  assert.equal(getBorders(borders,farm)[0].stage,'bloom');
  assert.equal(waterBorder(borders,farm,0).ok,false);
  advanceFarmWithBorders(borders,farm,200);
  assert.equal(getConditions(farm).weatherId,'rain');
  near(borders.gardens.meadow[0].moisture,1);
  advanceFarmWithBorders(borders,farm,8*DAY_SECONDS-farm.elapsed);
  assert.equal(getBorders(borders,farm)[0].stage,'bud');
  advanceFarmWithBorders(borders,farm,8*DAY_SECONDS);waterBorder(borders,farm,0);
  assert.equal(getBorders(borders,farm)[0].stage,'bloom');
  advanceFarmWithBorders(borders,farm,8*DAY_SECONDS);
  assert.equal(getBorders(borders,farm)[0].stage,'dormant');
  advanceFarmWithBorders(borders,farm,8*DAY_SECONDS);waterBorder(borders,farm,0);
  assert.equal(getBorders(borders,farm)[0].stage,'bloom');
});

test('daytime visits require a flowering border on the same bed and real fruit growth',()=>{
  const {farm,borders}=fixture();
  const cell=sow(farm,0,5,'strawberry','early');
  sow(farm,1,5,'pumpkin');
  advanceFarmWithBorders(borders,farm,7);
  assert.deepEqual(getPollination(borders,farm,0,5),{seconds:7,target:8,ready:false});
  assert.equal(getPollination(borders,farm,1,5).seconds,0);
  cell.moisture=0;
  advanceFarmWithBorders(borders,farm,5);
  assert.equal(getPollination(borders,farm,0,5).seconds,7);
  water(farm,0,5);advanceFarmWithBorders(borders,farm,1);
  assert.equal(getPollination(borders,farm,0,5).ready,true);
  assert.deepEqual(getBorders(borders,farm)[0].pollinatedCells,[5]);
  assert.equal(getPollination(borders,farm,0,1).seconds,0);
  assert.equal(getPollination(borders,farm,0,5,'__proto__').seconds,0);
});

test('the three native borders flower in different seasons and return from winter together',()=>{
  const farm=createFarm(), borders=restoreBorders(null,farm);
  const regions=['meadow','coast','highland'];
  for(const flower of Object.values(BORDER_FLOWERS)){
    travel(farm,flower.regionId);
    discoverBorderFlower(borders,farm,flower.habitatId);
    plantBorder(borders,farm,0,flower.id);
  }
  advanceFarmWithBorders(borders,farm,2*DAY_SECONDS);
  const expected=[
    ['bloom','bloom','bud'],['bud','bloom','bloom'],['bloom','bud','bloom'],
    ['dormant','dormant','dormant'],['bloom','bloom','bud'],
  ];
  for(const [season,stages] of expected.entries()){
    if(season)advanceFarmWithBorders(borders,farm,8*DAY_SECONDS);
    const visible=regions.map(id=>{
      travel(farm,id);waterBorder(borders,farm,0);
      const border=getBorders(borders,farm)[0];
      assert.equal(border.growth,1);
      return border.stage;
    });
    assert.deepEqual(visible,stages);
  }
});

test('flowers in bud and night, mist or rain with no daytime visit give no bonus',()=>{
  for(const {elapsed,regionId,id,habitat,expected} of [
    {elapsed:96,regionId:'meadow',id:'daisy',habitat:'springNursery',expected:'clear'},
    {elapsed:2*DAY_SECONDS,regionId:'meadow',id:'daisy',habitat:'springNursery',expected:'rain'},
    {elapsed:3*DAY_SECONDS,regionId:'coast',id:'pink',habitat:'tidePool',expected:'mist'},
    {elapsed:0,regionId:'highland',id:'gentian',habitat:'alpineTerrace',expected:'mist'}]){
    const farm=createFarm();travel(farm,regionId);advanceFarm(farm,elapsed);
    const borders=restoreBorders(null,farm);discoverBorderFlower(borders,farm,habitat);plantBorder(borders,farm,0,id);
    borders.gardens[regionId][0].growth=1;sow(farm,0,5,'pumpkin');
    assert.equal(getConditions(farm).weatherId,expected);
    advanceFarmWithBorders(borders,farm,18);
    assert.equal(getPollination(borders,farm,0,5).seconds,0);
  }
  const {farm,borders}=fixture({bed:3});
  const ripe=harvestWithBorder(borders,farm,3,0);
  assert.ok(ripe.ok);assert.equal(ripe.bonusFruit,0);
  const cell=sow(farm,3,0,'strawberry','standard',.949);
  advanceFarmWithBorders(borders,farm,12);assert.equal(cell.growth,1);
  const late=getPollination(borders,farm,3,0);
  assert.ok(late.seconds>0&&late.seconds<1);
  assert.equal(harvestWithBorder(borders,farm,3,0).bonusFruit,0);
});

test('a crop reaching its drought cutoff halfway through a second gets half a visiting second',()=>{
  const {farm,borders}=fixture();
  const cell=sow(farm,0,5,'strawberry');
  cell.moisture=.24+.0048/2;
  advanceFarmWithBorders(borders,farm,12);
  near(getPollination(borders,farm,0,5).seconds,.5);
});

test('both fruits retain earned pollen through travel, lifting, reload and nighttime picking; one harvest, one seed, one extra fruit',()=>{
  for(const crop of ['strawberry','pumpkin']){
    const {farm,borders}=fixture();
    const cell=sow(farm,0,5,crop,'early',.36);
    advanceFarmWithBorders(borders,farm,POLLINATION_SECONDS);
    const early=harvestWithBorder(borders,farm,0,5);assert.equal(early.ok,false);
    assert.equal(getPollination(borders,farm,0,5).ready,true);
    assert.ok(liftBorder(borders,farm,0).ok);
    travel(farm,'coast');advanceFarmWithBorders(borders,farm,96);
    assert.equal(cell.growth,1);assert.ok(getConditions(farm).hour>=18);
    const restored=restoreFarm(copy(farm));const saved=restoreBorders(copy(borders),restored);
    travel(restored,'meadow');
    const coins=restored.coins,seeds=restored.seeds[crop];
    const reward=harvestWithBorder(saved,restored,0,5),price=CROPS[crop].varieties.early.value;
    assert.ok(reward.ok);assert.equal(reward.bonusFruit,1);assert.equal(reward.bonusCoins,price);
    assert.equal(restored.coins,coins+2*price);assert.equal(restored.seeds[crop],seeds+1);
    assert.equal(restored.harvests[crop],1);assert.equal(saved.bonusHarvests.meadow[crop],1);
    assert.equal(harvestWithBorder(saved,restored,0,5).ok,false);
    assert.ok(plant(restored,0,5,crop,'early').ok);
    assert.equal(getPollination(saved,restored,0,5).seconds,0);
    assert.equal(restored.coins,coins+2*price);
  }
});

test('bulk sleep and real-time frame slices grow the same crops, roots and pollen across a weather change',()=>{
  const {farm,borders}=fixture({elapsed:230});
  sow(farm,0,5,'strawberry','early',.13);
  const peer=restoreFarm(copy(farm)), roots=restoreBorders(copy(borders),peer);
  const standard=restoreFarm(copy(farm));
  const duration=260.75;
  advanceFarmWithBorders(borders,farm,duration);advanceFarm(standard,duration);
  for(let i=0;i<260*60+45;i++)advanceFarmWithBorders(roots,peer,1/60);
  assert.equal(farm.elapsed,peer.elapsed);near(farm.fraction,peer.fraction);
  for(const [id,region] of Object.entries(farm.regions)){
    for(const [b,bed] of region.beds.entries())for(const [c,actual] of bed.entries()){
      const expected=peer.regions[id].beds[b][c],canonical=standard.regions[id].beds[b][c];
      near(actual.growth,expected.growth);near(actual.growth,canonical.growth);
      near(actual.moisture,expected.moisture);near(actual.moisture,canonical.moisture);
    }
  }
  near(borders.gardens.meadow[0].moisture,roots.gardens.meadow[0].moisture);
  assert.equal(getPollination(borders,farm,0,5).ready,true);
  assert.deepEqual(borders.visits,roots.visits);
});

test('restoring ignores damaged or obsolete credit and creates independent regional rows',()=>{
  const {farm,borders}=fixture();sow(farm,0,5,'strawberry','early');advanceFarmWithBorders(borders,farm,4);
  let input=copy(borders);input.visits.meadow[0][5].lastGrowth=.99;
  input.gardens.meadow[0].flowerId='unknown';input.seedlings.daisy=-99;
  let restored=restoreBorders(input,farm);
  assert.equal(restored.visits.meadow[0][5],null);assert.equal(restored.gardens.meadow[0],null);
  assert.equal(restored.seedlings.daisy,0);
  input=copy(borders);input.visits.meadow[0][5].seconds=9;
  assert.equal(restoreBorders(input,farm).visits.meadow[0][5],null);
  restored=restoreBorders(copy(borders),farm);
  assert.deepEqual(restored,borders);
  restored.gardens.meadow[0].growth=.1;
  assert.equal(borders.gardens.meadow[0].growth,1);
});
