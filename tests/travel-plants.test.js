import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,DAY_SECONDS} from '../src/farm.js';
import {restoreVolcanicGarden,enterVolcanicGarden,leaveVolcanicGarden,plantVolcanicFruit,harvestVolcanicFruit,getVolcanicPlots} from '../src/volcanic-garden.js';
import {restoreMistGarden,enterMistGarden,leaveMistGarden,plantMistRoot,harvestMistRoot} from '../src/mist-garden.js';
import {applyPlantCare} from '../src/plant-care.js';
import {TRAVEL_CROPS,caseWateringPlan,restoreTravelPlants,serializeTravelPlants,advanceTravelPlants,getTravelCase,travelPlantWork} from '../src/travel-plants.js';

function fresh(){
  const farm=createFarm();return {farm,volcanicGarden:restoreVolcanicGarden(null,farm),mistGarden:restoreMistGarden(null,farm),t:restoreTravelPlants(null,farm),site:null};
}
function go(g,kind,id){g.farm.regionId=id;g.site={kind,regionId:id};}
function work(g,kind,args={},rev=g.t.revision){return travelPlantWork(g.t,g,{kind,...args},rev);}
function time(g,seconds){advanceFarm(g.farm,seconds);advanceTravelPlants(g.t,g.farm);}
function native(g,cropId,varietyId){
  const island=TRAVEL_CROPS[cropId].origin==='island',other=varietyId==='standard'?'early':'standard';
  go(g,island?'island':'mist',island?'coast':'meadow');
  const {farm,volcanicGarden:v,mistGarden:m}=g;
  if(island){
    enterVolcanicGarden(v,farm);assert.ok(plantVolcanicFruit(v,farm,0,cropId,varietyId).ok);
    time(g,18*DAY_SECONDS);assert.ok(harvestVolcanicFruit(v,farm,0,v.plots[0].revision).ok);
    const zero=work(g,'take',{cropId,varietyId});assert.equal(zero.ok,false);assert.match(zero.message,/교체/);
    const before=getVolcanicPlots(v,farm)[0];assert.ok(plantVolcanicFruit(v,farm,0,cropId,other,before.replaceToken).ok);
  }else{
    enterMistGarden(m,farm);assert.ok(plantMistRoot(m,farm,0,cropId,varietyId,0).ok);
    time(g,15*DAY_SECONDS);assert.ok(harvestMistRoot(m,farm,0,1).ok);
  }
  return island?v.saplings:m.seeds;
}
function cottage(g,id){
  if(g.volcanicGarden.visiting)leaveVolcanicGarden(g.volcanicGarden,g.farm);
  if(g.mistGarden.visiting)leaveMistGarden(g.mistGarden,g.farm);
  go(g,'cottage',id);
}

test('each mother plant receives its own measured dose once, while a manual pour retains its original limit',()=>{
  for(const [cropId,ml] of [['cactus',500],['grape',840],['taro',1400],['ginger',1120]]){
    const g=fresh();cottage(g,'meadow');
    const box=g.t.cases.meadow;
    assert.equal(caseWateringPlan(g.farm,'meadow',box),null);
    assert.equal(work(g,'water',{recommended:true}).ok,false);
    box.plant={id:1,cropId,varietyId:'early',origin:TRAVEL_CROPS[cropId].origin,maturity:1,ripeness:.45,harvests:0};
    box.moisture=.1;g.t.revision=1;
    const previous=structuredClone(g.t);
    assert.equal(caseWateringPlan(g.farm,'meadow',box).recommendedMl,ml);assert.deepEqual(g.t,previous);
    const dose=work(g,'water',{recommended:true},1);
    assert.equal(dose.appliedMl,ml);assert.ok(Math.abs(box.moisture-TRAVEL_CROPS[cropId].ideal)<1e-12);
    assert.deepEqual(box.plant,previous.cases.meadow.plant);
    const saved=structuredClone(g.t);
    assert.equal(work(g,'water',{recommended:true},1).ok,false);
    assert.equal(work(g,'water',{recommended:true}).appliedMl,0);
    assert.deepEqual(g.t,saved);assert.deepEqual(restoreTravelPlants(saved,g.farm),saved);
    assert.deepEqual(g.t.cases.coast,previous.cases.coast);
    const manual=work(g,'water');
    assert.equal(manual.appliedMl,Math.round(Math.min(.55,1-dose.afterMoisture)*2000));
    assert.equal(work(g,'water').ok,false);
  }
});

test('case watering waits for surface water using the actual lid and regional weather across a changing climate window',()=>{
  const arrivals={};
  for(const region of ['meadow','coast','highland'])for(const lid of ['open','closed']){
    const g=fresh();time(g,30);cottage(g,region);
    const box=g.t.cases[region];
    Object.assign(box,{lid,moisture:.3,plant:{id:1,cropId:'grape',varietyId:'early',origin:'island',maturity:.2,ripeness:0,harvests:0}});
    g.t.revision=1;
    assert.ok(applyPlantCare({farm:g.farm,travelPlants:g.t},'case/'+region,'sprinkle',2).ok);
    const before=structuredClone({farm:g.farm,t:g.t}),plan=caseWateringPlan(g.farm,region,box);
    assert.ok(plan.pendingSeconds>6);assert.deepEqual({farm:g.farm,t:g.t},before);
    assert.equal(plan.status,lid==='closed'?'infiltrating':'dry');
    assert.equal(plan.recommendedMl,lid==='closed'?0:Math.round((.52-plan.arrivalMoisture)*2000));
    for(let i=0;i<plan.pendingSeconds;i++)time(g,1);
    assert.equal(box.moisture,plan.arrivalMoisture);
    arrivals[region+'/'+lid]=box.moisture;
  }
  assert.ok(arrivals['highland/closed']>arrivals['highland/open']);
  assert.ok(arrivals['meadow/open']>arrivals['highland/open']);
});

test('all eight source cultivars require their real native harvest and one spare physical seed or sapling',()=>{
  for(const [cropId,plant] of Object.entries(TRAVEL_CROPS))for(const varietyId of Object.keys(plant.varieties)){
    const g=fresh(),island=plant.origin==='island';go(g,plant.origin,island?'coast':'meadow');
    assert.equal(work(g,'take',{cropId,varietyId}).ok,false);
    if(island)enterVolcanicGarden(g.volcanicGarden,g.farm);else enterMistGarden(g.mistGarden,g.farm);
    assert.equal(work(g,'take',{cropId,varietyId}).ok,false);
    const stock=native(g,cropId,varietyId),before=stock[cropId][varietyId],rev=g.t.revision,coins=g.farm.coins;
    assert.ok(work(g,'take',{cropId,varietyId},rev).ok);assert.equal(stock[cropId][varietyId],before-1);
    assert.equal(work(g,'take',{cropId,varietyId},rev).ok,false);assert.equal(work(g,'take',{cropId,varietyId}).ok,false);
    assert.equal(g.t.hand.cropId,cropId);assert.equal(g.t.hand.varietyId,varietyId);
    const v=work(g,'return');assert.ok(v.ok);assert.equal(stock[cropId][varietyId],before);assert.equal(g.t.hand,null);
    assert.equal(work(g,'return').ok,false);assert.equal(g.farm.coins,coins);
  }
});

test('one hand and three distinct cottage cases preserve the actual mother plant when moved, resumed or returned',()=>{
  const g=fresh();const stock=native(g,'ginger','early'),root=stock.ginger.early;
  assert.ok(work(g,'take',{cropId:'ginger',varietyId:'early'}).ok);const id=g.t.hand.id;
  const hand=structuredClone(g.t.hand);time(g,3*DAY_SECONDS);assert.deepEqual(g.t.hand,hand);
  assert.equal(work(g,'plant').ok,false);g.site.kind='cottage';assert.equal(work(g,'plant').ok,false);
  cottage(g,'highland');assert.ok(work(g,'plant').ok);assert.ok(work(g,'lid',{lid:'closed'}).ok);assert.ok(work(g,'water').ok);
  time(g,70);const measured=getTravelCase(g.t,g.farm);assert.ok(measured.plant.maturity>0);
  assert.ok(work(g,'lift').ok);assert.equal(g.t.hand.id,id);assert.deepEqual(g.t.cases.highland.plant,null);
  const sample=structuredClone(g.t.hand);time(g,500);g.t=restoreTravelPlants(serializeTravelPlants(g.t),g.farm);assert.deepEqual(g.t.hand,sample);
  go(g,'cottage','coast');assert.ok(work(g,'plant').ok);assert.equal(g.t.cases.coast.plant.maturity,measured.plant.maturity);
  assert.equal(getTravelCase(g.t,g.farm,'highland').lid,'closed');assert.equal(getTravelCase(g.t,g.farm,'coast').lid,'open');
  assert.ok(work(g,'lift').ok);go(g,'island','coast');enterVolcanicGarden(g.volcanicGarden,g.farm);assert.equal(work(g,'return').ok,false);
  leaveVolcanicGarden(g.volcanicGarden,g.farm);go(g,'mist','meadow');enterMistGarden(g.mistGarden,g.farm);
  assert.ok(work(g,'return').ok);assert.equal(stock.ginger.early,root);assert.equal(g.t.hand,null);
});

test('glass lids change humidity and growth according to origin, regional air, and actual wet or dry soil',()=>{
  for(const crop of ['cactus','taro']){
    const t=fresh();native(t,crop,'standard');assert.ok(work(t,'take',{cropId:crop,varietyId:'standard'}).ok);
    cottage(t,'meadow');assert.ok(work(t,'plant').ok);assert.ok(work(t,'water').ok);
    for(const id of ['coast','highland']){cottage(t,id);assert.ok(work(t,'water').ok);}
    cottage(t,'meadow');
    const open={farm:structuredClone(t.farm),t:structuredClone(t.t)},closed={farm:structuredClone(t.farm),t:structuredClone(t.t),site:t.site};
    assert.ok(work(closed,'lid',{lid:'closed'}).ok);
    time(open,80);time(closed,80);const a=open.t.cases.meadow,b=closed.t.cases.meadow;
    assert.ok(b.moisture>a.moisture+.06);
    if(crop==='cactus')assert.ok(a.plant.maturity>b.plant.maturity);else assert.ok(b.plant.maturity>a.plant.maturity);
    assert.notEqual(open.t.cases.coast.moisture,open.t.cases.highland.moisture);
    time(open,12*DAY_SECONDS);const dry=structuredClone(open.t.cases.meadow.plant);assert.equal(open.t.cases.meadow.moisture,0);
    time(open,100*DAY_SECONDS);assert.deepEqual(open.t.cases.meadow.plant,dry);
  }
});

test('harvested root and fruit mothers each produce a second real harvest, pay once and never replenish their native inventory until returned',()=>{
  for(const [cropId,varietyId] of [['taro','standard'],['cactus','early']]){
    const g=fresh(),stock=native(g,cropId,varietyId);const field={seeds:structuredClone(g.farm.seeds),harvests:structuredClone(g.farm.harvests)};
    assert.ok(work(g,'take',{cropId,varietyId}).ok);assert.equal(stock[cropId][varietyId],0);const plantId=g.t.hand.id;
    cottage(g,'coast');assert.ok(work(g,'plant').ok);if(cropId==='taro')assert.ok(work(g,'lid',{lid:'closed'}).ok);
    const coins=g.farm.coins,v=TRAVEL_CROPS[cropId].varieties[varietyId];let firstRev;
    for(let h=0;h<2;h++){
      for(let days=0;days<70&&getTravelCase(g.t,g.farm).stage!=='ripe';days++){
        const plan=caseWateringPlan(g.farm,'coast',g.t.cases.coast);
        if(plan.recommendedMl)assert.equal(work(g,'water',{recommended:true}).appliedMl,plan.recommendedMl);
        time(g,60);
      }
      const snapshot=getTravelCase(g.t,g.farm);assert.equal(snapshot.stage,'ripe');assert.equal(snapshot.plant.id,plantId);
      if(h===1)assert.equal(work(g,'harvest',{},firstRev).ok,false);
      const revision=g.t.revision;if(h===0)firstRev=revision;const harvest=work(g,'harvest',{},revision);
      assert.equal(harvest.quantity,v.quantity);assert.equal(harvest.coins,v.quantity*v.unitValue);
      assert.equal(work(g,'harvest',{},revision).ok,false);assert.equal(g.t.cases.coast.plant.ripeness,0);
      assert.equal(g.t.cases.coast.plant.harvests,h+1);assert.equal(stock[cropId][varietyId],0);
      assert.equal(g.t.harvests.coast[cropId][varietyId],(h+1)*v.quantity);g.t=restoreTravelPlants(serializeTravelPlants(g.t),g.farm);
    }
    assert.equal(g.farm.coins,coins+2*v.quantity*v.unitValue);assert.deepEqual({seeds:g.farm.seeds,harvests:g.farm.harvests},field);
  }
});

test('fractional render frames, multi-day absence, a changing region, reloads and 50,000 years agree exactly',()=>{
  const a=fresh();native(a,'grape','early');work(a,'take',{cropId:'grape',varietyId:'early'});cottage(a,'highland');work(a,'plant');work(a,'water');work(a,'lid',{lid:'closed'});
  const b={t:structuredClone(a.t),farm:structuredClone(a.farm)};const timeAt=a.farm.elapsed;
  for(let i=0;i<5100;i++){advanceFarm(b.farm,.1);advanceTravelPlants(b.t,b.farm);}
  a.farm.elapsed=b.farm.elapsed;advanceTravelPlants(a.t,a.farm);assert.ok(a.farm.elapsed-timeAt>=509);assert.deepEqual(a.t,b.t);
  b.t=restoreTravelPlants(serializeTravelPlants(b.t),b.farm);go(a,'cottage','meadow');
  a.farm.elapsed+=50000*32*DAY_SECONDS;advanceTravelPlants(a.t,a.farm);
  b.farm.elapsed+=32*DAY_SECONDS;advanceTravelPlants(b.t,b.farm);assert.deepEqual(a.t.cases,b.t.cases);assert.equal(a.t.elapsed,a.farm.elapsed);
});

test('old and future saves, repeated plant identities, wrong stations, stale revisions and numeric overflows cannot destroy or mint stock',()=>{
  const g=fresh();assert.deepEqual(g.t.hand,null);const stock=native(g,'ginger','standard');work(g,'take',{cropId:'ginger',varietyId:'standard'});
  const saved=structuredClone(g.t);const duplicate=structuredClone(saved);duplicate.cases.meadow.plant=duplicate.hand;
  for(const raw of [duplicate,{version:9,flower:'old notebook'},{...saved,elapsed:g.farm.elapsed+1}]){
    const locked=restoreTravelPlants(raw,g.farm);assert.equal(locked.readOnly,true);assert.deepEqual(serializeTravelPlants(locked),raw);
    assert.equal(travelPlantWork(locked,g,{kind:'return'},locked.revision).ok,false);
  }
  g.site.regionId='coast';assert.equal(work(g,'return').ok,false);g.site.regionId='meadow';
  stock.ginger.standard=Number.MAX_SAFE_INTEGER;assert.equal(work(g,'return').ok,false);assert.equal(g.t.hand.id,saved.hand.id);
  cottage(g,'meadow');assert.ok(work(g,'plant').ok);assert.equal(work(g,'water',{},0).ok,false);
  g.t.cases.meadow.plant.maturity=1;g.t.cases.meadow.plant.ripeness=1;g.farm.coins=Number.MAX_SAFE_INTEGER;
  assert.equal(work(g,'harvest').ok,false);assert.equal(g.t.cases.meadow.plant.ripeness,1);assert.equal(g.t.harvests.meadow.ginger.standard,0);
});
