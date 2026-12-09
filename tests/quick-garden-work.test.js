import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,advanceFarm,travel} from '../src/farm.js';
import {createJournal} from '../src/journal.js';
import {restoreHomestead} from '../src/homestead.js';
import {restoreBasket} from '../src/harvest-basket.js';
import {restoreOrchard,FRUIT_TREES} from '../src/orchard.js';
import {restorePaddy,plantRice} from '../src/rice-paddy.js';
import {restorePotYard,placePot} from '../src/pot-yard.js';
import {restoreTransplant,recordWalkedTrail,liftSeedling} from '../src/transplant.js';
import {restoreBorders} from '../src/flower-borders.js';
import {getQuickGardenWork as read,applyQuickGardenWork as apply} from '../src/quick-garden-work.js';

const pot={id:'yard-pot-0',potId:0},tree={id:'orchard',treeIndex:0},rice={id:'riceLower',paddyIndex:0};
function setup(mark=pot){
  const farm=createFarm();return {farm,paddy:restorePaddy(null,farm),potYard:restorePotYard(null,farm),orchard:restoreOrchard(null,farm),basket:restoreBasket(),transplant:restoreTransplant(null,farm),borders:restoreBorders(null,farm),home:restoreHomestead(),journal:createJournal(),prefs:{cropId:'carrot',varietyId:'early'},scene:{place:mark,building:null,indoor:false,island:false,trail:null}};
}
const clone=structuredClone;

test('the current, nearby mainland landmark is required for both the preview and the action',()=>{
  const c=setup();placePot(c.potYard,c.farm,4.5,12);const expected=read(c,pot);assert.equal(expected.action,'sow');
  for(const key of ['indoor','island','building','trail']){
    c.scene[key]=true;assert.equal(read(c,pot),null);assert.ok(apply(c,pot,expected).stale);c.scene[key]=false;
  }
  for(const mark of [{id:'orchard'}, {id:'yard-pot-1',potId:0},{paddyIndex:999},{id:'potYard'},null]){
    c.scene.place=mark;assert.equal(read(c,mark),null);assert.ok(apply(c,pot,expected).stale);
  }
  c.scene.place={id:'yard-pot-1',potId:1};assert.equal(read(c,pot),null);
  c.scene.place=pot;travel(c.farm,'coast');placePot(c.potYard,c.farm,4.5,12);assert.ok(apply(c,pot,expected).stale);
  assert.equal(c.farm.seeds.carrot,5);assert.equal(c.potYard.gardens.meadow[0].cropId,null);
});

test('pot work selects dry soil, preferred seed and ripe produce in order and uses the regular basket and journal exactly once',()=>{
  const c=setup();placePot(c.potYard,c.farm,4.5,12);const p=c.potYard.gardens.meadow[0];p.moisture=.26;
  let next=read(c,pot);assert.equal(next.action,'water');assert.ok(apply(c,pot,next).ok);assert.equal(c.journal.actions.water,1);assert.ok(apply(c,pot,next).stale);
  next=read(c,pot);assert.equal(next.action,'sow');c.prefs.cropId='pea';assert.ok(apply(c,pot,next).stale);assert.equal(c.farm.seeds.carrot,5);
  c.prefs.cropId='carrot';next=read(c,pot);c.farm.seeds.carrot=0;assert.ok(apply(c,pot,next).stale);c.farm.seeds.carrot=5;
  next=read(c,pot);assert.ok(apply(c,pot,next).ok);assert.equal(c.farm.seeds.carrot,4);assert.equal(c.journal.actions.plant,1);
  assert.equal(read(c,pot),null);p.moisture=.1;p.growth=1;const sell=read(c,pot);assert.equal(sell.action,'harvest');
  c.basket.mode='store';assert.ok(apply(c,pot,sell).stale);const store=read(c,pot);const coins=c.farm.coins;
  assert.match(store.label,/담기/);assert.equal(apply(c,pot,store).stored,1);assert.equal(c.basket.stock.carrot.early,1);
  assert.equal(c.farm.coins,coins);assert.equal(c.farm.harvests.carrot,1);assert.equal(c.farm.seeds.carrot,5);assert.equal(c.journal.harvests.meadow.carrot.early,1);assert.ok(apply(c,pot,store).stale);
});

test('transplant choice follows the held plant, records its origin and path, and rejects an old preview after the pot moves',()=>{
  const c=setup();assert.ok(liftSeedling(c.transplant,c.farm,c.borders,3,2).ok);assert.ok(recordWalkedTrail(c.transplant,'meadow','coast'));
  travel(c.farm,'coast');placePot(c.potYard,c.farm,4.5,12);let next=read(c,pot);assert.equal(next.action,'transplant');
  const path=c.transplant.held.trails;c.transplant.held.trails=[];assert.ok(apply(c,pot,next).stale);c.transplant.held.trails=path;
  assert.ok(placePot(c.potYard,c.farm,5,13,0).ok);assert.ok(apply(c,pot,next).stale);assert.ok(c.transplant.held);
  next=read(c,pot);assert.equal(next.cropId,'strawberry');assert.ok(apply(c,pot,next).ok);assert.equal(c.transplant.held,null);
  const p=c.potYard.gardens.coast[0];p.growth=1;const r=apply(c,pot,read(c,pot));assert.equal(r.adaptation.originRegion,'meadow');
  assert.deepEqual(r.adaptation.trails,path);assert.equal(c.transplant.ledger['meadow:coast'].count,1);
});

test('an orchard water hint never turns into a harvest on click, and fruit storage matches a regular pruned-tree harvest',()=>{
  const c=setup(tree),t=c.orchard.gardens.meadow[0];t.moisture=.1;t.ripeness=.96;t.pruned=true;
  const old=read(c,tree);assert.equal(old.action,'water');advanceFarm(c.farm,100);
  const before=clone(c);const mature=read(c,tree);assert.equal(mature.action,'harvest');assert.deepEqual(c,before);
  assert.ok(apply(c,tree,old).stale);assert.equal(c.orchard.gardens.meadow[0].ripeness,.96);
  c.basket.mode='store';assert.ok(apply(c,tree,mature).stale);const actual=read(c,tree),coins=c.farm.coins;
  const r=apply(c,tree,actual),qty=FRUIT_TREES.plum.varieties.standard.fruitCount+1;
  assert.equal(r.stored,qty);assert.equal(c.basket.stock.plum.standard,qty);assert.equal(c.orchard.harvests.plum.standard,qty);assert.equal(c.farm.coins,coins);
  assert.equal(t.ripeness,0);assert.ok(apply(c,tree,actual).stale);assert.equal(c.farm.harvests.plum,undefined);
  c.scene.place={id:'orchard',treeIndex:1};assert.equal(read(c,c.scene.place),null);
});

test('the paddy prepares water and adjusts it by growth stage; a stale gate or ready plant cannot trigger the wrong transaction',()=>{
  const c=setup(rice),p=c.paddy.plots[0];p.water=.2;const empty=read(c,rice);assert.equal(empty.action,'fill');assert.ok(apply(c,rice,empty).ok);
  p.water=.72;const hold=read(c,rice);assert.equal(hold.action,'hold');assert.ok(apply(c,rice,hold).ok);assert.equal(read(c,rice),null);
  assert.ok(plantRice(c.paddy,c.farm,0,'yeoul').ok);p.water=.2;assert.equal(read(c,rice).action,'fill');
  p.growth=.58;p.water=.85;const drain=read(c,rice);assert.equal(drain.action,'drain');p.revision++;assert.ok(apply(c,rice,drain).stale);assert.equal(p.gate,'hold');
  assert.ok(apply(c,rice,read(c,rice)).ok);assert.equal(p.gate,'drain');assert.equal(read(c,rice),null);
  p.growth=1;const ripe=read(c,rice);assert.equal(ripe.action,'harvest');const coins=c.farm.coins;
  assert.equal(apply(c,rice,ripe).coins,8);assert.equal(c.farm.coins,coins+8);assert.equal(c.paddy.seeds.yeoul,2);assert.equal(c.paddy.harvests.yeoul,1);assert.ok(apply(c,rice,ripe).stale);
  travel(c.farm,'highland');assert.equal(read(c,rice),null);
});

test('a read-only preview can project elapsed soil and water without writing progress, inventory or a prompted alternative',()=>{
  const c=setup();placePot(c.potYard,c.farm,4.5,12);advanceFarm(c.farm,55);let before=clone(c);
  assert.equal(read(c,pot).action,'water');assert.deepEqual(c,before);
  c.scene.place=rice;before=clone(c);assert.equal(read(c,rice),null);assert.deepEqual(c,before);
  c.scene.place=pot;let expectation=read(c,pot);assert.equal(apply(c,pot,expectation).ok,true);
  // A repeated invocation of the same displayed command is inert even after another drydown.
  advanceFarm(c.farm,140);c.potYard.gardens.meadow[0].moisture=.10;c.potYard.elapsed=c.farm.elapsed;
  assert.ok(apply(c,pot,expectation).stale);assert.equal(c.journal.actions.water,1);
});

test('the two varieties on a grafted tree are separate field actions, with the ripe trunk first',async()=>{
  const {restoreGrafts}=await import('../src/orchard-grafts.js');
  const c=setup(tree),trunk=c.orchard.gardens.meadow[0];trunk.ripeness=1;
  const donor={...trunk,varietyId:'early'};c.orchard.gardens.coast[1]=donor;
  c.grafts=restoreGrafts(null,c.orchard,c.farm);
  c.grafts.gardens.meadow[0]={fruitId:'plum',varietyId:'early',fromRegion:'coast',fromSlot:1,cutAt:0,attachedAt:0,union:1,ripeness:1,moisture:.72,batches:0};
  const first=read(c,tree);assert.equal(first.action,'harvest');assert.equal(first.varietyId,'standard');assert.ok(apply(c,tree,first).ok);
  const offered=read(c,tree);assert.equal(offered.action,'graft-harvest');assert.equal(offered.varietyId,'early');
  c.basket.mode='store';assert.equal(apply(c,tree,offered).stale,true);
  const valid=read(c,tree),before=c.farm.coins;
  assert.equal(apply(c,tree,valid).stored,1);assert.equal(c.farm.coins,before);assert.equal(c.basket.stock.plum.early,1);
  assert.equal(c.orchard.harvests.plum.standard,3);assert.equal(c.orchard.harvests.plum.early,1);
  assert.equal(apply(c,tree,valid).stale,true);
});

test('a cut rice bundle is a separate nearby field action which spends no coins and cannot be gathered twice',()=>{
  const c=setup(rice);c.field={supplies:{mulch:2}};
  const p=c.paddy.plots[0];Object.assign(p,{varietyId:'yeoul',growth:1,water:.4});
  assert.ok(apply(c,rice,read(c,rice)).ok);const coins=c.farm.coins,straw=read(c,rice);
  assert.equal(straw.action,'straw');assert.match(straw.label,/볏짚 1단/);
  c.scene.place=tree;assert.equal(apply(c,rice,straw).stale,true);assert.equal(c.field.supplies.mulch,2);
  c.scene.place=rice;assert.equal(apply(c,rice,straw).strawBundles,1);
  assert.equal(c.field.supplies.mulch,3);assert.equal(c.farm.coins,coins);assert.equal(apply(c,rice,straw).stale,true);
});
