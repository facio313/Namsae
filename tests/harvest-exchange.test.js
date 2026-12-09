import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,travel,advanceFarm,DAY_SECONDS} from '../src/farm.js';
import {restoreBasket,PRODUCE,gatherContainer,sellStored,produceValue} from '../src/harvest-basket.js';
import {restorePaddy,harvestRice} from '../src/rice-paddy.js';
import {restoreVolcanicGarden,enterVolcanicGarden,harvestVolcanicFruit} from '../src/volcanic-garden.js';
import {restoreMistGarden,enterMistGarden,harvestMistRoot} from '../src/mist-garden.js';
import {restoreHarvestExchange,serializeHarvestExchange,exchangeView,deliverHarvestExchange} from '../src/harvest-exchange.js';

const ctx=()=>({state:restoreHarvestExchange(),basket:restoreBasket(),farm:createFarm()});
const host=(regionId='meadow')=>({id:'keeper',regionId,personId:regionId});
const selected=view=>Object.fromEntries(view.rows.map(row=>[row.origin,row.selected]));
const preview=(c,choices)=>exchangeView(c.state,c.basket,c.farm,choices);
const submit=(c,choices,year=preview(c).year,rev=c.basket.revision,h=host(c.farm.regionId))=>
  deliverHarvestExchange(c.state,c.basket,c.farm,choices,year,rev,h);
const put=(basket,id,n)=>{const [crop,v]=id.split('/');basket.stock[crop][v]=n;};
const packed=['carrot/early','tomato/standard','pumpkin/early','cactus/standard','ginger/early'];
const fill=c=>{for(const id of packed)put(c.basket,id,4);return c;};
const unitPrice=id=>produceValue(...id.split('/'));

test('actual rice, mainland and island/forest harvests each contribute one stored unit; payout and first memento survive reload',()=>{
  const c=ctx(),{farm,basket,state}=c;basket.mode='store';
  const paddy=restorePaddy(null,farm);
  Object.assign(paddy.plots[0],{varietyId:'yeoul',growth:1});
  assert.ok(harvestRice(paddy,farm,0,paddy.plots[0].revision,basket).ok);
  for(const [region,cropId] of [['coast','strawberry'],['highland','pumpkin']]){
    travel(farm,region);const crop={cropId,varietyId:'early',growth:1,moisture:.5};
    assert.ok(gatherContainer(basket,farm,crop).ok);
  }
  travel(farm,'coast');const island=restoreVolcanicGarden(null,farm);enterVolcanicGarden(island,farm);
  Object.assign(island.plots[0],{fruitId:'grape',varietyId:'standard',maturity:1,ripeness:1});
  assert.ok(harvestVolcanicFruit(island,farm,0,island.plots[0].revision,basket).ok);
  travel(farm,'meadow');const mist=restoreMistGarden(null,farm);enterMistGarden(mist,farm);
  Object.assign(mist.plots[0],{cropId:'taro',varietyId:'early',growth:1});
  assert.ok(harvestMistRoot(mist,farm,0,mist.plots[0].revision,basket).ok);

  const choices=selected(preview(c)), cost=12+Object.values(choices).reduce((sum,id)=>sum+unitPrice(id),0);
  assert.deepEqual(choices,{meadow:'rice/yeoul',coast:'strawberry/early',highland:'pumpkin/early',island:'grape/standard',mist:'taro/early'});
  const before=structuredClone(c),rev=basket.revision;
  const receipt=submit(c,choices);assert.equal(receipt.ok,true);assert.equal(receipt.coins,cost);assert.equal(receipt.premium,12);
  assert.equal(farm.coins-before.farm.coins,cost);assert.deepEqual(farm.seeds,before.farm.seeds);assert.deepEqual(farm.harvests,before.farm.harvests);
  for(const [crop,bins] of Object.entries(before.basket.stock))for(const [v,n] of Object.entries(bins))
    assert.equal(basket.stock[crop][v],n-Number(Object.values(choices).includes(crop+'/'+v)));
  assert.deepEqual(basket.deliveries,before.basket.deliveries);assert.equal(basket.revision,rev+1);
  assert.equal(state.total,1);assert.equal(state.lastYear,1);assert.equal(state.awards.meadow.personId,'meadow');
  assert.equal(state.awards.meadow.donations.length,5);receipt.award.donations[0].id='changed';assert.equal(state.awards.meadow.donations[0].id,'rice/yeoul');
  const restored=restoreHarvestExchange(JSON.parse(JSON.stringify(serializeHarvestExchange(state))));
  assert.deepEqual(restored,state);assert.notEqual(restored.awards.meadow,state.awards.meadow);
  const after=structuredClone(c);assert.equal(submit(c,choices,1,rev).ok,false);assert.deepEqual(c,after);
});

test('five origin rows offer only actual produce and prefer least expensive; a missing explicit choice is never replaced',()=>{
  const c=ctx();c.farm.seeds.tomato=80;c.farm.harvests.tomato=80;
  assert.ok(preview(c).rows.every(r=>r.selected===null&&r.options.length===0));assert.equal(preview(c).coins,0);
  // Forty cultivars provide 41 sale lots because one olive tree yields two grades.
  for(const [id,species] of Object.entries(PRODUCE))for(const v of Object.keys(species.varieties))put(c.basket,id+'/'+v,2);
  c.basket.stock.carrot.standard=0;
  const v=preview(c),all=v.rows.flatMap(r=>r.options), choices=selected(v);
  assert.equal(all.length,40);assert.equal(new Set(all.map(p=>p.id)).size,40);
  assert.ok(v.rows.every(r=>r.options[0].value===Math.min(...r.options.map(p=>p.value))));
  assert.equal(choices.meadow,'carrot/early');
  assert.ok(v.rows.find(r=>r.origin==='meadow').options.some(p=>p.id==='potato/standard'));
  assert.ok(v.rows.find(r=>r.origin==='meadow').options.some(p=>p.id==='basil/standard'));
  const coast=v.rows.find(r=>r.origin==='coast');
  for(const id of ['satsuma/standard','olive/green','olive/ripe'])assert.ok(coast.options.some(p=>p.id===id));
  assert.ok(v.rows.find(r=>r.origin==='highland').options.some(p=>p.id==='pumpkin/heirloom'));
  assert.equal(preview(c,{...choices,meadow:'carrot/standard'}).rows[0].selected,null);
  for(const invalid of [{...choices,meadow:'carrot/standard'},{...choices,meadow:'tomato/early'},null,{},Object.create(choices)]){
    const before=structuredClone(c);assert.equal(submit(c,invalid).ok,false);assert.deepEqual(c,before);
  }
});

test('stale inventory, changed year, wrong keeper and overflow are rejected without a partial deduction',()=>{
  const c=fill(ctx()),choices=selected(preview(c)),rev=c.basket.revision;
  assert.ok(sellStored(c.basket,c.farm,'tomato','standard',1,rev).ok);
  function reject(year,token,h){const b=structuredClone(c);assert.equal(submit(c,choices,year,token,h).ok,false);assert.deepEqual(c,b);}
  reject(1,rev,host());reject(2,c.basket.revision,host());
  reject(1,c.basket.revision,host('coast'));reject(1,c.basket.revision,{...host(),id:'cottage'});
  reject(1,c.basket.revision,{...host(),personId:'coast'});
  c.farm.coins=Number.MAX_SAFE_INTEGER;reject(1,c.basket.revision,host());assert.equal(preview(c).ready,false);
  c.farm.coins=0;c.basket.revision=Number.MAX_SAFE_INTEGER;reject(1,c.basket.revision,host());
  c.basket.revision=10;put(c.basket,'ginger/early',0);reject(1,c.basket.revision,host());
});

test('one global delivery per year; local first awards remain unchanged across later years and hosts',()=>{
  const c=fill(ctx());const choices=selected(preview(c));
  assert.ok(submit(c,choices).ok);const first=structuredClone(c.state.awards.meadow);
  travel(c.farm,'coast');assert.equal(preview(c).claimed,true);assert.equal(submit(c,choices).ok,false);
  advanceFarm(c.farm,32*DAY_SECONDS);assert.ok(submit(c,choices).ok);assert.equal(c.state.awards.coast.year,2);
  travel(c.farm,'meadow');advanceFarm(c.farm,32*DAY_SECONDS);assert.ok(submit(c,choices).ok);
  assert.equal(c.state.total,3);assert.equal(c.state.lastYear,3);assert.deepEqual(c.state.awards.meadow,first);assert.equal(c.state.awards.highland,null);
  assert.deepEqual(restoreHarvestExchange(c.state),c.state);
  const f=structuredClone(c.farm);f.elapsed=0;assert.equal(exchangeView(c.state,c.basket,f).claimed,true);
});

test('old games start with an empty shelf and incompatible or damaged mementos round-trip without replacement',()=>{
  const c=fill(ctx());assert.deepEqual(c.state.awards,{meadow:null,coast:null,highland:null});
  const choices=selected(preview(c));submit(c,choices);
  const damaged=structuredClone(c.state);damaged.awards.meadow.donations[1]=damaged.awards.meadow.donations[0];
  for(const raw of [damaged,{version:2,future:[9]},{...c.state,total:0}]){
    const locked=restoreHarvestExchange(raw),before=structuredClone([c.basket,c.farm]);
    assert.ok(locked.readOnly);assert.equal(exchangeView(locked,c.basket,c.farm).locked,true);
    assert.equal(deliverHarvestExchange(locked,c.basket,c.farm,choices,1,c.basket.revision,host()).ok,false);
    assert.deepEqual(serializeHarvestExchange(locked),raw);assert.deepEqual([c.basket,c.farm],before);
  }
});
