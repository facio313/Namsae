import assert from 'node:assert/strict';
import test from 'node:test';
import { createFarm, advanceFarm, travel, DAY_SECONDS, START_SECONDS, SOIL_RULES, getConditions, water } from '../src/farm.js';
import { restorePaddy, advancePaddy, getPaddyPlots, setPaddyGate, plantRice, harvestRice, collectPaddyStraw } from '../src/rice-paddy.js';

import {restoreFieldwork} from '../src/fieldwork.js';
import {applyBedCare} from '../src/stewardship.js';

const clone=value=>JSON.parse(JSON.stringify(value));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} differs from ${b}`);
function setup(){const farm=createFarm();return {farm,paddy:restorePaddy(null,farm)};}
function tick(paddy,farm,seconds){advanceFarm(farm,seconds);advancePaddy(paddy,farm);}
function cycleStart(paddy,farm){
  assert.ok(setPaddyGate(paddy,farm,1,'fill').ok);
  tick(paddy,farm,8);
  assert.ok(plantRice(paddy,farm,0,'yeoul').ok);
  assert.ok(plantRice(paddy,farm,1,'noeul').ok);
  assert.ok(setPaddyGate(paddy,farm,0,'fill').ok);
}

test('two meadow terraces own their starting seed, water gate and preparation checks',()=>{
  const {farm,paddy}=setup();const original=clone(farm);
  assert.deepEqual(paddy.seeds,{yeoul:1,noeul:1});
  assert.deepEqual(getPaddyPlots(paddy,farm).map(p=>[p.gate,p.water,p.stage,p.canPlant,p.stubble]),[['hold',.42,'empty',true,false],['hold',.18,'empty',false,false]]);
  assert.equal(plantRice(paddy,farm,1,'noeul').ok,false);
  for(const bad of [-1,2,'0',null])assert.equal(setPaddyGate(paddy,farm,bad,'fill').ok,false);
  assert.equal(plantRice(paddy,farm,0,'__proto__').ok,false);
  assert.equal(setPaddyGate(paddy,farm,0,'__proto__').ok,false);
  travel(farm,'coast');assert.deepEqual(getPaddyPlots(paddy,farm),[]);
  assert.equal(plantRice(paddy,farm,0,'yeoul').ok,false);
  assert.equal(setPaddyGate(paddy,farm,0,'drain').ok,false);
  assert.equal(harvestRice(paddy,farm,0).ok,false);
  travel(farm,'meadow');assert.ok(plantRice(paddy,farm,0,'yeoul').ok);
  assert.equal(plantRice(paddy,farm,0,'noeul').ok,false);
  assert.equal(paddy.seeds.yeoul,0);assert.equal(paddy.seeds.noeul,1);
  assert.deepEqual(farm,original);
});

test('a flooded crop heads, waits, ripens after draining, then pays once and leaves stubble until replanted',()=>{
  const {farm,paddy}=setup();const stock=clone(farm.seeds),records=clone(farm.harvests);
  cycleStart(paddy,farm);tick(paddy,farm,86);
  assert.deepEqual(getPaddyPlots(paddy,farm).map(p=>p.stage),['heading','tillering']);
  assert.equal(harvestRice(paddy,farm,0).ok,false);
  tick(paddy,farm,300);const flooded=getPaddyPlots(paddy,farm);
  assert.deepEqual(flooded.map(p=>p.growth),[.58,.58]);assert.ok(flooded.every(p=>p.water===1&&!p.canHarvest));
  for(const i of [0,1])assert.ok(setPaddyGate(paddy,farm,i,'drain').ok);
  travel(farm,'highland');tick(paddy,farm,62);
  const filling=getPaddyPlots(paddy,farm,'meadow');assert.ok(filling.every(p=>p.stage==='ripening'));
  assert.ok(filling[0].growth>filling[1].growth);
  tick(paddy,farm,80);travel(farm,'meadow');
  let coins=farm.coins;
  for(const [i,id,price] of [[0,'yeoul',8],[1,'noeul',13]]){
    const rev=paddy.plots[i].revision;assert.ok(getPaddyPlots(paddy,farm)[i].canHarvest);
    const r=harvestRice(paddy,farm,i,rev);coins+=price;
    assert.ok(r.ok);assert.equal(r.coins,price);assert.equal(r.seeds,2);assert.equal(farm.coins,coins);
    assert.equal(paddy.seeds[id],2);assert.equal(paddy.harvests[id],1);
    assert.equal(harvestRice(paddy,farm,i,rev).ok,false);assert.equal(harvestRice(paddy,farm,i).ok,false);
    assert.equal(paddy.plots[i].stubble,true);assert.equal(paddy.plots[i].varietyId,null);
  }
  const saved=restorePaddy(clone(paddy),farm);assert.deepEqual(saved,paddy);
  setPaddyGate(saved,farm,0,'fill');tick(saved,farm,24);assert.ok(plantRice(saved,farm,0,'noeul').ok);
  assert.equal(saved.plots[0].stubble,false);assert.equal(saved.plots[1].stubble,true);
  assert.equal(saved.harvests.noeul,1);assert.deepEqual(farm.seeds,stock);assert.deepEqual(farm.harvests,records);
});

test('continuous gate flow credits only the time on the correct side of the water line',()=>{
  const {farm,paddy}=setup();plantRice(paddy,farm,0,'yeoul');setPaddyGate(paddy,farm,0,'fill');
  const plot=paddy.plots[0];plot.water=.344;
  tick(paddy,farm,1);const wetSeconds=1-(.35-.344)/(.024-.0019);
  near(plot.growth,.58*wetSeconds/85);
  plot.growth=.58;plot.water=.312;setPaddyGate(paddy,farm,0,'drain');
  tick(paddy,farm,1);const drySeconds=1-(.312-.30)/(.030+.0019);
  near(plot.growth,.58+.42*drySeconds/60);
  // A nearly headed seedling cannot count its earlier time in shallow water as ripening.
  plot.growth=.579;plot.water=.10;setPaddyGate(paddy,farm,0,'fill');tick(paddy,farm,80);
  near(plot.growth,.58);
});

test('a held gate admits rain and loses water in sun while a draining gate outflows the rain',()=>{
  const {farm,paddy}=setup();tick(paddy,farm,50);
  assert.ok(paddy.plots[0].water<.42);
  tick(paddy,farm,2*DAY_SECONDS-50);assert.equal(getConditions(farm).weatherId,'rain');
  paddy.plots[0].water=.25;paddy.plots[1].water=.25;
  setPaddyGate(paddy,farm,1,'drain');tick(paddy,farm,40);
  assert.ok(paddy.plots[0].water>.45);assert.equal(paddy.plots[1].water,0);
});

test('summer quickens vegetative growth and autumn rewards a drained, headed crop',()=>{
  const growth=(day,headed)=>{
    const {farm,paddy}=setup();tick(paddy,farm,day*DAY_SECONDS);const plot=paddy.plots[0];
    plot.growth=headed?.58:0;plot.varietyId='noeul';plot.water=headed?0:1;plot.gate=headed?'drain':'fill';
    tick(paddy,farm,35);return plot.growth;
  };
  assert.ok(growth(8,false)>growth(0,false));assert.ok(growth(0,false)>growth(24,false));
  assert.ok(growth(16,true)>growth(0,true));assert.ok(growth(0,true)>growth(24,true));
});

test('frame slices, bulk rest and a save/reload agree through weather and gate changes',()=>{
  const {farm,paddy}=setup();cycleStart(paddy,farm);
  const peerFarm=clone(farm);let peer=restorePaddy(clone(paddy),peerFarm);
  for(const [duration,index,gate] of [[62.5,0,'hold'],[217.75,1,'drain'],[68.875,0,'drain'],[329.875,1,'hold'],[2050,-1,'hold']]){
    if(index>=0){setPaddyGate(paddy,farm,index,gate);setPaddyGate(peer,peerFarm,index,gate);}
    tick(paddy,farm,duration);
    let remaining=duration;while(remaining>0){const part=Math.min(remaining,3.125);tick(peer,peerFarm,part);remaining-=part;}
    peer=restorePaddy(clone(peer),peerFarm);
    assert.equal(peer.elapsed,paddy.elapsed);
    for(const [i,row] of paddy.plots.entries()){near(row.water,peer.plots[i].water);near(row.growth,peer.plots[i].growth);}
  }
});

test('years of unvisited flooded ears and dry seedlings catch up without losing their progress',()=>{
  const {farm,paddy}=setup();cycleStart(paddy,farm);setPaddyGate(paddy,farm,1,'drain');
  tick(paddy,farm,30);const seedling=paddy.plots[1].growth;
  const other=restorePaddy(clone(paddy),farm),normal=clone(farm);
  const span=32*DAY_SECONDS;
  tick(paddy,farm,span*50000+53);for(let y=0;y<3;y++)tick(other,normal,span);tick(other,normal,53);
  assert.equal(paddy.elapsed,farm.elapsed);assert.equal(paddy.plots[0].growth,.58);
  near(paddy.plots[1].growth,seedling);
  for(const [i,row] of paddy.plots.entries()){near(row.growth,other.plots[i].growth);near(row.water,other.plots[i].water);}
  const after=clone(paddy);advancePaddy(paddy,farm);assert.deepEqual(paddy,after);
});

test('stale actions and malformed partial saves cannot duplicate seed or redeem old harvests',()=>{
  const {farm,paddy}=setup();const revision=paddy.plots[0].revision;
  assert.ok(setPaddyGate(paddy,farm,0,'fill',revision).ok);
  assert.equal(setPaddyGate(paddy,farm,0,'drain',revision).ok,false);
  assert.equal(plantRice(paddy,farm,0,'yeoul',revision).ok,false);assert.equal(paddy.seeds.yeoul,1);
  const broken={elapsed:Infinity,seeds:{yeoul:0,noeul:-3},harvests:{yeoul:4},plots:[{varietyId:'alien',growth:.99,water:NaN,gate:'sluice'}, {varietyId:'noeul',growth:.7,water:.1,gate:'drain',stubble:true}]};
  const recovered=restorePaddy(broken,farm);assert.deepEqual(recovered.seeds,{yeoul:0,noeul:0});assert.equal(recovered.harvests.yeoul,4);
  assert.equal(recovered.plots[0].varietyId,null);assert.equal(recovered.plots[0].water,.42);assert.equal(recovered.plots[0].gate,'hold');
  assert.equal(recovered.plots[1].growth,.7);assert.equal(recovered.plots[1].stubble,false);
  const uncaught=clone(recovered);tick(recovered,farm,20);const caught=restorePaddy(uncaught,farm);assert.deepEqual(caught,recovered);
});

test('only newly cut rice leaves one local bundle; uncollected straw survives replanting and becomes real mulch in another garden',()=>{
  const {farm,paddy}=setup(),field=restoreFieldwork();const plot=paddy.plots[0];
  for(let harvest=1;harvest<=2;harvest++){
    assert.ok(setPaddyGate(paddy,farm,0,'fill',plot.revision).ok);tick(paddy,farm,22);
    assert.ok(plantRice(paddy,farm,0,'yeoul',plot.revision).ok);assert.equal(plot.strawBundles,harvest-1);
    tick(paddy,farm,200);assert.ok(setPaddyGate(paddy,farm,0,'drain',plot.revision).ok);tick(paddy,farm,175);
    const before=plot.revision,r=harvestRice(paddy,farm,0,before);assert.ok(r.ok);assert.equal(r.strawBundles,1);assert.match(r.message,/볏짚 한 단/);
    assert.equal(plot.strawBundles,harvest);assert.equal(harvestRice(paddy,farm,0,before).ok,false);
    assert.equal(field.supplies.mulch,0);assert.equal(paddy.plots[1].strawBundles,0);
  }
  assert.ok(setPaddyGate(paddy,farm,0,'fill',plot.revision).ok);tick(paddy,farm,22);
  assert.ok(plantRice(paddy,farm,0,'noeul',plot.revision).ok);assert.equal(plot.stubble,false);
  const saved=restorePaddy(clone(paddy),farm),rev=saved.plots[0].revision;
  assert.equal(getPaddyPlots(saved,farm)[0].strawBundles,2);
  travel(farm,'coast');assert.equal(collectPaddyStraw(saved,farm,field,0,rev).ok,false);travel(farm,'meadow');
  for(const [i,v] of [[1,saved.plots[1].revision],[0,rev-1],[0,undefined]])assert.equal(collectPaddyStraw(saved,farm,field,i,v).ok,false);
  const coins=farm.coins,grains=clone(saved.seeds),r=collectPaddyStraw(saved,farm,field,0,rev);
  assert.ok(r.ok);assert.equal(r.mulch,2);assert.equal(field.supplies.mulch,2);assert.equal(saved.plots[0].varietyId,'noeul');
  assert.equal(collectPaddyStraw(saved,farm,field,0,rev).ok,false);assert.deepEqual(saved.seeds,grains);assert.equal(saved.plots[0].strawBundles,0);
  travel(farm,'highland');
  while(getConditions(farm).weatherId!=='clear'||(farm.elapsed+START_SECONDS)%DAY_SECONDS>DAY_SECONDS-21)tick(saved,farm,20);
  water(farm,2,5);const plain=clone(farm),wet=farm.regions.highland.beds[2][5].moisture;
  assert.ok(applyBedCare(farm,2,'mulch',field.supplies).ok);assert.equal(farm.coins,coins);assert.equal(field.supplies.mulch,1);
  advanceFarm(plain,20);advanceFarm(farm,20);const treatedLoss=wet-farm.regions.highland.beds[2][5].moisture,dryLoss=wet-plain.regions.highland.beds[2][5].moisture;
  assert.ok(dryLoss>0);near(treatedLoss,dryLoss*SOIL_RULES.mulchedEvaporation);
});

test('legacy cut stubble and old harvest totals grant no backdated straw; inventory overflow leaves the crop and all payouts intact',()=>{
  const {farm,paddy}=setup(),field=restoreFieldwork(),old=clone(paddy);
  old.version=1;delete old.annex;
  for(const p of old.plots)delete p.strawBundles;
  old.plots[0].stubble=true;old.harvests.yeoul=25;
  const restored=restorePaddy(old,farm),p=restored.plots[0];
  assert.deepEqual(getPaddyPlots(restored,farm).map(r=>r.strawBundles),[0,0]);assert.equal(p.stubble,true);assert.equal(collectPaddyStraw(restored,farm,field,0,p.revision).ok,false);
  p.varietyId='yeoul';p.growth=1;p.stubble=false;p.strawBundles=Number.MAX_SAFE_INTEGER;
  const baseline=clone({farm,restored,field});assert.equal(harvestRice(restored,farm,0,p.revision).ok,false);assert.deepEqual({farm,restored,field},baseline);
  p.strawBundles=3;field.supplies.mulch=Number.MAX_SAFE_INTEGER-1;const full=clone({farm,restored,field});
  assert.equal(collectPaddyStraw(restored,farm,field,0,p.revision).ok,false);assert.deepEqual({farm,restored,field},full);
  assert.equal(collectPaddyStraw(restored,farm,{},0,p.revision).ok,false);assert.equal(p.strawBundles,3);
});
