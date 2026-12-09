import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm} from '../src/farm.js';
import {restorePaddy,advancePaddy} from '../src/rice-paddy.js';
import {RICE_HILLS} from '../src/rice-paddy-layout.js';
import {careAddress,careSiteKey} from '../src/care-address.js';
import {careSelection,inspectPlantCare,previewPlantCare,applyPlantCare,forecastPlantCare} from '../src/plant-care.js';
import {emptyPlantCare,validPlantCare,careFactorsAt,forCareInterval} from '../src/plant-care-state.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
import {createJournal} from '../src/journal.js';
const terrace='rice/meadow/0',hill=n=>terrace+'/'+n;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
function ready(){
  const farm=createFarm(),paddy=restorePaddy(null,farm);farm.plantCare={...emptyPlantCare(),xp:43};
  Object.assign(paddy.plots[0],{varietyId:'yeoul',growth:.18,water:.42});
  return {farm,paddy};
}
test('rice addresses preserve a whole terrace and identify each of 28 hills with orthogonal neighbours',()=>{
  assert.equal(careSiteKey(terrace),terrace);
  for(let i=0;i<RICE_HILLS;i++)assert.equal(careSiteKey(careAddress(hill(i))),hill(i));
  for(const k of [hill(-1),hill(28),hill('01'),hill('7/3')])assert.equal(careAddress(k),null);
  const ctx=ready(),s=careSelection(ctx,hill(6),6,[hill(6),hill(7),hill(5),hill(13)]);
  assert.deepEqual(new Set(s.targets.map(careSiteKey)),new Set([hill(5),hill(6),hill(13)]));
  assert.equal(inspectPlantCare(ctx,s).candidates.length,28);assert.equal(inspectPlantCare(ctx,s).actions.find(a=>a.id==='water').label,'논물 대기');
});
test('watering two individual hills changes the shared terrace once, accounts for 26 neighbours and survives backup',()=>{
  const ctx=ready(),s=careSelection(ctx,hill(5),2,[hill(5),hill(6)]);
  const r=applyPlantCare(ctx,s,'water',1);
  assert.ok(r.ok);assert.equal(r.affected,2);assert.equal(r.sharedEffects.length,26);assert.match(r.shared,/26포기/);
  close(ctx.paddy.plots[0].water,.56);
  assert.equal(ctx.farm.plantCare.log.at(-1).shared.length,26);
  assert.equal(Object.keys(ctx.farm.plantCare.plants).length,2);
  const backup=exportGame({farm:ctx.farm,journal:createJournal(),extensions:{paddy:ctx.paddy}});
  assert.ok(backup.ok);assert.deepEqual(parseGameFile(backup.text).data.farm.plantCare,ctx.farm.plantCare);
});
test('legacy whole-terrace equipment and nutrients are inherited once while a hill can adjust its own shade and soil',()=>{
  const ctx=ready();
  assert.ok(applyPlantCare(ctx,terrace,'shade',2).ok);assert.ok(applyPlantCare(ctx,terrace,'compost',2).ok);
  const parent=inspectPlantCare(ctx,terrace).targets[0],before=inspectPlantCare(ctx,hill(7)).targets[0];
  assert.equal(before.settings.shade,2);close(before.readings.organic,parent.readings.organic);close(before.physiology.growthRate,parent.physiology.growthRate);
  const other=inspectPlantCare(ctx,hill(8)).targets[0];assert.ok(applyPlantCare(ctx,hill(7),'shade',0).ok);
  assert.ok(applyPlantCare(ctx,hill(7),'feedK',2).ok);
  const patched=inspectPlantCare(ctx,hill(7)).targets[0],untouched=inspectPlantCare(ctx,hill(8)).targets[0];
  assert.equal(patched.settings.shade,0);assert.equal(untouched.settings.shade,2);
  assert.ok(patched.readings.potassium>untouched.readings.potassium+13);close(other.readings.organic,untouched.readings.organic);
  const f=ctx.farm,a=careFactorsAt(f,terrace,'rice',0,{varietyId:'yeoul'}),b=careFactorsAt(f,hill(7),'rice',0,{varietyId:'yeoul'});
  forCareInterval(f,hill(7),'rice',0,1,(_dt,r)=>{
    for(const id of ['growth','evaporation','rain'])close(a[id]*r[id],b[id]);
  },{varietyId:'yeoul'});
  assert.ok(validPlantCare(f.plantCare,0));
});
test('conditional terrace water responds to each hill’s actual heading stage and forecasts the shared level on the same rice clock',()=>{
  const ctx=ready(),p=ctx.paddy.plots[0];p.hills=Array.from({length:28},()=>.22);p.hills[8]=.70;
  p.growth=p.hills.reduce((n,v)=>n+v,0)/28;p.water=.25;
  const s=careSelection(ctx,hill(7),2,[hill(7),hill(8)]),q=previewPlantCare(ctx,s,'water',2,{scope:'needed'});
  assert.ok(q.ok);assert.equal(q.affected,1);assert.equal(q.affectedTargets[0].key,hill(7));assert.equal(q.sharedEffects.length,27);
  const f=forecastPlantCare(ctx,s,'water',2,{token:q.token,scope:'needed',seconds:65,step:13});assert.ok(f.ok,f.message);
  const before=structuredClone(ctx);applyPlantCare(ctx,s,'water',2,{token:q.token,scope:'needed'});
  advanceFarm(ctx.farm,65);advancePaddy(ctx.paddy,ctx.farm);
  close(f.points.at(-1).treated.moisture,ctx.paddy.plots[0].water*100);
  advanceFarm(before.farm,65);advancePaddy(before.paddy,before.farm);
  close(f.points.at(-1).untreated.moisture,before.paddy.plots[0].water*100);
});
