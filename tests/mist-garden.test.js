import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,DAY_SECONDS,START_SECONDS,getConditions} from '../src/farm.js';
import {MIST_CROPS,getMistConditions,restoreMistGarden,serializeMistGarden,advanceMistGarden,getMistPlots,
  enterMistGarden,leaveMistGarden,setMistDrain,setMistShade,plantMistRoot,harvestMistRoot} from '../src/mist-garden.js';

const year=32*DAY_SECONDS;
const time=(day,hour)=>(day-1)*DAY_SECONDS+hour*DAY_SECONDS/24-START_SECONDS;
function at(day=1,hour=9){
  const farm=createFarm();farm.elapsed=time(day,hour);const g=restoreMistGarden(null,farm);
  return {farm,g};
}
const arrive=t=>assert.ok(enterMistGarden(t.g,t.farm).ok);
function plant(t,index,crop,variety='standard'){
  const r=plantMistRoot(t.g,t.farm,index,crop,variety,t.g.plots[index].revision);assert.ok(r.ok,r.message);
}
function advance(t,seconds){t.farm.elapsed+=seconds;advanceMistGarden(t.g,t.farm);}
function prepare(crop,day,hour,shade,drain,moisture){
  const t=at(day,hour);arrive(t);if(shade)assert.ok(setMistShade(t.g,t.farm,0,true,0).ok);
  if(drain)assert.ok(setMistDrain(t.g,t.farm,'soft-drain',0).ok);
  t.g.plots[0].moisture=moisture;plant(t,0,crop);return t;
}

test('forest calendar shares every mainland date while warm monsoon, morning fog and winter clear spells follow local weather',()=>{
  const {farm}=at();const bySeason={spring:[],summer:[],autumn:[],winter:[]};
  for(let day=2;day<34;day++){
    farm.elapsed=time(day,7);const c=getMistConditions(farm),main=getConditions(farm);
    for(const k of ['day','year','seasonId','seasonDay','hour','minute'])assert.equal(c[k],main[k]);
    bySeason[c.seasonId].push(c.weatherId);assert.equal(c.snowCover,0);assert.ok(c.wetness>=0&&c.wetness<=1);
    assert.ok(c.temperature>8&&c.temperature<40);assert.ok(c.humidity>=50&&c.humidity<=100);
    if(c.weatherId==='mist'){farm.elapsed=time(day,12);const m=getMistConditions(farm);assert.equal(m.weatherId,'clear');assert.ok(m.humidity<c.humidity);}
  }
  assert.ok(bySeason.summer.filter(x=>x==='rain').length>bySeason.winter.filter(x=>x==='rain').length);
  assert.ok(Object.values(bySeason).every(v=>v.includes('clear')&&v.includes('mist')));
});

test('first arrival from the spring nursery supplies exactly four seed roots, then stock, on-site and revision guards survive reloads and retries',()=>{
  const t=at();const {farm}=t;const base=structuredClone({seeds:farm.seeds,harvests:farm.harvests,coins:farm.coins});
  assert.equal(plantMistRoot(t.g,farm,0,'taro','standard',0).ok,false);
  farm.regionId='coast';assert.equal(enterMistGarden(t.g,farm).ok,false);farm.regionId='meadow';arrive(t);
  assert.equal(enterMistGarden(t.g,farm).ok,false);assert.deepEqual(Object.values(t.g.seeds).flatMap(Object.values),[1,1,1,1]);
  plant(t,0,'taro');assert.equal(plantMistRoot(t.g,farm,0,'taro','standard',0).ok,false);
  assert.equal(plantMistRoot(t.g,farm,1,'taro','standard',0).ok,false);
  assert.equal(plantMistRoot(t.g,farm,1,'ginger','late',0).ok,false);
  assert.equal(plantMistRoot(t.g,farm,3,'ginger','early',0).ok,false);
  assert.ok(setMistShade(t.g,farm,0,true,1).ok);assert.equal(setMistShade(t.g,farm,0,false,1).ok,false);
  assert.ok(setMistDrain(t.g,farm,'soft-drain',0).ok);assert.equal(setMistDrain(t.g,farm,'hold',0).ok,false);
  assert.ok(leaveMistGarden(t.g,farm).ok);assert.equal(harvestMistRoot(t.g,farm,0,2).ok,false);
  t.g=restoreMistGarden(serializeMistGarden(t.g),farm);assert.equal(enterMistGarden(t.g,farm).first,false);
  assert.equal(t.g.seeds.taro.standard,0);farm.regionId='highland';advance(t,5);assert.equal(t.g.visiting,false);
  assert.equal(setMistShade(t.g,farm,0,false,2).ok,false);
  assert.deepEqual({seeds:farm.seeds,harvests:farm.harvests,coins:farm.coins},base);
});

test('shade filters clear midday light; draining a rainy ridge preserves ginger growth and taro tolerates longer saturation',()=>{
  for(const crop of ['ginger','taro']){
    const shade=prepare(crop,3,10,true,false,.65),sun=prepare(crop,3,10,false,false,.65);
    advance(shade,55);advance(sun,55);
    assert.ok(shade.g.plots[0].growth>sun.g.plots[0].growth*1.3);
    assert.ok(shade.g.plots[0].moisture>sun.g.plots[0].moisture);
  }
  for(const crop of ['ginger','taro']){
    const held=prepare(crop,9,0,true,false,.77),open=prepare(crop,9,0,true,true,.77);
    advance(held,170);advance(open,170);assert.equal(held.g.plots[0].waterlogging,1);
    assert.equal(open.g.plots[0].waterlogging,0);assert.ok(open.g.plots[0].moisture<held.g.plots[0].moisture);
    const ratio=held.g.plots[0].growth/open.g.plots[0].growth;
    if(crop==='ginger')assert.ok(ratio<.50);else assert.ok(ratio>.70);
  }
  const t=prepare('ginger',9,0,true,false,.97);advance(t,140);const flooded=t.g.plots[0];
  assert.equal(flooded.waterlogging,1);const previous=flooded.growth;assert.ok(setMistDrain(t.g,t.farm,'soft-drain',0).ok);
  advance(t,1);assert.ok(flooded.moisture>.99);advance(t,290);assert.ok(flooded.waterlogging<.65);
  assert.equal(flooded.cropId,'ginger');assert.ok(flooded.growth>previous);
});

test('all four cultivars yield the advertised produce, farm coins and one reusable seed once, without changing mainland crop history',()=>{
  for(const [crop,def] of Object.entries(MIST_CROPS))for(const [v,info] of Object.entries(def.varieties)){
    const t=at(2,8);arrive(t);const {farm,g}=t,coins=farm.coins,stock=structuredClone(farm.seeds),ledger=structuredClone(farm.harvests);
    plant(t,1,crop,v);assert.ok(setMistShade(g,farm,1,true,1).ok);if(crop==='ginger')assert.ok(setMistDrain(g,farm,'soft-drain',0).ok);
    assert.equal(harvestMistRoot(g,farm,1,2).ok,false);
    assert.ok(leaveMistGarden(g,farm).ok);farm.regionId='highland';advance(t,DAY_SECONDS*6);
    assert.equal(getMistPlots(g,farm)[1].stage,'ripe');assert.equal(harvestMistRoot(g,farm,1,2).ok,false);
    farm.regionId='meadow';arrive(t);const gain=harvestMistRoot(g,farm,1,2);assert.equal(gain.quantity,info.quantity);
    assert.equal(gain.coins,info.quantity*info.unitValue);assert.equal(farm.coins,coins+gain.coins);
    assert.equal(g.harvests[crop][v],info.quantity);assert.equal(g.seeds[crop][v],1);
    assert.equal(getMistPlots(g,farm)[1].stage,'empty');assert.equal(g.plots[1].shade,true);
    assert.equal(harvestMistRoot(g,farm,1,2).ok,false);plant(t,1,crop,v);
    advance(t,DAY_SECONDS*10);assert.equal(harvestMistRoot(g,farm,1,2).ok,false);assert.equal(g.harvests[crop][v],info.quantity);
    assert.deepEqual(farm.seeds,stock);assert.deepEqual(farm.harvests,ledger);
  }
});

test('time slicing, leaving the forest, a wet-season reload and 50,000 years all retain the real soil cycle',()=>{
  for(const shade of [false,true])for(const drain of [false,true]){
    const whole=prepare('ginger',8,22,shade,drain,.67);plant(whole,1,'taro','early');
    const split={farm:structuredClone(whole.farm),g:structuredClone(whole.g)};
    const pieces=[1,11,24,95,2,160,68,133,1,90,2,245,988,25];
    advance(whole,pieces.reduce((a,b)=>a+b));for(const dt of pieces){advance(split,dt);split.g=restoreMistGarden(serializeMistGarden(split.g),split.farm);}
    assert.deepEqual(split.g,whole.g);
    const near={g:structuredClone(whole.g),farm:structuredClone(whole.farm)};
    advance(near,year*3+175);advance(whole,year*50000+175);
    assert.equal(whole.g.elapsed,whole.farm.elapsed);assert.deepEqual(whole.g.plots,near.g.plots);
    assert.equal(whole.g.plots[0].growth,1);assert.equal(whole.g.harvests.ginger.standard,0);
    const snap=getMistPlots(whole.g,whole.farm);snap[0].growth=0;assert.equal(whole.g.plots[0].growth,1);
  }
});

test('small stock overflows, invalid crops and future save formats keep existing inventory and history intact',()=>{
  const t=at();arrive(t);plant(t,0,'taro');advance(t,10*DAY_SECONDS);const {farm,g}=t;
  const r=g.plots[0].revision,coins=farm.coins;g.seeds.taro.standard=Number.MAX_SAFE_INTEGER;
  assert.equal(harvestMistRoot(g,farm,0,r).ok,false);assert.equal(g.plots[0].growth,1);assert.equal(farm.coins,coins);
  g.seeds.taro.standard=0;g.harvests.taro.standard=Number.MAX_SAFE_INTEGER;assert.equal(harvestMistRoot(g,farm,0,r).ok,false);
  const copy=structuredClone(g);copy.plots[0].cropId='unfamiliar';
  for(const raw of [copy,{version:2,notes:['다음 정원']},{...g,elapsed:farm.elapsed+1}]){
    const lock=restoreMistGarden(raw,farm);assert.equal(lock.readOnly,true);assert.equal(enterMistGarden(lock,farm).ok,false);
    assert.equal(plantMistRoot(lock,farm,0,'ginger','standard',0).ok,false);assert.deepEqual(serializeMistGarden(lock),raw);
  }
  const old=restoreMistGarden(undefined,farm);assert.equal(old.visited,false);assert.equal(old.elapsed,farm.elapsed);assert.deepEqual(old.harvests.taro,{standard:0,early:0});
});
