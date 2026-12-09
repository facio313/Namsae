import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,plant,harvest,travel} from '../src/farm.js';
import {restoreCoverCrops,sowCoverCrop,advanceCoverCrops,turnCoverCrop,clearCoverCrop} from '../src/cover-crops.js';
import {coverApproachCell,coverPlantCount} from '../src/cover-layout.js';
import {careAddress,careSiteKey} from '../src/care-address.js';
import {emptyPlantCare,soilAt,previewCoverSoilTransfer,transferCoverSoil,validPlantCare} from '../src/plant-care-state.js';
import {careHabitat} from '../src/plant-care-water.js';
import {rootFlowAt} from '../src/plant-care-flow.js';
import {careSelection,inspectPlantCare,previewPlantCare,applyPlantCare,forecastPlantCare} from '../src/plant-care.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
import {createJournal} from '../src/journal.js';
import {restoreHomestead,installFixture} from '../src/homestead.js';
import {restoreIrrigation,connectDrip,applyDrip} from '../src/irrigation.js';
import {restoreBorders} from '../src/flower-borders.js';
import {advanceGarden} from '../src/garden-clock.js';
const bed=3,key=i=>'cover/highland/'+bed+'/'+i,field=i=>'bed/highland/'+bed+'/'+i;
const close=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<tolerance,a+' ≠ '+b);
function empty(){
  const farm=createFarm();travel(farm,'highland');farm.coins=10_000;farm.plantCare={...emptyPlantCare(),xp:43};
  const cover=restoreCoverCrops(null,farm);return {farm,cover};
}
const live=ctx=>ctx.cover.gardens.highland[bed];
test('sowing and turning keep only the unarrived water from both layouts, even after a second sowing and a saved rest',()=>{
  const farm=createFarm(),key='bed/coast/0/0',tuft='cover/coast/0/0';travel(farm,'coast');
  const cover=restoreCoverCrops(null,farm),ctx={farm,cover};
  assert.ok(plant(farm,0,0,'tomato').ok);farm.regions.coast.beds[0][0].growth=1;
  const dry=structuredClone(ctx);
  assert.ok(applyPlantCare(ctx,key,'sprinkle',3).ok);
  const first=inspectPlantCare(ctx,key).targets[0].infiltration;
  const tick=(w,seconds)=>{advanceFarm(w.farm,seconds);advanceCoverCrops(w.cover,w.farm);};
  for(const w of [ctx,dry]){
    assert.ok(harvest(w.farm,0,0).ok);assert.ok(sowCoverCrop(w.cover,w.farm,0,'rye').ok);
    tick(w,10);
  }
  const stand=cover.gardens.coast[0];
  close(stand.moisture-dry.cover.gardens.coast[0].moisture,first.pending/100/6*10/first.duration);
  const rooted=inspectPlantCare(ctx,'cover/coast/0/26').targets[0].infiltration;
  close(rooted.sharedPending,first.pending*(1-10/first.duration)/6);assert.equal(rooted.pending,0);
  assert.ok(applyPlantCare(ctx,tuft,'sprinkle',3).ok);
  const second={...farm.plantCare.soils[tuft].surface};tick(ctx,7);
  close(inspectPlantCare(ctx,tuft).targets[0].infiltration.sharedPending,first.pending*(1-17/first.duration)/6+100*second.pending*(1-7/second.duration)/27);
  const shared=stand.moisture;
  // Start the tilling action with a native standing crop; all six cells
  // receive the one reservoir level, before the two remaining flows arrive.
  stand.growth=.81;stand.tufts?.fill(.81);stand.stage='stand';
  assert.ok(turnCoverCrop(cover,farm,0,stand.revision).ok);
  assert.ok(farm.regions.coast.beds[0].every(c=>c.moisture===shared));
  const oldWater=first.pending/100*(1-17/first.duration);
  const tuftWater=second.pending*(1-7/second.duration)*6/27;
  const source=farm.plantCare.soils[key];
  close(rootFlowAt(source,farm.elapsed).pending,oldWater+tuftWater);
  close(source.seepage.streams[0][1]*source.seepage.streams[0][0],tuftWater);
  assert.equal(Object.values(farm.plantCare.soils).filter(s=>s.seepage).length,1);
  const file=exportGame({farm,journal:createJournal(),extensions:{cover}});assert.ok(file.ok,file.message);
  const {data}=parseGameFile(file.text),again={farm:data.farm,cover:restoreCoverCrops(data.extensions.cover,data.farm)};
  assert.ok(sowCoverCrop(again.cover,again.farm,0,'buckwheat').ok);
  const covered=structuredClone(again),without=structuredClone(again);
  delete without.farm.plantCare.soils[key].seepage;
  without.farm.plantCare.soils[key].surface.pending=0;without.farm.plantCare.soils[key].surface.duration=0;
  assert.ok(clearCoverCrop(again.cover,again.farm,0).ok);
  close(rootFlowAt(again.farm.plantCare.soils[key],again.farm.elapsed).pending,oldWater+tuftWater);
  assert.equal(again.farm.regions.coast.beds[0][0].moisture,shared);
  const forecast=forecastPlantCare(covered,tuft,'feedP',1,{seconds:45,step:15});assert.ok(forecast.ok);
  let last=0;
  for(const point of forecast.points){
    for(let t=last;t<point.offset;t++)tick(covered,1);
    tick(without,point.offset-last);last=point.offset;
    close(covered.cover.gardens.coast[0].moisture*100,point.untreated.moisture);
  }
  close(covered.cover.gardens.coast[0].moisture-without.cover.gardens.coast[0].moisture,(oldWater+tuftWater)/6);
  assert.ok(clearCoverCrop(covered.cover,covered.farm,0).ok);
  assert.equal(rootFlowAt(covered.farm.plantCare.soils[key],covered.farm.elapsed).pending,0);
  const invalid=structuredClone(farm.plantCare);invalid.soils[key].seepage.streams[0][0]=91;
  assert.equal(validPlantCare(invalid,farm.elapsed),false);
});
test('the physical number plate and row boundaries separate root groups and only the selected tufts earn credit for a shared watering',()=>{
  const ctx=empty();assert.ok(sowCoverCrop(ctx.cover,ctx.farm,bed,'rye').ok);
  const stand=live(ctx),revision=stand.revision;stand.moisture=.25;
  assert.equal(coverPlantCount('rye'),27);assert.equal(careSiteKey(careAddress(key(26))),key(26));
  for(const bad of [key(-1),key(27),key('02'),'cover/highland/4/0','cover/mist/3/1'])assert.equal(careAddress(bad),null);
  const edges=careSelection(ctx,key(14),5,[key(14),key(21),key(20),key(13),field(0)]);
  assert.deepEqual(edges.targets.map(careSiteKey),[key(14)]); // next row starts at column 1
  const chosen=careSelection(ctx,key(15),3,[key(15),key(14),key(21)]);
  assert.deepEqual(new Set(chosen.targets.map(careSiteKey)),new Set([key(15),key(14),key(21)]));
  const view=inspectPlantCare(ctx,chosen);assert.equal(view.candidates.length,27);assert.equal(view.targets[0].cropId,'rye');
  assert.deepEqual(view.targets[0].cover,{stage:'sprout',tuftStage:'sprout',turnCharges:0,compostHarvests:0,canTurn:false});
  assert.equal(view.metrics.find(m=>m.id==='moisture').label,'풋거름 밭 공동 수분');
  const q=previewPlantCare(ctx,chosen,'water',2);assert.ok(q.ok);
  assert.equal(q.affected,3);assert.equal(q.sharedEffects.length,24);assert.match(q.shared,/다른 24포기/);
  assert.equal(live(ctx).revision,revision);close(live(ctx).moisture,.25);
  const result=applyPlantCare(ctx,chosen,'water',2,q.token);assert.ok(result.ok);close(live(ctx).moisture,.53);
  assert.equal(live(ctx).revision,revision+1);assert.equal(live(ctx).plantedRevision,revision);
  assert.deepEqual(new Set(Object.keys(ctx.farm.plantCare.plants)),new Set(chosen.targets.map(careSiteKey)));
  assert.equal(ctx.farm.plantCare.log.at(-1).shared.length,24);
  assert.equal(inspectPlantCare(ctx,key(25)).targets[0].readings.moisture,53);
});
test('cover nutrients disperse among real roots in their underlying cell and the next planting receives that amendment only once',()=>{
  const ctx=empty(),{farm,cover}=ctx,tuft=9,k=key(tuft),cell=coverApproachCell(bed,'rye',tuft),g=field(cell);
  assert.ok(plant(farm,bed,cell,'carrot').ok);assert.ok(applyPlantCare(ctx,g,'feedP',1).ok);
  assert.ok(applyPlantCare(ctx,g,'screen',3,{facing:'east'}).ok);
  farm.regions.highland.beds[bed][cell].growth=1;assert.ok(harvest(farm,bed,cell).ok);
  const plainField=soilAt(null,g,farm.elapsed,careHabitat(farm,g)),original=soilAt(farm.plantCare,g,farm.elapsed,careHabitat(farm,g));
  assert.ok(sowCoverCrop(cover,farm,bed,'rye').ok);
  const plainTuft=soilAt(null,k,farm.elapsed,careHabitat(farm,k,{cropId:'rye'}));
  const initial=inspectPlantCare(ctx,k).targets[0],delta=original.values.phosphorus-plainField.values.phosphorus;
  assert.notEqual(delta,0);close(initial.readings.phosphorus-plainTuft.values.phosphorus,delta);
  assert.equal(initial.settings.screen,0);assert.equal(initial.wind.facing,'auto');
  assert.ok(applyPlantCare(ctx,k,'screen',2,{facing:'south'}).ok);
  assert.ok(applyPlantCare(ctx,k,'feedP',2).ok);
  const treated=inspectPlantCare(ctx,k).targets[0],forecast=previewCoverSoilTransfer(farm,'highland',bed,'rye');
  const destination=forecast.cells[cell],addition=destination.changes.find(v=>v.id==='phosphorus');
  assert.equal(forecast.managed,1);assert.equal(destination.managed,1);assert.ok(destination.tufts>1);
  close(addition.delta,(treated.readings.phosphorus-initial.readings.phosphorus)/destination.tufts);
  assert.ok(forecast.cells.filter(c=>c.cell!==cell).every(c=>!c.changes.length));
  const stored=structuredClone(farm.plantCare);
  assert.equal(turnCoverCrop(cover,farm,bed).ok,false);assert.deepEqual(farm.plantCare,stored);
  const cleared=clearCoverCrop(cover,farm,bed,live(ctx).revision);assert.ok(cleared.ok);assert.deepEqual(cleared.soilTransfer,forecast);
  assert.equal(clearCoverCrop(cover,farm,bed).ok,false);assert.equal(transferCoverSoil(farm,'highland',bed,'rye').managed,0);
  const retained=soilAt(farm.plantCare,g,farm.elapsed,careHabitat(farm,g));
  close(retained.values.phosphorus,addition.after);assert.equal(retained.settings.screen,3);assert.equal(retained.screenFacing,'east');
  assert.equal(Object.keys(farm.plantCare.plants).some(k=>k.startsWith('cover/')),false);
  assert.equal(Object.keys(farm.plantCare.soils).some(k=>k.startsWith('cover/')),false);
  assert.ok(sowCoverCrop(cover,farm,bed,'buckwheat').ok);
  assert.equal(inspectPlantCare(ctx,k).candidates.length,20);assert.equal(inspectPlantCare(ctx,key(20)).targets.length,0);
  assert.equal(inspectPlantCare(ctx,k).targets[0].settings.screen,0);
  live(ctx).growth=1;const turned=turnCoverCrop(cover,farm,bed);assert.ok(turned.ok);assert.equal(turned.compostHarvests,3);
  assert.equal(turned.soilTransfer,undefined);assert.equal(farm.regions.highland.care[bed].compostHarvests,3);
  assert.equal(turnCoverCrop(cover,farm,bed).ok,false);assert.ok(validPlantCare(farm.plantCare,farm.elapsed));
});
test('working one rye tuft uses its own growing clock in the portable forecast while neighbouring rye retains the shared water and different growth',()=>{
  const ctx=empty(),{farm,cover}=ctx;assert.ok(sowCoverCrop(cover,farm,bed,'rye').ok);
  const selected=careSelection(ctx,key(9),2,[key(9),key(10)]);live(ctx).moisture=.58;
  const q=forecastPlantCare(ctx,selected,'shade',3,{seconds:135,step:27});assert.ok(q.ok,q.message);
  assert.ok(applyPlantCare(ctx,selected,'shade',3).ok);
  const file=exportGame({farm,journal:createJournal(),extensions:{cover}});assert.ok(file.ok);
  const {data}=parseGameFile(file.text),again={farm:data.farm,cover:restoreCoverCrops(data.extensions.cover,data.farm)};
  let elapsed=0;
  for(const p of q.points){
    for(let t=elapsed;t<p.offset;t++){advanceFarm(again.farm,1);advanceCoverCrops(again.cover,again.farm);}
    elapsed=p.offset;
    const readings=inspectPlantCare(again,selected).targets;
    for(const [i,r] of readings.entries()){
      close(p.treatedByTarget[i].moisture,r.readings.moisture);close(p.treatedByTarget[i].growth,100*r.growth);
      close(p.treatedByTarget[i].surfaceMoisture,r.readings.surfaceMoisture);
    }
  }
  assert.notEqual(live(again).tufts[9],live(again).tufts[11]);
});

test('the drip line waters the six-cell footprint once, preserves the original tuft and splits a short tank across its shared soil',()=>{
  const ctx=empty(),{farm,cover}=ctx,{home,irrigation}=installPipe(ctx),stand=live(ctx);
  assert.ok(sowCoverCrop(cover,farm,bed,'rye').ok);
  stand.moisture=.20;assert.ok(applyPlantCare(ctx,key(4),'removePests',1).ok);
  const prior=inspectPlantCare(ctx,key(4)).targets[0],cells=structuredClone(farm.regions.highland.beds[bed]);
  const tank=home.sites.highland.west,line=irrigation.gardens.highland,revision=stand.revision;
  tank.rain=9;travel(farm,'coast');applyDrip(irrigation,home,farm,cover);applyDrip(irrigation,home,farm,cover);
  const next=inspectPlantCare(ctx,key(4)).targets[0];
  close(stand.moisture,.45);close(next.readings.moisture,45);
  close(next.readings.disease,prior.readings.disease);close(next.readings.pests,prior.readings.pests);
  close(next.readings.surfaceMoisture-prior.readings.surfaceMoisture,3);
  assert.deepEqual(farm.regions.highland.beds[bed],cells);assert.equal(tank.rain,0);
  assert.equal(line.pulses,1);assert.deepEqual(line.lastCells,[0,1,2,3,4,5]);
  assert.equal(stand.revision,revision+1);assert.equal(stand.plantedRevision,1);assert.equal(farm.plantCare.log.length,1);
  assert.deepEqual(Object.keys(farm.plantCare.plants),[key(4)]);
  stand.growth=1;tank.rain=70;farm.elapsed+=15;applyDrip(irrigation,home,farm,cover);
  assert.equal(tank.rain,70);assert.equal(line.pulses,1);
});

test('automatic cover irrigation reaches the same real roots through sleep, fractional frames, a mid-pulse portable save and the one-day comparison',()=>{
  const ctx=empty(),{farm,cover}=ctx;installPipe(ctx);assert.ok(sowCoverCrop(cover,farm,bed,'rye').ok);
  const stand=live(ctx);stand.moisture=.18;ctx.home.sites.highland.west.rain=35;
  assert.ok(applyPlantCare(ctx,key(17),'feedN',1).ok);
  const forecast=forecastPlantCare(ctx,key(17),'shade',3,{seconds:240,step:30});assert.ok(forecast.ok,forecast.message);
  const treated=structuredClone(ctx),actual=structuredClone(ctx);
  assert.ok(applyPlantCare(treated,key(17),'shade',3).ok);
  for(const branch of [ctx,actual,treated])travel(branch.farm,'coast');
  const tick=(c,sec)=>advanceGarden(c.farm,c.borders,c.home,c.irrigation,sec,c.cover);
  tick(ctx,15);assert.equal(ctx.irrigation.gardens.highland.pulses,1);close(live(ctx).moisture,.495);
  const check=(c,point)=>{
    const t=inspectPlantCare(c,key(17)).targets[0];close(t.readings.moisture,point.moisture);
    close(t.growth*100,point.growth);close(t.readings.surfaceMoisture,point.surfaceMoisture);
    close(t.readings.disease,point.disease);
  };
  for(const p of forecast.points){
    while(actual.farm.elapsed<p.offset){
      tick(actual,.25);tick(treated,.25);
      if(actual.farm.elapsed===71&&actual.farm.fraction===.5){
        const file=exportGame({farm:actual.farm,journal:createJournal(),extensions:{cover:actual.cover,homestead:actual.home,irrigation:actual.irrigation,borders:actual.borders}});
        assert.ok(file.ok);const {data}=parseGameFile(file.text);
        Object.assign(actual,{farm:data.farm,cover:restoreCoverCrops(data.extensions.cover,data.farm),home:restoreHomestead(data.extensions.homestead),irrigation:restoreIrrigation(data.extensions.irrigation,data.farm),borders:restoreBorders(data.extensions.borders,data.farm)});
      }
    }
    check(actual,p.untreatedByTarget[0]);check(treated,p.treatedByTarget[0]);
  }
  tick(ctx,225);assert.deepEqual(ctx.irrigation,actual.irrigation);
  close(ctx.home.sites.highland.west.rain,actual.home.sites.highland.west.rain);close(live(ctx).growth,live(actual).growth);
  assert.ok(live(actual).growth>.5);
});

function installPipe(ctx){
  ctx.home=restoreHomestead();ctx.irrigation=restoreIrrigation(null,ctx.farm);ctx.borders=restoreBorders(null,ctx.farm);
  assert.ok(installFixture(ctx.home,ctx.farm,'west','barrel').ok);
  assert.ok(connectDrip(ctx.irrigation,ctx.home,ctx.farm,'west',bed).ok);
  return ctx;
}

test('the care forecast of a food crop retains a neighbouring cover stand and its soil when they share a barrel',()=>{
  const ctx=empty(),{farm,cover}=ctx,{irrigation,home}=installPipe(ctx);
  assert.ok(sowCoverCrop(cover,farm,bed,'rye').ok);
  assert.ok(connectDrip(irrigation,home,farm,'west',0,true).ok);
  assert.ok(applyPlantCare(ctx,key(3),'feedN',1).ok);
  live(ctx).moisture=.14;farm.regions.highland.beds[0][0].moisture=.13;
  home.sites.highland.west.rain=4;
  const selected='bed/highland/0/0',initial=structuredClone(ctx);
  const forecast=forecastPlantCare(ctx,selected,'shade',1,{seconds:60,step:15});
  assert.ok(forecast.ok,forecast.message);assert.deepEqual(ctx,initial);
  const actual=structuredClone(ctx),treated=structuredClone(ctx);
  assert.ok(applyPlantCare(treated,selected,'shade',1).ok);
  for(const sample of forecast.points){
    for(const [label,side] of [['untreated',actual],['treated',treated]]){
      const span=sample.offset-side.farm.elapsed;
      if(span>0)advanceGarden(side.farm,side.borders,side.home,side.irrigation,span,side.cover);
      const target=inspectPlantCare(side,selected).targets[0];
      close(sample[label+'ByTarget'][0].moisture,target.readings.moisture);
      close(sample[label+'ByTarget'][0].growth,target.growth*100);
    }
  }
  assert.ok(actual.irrigation.gardens.highland.lastMl>actual.irrigation.gardens.highland.branch.lastMl);
});
