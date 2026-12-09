import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceFarm,createFarm,getConditions,plant,travel,water} from '../src/farm.js';
import {createJournal} from '../src/journal.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
import {careSelection,previewPlantCare,applyPlantCare,forecastPlantCare,inspectPlantCare} from '../src/plant-care.js';
import {localSurfaceMoisture,readingAtSoilDepth} from '../src/plant-care-water.js';
import {validPlantCare} from '../src/plant-care-state.js';
import {createCareForecastClient} from '../src/plant-care-forecast-client.js';

const key='bed/meadow/0/0',west={key,x:-240,z:80},east={key,x:240,z:-80};
const fresh=()=>({farm:createFarm()});
const row=(ctx,k=key)=>inspectPlantCare(ctx,k).targets[0];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`);
const points=[-300,0,300].flatMap(z=>[-300,0,300].map(x=>({x,z})));
function apply(ctx,action,dose,spot,k=key){
  const opts=spot?{waterSpot:spot}:{},q=previewPlantCare(ctx,k,action,dose,opts);
  assert(q.ok,q.message);const a=applyPlantCare(ctx,k,action,dose,q.token,opts);assert(a.ok,a.message);
  return a;
}
function total(r){
  const values=points.map(p=>localSurfaceMoisture(r,p));
  assert(values.every(v=>v>=0&&v<=100));
  close(values.reduce((n,v)=>n+v,0)/values.length,r.readings.surfaceMoisture);
  return values;
}

test('aiming changes the sampled surface and shallow core while conserving every unit of spray and root inflow',()=>{
  const picked=fresh(),uniform=fresh(),untouched=fresh();
  const a=apply(picked,'sprinkle',1,west),u=apply(uniform,'sprinkle',1);
  close(a.cost,u.cost);close(a.waterCost,u.waterCost);close(a.transitSeconds,u.transitSeconds);
  assert.deepEqual(a.waterSpot,west);assert(!('waterSpot' in u));assert(!('zones' in row(uniform).surface));
  const spread=[];let r=row(picked);
  close(a.spotSurface.before,row(untouched).readings.surfaceMoisture);
  close(a.spotSurface.after,localSurfaceMoisture(r,west));
  assert(localSurfaceMoisture(r,west)>localSurfaceMoisture(r,east)+20);
  const gap=cm=>readingAtSoilDepth(r,cm<=3?'surfaceMoisture':'moisture',cm,west)-readingAtSoilDepth(r,cm<=3?'surfaceMoisture':'moisture',cm,east);
  assert(gap(0)>gap(2)&&gap(2)>gap(5)&&gap(5)>0);close(gap(8),0);
  for(const elapsed of [0,10,25,45,75,120]){
    for(const ctx of [picked,uniform])advanceFarm(ctx.farm,elapsed-ctx.farm.elapsed);
    r=row(picked);const base=row(uniform);total(r);
    close(r.readings.surfaceMoisture,base.readings.surfaceMoisture);close(r.readings.moisture,base.readings.moisture);
    close(r.infiltration.pending,base.infiltration.pending);close(r.infiltration.duration,base.infiltration.duration);close(r.growth,base.growth);
    assert.deepEqual(r.physiology,base.physiology);
    spread.push(localSurfaceMoisture(r,west)-localSurfaceMoisture(r,east));
  }
  assert(spread.every((n,i)=>i===0||n<spread[i-1]));assert(spread.at(-1)<1);
});

test('repeat and opposite sprays add water without drying any patch, and saturated ground rejects another purchase',()=>{
  const ctx=fresh(),uniform=fresh();
  let previous=total(row(ctx));const first=apply(ctx,'sprinkle',1,west);apply(uniform,'sprinkle',1);
  const once=row(ctx);assert(!previewPlantCare(ctx,key,'sprinkle',1,{waterSpot:west,scope:'needed'}).ok);
  const h=previewPlantCare(ctx,key,'sprinkle',1,{waterSpot:east,scope:'needed'});
  const decision=h.affectedTargets[0]??h.excludedTargets[0];
  close(decision.reading,localSurfaceMoisture(once,east));assert.equal(h.ok,decision.reading<decision.ideal[0]);
  previous=total(once);
  for(const spot of [west,east]){
    apply(ctx,'sprinkle',1,spot);apply(uniform,'sprinkle',1);const current=total(row(ctx));
    assert(current.every((v,i)=>v>=previous[i]-1e-8));previous=current;
  }
  assert(localSurfaceMoisture(row(ctx),east)>localSurfaceMoisture(once,east));
  apply(ctx,'sprinkle',3,east);apply(uniform,'sprinkle',3);
  assert(total(row(ctx)).every(v=>Math.abs(v-100)<1e-8));
  const snapshot=structuredClone(ctx.farm);assert(!applyPlantCare(ctx,key,'sprinkle',1,{waterSpot:east}).ok);
  assert.deepEqual(ctx.farm,snapshot);assert.equal(first.cost,0);
  assert.deepEqual(row(ctx).infiltration,row(uniform).infiltration);
});

test('a spot must identify one actual ordinary bed and the exact reserved position, including in forecasts',()=>{
  const ctx=fresh(),q=previewPlantCare(ctx,key,'sprinkle',1,{waterSpot:west});assert(q.ok);
  const original=structuredClone(ctx.farm);
  for(const bogus of [null,{...west,key:'bed/meadow/0/1'},{...west,x:601,z:0},{...west,x:1.2},{...west,z:null},{...west,extra:1}]){
    const opt={waterSpot:bogus};assert(!previewPlantCare(ctx,key,'sprinkle',1,opt).ok);assert(!forecastPlantCare(ctx,key,'sprinkle',1,opt).ok);assert(!applyPlantCare(ctx,key,'sprinkle',1,opt).ok);
  }
  assert(!applyPlantCare(ctx,key,'sprinkle',1,q.token,{waterSpot:east}).ok);
  assert(!applyPlantCare(ctx,key,'sprinkle',1,q.token).ok);
  assert(!applyPlantCare(ctx,key,'water',1,{waterSpot:west}).ok);
  assert(!previewPlantCare(ctx,{anchor:key,targets:[key,'bed/meadow/0/1'],requested:2},'sprinkle',1,{waterSpot:west}).ok);
  assert(!previewPlantCare(ctx,'pot/meadow/0','sprinkle',1,{waterSpot:{...west,key:'pot/meadow/0'}}).ok);
  assert.deepEqual(ctx.farm,original);
  const action=apply(ctx,'sprinkle',1,west);assert(!applyPlantCare(ctx,key,'sprinkle',1,q.token,{waterSpot:west}).ok);
  const log=ctx.farm.plantCare.log[0];
  assert.deepEqual(log.waterSpot,west);assert.deepEqual(log.spotSurface,action.spotSurface);
  const value=row(ctx).readings.surfaceMoisture;assert.equal(localSurfaceMoisture(row(ctx)),value);
  assert.equal(validPlantCare(ctx.farm.plantCare,ctx.farm.elapsed),true);
});

test('portable saves preserve the local field and receipt, reject malformed fields and cannot change through an inspection result',()=>{
  const ctx=fresh();apply(ctx,'sprinkle',2,west);
  const game=exportGame({farm:ctx.farm,journal:createJournal()});assert(game.ok,game.message);
  const restored=parseGameFile(game.text);assert(restored.ok);
  const back={farm:restored.data.farm};assert.deepEqual(row(back).surface,row(ctx).surface);assert.deepEqual(back.farm.plantCare.log,ctx.farm.plantCare.log);
  const sample=row(back);sample.soil.surface.zones[0]=7;sample.surface.zones[1]=9;
  assert.deepEqual(back.farm.plantCare,ctx.farm.plantCare);
  for(const corrupt of [
    s=>s.soils[key].surface.zones.pop(),s=>s.soils[key].surface.zones[0]+=0.03,
    s=>{s.soils[key].surface.zones[0]=8;s.soils[key].surface.zones[1]=-8;},
    s=>s.log[0].waterSpot.x=800,s=>s.log[0].action='water',s=>s.log[0].spotSurface.before=110,
    s=>s.log[0].targets.push('bed/meadow/0/1'),s=>s.log[0].waterSpot.key='bed/meadow/0/1',
    s=>{s.soils['pot/meadow/0']=s.soils[key];delete s.soils[key];},s=>delete s.log[0].spotSurface,
  ]){
    const bad=structuredClone(ctx.farm.plantCare);corrupt(bad);assert(!validPlantCare(bad,ctx.farm.elapsed));
  }
});

test('one-day forecasts and the asynchronous fallback sample the reserved patch without mutating the farm',async()=>{
  const ctx=fresh(),original=structuredClone(ctx.farm),selection=careSelection(ctx,key),spot={...west};
  const opts={waterSpot:spot,step:30};
  const forecast=forecastPlantCare(ctx,selection,'sprinkle',1,opts);assert(forecast.ok);assert.deepEqual(ctx.farm,original);
  const client=createCareForecastClient(()=>{throw Error('unavailable');});
  const pending=client.forecast(ctx,selection,'sprinkle',1,opts);spot.x=250;
  const response=await pending;assert.deepEqual(response.points,forecast.points);assert.deepEqual(response.waterSpot,west);
  assert.deepEqual(response.spotSurface,forecast.spotSurface);
  const plain=forecastPlantCare(ctx,selection,'sprinkle',1,{step:30});
  assert(!plain.metrics.some(m=>m.id==='localSurfaceMoisture'));assert(forecast.metrics.some(m=>m.id==='localSurfaceMoisture'));
  apply(ctx,'sprinkle',1,west);
  for(let i=0;i<forecast.points.length;i++){
    const point=forecast.points[i];advanceFarm(ctx.farm,point.offset-ctx.farm.elapsed);
    close(point.treated.localSurfaceMoisture,localSurfaceMoisture(row(ctx),west));
    for(const [metric,value] of Object.entries(plain.points[i].treated))close(point.treated[metric],value);
    assert.deepEqual(point.treated.localSurfaceMoisture,point.treatedByTarget[0].localSurfaceMoisture);
  }
});

test('native watering and rain act on the existing mean while an earlier localized wet patch disperses',()=>{
  const k='bed/coast/0/0',spot={...west,key:k},a=fresh();travel(a.farm,'coast');assert(plant(a.farm,0,0,'tomato').ok);
  advanceFarm(a.farm,240-84-13);
  const b={farm:structuredClone(a.farm)};apply(a,'sprinkle',1,spot,k);apply(b,'sprinkle',1,undefined,k);
  for(const world of [a,b])assert(water(world.farm,0,0).ok);
  total(row(a,k));close(row(a,k).surface.level,row(b,k).surface.level);
  for(let i=0;i<35;i++){advanceFarm(a.farm,1);advanceFarm(b.farm,1);}
  assert.equal(getConditions(a.farm,'coast').weatherId,'rain');
  const r=row(a,k),uniform=row(b,k);total(r);close(r.readings.surfaceMoisture,uniform.readings.surfaceMoisture);close(r.readings.moisture,uniform.readings.moisture);
  assert.deepEqual(r.infiltration,uniform.infiltration);assert(validPlantCare(a.farm.plantCare,a.farm.elapsed));
});

test('the nine preview cells match real post-treatment measurements in map order without writing or buying anything',async()=>{
  const {BED_SURFACE_POINTS}=await import('../src/soil-water-spots.js');
  const {restoreSeedTrays,sowTray}=await import('../src/seed-trays.js');
  const src=fresh();apply(src,'sprinkle',1,west);advanceFarm(src.farm,29);
  for(const waterSpot of [undefined,east,west])for(const dose of [1,3]){
    const ctx=structuredClone(src),old=structuredClone(ctx.farm),opts={waterSpot};
    const before=row(ctx),quote=previewPlantCare(ctx,key,'sprinkle',dose,opts);assert(quote.ok,quote.message);
    assert.deepEqual(ctx.farm,old);assert.equal(quote.surfacePreview.length,9);
    for(const [i,offset] of BED_SURFACE_POINTS.entries())close(quote.surfacePreview[i].before,localSurfaceMoisture(before,offset));
    const result=applyPlantCare(ctx,key,'sprinkle',dose,quote.token,opts);assert(result.ok);
    const after=row(ctx);
    for(const [i,offset] of BED_SURFACE_POINTS.entries())close(quote.surfacePreview[i].after,localSurfaceMoisture(after,offset));
    assert(!Object.hasOwn(result,'surfacePreview'));assert(!Object.hasOwn(ctx.farm.plantCare.log.at(-1),'surfacePreview'));
  }
  const saturated=fresh();apply(saturated,'sprinkle',3);apply(saturated,'sprinkle',3);
  const nothing=previewPlantCare(saturated,key,'sprinkle',2,{waterSpot:west});
  assert(!nothing.ok);assert.equal(nothing.surfacePreview.length,9);assert(nothing.surfacePreview.every(c=>c.before===100&&c.after===100));
  src.farm.plantCare.xp=43;
  const group=careSelection(src,key,2);assert.equal(group.targets.length,2);
  const groupQuote=previewPlantCare(src,group,'sprinkle',1);assert(groupQuote.ok);assert(!groupQuote.surfacePreview);
  src.seedTrays=restoreSeedTrays(null,src.farm);assert(sowTray(src.seedTrays,src.farm,0,'pea','early').ok);
  const tray=previewPlantCare(src,'tray/meadow/0','sprinkle',1);assert(tray.ok);assert(!tray.surfacePreview);
  assert(!previewPlantCare(src,key,'water',1).surfacePreview);
  assert(!previewPlantCare(src,key,'sprinkle',1,{waterSpot:{...east,x:999}}).surfacePreview);
});
