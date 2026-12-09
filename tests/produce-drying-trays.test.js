import assert from 'node:assert/strict';
import test from 'node:test';
import {Group,MeshStandardMaterial} from 'three';
import {createFarm,DAY_SECONDS} from '../src/farm.js';
import {createJournal} from '../src/journal.js';
import {restoreBasket,produceValue} from '../src/harvest-basket.js';
import {SHELVES,restoreProduceStore,serializeProduceStore,moveStoredProduce,expandProduceStore,startDryingSeeds,collectDriedSeeds,dryingTrays} from '../src/produce-store.js';
import {createProduceStoreDisplay} from '../src/produce-store-3d.js';
import {exportGame,parseGameFile} from '../src/save-game.js';

const modules=await import('node:module');
function skipStylesheet(url,context,next){
  if(url.endsWith('/produce-store.css'))return {format:'module',source:'',shortCircuit:true};
  return next(url,context);
}
if(modules.registerHooks)modules.registerHooks({load:skipStylesheet});
else modules.register('data:text/javascript,'+encodeURIComponent('export const load='+skipStylesheet));
const {produceStorePanel}=await import('../src/produce-store-ui.js');

function garden(){
  const farm=createFarm(),basket=restoreBasket(),store=restoreProduceStore(),region='meadow',shelf=store.gardens[region];
  const funds=()=>expandProduceStore(store,farm,region,shelf.revision);
  const reserve=(cropId,varietyId,amount)=>moveStoredProduce(store,basket,farm,{region,revision:shelf.revision,
    basketRevision:basket.revision,cropId,varietyId,amount,direction:'reserve'});
  const start=(cropId,varietyId='standard',rev=shelf.revision)=>startDryingSeeds(store,farm,region,rev,cropId,varietyId);
  const take=(slot,rev=shelf.revision)=>collectDriedSeeds(store,farm,region,rev,slot);
  return {farm,basket,store,shelf,reserve,funds,start,take,trays:()=>dryingTrays(shelf,farm.elapsed)};
}
test('an existing single job retains its absolute finish and reserved inventory when larger shelves gain extra dishes',()=>{
  const g=garden(),raw=structuredClone(g.store);
  raw.gardens.meadow={level:2,revision:8,stock:{'pumpkin/early':2},drying:{cropId:'tomato',varietyId:'standard',readyAt:DAY_SECONDS+13}};
  const store=restoreProduceStore(raw),s=store.gardens.meadow;
  assert.deepEqual(serializeProduceStore(store),raw);
  g.farm.elapsed=57;
  const baked=()=>dryingTrays(s,g.farm.elapsed);
  assert.equal(baked().length,3);assert.ok(!baked()[0].ready);
  assert.ok(startDryingSeeds(store,g.farm,'meadow',8,'pumpkin','early').ok);
  assert.deepEqual(s.drying,raw.gardens.meadow.drying);assert.deepEqual(s.stock,{'pumpkin/early':1});
  g.farm.elapsed=DAY_SECONDS+13;assert.deepEqual(baked().map(t=>t.ready),[true,false,false]);
  const before=g.farm.seeds.tomato;
  assert.ok(collectDriedSeeds(store,g.farm,'meadow',s.revision).ok);
  assert.equal(g.farm.seeds.tomato,before+3);assert.equal(baked()[0].job,null);assert.equal(baked()[1].job.readyAt,DAY_SECONDS+57);
  const file=exportGame({farm:g.farm,journal:createJournal(),extensions:{produceStore:serializeProduceStore(store)}});
  assert.ok(file.ok);const data=parseGameFile(file.text).data;
  const loaded=restoreProduceStore(data.extensions.produceStore);
  assert.deepEqual(loaded,store);
  for(const extra of [[{},null],['later'],Array(3).fill(null),{slot:1}]){
    const bad=structuredClone(raw);bad.gardens.meadow.extraDrying=extra;
    const locked=restoreProduceStore(bad);assert.ok(locked.readOnly);assert.deepEqual(serializeProduceStore(locked),bad);
  }
});
test('both upgrade costs and reserved capacity stay unchanged; a full seed packet blocks only its own ripe tray',()=>{
  const g=garden(),{farm,basket,shelf}=g;farm.coins=48;basket.stock.tomato.standard=3;basket.stock.pumpkin.early=2;
  assert.deepEqual(SHELVES.map(s=>[s.capacity,s.price,s.trays]),[[4,0,1],[12,16,2],[30,32,3]]);
  assert.ok(g.reserve('tomato','standard',3).ok);assert.ok(g.start('tomato').ok);
  assert.ok(!g.start('tomato').ok);assert.ok(g.funds().ok);assert.equal(farm.coins,32);
  assert.ok(g.reserve('pumpkin','early',2).ok);farm.elapsed+=17;assert.ok(g.start('pumpkin','early').ok);
  assert.ok(g.funds().ok);assert.equal(farm.coins,0);farm.elapsed+=31;assert.ok(g.start('tomato').ok);
  assert.deepEqual(g.trays().map(t=>t.job.readyAt),[240,257,288]);
  assert.deepEqual(shelf.stock,{'tomato/standard':1,'pumpkin/early':1});
  farm.elapsed=257;farm.seeds.tomato=Number.MAX_SAFE_INTEGER;
  const unchanged=()=>structuredClone({shelf,basket,farm});
  let before=unchanged();assert.equal(g.take(0).ok,false);assert.equal(g.take(2).ok,false);
  assert.equal(g.take(-1).ok,false);assert.equal(g.take(4).ok,false);assert.deepEqual(unchanged(),before);
  const rev=shelf.revision,old=farm.seeds.pumpkin;
  assert.ok(g.take(1).ok);assert.equal(farm.seeds.pumpkin,old+3);assert.equal(g.take(1,rev).ok,false);
  assert.deepEqual(g.trays().map(t=>[!!t.job,t.ready]),[[true,true],[false,false],[true,false]]);
  assert.deepEqual(shelf.stock,{'tomato/standard':1,'pumpkin/early':1});
  assert.ok(g.start('pumpkin','early').ok);assert.equal(g.trays()[1].job.readyAt,497);assert.equal(g.take(1).ok,false);
  assert.ok(!g.take(1,rev).ok);assert.equal(g.trays()[0].job.readyAt,240);assert.equal(g.trays()[2].job.readyAt,288);
  farm.seeds.tomato=10;farm.elapsed=288;assert.ok(g.take(2).ok);assert.ok(g.take(0).ok);
  assert.deepEqual([farm.seeds.tomato,farm.seeds.pumpkin,shelf.stock['tomato/standard']],[16,old+3,1]);
});
test('the shelf identifies each drying crop, its progress, and exposes collection only for ripe jobs at this cabinet',()=>{
  const g=garden(),scene={building:'cottage',place:{id:'cottage-shelf'}};
  const c={farm:g.farm,basket:g.basket,produceStore:g.store,scene,changed(){},hint(){}},ui=produceStorePanel(c);
  g.farm.coins=16;g.basket.stock.tomato.standard=2;g.basket.stock.pumpkin.standard=1;
  g.reserve('tomato','standard',2);g.reserve('pumpkin','standard',1);g.funds();g.start('tomato');
  g.farm.elapsed=DAY_SECONDS/2;g.start('pumpkin');let html=ui.render();
  assert.match(html,/2 \/ 2칸/);assert.match(html,/홍등토마토에서 받은 씨/);assert.match(html,/1번 채반.*50% 말랐어요/s);
  assert.match(html,/2번 채반.*0% 말랐어요/s);assert.doesNotMatch(html,/data-cmd="store-dry"|data-cmd="store-collect"/);
  g.farm.elapsed=DAY_SECONDS;html=ui.render();
  assert.equal((html.match(/data-cmd="store-collect"/g)||[]).length,1);
  const first=html.match(/data-cmd="store-collect" data-id="([^"]+)"/)[1];assert.equal(first.split(':').length,2);
  scene.building=null;assert.doesNotMatch(ui.render(),/data-cmd="store-collect"/);
  const before=g.farm.seeds.tomato;ui.handle('store-collect',first,{render(){}});assert.equal(g.farm.seeds.tomato,before);
  scene.building='cottage';ui.handle('store-collect',first,{render(){}});assert.equal(g.farm.seeds.tomato,before+3);
  assert.match(ui.render(),/1번 채반<\/strong><span>비어 있어요/);assert.match(ui.render(),/data-cmd="store-dry"/);
  g.farm.elapsed+=DAY_SECONDS/2;html=ui.render();
  const second=html.match(/data-cmd="store-collect" data-id="([^"]+)"/)[1];
  assert.match(second,/^meadow:\d+:1$/);const seeds=g.farm.seeds.pumpkin;
  ui.handle('store-collect',second,{render(){}});ui.handle('store-collect',second,{render(){}});
  assert.equal(g.farm.seeds.pumpkin,seeds+3);assert.match(ui.render(),/0 \/ 2칸/);
});
test('the existing cabinet changes a dish at halfway and ready times even without inventory mutations',()=>{
  const g=garden(),cabinet=new Group(),material=new MeshStandardMaterial();g.farm.coins=16;g.funds();
  g.basket.stock.tomato.standard=2;g.reserve('tomato','standard',2);g.start('tomato');
  const d=createProduceStoreDisplay(cabinet,material,g.store,'meadow',g.farm);
  const first=cabinet.children[0];
  g.farm.elapsed=119;d.sync();assert.equal(cabinet.children[0],first);
  g.farm.elapsed=120;d.sync();const half=cabinet.children[0];
  assert.notEqual(first,half);assert.notDeepEqual(first.geometry.attributes.color.array,half.geometry.attributes.color.array);
  g.start('tomato');d.sync();const both=cabinet.children[0];
  assert.notEqual(both,half);
  g.farm.elapsed=240;const rev=g.shelf.revision;d.sync();const ripe=cabinet.children[0];
  assert.notEqual(ripe,both);assert.equal(g.shelf.revision,rev);
  assert.deepEqual(g.trays().map(t=>[t.progress,t.ready]),[[1,true],[.5,false]]);
  d.sync();assert.equal(cabinet.children[0],ripe);assert.equal(cabinet.children.length,1);ripe.geometry.dispose();material.dispose();
});
test('six reserved standard tomatoes produce eighteen additional sowing seeds in six, three or two garden days',()=>{
  const results=[];
  for(const level of [0,1,2]){
    const g=garden();g.farm.coins=48;g.basket.stock.tomato.standard=6;
    for(let n=0;n<level;n++)assert.ok(g.funds().ok);
    const initial=g.farm.seeds.tomato;let days=0;
    while(g.basket.stock.tomato.standard){
      for(const tray of g.trays()){
        if(!g.basket.stock.tomato.standard)break;
        assert.ok(g.reserve('tomato','standard',1).ok);assert.ok(g.start('tomato').ok);
        assert.equal(g.trays()[tray.slot].job.cropId,'tomato');
      }
      g.farm.elapsed+=DAY_SECONDS;days++;
      for(const tray of g.trays().filter(t=>t.ready))assert.ok(g.take(tray.slot).ok);
    }
    results.push({days,cost:48-g.farm.coins,seeds:g.farm.seeds.tomato-initial});
  }
  assert.deepEqual(results,[{days:6,cost:0,seeds:18},{days:3,cost:16,seeds:18},{days:2,cost:48,seeds:18}]);
  assert.equal(6*produceValue('tomato','standard'),36);
});
