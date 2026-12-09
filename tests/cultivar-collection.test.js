import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {getCultivarCollection} from '../src/cultivar-collection.js';
import {createFarm} from '../src/farm.js';
import {recordGardenAction,createJournal} from '../src/journal.js';
import {gatherBed,restoreBasket} from '../src/harvest-basket.js';
import {restoreBorders} from '../src/flower-borders.js';

const modules=await import('node:module');
function skipStylesheet(url,context,next){
  if(url.endsWith('/cultivar-collection.css'))return {format:'module',source:'',shortCircuit:true};
  return next(url,context);
}
if(modules.registerHooks)modules.registerHooks({load:skipStylesheet});
else modules.register('data:text/javascript,'+encodeURIComponent('export const load='+skipStylesheet));
const {cultivarCollectionPanel}=await import('../src/cultivar-collection-ui.js');

test('the 40 playable cultivars each appear once at their native origin even before discovering the crop',()=>{
  const data=getCultivarCollection({});
  assert.equal(data.total,40);assert.equal(data.grown,0);
  const rows=data.regions.flatMap(r=>r.entries);
  assert.equal(new Set(rows.map(c=>c.id)).size,40);
  const portraits=rows.map(c=>readFileSync(c.art.startsWith('file:')?new URL(c.art):new URL('../public'+c.art,import.meta.url)));
  assert.equal(new Set(portraits.map(image=>image.toString('base64'))).size,40);
  assert.deepEqual(data.regions.map(r=>r.total),[13,10,9,4,4]);
  assert.equal(rows.filter(c=>c.kind==='육성 품종').length,3);
  for(const e of rows){assert.ok(e.art&&e.name&&e.care);assert.ok(e.records.length>0);assert.ok(e.records.every(r=>r.count===0));}
});

test('seed unlocks, donations, initial plants and basket contents alone do not count as a cultivar harvest',()=>{
  const farm=createFarm(),journal=createJournal(),basket=restoreBasket(),borders=restoreBorders(null,farm);
  farm.bred={pea:true};basket.stock.plum.standard=55;
  const ctx={farm,journal,basket,archive:{donated:{tomato:1}}};
  assert.equal(getCultivarCollection(ctx).grown,0);
  assert.ok(gatherBed(basket,borders,farm,0,0).ok);
  recordGardenAction(journal,{regionId:'meadow',type:'harvest',cropId:'carrot',varietyId:'standard'});
  recordGardenAction(journal,{regionId:'coast',type:'harvest',cropId:'carrot',varietyId:'standard'});
  const c=getCultivarCollection(ctx),carrot=c.regions[0].entries.find(e=>e.id==='carrot/standard');
  assert.equal(c.grown,1);assert.deepEqual(carrot.records.map(r=>[r.count,r.unit]),[[1,'회'],[1,'회'],[0,'회']]);
  assert.equal(c.regions[1].grown,0);
});

test('indoor and native harvests for one mother count as one cultivar, while their units and locations stay distinct',()=>{
  const ctx={mistGarden:{harvests:{taro:{early:4}}},travelPlants:{harvests:{meadow:{taro:{early:2}},highland:{ginger:{standard:1}}}},
    orchard:{harvests:{plum:{early:7}}},paddy:{harvests:{noeul:3}},volcanicGarden:{harvests:{grape:{standard:3}}}};
  const before=structuredClone(ctx),data=getCultivarCollection(ctx),all=data.regions.flatMap(r=>r.entries);
  assert.equal(data.grown,5);assert.equal(data.regions.find(r=>r.id==='mist').grown,2);
  assert.deepEqual(all.find(e=>e.id==='taro/early').records.map(r=>r.count),[4,2,0,0]);
  assert.equal(all.find(e=>e.id==='rice/noeul').records[0].unit,'회');
  assert.equal(all.find(e=>e.id==='plum/early').records[0].unit,'개');
  assert.deepEqual(ctx,before);
});

test('returning to the cultivar atlas restores the region and harvested-only filter',async()=>{
  const atlas=cultivarCollectionPanel({farm:createFarm(),prefs:{}});
  atlas.focus('meadow');
  const controls={render(){}};
  atlas.handle('cultivar-origin','mist',controls);
  atlas.handle('cultivar-filter',null,controls);
  const previous=atlas.snapshot();
  atlas.focus('coast');
  atlas.focus('meadow',previous);
  assert.match(atlas.render(),/data-id="mist" aria-pressed="true"/);
  assert.match(atlas.render(),/data-cmd="cultivar-filter" aria-pressed="true"/);
  atlas.focus('meadow');
  assert.match(atlas.render(),/data-cmd="cultivar-filter" aria-pressed="false"/);
});

test('basil bunches and all dug potatoes including reserved seed enter the herbarium only on harvest',async()=>{
  const {restoreWindowBasil,tendWindowBasil,advanceWindowBasil}=await import('../src/window-basil.js');
  const {restorePotatoes,workPotatoes,advancePotatoes}=await import('../src/potato-field.js');
  const farm=createFarm(),basket=restoreBasket({mode:'store'}),windowBasil=restoreWindowBasil(null,farm),potatoes=restorePotatoes(null,farm);
  const ctx={farm,basket,windowBasil,potatoes};
  const rows=()=>Object.fromEntries(getCultivarCollection(ctx).regions[0].entries.map(e=>[e.cropId,e]));
  const basil=action=>tendWindowBasil(windowBasil,farm,basket,action,0,windowBasil.gardens[farm.regionId].revision);
  const potato=action=>workPotatoes(potatoes,farm,basket,0,action,potatoes.revision);
  assert.ok(potato('buy-seed').ok);assert.ok(potato('plant').ok);
  farm.regionId='coast';assert.ok(basil('buy').ok);assert.ok(basil('water').ok);
  assert.equal(getCultivarCollection(ctx).grown,0);
  for(let s=0;s<370;s++){
    farm.elapsed++;advanceWindowBasil(windowBasil,farm);advancePotatoes(potatoes,farm);
    if(potatoes.plots[0].planted&&potatoes.plots[0].moisture<450){
      farm.regionId='meadow';potato('water');farm.regionId='coast';
    }
  }
  assert.ok(basil('harvest').ok);assert.equal(basket.stock.basil.standard,1);
  assert.deepEqual(rows().basil.records.map(r=>[r.count,r.unit]),[[0,'묶음'],[1,'묶음'],[0,'묶음']]);
  farm.regionId='meadow';assert.ok(potato('reserve').ok);
  assert.equal(rows().potato.records[0].count,basket.stock.potato.standard+potatoes.seeds);
  assert.equal(getCultivarCollection(ctx).grown,2);
});

test('the atlas routes a first-time grower to a real station, then directs them to their chosen pot',async()=>{
  const {restoreWindowBasil}=await import('../src/window-basil.js');
  const {restorePotatoes}=await import('../src/potato-field.js');
  const farm=createFarm(),windowBasil=restoreWindowBasil(null,farm),potatoes=restorePotatoes(null,farm);
  let route=null;
  const atlas=cultivarCollectionPanel({farm,windowBasil,potatoes,prefs:{},visitCultivarSite(site,verify){route={site,verify};}});
  for(const [entry,station] of [['basil/standard','cottage-basil'],['potato/standard','potatoHome'],['olive/standard','oliveTerrace']]){
    atlas.focus(entry);
    assert.match(atlas.render(),new RegExp('data-cmd="cultivar-start-walk" data-id="'+entry+'"'));
    atlas.handle('cultivar-start-walk',entry,{close(){}});
    assert.equal(route.site.station,station);assert.equal(route.verify(),true);
  }
  const win=windowBasil.gardens.highland;
  win.slots=[null,{shoot:100,waterMl:18,source:'gift',originRegion:'meadow'}];
  atlas.focus('basil/standard');
  const page=atlas.render();
  assert.match(page,/구름재 · 오두막 바질 창가 · 2번 토분/);assert.match(page,/잎 수확 가능/);
  atlas.handle('cultivar-visit','basil/highland/1',{close(){}});
  assert.equal(route.site.slot,1);assert.equal(route.site.regionId,'highland');assert.ok(route.verify());
  win.slots[1]=null;assert.equal(route.verify(),undefined);
});

test('green and fully ripe Mission olives share one portrait, tracked tree and harvest entry through both harvests',async()=>{
  const {advanceOliveTerrace,restoreOliveTerrace,workOliveTerrace,OLIVE_LAND_PRICE}=await import('../src/olive-terrace.js');
  const {projectAdvice}=await import('../src/garden-projects.js');
  const {cultivarWalkSteps,walkCultivarLeg}=await import('../src/cultivar-walk.js');
  const farm=createFarm(),basket=restoreBasket({mode:'store'}),oliveTerrace=restoreOliveTerrace(null,farm);
  let route;
  const context={farm,basket,oliveTerrace,prefs:{},visitCultivarSite(site,verify){route={site,verify};}};
  const atlas=cultivarCollectionPanel(context);atlas.focus('olive/standard');
  const olive=()=>getCultivarCollection(context).regions.find(r=>r.id==='coast').entries.filter(e=>e.cropId==='olive');
  const work=action=>workOliveTerrace(oliveTerrace,farm,basket,action,oliveTerrace.revision);
  const tick=seconds=>{farm.elapsed+=seconds;advanceOliveTerrace(oliveTerrace,farm);};
  assert.match(atlas.render(),/30동전.*18동전이 더 필요/);
  atlas.handle('cultivar-start-walk','olive/standard',{close(){}});
  assert.deepEqual(cultivarWalkSteps('meadow','cottage',route.site).map(s=>s.kind),['room-exit','trail','find-plant']);
  const mark={id:'oliveTerrace',x:18.35,z:6.12},scene={landmarks:[{id:'orchard'},mark],navigate(target,done){assert.equal(target,mark);this.place=mark;done();return true;}};
  assert.ok(await walkCultivarLeg({kind:'find-plant',site:route.site},new AbortController().signal,scene));
  farm.regionId='coast';farm.coins=OLIVE_LAND_PRICE;
  assert.ok(work('buy').ok);assert.equal(olive()[0].grown,false);
  assert.match(atlas.render(),/새 꽃눈이 자라고/);assert.doesNotMatch(atlas.render(),/지금은 .*동전이 더 필요/);
  atlas.handle('cultivar-visit','garden-station/coast/oliveTerrace',{close(){}});
  assert.equal(route.site.station,'oliveTerrace');assert.ok(route.verify());
  tick(240);
  assert.match(atlas.render(),/청과 수확 가능/);
  assert.equal(projectAdvice('collection',context).entry,'olive/standard');
  assert.ok(!work('pick-ripe').ok);assert.equal(olive()[0].grown,false);
  assert.ok(work('pick-green').ok);assert.equal(basket.stock.olive.green,3);
  assert.deepEqual(olive().map(e=>[e.id,e.grown,e.records.map(r=>r.count)]),[['olive/standard',true,[3,0]]]);
  tick(450);context.prefs={project:'collection',followCultivar:'olive/standard'};
  assert.match(projectAdvice('collection',context).hint,/파도곶.*해풍 올리브밭.*완숙과 수확 가능/);
  basket.mode='sell';assert.equal(work('pick-ripe').coins,24);
  assert.equal(getCultivarCollection(context).grown,1);assert.deepEqual(olive()[0].records.map(r=>[r.count,r.unit]),[[3,'개'],[3,'개']]);
  assert.match(atlas.render(),/plant\/olive\?tab=pot/);
  const locked=restoreOliveTerrace({version:3,harvests:{green:300,ripe:300}},farm);
  const future=getCultivarCollection({...context,oliveTerrace:locked});
  assert.equal(future.grown,0);
});
