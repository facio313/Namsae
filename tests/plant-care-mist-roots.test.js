import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm} from '../src/farm.js';
import {createJournal} from '../src/journal.js';
import {restoreMistGarden,enterMistGarden,plantMistRoot,advanceMistGarden,setMistDrain} from '../src/mist-garden.js';
import {readMistRoots} from '../src/mist-roots.js';
import {inspectPlantCare,applyPlantCare,previewPlantCare,forecastPlantCare} from '../src/plant-care.js';
import {setupCareSession} from '../src/plant-care-session.js';
import {validKeptReadings} from '../src/care-observations.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
const k='mist/mist/0';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);
function wetStand(){
  const farm=createFarm(),mistGarden=restoreMistGarden(null,farm),ctx={farm,mistGarden};farm.coins=100;
  assert.ok(enterMistGarden(mistGarden,farm).ok);assert.ok(plantMistRoot(mistGarden,farm,0,'ginger','standard',0).ok);
  for(let i=0;i<6;i++){
    applyPlantCare(ctx,k,'water',3);
    advanceFarm(farm,10);advanceMistGarden(mistGarden,farm);
  }
  return ctx;
}
test('a dry-down changes current water but retains prior forest waterlogging, with different actual growth penalties for ginger and taro',()=>{
  const ctx=wetStand(),{farm,mistGarden:g}=ctx,p=g.plots[0],view=inspectPlantCare(ctx,k),old=view.targets[0].mistRoots;
  assert.ok(old.waterlogging>40);close(old.waterlogging,p.waterlogging*100);assert.equal(old.trend,'rising');
  const taro=readMistRoots({...p,cropId:'taro'},g.drain);assert.equal(taro.waterlogging,old.waterlogging);
  assert.ok(taro.rootGrowth>old.rootGrowth+15);
  assert.ok(view.targets[0].layers.find(l=>l.id==='root').metricIds.includes('waterlogging'));
  assert.ok(view.metrics.find(m=>m.id==='waterlogging').ideal[1]<13);
  assert.ok(view.findings.find(f=>f.metricId==='waterlogging').cause.includes('뿌리 생장 배율'));
  const q=previewPlantCare(ctx,k,'drain',3);assert.ok(q.ok);
  const t=q.affectedTargets[0];assert.deepEqual(t.mistRootsBefore,old);assert.equal(t.mistRootsAfter.trend,'recovering');
  assert.equal(t.mistRootsAfter.waterlogging,old.waterlogging);
  assert.ok(applyPlantCare(ctx,k,'drain',3,q.token).ok);assert.equal(g.drain,'hold');close(readMistRoots(p,g.drain).rootGrowth,old.rootGrowth);
  assert.ok(setMistDrain(g,farm,'soft-drain',g.revision).ok);
  const open=inspectPlantCare(ctx,k).targets[0];assert.equal(open.mistRoots.drain,'soft-drain');assert.equal(open.mistRoots.drainLabel,'살살 흘려보내기');
  close(open.mistRoots.waterlogging,old.waterlogging);advanceFarm(farm,5);advanceMistGarden(g,farm);
  const later=inspectPlantCare(ctx,k).targets[0];assert.ok(later.mistRoots.waterlogging<old.waterlogging);assert.ok(later.mistRoots.rootGrowth>old.rootGrowth);
  assert.equal(inspectPlantCare({farm},'bed/meadow/0/0').targets[0].mistRoots,undefined);
  assert.equal(inspectPlantCare({farm},'bed/meadow/0/0').metrics.some(m=>m.id==='waterlogging'),false);
});
test('the recorded root sample, closure of the keeper panel, portable restore and all native one-day forecasts preserve the correct time and plant',()=>{
  const ctx=wetStand(),{farm,mistGarden}=ctx,scene={outdoorKind:'mist',openCareLens(){return true;},closeCareLens(){}};
  let hooks;const session=setupCareSession({ctx,scene,available:()=>true,enter(){},leave(){},persist(){},
    createUI(h){hooks=h;return {open(){return true;},refresh(){},close:h.close};}});
  assert.ok(session.open(k));const observation=hooks.readAt(k,'waterlogging');
  assert.ok(hooks.keepReading(observation).ok);session.close();
  const kept=farm.plantCare.readings[0];assert.equal(kept.metric,'waterlogging');assert.equal(kept.at,60);assert.equal(kept.layer.id,'root');
  assert.equal(validKeptReadings([{...kept,key:'bed/meadow/0/0'}],60),false);
  const packed=exportGame({farm,journal:createJournal(),extensions:{mistGarden}});assert.ok(packed.ok);
  const data=parseGameFile(packed.text).data,real={farm:data.farm,mistGarden:restoreMistGarden(data.extensions.mistGarden,data.farm)};
  assert.deepEqual(real.farm.plantCare.readings,[kept]);
  const f=forecastPlantCare(ctx,k,'drain',3,{step:20});assert.ok(f.ok);assert.ok(f.metrics.some(m=>m.id==='rootGrowth'));
  assert.ok(applyPlantCare(real,k,'drain',3).ok);let at=0;
  for(const point of f.points){
    while(at<point.offset){advanceFarm(real.farm,1);advanceMistGarden(real.mistGarden,real.farm);at++;}
    const t=inspectPlantCare(real,k).targets[0];close(point.treated.waterlogging,t.mistRoots.waterlogging);
    close(point.treated.rootGrowth,t.mistRoots.rootGrowth);close(point.treated.growth,t.growth*100);
    assert.equal(point.treatedByTarget[0].mistRoots.trend,t.mistRoots.trend);
  }
  assert.deepEqual(real.farm.plantCare.readings,[kept]);assert.ok(real.farm.elapsed>kept.at);
});
