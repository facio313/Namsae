import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm} from '../src/farm.js';
import {restorePaddy} from '../src/rice-paddy.js';
import {careSelection,previewPlantCare,applyPlantCare,inspectPlantCare,forecastPlantCare} from '../src/plant-care.js';
import {emptyPlantCare,validPlantCare} from '../src/plant-care-state.js';
import {WIND_SIDES,shelterFraction,windDirectionName} from '../src/garden-wind.js';
import {createJournal} from '../src/journal.js';
import {exportGame,parseGameFile} from '../src/save-game.js';

const first='bed/meadow/0/0',second='bed/meadow/0/3';
const view=(ctx,k)=>inspectPlantCare(ctx,k).targets[0];
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' ≠ '+expected);
const install=(ctx,k,dose,facing)=>{
  const q=previewPlantCare(ctx,k,'screen',dose,{facing});assert.ok(q.ok,q.message);
  const r=applyPlantCare(ctx,k,'screen',dose,{facing,token:q.token});assert.ok(r.ok,r.message);return r;
};
test('turning a standing windbreak uses the actual incoming bearing, canopy humidity and drying with one daily credit',()=>{
  const ctx={farm:createFarm()},initial=view(ctx,first),base=structuredClone(ctx.farm);
  assert.deepEqual(initial.wind,{bearing:initial.wind.bearing,from:windDirectionName(initial.wind.bearing),facing:'auto',shelter:0});
  const sides=Object.keys(WIND_SIDES).filter(v=>v!=='auto').sort((a,b)=>shelterFraction(initial.wind.bearing,a)-shelterFraction(initial.wind.bearing,b));
  const [away,toward]=[sides[0],sides.at(-1)];
  const qa=previewPlantCare(ctx,first,'screen',3,{facing:away});
  assert.ok(qa.ok);assert.equal(applyPlantCare(ctx,first,'screen',3,{facing:toward,token:qa.token}).ok,false);
  assert.deepEqual(ctx.farm,base);
  const a=install(ctx,first,3,away),weak=view(ctx,first),b=install(ctx,first,3,toward),strong=view(ctx,first);
  assert.equal(a.xp,1);assert.equal(b.xp,0);assert.equal(a.cost+b.cost,0);
  assert.equal(b.affectedTargets[0].windBefore.facing,away);assert.equal(b.affectedTargets[0].windAfter.facing,toward);
  close(strong.wind.shelter,shelterFraction(initial.wind.bearing,toward));
  assert.ok(strong.readings.wind<weak.readings.wind);assert.ok(strong.readings.humidity>weak.readings.humidity);
  assert.ok(strong.physiology.dryingRate<weak.physiology.dryingRate);assert.equal(ctx.farm.plantCare.log.at(-1).facing,toward);
  const unchanged=structuredClone(ctx.farm);assert.equal(previewPlantCare(ctx,first,'screen',3,{facing:toward}).ok,false);
  assert.equal(applyPlantCare(ctx,first,'screen',3,{facing:'up'}).ok,false);
  assert.equal(applyPlantCare(ctx,first,'water',1,{facing:toward}).ok,false);assert.deepEqual(ctx.farm,unchanged);
});
test('height-only work preserves each direction in a mixed group; explicit automatic and removal have the original effect',()=>{
  const ctx={farm:createFarm()};ctx.farm.plantCare={...emptyPlantCare(),xp:6};
  const group=careSelection(ctx,first,2,[first,second]);
  install(ctx,first,1,'east');install(ctx,second,1,'west');
  const raised=install(ctx,group,2);
  assert.equal(raised.facing,null);assert.equal(raised.preserveFacing,true);
  assert.deepEqual(raised.affectedTargets.map(p=>p.windAfter.facing),['east','west']);
  const mixed=ctx.farm.plantCare.log.at(-1);assert.deepEqual(mixed.facings,['east','west']);
  const portable=exportGame({farm:ctx.farm,journal:createJournal()});assert.ok(portable.ok);
  assert.deepEqual(parseGameFile(portable.text).data.farm.plantCare,ctx.farm.plantCare);
  const malformed=structuredClone(ctx.farm.plantCare);malformed.log.at(-1).facings=['auto'];
  assert.equal(validPlantCare(malformed,0),false);
  const r=install(ctx,group,2,'auto');assert.equal(r.preserveFacing,false);assert.equal(r.facing,'auto');
  for(const key of [first,second]){assert.equal(ctx.farm.plantCare.soils[key].screenFacing,undefined);close(view(ctx,key).wind.shelter,2/3);}
  const removed=install(ctx,group,0,'north');assert.equal(removed.facing,'auto');assert.equal(view(ctx,first).wind.shelter,0);
});
test('a fixed direction predicts changing wind through a full real day and matches native moisture after a portable reload',()=>{
  const ctx={farm:createFarm()};const original=structuredClone(ctx);
  const q=previewPlantCare(ctx,first,'screen',3,{facing:'west'});
  const prediction=forecastPlantCare(ctx,first,'screen',3,{facing:'west',token:q.token});
  assert.ok(prediction.ok,prediction.message);assert.deepEqual(ctx,original);
  install(ctx,first,3,'west');
  const saved=exportGame({farm:ctx.farm,journal:createJournal()});assert.ok(saved.ok);
  const sim={farm:parseGameFile(saved.text).data.farm};
  let at=0;const shelter=[];
  for(const p of prediction.points){
    advanceFarm(sim.farm,p.offset-at);at=p.offset;const m=view(sim,first);
    close(p.treatedByTarget[0].windDirection.shelter,m.wind.shelter);close(p.treated.wind,m.readings.wind);
    close(p.treated.moisture,m.readings.moisture);close(p.treated.humidity,m.readings.humidity);
    shelter.push(m.wind.shelter);
  }
  assert.ok(Math.max(...shelter)-Math.min(...shelter)>.1);
});
test('unmodified rice hills inherit their terrace windbreak and an independently turned hill keeps its own installation',()=>{
  const farm=createFarm(),paddy=restorePaddy(null,farm),ctx={farm,paddy},terrace='rice/meadow/0',one=terrace+'/7',two=terrace+'/8';
  Object.assign(paddy.plots[0],{varietyId:'yeoul',growth:.26,water:.64});
  install(ctx,terrace,3,'east');assert.equal(view(ctx,one).wind.facing,'east');
  assert.ok(applyPlantCare(ctx,two,'loosen',1).ok);install(ctx,one,3,'south');
  install(ctx,terrace,2,'west');
  assert.equal(view(ctx,one).wind.facing,'south');assert.equal(view(ctx,one).settings.screen,3);
  assert.equal(view(ctx,two).wind.facing,'west');assert.equal(view(ctx,two).settings.screen,2);
  assert.ok(validPlantCare(farm.plantCare,0));
});
