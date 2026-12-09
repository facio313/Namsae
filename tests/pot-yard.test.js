import assert from 'node:assert/strict';
import test from 'node:test';
import {CROPS,DAY_SECONDS,START_SECONDS,createFarm,restoreFarm,advanceFarm,travel,getConditions} from '../src/farm.js';
import {createJournal,restoreJournal} from '../src/journal.js';
import {restoreHomestead} from '../src/homestead.js';
import {restoreBasket} from '../src/harvest-basket.js';
import {restoreBorders} from '../src/flower-borders.js';
import {restoreTransplant,liftSeedling,recordWalkedTrail} from '../src/transplant.js';
import {restorePotYard,placePot,tendPot,advancePotYard} from '../src/pot-yard.js';

const copy=x=>JSON.parse(JSON.stringify(x));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);
function context(){
  const farm=createFarm();
  return {farm,potYard:restorePotYard(null,farm),transplant:restoreTransplant(null,farm),basket:restoreBasket(),home:restoreHomestead(),journal:createJournal(),prefs:{cropId:'carrot',varietyId:'early'}};
}
function tick(c,dt){advanceFarm(c.farm,dt);advancePotYard(c.potYard,c.farm);}
function pot(c,id=0){return c.potYard.gardens[c.farm.regionId].find(row=>row.id===id);}
function add(c,x=4.5,z=12){const r=placePot(c.potYard,c.farm,x,z);assert.ok(r.ok,r.message);return r;}

test('new yards have local free pots, charge once on valid placement, and preserve occupied pots on failed moves',()=>{
  const c=context(),{farm,potYard:y}=c,firstBalance=farm.coins;
  assert.deepEqual(y.gardens,{meadow:[],coast:[],highland:[]});
  for(const [x,z] of [[-10,5],[Infinity,12],[3.25,12]])assert.equal(placePot(y,farm,x,z).ok,false);
  const first=add(c,4.54,11.96);assert.deepEqual([first.id,first.x,first.z,first.cost],[0,4.5,12,0]);
  assert.equal(farm.coins,firstBalance);assert.equal(placePot(y,farm,4.54,11.96).ok,false);
  assert.ok(tendPot(c,0,'sow').ok);const before=copy(pot(c));
  add(c,6.25,12);assert.equal(farm.coins,firstBalance-6);
  assert.equal(placePot(y,farm,6.21,11.99,0).ok,false);assert.deepEqual(pot(c),before);
  assert.equal(placePot(y,farm,7.75,11,99).ok,false);
  const moved=placePot(y,farm,4.75,13.55,0);assert.ok(moved.ok);assert.equal(moved.cost,0);
  assert.deepEqual(pot(c),{...before,x:4.75,z:13.5});assert.equal(placePot(y,farm,4.75,13.55,0).ok,false);
  farm.coins=5;assert.equal(placePot(y,farm,8,12).ok,false);assert.equal(y.gardens.meadow.length,2);assert.equal(farm.coins,5);
  farm.coins=6;add(c,8,12);assert.equal(farm.coins,0);assert.equal(placePot(y,farm,7,13.75).ok,false);
  travel(farm,'coast');assert.equal(add(c).cost,0);assert.equal(pot(c).cropId,null);
  travel(farm,'highland');assert.equal(add(c).cost,0);assert.equal(y.gardens.meadow.length,3);
});

test('sowing, watering, cash and stored harvests use the real farm ledger, journal and compost bin exactly once',()=>{
  const c=context(),{farm,basket,home,journal}=c;
  add(c);home.sites.meadow.west.fixture='bin';
  const fields=copy(farm.regions.meadow.beds),coins=farm.coins,seeds=farm.seeds.carrot;
  const failBefore=copy(c);assert.equal(tendPot(c,2,'harvest').ok,false);assert.equal(tendPot(c,0,'wrong').ok,false);assert.deepEqual(c,failBefore);
  assert.ok(tendPot(c,0,'sow').ok);assert.equal(tendPot(c,0,'sow').ok,false);assert.equal(farm.seeds.carrot,seeds-1);
  assert.equal(tendPot(c,0,'water').ok,false);assert.equal(journal.actions.water,0);
  pot(c).moisture=.23;
  const measured=tendPot(c,0,'water');assert.ok(measured.ok);assert.equal(measured.appliedMl,630);
  assert.equal(tendPot(c,0,'water').ok,false);assert.equal(journal.actions.water,1);
  assert.equal(tendPot(c,0,'harvest').ok,false);assert.deepEqual(farm.regions.meadow.beds,fields);
  tick(c,80);assert.equal(pot(c).growth,1);
  let r=tendPot(c,0,'harvest');assert.ok(r.ok);assert.equal(r.coins,CROPS.carrot.varieties.early.value);
  assert.equal(farm.coins,coins+r.coins);assert.equal(farm.seeds.carrot,seeds);
  assert.equal(farm.harvests.carrot,1);assert.equal(journal.harvests.meadow.carrot.early,1);assert.equal(home.sites.meadow.west.scraps,1);
  assert.equal(tendPot(c,0,'harvest').ok,false);
  basket.mode='store';const prior=farm.coins;assert.ok(tendPot(c,0,'sow').ok);tendPot(c,0,'water');tick(c,65);
  r=tendPot(c,0,'harvest');assert.ok(r.ok);assert.equal(r.stored,1);assert.equal(r.coins,0);assert.equal(farm.coins,prior);
  assert.equal(basket.stock.carrot.early,1);assert.equal(farm.harvests.carrot,2);assert.equal(journal.actions.plant,2);
  assert.equal(home.sites.meadow.west.scraps,2);assert.equal(pot(c).lastCropId,'carrot');
});

test('moving a carried seedling into a foreign pot preserves its parentage, walked trail and destination through reload',()=>{
  const c=context(),{farm,transplant,potYard}=c,borders=restoreBorders(null,farm);
  const seedCount=farm.seeds.strawberry;
  assert.ok(liftSeedling(transplant,farm,borders,3,2).ok);assert.ok(recordWalkedTrail(transplant,'meadow','highland'));
  const origin=copy(transplant.held);travel(farm,'highland');add(c);add(c,7.25,12);
  assert.ok(tendPot(c,1,'sow').ok);assert.equal(tendPot(c,1,'transplant').ok,false);assert.deepEqual(transplant.held,origin);
  assert.ok(tendPot(c,0,'transplant').ok);assert.equal(transplant.held,null);assert.deepEqual(pot(c).origin,origin);
  assert.equal(farm.seeds.strawberry,seedCount);assert.equal(tendPot(c,0,'transplant').ok,false);
  assert.ok(placePot(potYard,farm,5,13,0).ok);assert.deepEqual(pot(c).origin,origin);
  c.farm=restoreFarm(copy(farm));c.transplant=restoreTransplant(copy(transplant),c.farm);c.potYard=restorePotYard(copy(potYard),c.farm);c.journal=restoreJournal(copy(c.journal));
  assert.deepEqual(pot(c).origin,origin);
  travel(c.farm,'coast');tick(c,DAY_SECONDS*5);assert.equal(c.potYard.gardens.highland[0].growth,1);
  travel(c.farm,'highland');const r=tendPot(c,0,'harvest');assert.ok(r.ok);assert.equal(r.adaptation.originRegion,'meadow');
  assert.deepEqual(r.adaptation.trails,origin.trails);assert.equal(c.transplant.ledger['meadow:highland'].count,1);
  assert.equal(c.journal.harvests.highland.strawberry.early,1);assert.equal(c.farm.seeds.strawberry,seedCount+1);
  assert.equal(pot(c).origin,undefined);assert.equal(tendPot(c,0,'harvest').ok,false);assert.equal(c.transplant.ledger['meadow:highland'].count,1);
  assert.equal(c.farm.regions.highland.beds.length,4);assert.deepEqual(c.transplant.placements.highland,{});
});

test('unlearned and unavailable seeds stay in the pouch; unlocked local heirlooms receive their seasonal growth bonus',()=>{
  const c=context(),{farm}=c;add(c);add(c,7,12);let initial=copy(farm.seeds);
  c.prefs={cropId:'lettuce',varietyId:'early'};assert.equal(tendPot(c,0,'sow').ok,false);
  c.prefs={cropId:'pea',varietyId:'heirloom'};assert.equal(tendPot(c,0,'sow').ok,false);assert.deepEqual(farm.seeds,initial);
  farm.bred={pea:true};assert.ok(tendPot(c,0,'sow').ok);c.prefs.varietyId='standard';assert.ok(tendPot(c,1,'sow').ok);
  tendPot(c,0,'water');tendPot(c,1,'water');tick(c,20);
  const pea=CROPS.pea.varieties;near(pot(c).growth/pot(c,1).growth,1.4*pea.standard.growSeconds/pea.heirloom.growSeconds);
  const loaded=restorePotYard(copy(c.potYard),farm);assert.equal(loaded.gardens.meadow[0].varietyId,'heirloom');
  farm.seeds.carrot=0;travel(farm,'coast');add(c);c.prefs={cropId:'carrot',varietyId:'standard'};
  assert.equal(tendPot(c,0,'sow').ok,false);assert.equal(pot(c).cropId,null);
});

test('dry pots pause at the soil threshold, rain restores growth, and a highland snowfall waits for thaw',()=>{
  const c=context(),{farm}=c;add(c);tendPot(c,0,'sow');pot(c).moisture=.24;tick(c,12);assert.equal(pot(c).growth,0);
  tick(c,2*DAY_SECONDS-START_SECONDS-12);assert.equal(getConditions(farm).weatherId,'rain');const dry=pot(c).growth;
  tick(c,70);assert.ok(pot(c).growth>dry);assert.ok(pot(c).moisture>.24);
  travel(farm,'highland');tick(c,27*DAY_SECONDS-START_SECONDS-farm.elapsed);assert.equal(getConditions(farm).weatherId,'snow');
  add(c);tendPot(c,0,'sow');tick(c,DAY_SECONDS);assert.equal(pot(c).growth,0);assert.equal(pot(c).moisture,1);
  assert.equal(getConditions(farm).weatherId,'clear');tick(c,12);assert.ok(pot(c).growth>0);
});

test('frame time, overnight catch-up and very long absences preserve the same potted plants',()=>{
  const a=context();for(const id of ['meadow','coast','highland']){travel(a.farm,id);add(a);tendPot(a,0,'sow');}
  const b=copy(a);for(const interval of [21.375,95.5,356.125,1000.75]){
    tick(a,interval);let left=interval;
    while(left>0){const step=Math.min(3.125,left);tick(b,step);left-=step;}
    b.potYard=restorePotYard(copy(b.potYard),b.farm);
    assert.equal(a.potYard.elapsed,b.potYard.elapsed);for(const id of Object.keys(a.potYard.gardens)){
      const x=a.potYard.gardens[id][0],y=b.potYard.gardens[id][0];near(x.growth,y.growth);near(x.moisture,y.moisture);
    }
  }
  const year=32*DAY_SECONDS;tick(a,year*40000+52);tick(b,year*3+52);
  for(const id of Object.keys(a.potYard.gardens)){
    const x=a.potYard.gardens[id][0],y=b.potYard.gardens[id][0];assert.equal(x.growth,1);near(x.moisture,y.moisture);
  }
});

test('legacy missing extensions, malformed placements and overflowing collections leave existing data coherent',()=>{
  const c=context(),{farm}=c;advanceFarm(farm,180);const legacy=restorePotYard(undefined,farm);assert.equal(legacy.elapsed,180);assert.deepEqual(legacy.gardens.meadow,[]);
  add(c);tendPot(c,0,'sow');const old=copy(c.potYard),valid=old.gardens.meadow[0];
  old.gardens.meadow.push({...valid,id:1},{...valid,id:4,x:7.5},{...valid,id:2,x:7.5,origin:{cropId:'carrot',varietyId:'early',trails:['bogus'],source:'tray',originRegion:'coast',growth:0}});
  const restored=restorePotYard(old,farm);assert.deepEqual(restored.gardens.meadow.map(r=>r.id),[0,2]);assert.equal(restored.gardens.meadow[1].origin,undefined);
  assert.equal(restored.gardens.meadow[1].cropId,'carrot');assert.deepEqual(restored.gardens.coast,[]);
  c.basket.mode='store';c.basket.stock.carrot.early=Number.MAX_SAFE_INTEGER;pot(c).growth=1;
  const before=copy(c);assert.equal(tendPot(c,0,'harvest').ok,false);assert.deepEqual(c,before);
});
