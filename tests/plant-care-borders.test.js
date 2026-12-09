import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceFarm,createFarm,DAY_SECONDS,START_SECONDS,getConditions,GREENHOUSE_CLIMATE,SOIL_RULES,travel} from '../src/farm.js';
import {setGreenhouseBed} from '../src/greenhouse.js';
import {createGreenhouse} from '../src/greenhouse-3d.js';
import {BEDS,cellPosition,runnerCupSite,borderCrownPosition} from '../src/navigation.js';
import {coverPlantCount,coverPlantPosition} from '../src/cover-layout.js';
import {allCareKeys} from './helpers/care-capacity.js';
import {restoreBorders,discoverBorderFlower,plantBorder,advanceFarmWithBorders,getPollination} from '../src/flower-borders.js';
import {CARE_SITE_LIMIT,careSiteKey,careAddress} from '../src/care-address.js';
import {emptyPlantCare,soilAt,validPlantCare,forgetCareOccupant} from '../src/plant-care-state.js';
import {CARE_ACTIONS,careSelection,previewPlantCare,applyPlantCare,inspectPlantCare,forecastPlantCare} from '../src/plant-care.js';
import {exportGame,parseGameFile,MAX_SAVE_BYTES} from '../src/save-game.js';
import {createJournal} from '../src/journal.js';
const flower=(c,bed=0)=>'border/meadow/'+bed+'/'+c;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);
function ready(){
  const farm=createFarm(),borders=restoreBorders(null,farm),ctx={farm,borders};
  farm.plantCare={...emptyPlantCare(),xp:43};
  assert.ok(discoverBorderFlower(borders,farm,'springNursery').ok);assert.ok(plantBorder(borders,farm,0,'daisy').ok);
  borders.gardens.meadow[0].moisture=.25;return ctx;
}

test('the real glass roof stops precipitation at every planted vegetable, runner and rim flower position',()=>{
  const roof=createGreenhouse();
  try{
    for(const [bed,[x,z]] of BEDS.entries()){
      roof.position.set(x,0,z);
      const positions=[];
      for(let c=0;c<6;c++)positions.push(cellPosition(bed,c),runnerCupSite(bed,c));
      for(const species of ['daisy','pink','gentian'])for(let c=0;c<7;c++)positions.push(borderCrownPosition(bed,c,species));
      for(const species of ['clover','rye','buckwheat'])for(let t=0;t<coverPlantCount(species);t++)positions.push(coverPlantPosition(bed,species,t));
      assert.ok(positions.every(p=>Number.isFinite(roof.userData.rainHeight(p.x,p.z))));
      assert.equal(roof.userData.rainHeight(x+2.2,z),-Infinity);
    }
  }finally{roof.userData.dispose();}
});

test('winter snow fills an exposed flower trough while glass shelters its seven crowns; lifting the roof preserves existing leaf marks and water',()=>{
  const farm=createFarm(),borders=restoreBorders(null,farm),ctx={farm,borders};travel(farm,'highland');
  assert.ok(discoverBorderFlower(borders,farm,'alpineTerrace').ok);assert.ok(plantBorder(borders,farm,0,'gentian').ok);
  const snow=Array.from({length:32},(_,d)=>d*DAY_SECONDS-START_SECONDS).find(t=>t>0&&getConditions({elapsed:t},'highland').weatherId==='snow');
  assert.ok(Number.isInteger(snow));advanceFarmWithBorders(borders,farm,snow);
  farm.regions.highland.greenhouseBed=0;borders.gardens.highland[0].moisture=.42;
  const bare=structuredClone(ctx);bare.farm.regions.highland.greenhouseBed=null;
  const key='border/highland/0/6',measure=c=>inspectPlantCare(c,key).targets[0];
  const covered=measure(ctx),open=measure(bare);
  assert.equal(covered.covered,true);assert.equal(covered.precipitationAccess,0);assert.equal(open.precipitationAccess,1);
  close(covered.readings.temperature,GREENHOUSE_CLIMATE.temperature);assert.notEqual(covered.readings.temperature,open.readings.temperature);
  assert.equal(covered.pollination.stage,'dormant');assert.equal(open.pollination.stage,'dormant');
  for(const c of [ctx,bare])assert.ok(applyPlantCare(c,key,'removePests',1).ok);
  const prediction=forecastPlantCare(ctx,key,'sprinkle',2,{step:30}),worked=structuredClone(ctx);
  assert.ok(prediction.ok);assert.ok(applyPlantCare(worked,key,'sprinkle',2).ok);
  for(const p of prediction.points){
    for(const c of [ctx,bare,worked])advanceFarmWithBorders(c.borders,c.farm,snow+p.offset-c.farm.elapsed);
    close(p.untreated.moisture,measure(ctx).readings.moisture);close(p.treated.surfaceMoisture,measure(worked).readings.surfaceMoisture);
    if(p.offset===60){assert.ok(measure(bare).moisture>.42);assert.ok(measure(ctx).moisture<.42);}
  }
  // A workbench can be opened after the farm clock but before the rim clock.
  const position=structuredClone(ctx);advanceFarm(farm,15);advanceFarmWithBorders(position.borders,position.farm,15);
  const previous=measure(position);
  assert.ok(setGreenhouseBed(farm,null,null,null,borders).ok);
  const lifted=measure(ctx);assert.equal(borders.elapsed,farm.elapsed);assert.equal(lifted.covered,false);
  close(lifted.moisture,previous.moisture);close(lifted.readings.surfaceMoisture,previous.readings.surfaceMoisture);
  close(lifted.readings.disease,previous.readings.disease);close(lifted.readings.pests,previous.readings.pests);
  const f=exportGame({farm,journal:createJournal(),extensions:{borders}});assert.ok(f.ok);
  const data=parseGameFile(f.text).data,reopened={farm:data.farm,borders:restoreBorders(data.extensions.borders,data.farm)};
  close(measure(reopened).readings.surfaceMoisture,lifted.readings.surfaceMoisture);
});
test('a fully visited set of 684 garden addresses including the eastern paddy still fits a portable backup with daily credits',()=>{
  const keys=allCareKeys();assert.equal(new Set(keys).size,684);assert.equal(keys.length,CARE_SITE_LIMIT);
  for(const k of keys)assert.equal(careSiteKey(careAddress(k)),k);
  for(const k of [flower(-1),flower(7),flower('00'),'border/meadow/0','border/meadow/4/0','border/island/3/1'])assert.equal(careAddress(k),null);
  const farm=createFarm(),state=farm.plantCare=emptyPlantCare();state.creditDay=1;
  for(const k of keys){
    state.soils[k]=soilAt(null,k,0);
    for(const a of Object.keys(CARE_ACTIONS))state.credits[k+'/'+a]=1;
  }
  assert.ok(validPlantCare(state,0));const exported=exportGame({farm,journal:createJournal()});
  assert.ok(exported.ok,exported.message);assert.ok(Buffer.byteLength(exported.text)<MAX_SAVE_BYTES);
  assert.deepEqual(parseGameFile(exported.text).data.farm.plantCare,state);
  state.soils[flower(7)]=state.soils[flower(0)];assert.equal(validPlantCare(state,0),false);
});
test('seven contiguous flower crowns share one reservoir; an indirect neighbour gets no work credit or measured dose',()=>{
  const ctx=ready(),s=careSelection(ctx,flower(1),5,[flower(1),flower(2),flower(4),flower(1,1),'bed/meadow/0/0']);
  assert.deepEqual(s.targets.map(careSiteKey),[flower(1),flower(2)]);
  const panel=inspectPlantCare(ctx,s);assert.equal(panel.candidates.length,7);
  assert.equal(panel.metrics.find(m=>m.id==='moisture').label,'꽃화단 공동 수분');
  const q=previewPlantCare(ctx,s,'water',2);assert.ok(q.ok,q.message);
  assert.equal(q.affected,2);assert.equal(q.sharedEffects.length,5);assert.match(q.shared,/다른 5포기/);
  const r=applyPlantCare(ctx,s,'water',2,q.token);assert.ok(r.ok);close(ctx.borders.gardens.meadow[0].moisture,.53);
  assert.deepEqual(Object.keys(ctx.farm.plantCare.plants).sort(),[flower(1),flower(2)]);
  assert.deepEqual(ctx.farm.plantCare.log.at(-1).shared.sort(),[flower(0),flower(3),flower(4),flower(5),flower(6)]);
  const at=ctx.farm.elapsed,old=ctx.borders.gardens.meadow[0];forgetCareOccupant(ctx.farm,'border/meadow/0',old);
  assert.deepEqual(ctx.farm.plantCare.plants,{});assert.ok(ctx.farm.plantCare.soils[flower(1)]);assert.ok(validPlantCare(ctx.farm.plantCare,at));
});
test('one crown’s forecast and portable rehydration use the same foliage and soil as the actual flower clock',()=>{
  const ctx=ready(),key=flower(2);
  const q=forecastPlantCare(ctx,key,'sprinkle',3,{seconds:75,step:15});assert.ok(q.ok,q.message);
  assert.ok(applyPlantCare(ctx,key,'sprinkle',3).ok);
  const exported=exportGame({farm:ctx.farm,journal:createJournal(),extensions:{borders:ctx.borders}});assert.ok(exported.ok);
  const {data}=parseGameFile(exported.text),borders=restoreBorders(data.extensions.borders,data.farm);
  let t=0;
  for(const p of q.points){
    advanceFarmWithBorders(borders,data.farm,p.offset-t);t=p.offset;
    const target=inspectPlantCare({farm:data.farm,borders},key).targets[0];
    close(p.treated.growth,target.growth*100);close(p.treated.moisture,target.readings.moisture);
    close(p.treated.surfaceMoisture,target.readings.surfaceMoisture);
  }
});
test('watering a dry flower row previews the real bloom window without advancing a visit, then lets the adjacent berries earn pollen',()=>{
  const farm=createFarm(),borders=restoreBorders(null,farm),ctx={farm,borders},k=flower(2,3);
  assert.ok(discoverBorderFlower(borders,farm,'springNursery').ok);assert.ok(plantBorder(borders,farm,3,'daisy').ok);
  const bloom=borders.gardens.meadow[3];bloom.growth=1;bloom.moisture=.10;
  const before=structuredClone(ctx),plan=previewPlantCare(ctx,k,'water',2);assert.ok(plan.ok);
  const {pollinationBefore:a,pollinationAfter:b}=plan.affectedTargets[0];
  assert.equal(a.bloomingCount,0);assert.equal(b.bloomingCount,7);assert.ok(b.flying&&b.visiting);
  assert.ok(b.targets.every(x=>x.seconds===0));assert.deepEqual(ctx,before);
  const f=forecastPlantCare(ctx,k,'water',2,{seconds:12,step:4});
  assert.equal(f.points[0].treated.bloomingCrowns,7);assert.equal(f.points[0].untreated.bloomingCrowns,0);
  assert.ok(f.points.at(-1).treated.pollinatedPlants>0);assert.equal(f.points.at(-1).untreated.pollinatedPlants,0);
  assert.ok(applyPlantCare(ctx,k,'water',2).ok);advanceFarmWithBorders(borders,farm,12);
  const pollination=inspectPlantCare(ctx,k).targets[0].pollination;
  assert.deepEqual(f.points.at(-1).treatedByTarget[0].pollination,pollination);
});

test('a roofed berry can earn pollen during a single rest as surface water arrives at its roots',()=>{
  const farm=createFarm(),borders=restoreBorders(null,farm),ctx={farm,borders},bed=3,c=2;
  discoverBorderFlower(borders,farm,'springNursery');plantBorder(borders,farm,bed,'daisy');
  Object.assign(borders.gardens.meadow[bed],{growth:1,moisture:.8});
  const region=farm.regions.meadow;region.greenhouseBed=bed;
  for(const cell of region.beds[bed])if(cell.cropId)cell.growth=1;
  Object.assign(region.beds[bed][c],{growth:.45,moisture:SOIL_RULES.minGrowingMoisture-.075});
  assert.ok(applyPlantCare(ctx,'bed/meadow/3/2','sprinkle',3).ok);
  const rest=structuredClone(ctx);
  let firstVisit;
  for(let i=0;i<40;i++){
    const start=region.beds[bed][c].moisture;
    advanceFarmWithBorders(borders,farm,1);
    const after=region.beds[bed][c].moisture;
    if(start<SOIL_RULES.minGrowingMoisture&&after>SOIL_RULES.minGrowingMoisture){
      firstVisit=getPollination(borders,farm,bed,c).seconds;
      close(firstVisit,(after-SOIL_RULES.minGrowingMoisture)/(after-start));
    }
  }
  assert.ok(firstVisit>0&&firstVisit<1);
  advanceFarmWithBorders(rest.borders,rest.farm,40);
  assert.deepEqual(getPollination(rest.borders,rest.farm,bed,c),{seconds:8,target:8,ready:true});
  close(rest.farm.regions.meadow.beds[bed][c].growth,region.beds[bed][c].growth);
  assert.deepEqual(getPollination(rest.borders,rest.farm,bed,c),getPollination(borders,farm,bed,c));
});
