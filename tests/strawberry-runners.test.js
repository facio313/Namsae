import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm, advanceFarm, plant, water, harvest, travel, DAY_SECONDS, START_SECONDS} from '../src/farm.js';
import {restoreTransplant, liftSeedling, plantSeedling, recordWalkedTrail, finishTransplantHarvest} from '../src/transplant.js';
import {advanceRunners, getRunnerCup, restoreRunners, runnerWateringPlan, runnerWork, serializeRunners, syncRunnerMother} from '../src/strawberry-runners.js';
import {applyPlantCare,careSelection,inspectPlantCare,previewPlantCare} from '../src/plant-care.js';

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9,`${a} differs from ${b}`);
function setup({id='meadow',varietyId='standard',sheltered=false,elapsed=0}={}) {
  const farm=createFarm(), b=3;
  travel(farm,id);
  advanceFarm(farm,elapsed);
  if(sheltered) farm.regions[id].greenhouseBed=b;
  const c=farm.regions[id].beds[b].findIndex(p=>!p.cropId);
  assert.ok(plant(farm,b,c,'strawberry',varietyId).ok);
  water(farm,b,c);
  const cell=farm.regions[id].beds[b][c], transplant=restoreTransplant(null,farm);
  const state=restoreRunners(null,farm);
  const view=()=>getRunnerCup(state,farm,id,b);
  const apply=(action,that=action==='pin'?c:null,rev=view().revision) => runnerWork(state,{farm,transplant},action,b,that,rev);
  const tick=dt=>{advanceFarm(farm,dt);advanceRunners(state,farm);};
  return {id,farm,b,c,cell,state,transplant,view,apply,tick};
}
const finances=farm=>structuredClone([farm.coins,farm.seeds,farm.harvests]);

test('a strawberry mother must be mature; one local cup and the original cultivar make one daughter',()=>{
  for(const varietyId of ['standard','early']) {
    const {farm,b,c,cell,state,transplant,view,apply,tick}=setup({varietyId});
    const stock=finances(farm),first=view().revision;
    assert.equal(apply('pin').ok,false);
    cell.growth=.599999;
    assert.equal(apply('pin').ok,false);
    cell.growth=.60;
    assert.ok(view().eligibleMothers.some(p=>p.c===c&&p.varietyId===varietyId));
    assert.equal(liftSeedling(transplant,farm,null,b,c).ok,false);
    assert.ok(apply('pin').ok);
    assert.deepEqual([view().anchorCell,view().motherCell,view().attached],[c,c,true]);
    assert.equal(apply('pin',c,first).ok,false);
    assert.equal(apply('lift').ok,false);
    assert.equal(apply('clear').ok,false);
    state.gardens.meadow[b].moisture=.25;
    assert.ok(apply('water').ok);
    assert.equal(apply('water').ok,false);
    const previous=view().revision;
    tick(89);assert.equal(view().stage,'rooting');
    tick(1);assert.equal(view().stage,'rooted');assert.equal(view().roots,1);
    assert.equal(apply('lift',null,previous).ok,false);
    transplant.held={cropId:'pea'};const ready=view();
    assert.equal(apply('lift').ok,false);assert.deepEqual(view(),ready);transplant.held=null;
    assert.ok(apply('lift').ok);assert.equal(apply('lift',null,ready.revision).ok,false);
    assert.equal(view().stage,'empty');assert.equal(view().anchorCell,null);assert.equal(view().attached,false);
    assert.deepEqual(transplant.held,{cropId:'strawberry',varietyId,originRegion:'meadow',source:'runner',trails:[],growth:.18});
    assert.equal(cell.cropId,'strawberry');assert.deepEqual(finances(farm),stock);
    travel(farm,'coast');assert.equal(runnerWork(state,{farm,transplant},'pin',b,c,view().revision).ok,false);
    assert.notEqual(getRunnerCup(state,farm,'coast',b).revision,first);
  }
});

test('cutting the mother before rooting wilts just its runner; immediate re-sowing cannot reconnect it',()=>{
  const {id,farm,b,c,cell,state,view,apply,tick}=setup();
  cell.growth=.87;assert.ok(apply('pin').ok);tick(35);assert.equal(cell.growth,1);
  const other=farm.regions[id].beds[b].findIndex((p,i)=>i!==c&&p.cropId);
  if(other>=0){farm.regions[id].beds[b][other].growth=1;assert.ok(harvest(farm,b,other).ok);syncRunnerMother(state,farm,id,b);assert.equal(view().stage,'rooting');}
  const before=view();assert.ok(harvest(farm,b,c).ok);syncRunnerMother(state,farm,id,b);
  assert.deepEqual([view().stage,view().anchorCell,view().motherCell,view().attached],['wilted',c,null,false]);
  assert.equal(apply('clear',null,before.revision).ok,false);
  assert.ok(plant(farm,b,c,'strawberry','standard').ok);water(farm,b,c);tick(400);
  assert.equal(view().stage,'wilted');assert.equal(view().roots,before.roots);assert.equal(view().attached,false);
  const saved=restoreRunners(structuredClone(serializeRunners(state)),farm);
  assert.deepEqual(getRunnerCup(saved,farm,id,b),view());
  const rev=view().revision;assert.ok(apply('clear').ok);assert.equal(apply('clear',null,rev).ok,false);
  assert.ok(apply('pin').ok);
});

test('the runner bench previews the actual treated cup and closes its leaf history at a failed rooting',()=>{
  const {id,farm,b,c,cell,state,view,apply}=setup(),ctx={farm,runners:state};
  const key='runner/'+id+'/'+b+'/'+c;
  cell.growth=1;state.gardens[id][b].moisture=.25;assert.ok(apply('pin').ok);assert.ok(apply('water').ok);
  assert.ok(applyPlantCare(ctx,careSelection(ctx,key),'shade',3).ok);
  advanceFarm(farm,90);
  const saved=structuredClone([state,farm.plantCare]),preview=view();
  assert.deepEqual([state,farm.plantCare],saved);
  advanceRunners(state,farm);
  assert.deepEqual(preview,view());
  assert.equal(preview.stage,'rooting');
  assert.ok(harvest(farm,b,c).ok);syncRunnerMother(state,farm,id,b);
  assert.equal(view().stage,'wilted');
  assert.equal(farm.plantCare.log.at(-1).samples[0].endedAt,90);
  assert.equal(farm.plantCare.plants[key],undefined);
  assert.equal(farm.plantCare.soils[key].settings.shade,3);
  assert.ok(apply('clear').ok);
  assert.equal(farm.plantCare.log.at(-1).samples[0].endedAt,90);
});

test('a daughter rooted by the moment of harvest keeps its spot and can travel, replant and record one foreign harvest',()=>{
  const {id,farm,b,c,cell,state,transplant,view,apply}=setup({varietyId:'early'});
  cell.growth=.72;assert.ok(apply('pin').ok);apply('water');
  advanceFarm(farm,92);
  // The ordinary harvest may arrive before the next runners update.
  assert.ok(harvest(farm,b,c).ok);syncRunnerMother(state,farm,id,b);
  assert.deepEqual([view().stage,view().roots,view().attached,view().anchorCell],['rooted',1,false,c]);
  assert.ok(plant(farm,b,c,'strawberry','early').ok);water(farm,b,c);advanceFarm(farm,800);advanceRunners(state,farm);
  assert.equal(view().attached,false);assert.equal(view().motherCell,null);
  assert.ok(apply('lift').ok);const original=structuredClone(transplant.held);
  assert.deepEqual(restoreTransplant(structuredClone(transplant),farm).held,original);
  assert.ok(recordWalkedTrail(transplant,'meadow','highland'));travel(farm,'highland');
  assert.ok(plantSeedling(transplant,farm,null,3,5).ok);assert.equal(transplant.held,null);
  let loaded=restoreTransplant(structuredClone(transplant),farm);
  assert.equal(loaded.placements.highland['3:5'].source,'runner');
  water(farm,3,5);advanceFarm(farm,2*DAY_SECONDS);
  assert.ok(harvest(farm,3,5).ok);const receipt=finishTransplantHarvest(loaded,farm,3,5,'strawberry','early');
  assert.equal(receipt.source,'runner');assert.deepEqual(receipt.trails,transplant.placements.highland['3:5'].trails);
  assert.equal(loaded.ledger['meadow:highland'].count,1);assert.equal(finishTransplantHarvest(loaded,farm,3,5,'strawberry','early'),null);
  loaded=restoreTransplant(structuredClone(loaded),farm);assert.equal(loaded.lastAdaptation.source,'runner');
  assert.equal(restoreTransplant({...transplant,held:{...original,cropId:'tomato'}},farm).held,null);
});

test('regional rain re-wets an exposed cup across the growth threshold; greenhouse and winter snow use their own climate',()=>{
  const now=27*DAY_SECONDS-START_SECONDS;
  const outside=setup({id:'highland',elapsed:now}),inside=setup({id:'highland',elapsed:now,sheltered:true});
  for(const ctx of [outside,inside]){
    ctx.cell.growth=.83;ctx.state.gardens.highland[ctx.b].moisture=.23;assert.ok(ctx.apply('pin').ok);
    travel(ctx.farm,'coast');ctx.tick(40);
  }
  assert.equal(outside.view().roots,0);assert.ok(outside.view().moisture>.23);
  assert.equal(inside.view().roots,0);assert.ok(inside.view().moisture<.23);
  travel(inside.farm,'highland');assert.ok(inside.apply('water').ok);inside.tick(87);assert.equal(inside.view().stage,'rooted');
  outside.tick(DAY_SECONDS-40);outside.tick(16);assert.ok(outside.view().roots>0);
  const wet=setup({elapsed:2*DAY_SECONDS-START_SECONDS});wet.cell.growth=.8;
  wet.state.gardens.meadow[wet.b].moisture=.20;wet.apply('pin');wet.tick(4);
  assert.equal(wet.view().roots,0);wet.tick(10);assert.ok(wet.view().roots>0);
});

test('remote frame splits, non-mutating previews and 50,000-year catch-up agree including an unwatered indoor cup',()=>{
  const a=setup(), b=setup();
  for(const x of [a,b]){x.cell.growth=.68;x.apply('pin');x.farm.regions.coast.greenhouseBed=2;travel(x.farm,'highland');}
  const before=structuredClone(a.state);advanceFarm(a.farm,36);assert.ok(a.view().roots>0);assert.deepEqual(a.state,before);
  for(let i=0;i<36;i++)b.tick(1);advanceRunners(a.state,a.farm);
  const compare=()=>{for(const id of Object.keys(a.state.gardens))for(let i=0;i<4;i++){
    const x=a.state.gardens[id][i],y=b.state.gardens[id][i];near(x.roots,y.roots);near(x.moisture,y.moisture);assert.equal(x.stage,y.stage);assert.equal(x.revision,y.revision);
  }};
  compare();const saved=structuredClone(serializeRunners(b.state));
  advanceFarm(b.farm,220);Object.assign(b.state,restoreRunners(saved,b.farm));a.tick(220);compare();
  a.tick(50000*32*DAY_SECONDS+212);
  for(let i=0;i<3*32;i++)b.tick(DAY_SECONDS);b.tick(212);compare();
});

test('old saves open with twelve empty cups; malformed or newer data is preserved and stale site revisions cannot be used',()=>{
  const {farm,state,b,c,cell,apply,view,transplant}=setup();cell.growth=.8;
  assert.equal(Object.values(state.gardens).flat().length,12);
  assert.equal(new Set(Object.values(state.gardens).flat().map(x=>x.revision)).size,12);
  const wrong=getRunnerCup(state,farm,'coast',b).revision;
  assert.equal(apply('pin',c,wrong).ok,false);assert.equal(apply('pin',c,null).ok,false);
  assert.equal(apply('pin',-1).ok,false);assert.equal(apply('pin',1.5).ok,false);
  assert.equal(runnerWork(state,{farm,transplant},'pin',5,0,view().revision).ok,false);
  const damaged=structuredClone(state);damaged.gardens.meadow[b].roots=4;
  for(const raw of [damaged,{version:2,newData:7}]){
    const restored=restoreRunners(raw,farm);
    assert.equal(getRunnerCup(restored,farm,'meadow',b).locked,true);
    assert.equal(runnerWork(restored,{farm,transplant},'pin',b,c,view().revision).ok,false);
    assert.deepEqual(serializeRunners(restored),raw);
  }
});

test('a daughter gets a measured dose in its own cup and an independent rooted daughter can still be watered and lifted',()=>{
  const {farm,state,id,b,c,cell,view,apply,tick,transplant}=setup({sheltered:true});
  const cup=state.gardens[id][b];
  assert.equal(runnerWateringPlan(farm,id,b,cup),null);
  cell.growth=.82;assert.ok(apply('pin').ok);
  const startingRevision=cup.revision,startingMother=structuredClone(cell);
  assert.equal(apply('water').status,'enough');assert.equal(cup.revision,startingRevision);
  cup.moisture=.20;
  const plan=runnerWateringPlan(farm,id,b,cup),dose=apply('water');
  assert.equal(plan.capacityMl,300);assert.equal(plan.recommendedMl,125);
  assert.equal(dose.appliedMl,125);near(cup.moisture,.20+125/300);assert.deepEqual(cell,startingMother);
  assert.equal(runnerWork(state,{farm},'water',b,null,startingRevision,'full').ok,false);
  const full=runnerWork(state,{farm},'water',b,null,cup.revision,'full');
  near(full.appliedMl,115);assert.equal(cup.moisture,1);
  tick(100);assert.equal(view().stage,'rooted');assert.ok(harvest(farm,b,c).ok);syncRunnerMother(state,farm,id,b);
  assert.equal(cup.motherCell,null);cup.moisture=.25;
  assert.equal(apply('water').appliedMl,110);
  assert.ok(apply('lift').ok);assert.equal(transplant.held.source,'runner');
  assert.equal(apply('water').ok,false);assert.equal(runnerWateringPlan(farm,id,b,cup),null);
});

test('a sprinkled cup carries its own inflow across a restored clock, including rooting during the wait',()=>{
  const {farm,state,id,b,c,cell,apply}=setup({sheltered:true});
  cell.growth=.8;assert.ok(apply('pin').ok);
  const cup=state.gardens[id][b];cup.moisture=.46;cup.roots=.95;
  const key='runner/'+id+'/'+b+'/'+c,ctx={farm,runners:state},mother=structuredClone(cell);
  const sprinkle=applyPlantCare(ctx,key,'sprinkle',1);
  assert.equal(sprinkle.appliedMl,60);
  const saved=structuredClone(state),plan=runnerWateringPlan(farm,id,b,cup);
  assert.equal(plan.status,'infiltrating');assert.ok(plan.pendingSeconds>0);assert.equal(plan.recommendedMl,0);
  assert.equal(apply('water').appliedMl,0);assert.deepEqual(state,saved);assert.deepEqual(cell,mother);
  advanceFarm(farm,plan.pendingSeconds);
  const loaded=restoreRunners(saved,farm);advanceRunners(state,farm);
  const after=loaded.gardens[id][b];assert.equal(after.stage,'rooted');near(after.moisture,plan.arrivalMoisture);
  assert.deepEqual(loaded,state);assert.equal(runnerWateringPlan(farm,id,b,after).pending,0);
});

test('a runner water observation names its own volume and a precision root pour changes only the small cup',()=>{
  const {farm,state,id,b,c,cell,apply}=setup();cell.growth=.85;assert.ok(apply('pin').ok);
  const cup=state.gardens[id][b],ctx={farm,runners:state},key='runner/'+id+'/'+b+'/'+c;
  cup.moisture=.20;
  const lens=inspectPlantCare(ctx,key),finding=lens.findings.find(f=>f.metricId==='moisture');
  assert.equal(lens.targets[0].wateringPlan.recommendedMl,125);assert.match(finding.actionReason,/125 mL/);
  const prev=cup.revision,mother=structuredClone(cell),quote=previewPlantCare(ctx,key,'water',1);
  assert.equal(quote.appliedMl,42);assert.equal(applyPlantCare(ctx,key,'water',1,quote.token).appliedMl,42);
  near(cup.moisture,.34);assert.deepEqual(cell,mother);
  assert.equal(apply('water',null,prev).ok,false);
});
