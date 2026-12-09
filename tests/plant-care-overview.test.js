import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm} from '../src/farm.js';
import {careSelection,inspectPlantCare} from '../src/plant-care.js';
import {restoreOrchard} from '../src/orchard.js';
import {restoreRunners,runnerWork} from '../src/strawberry-runners.js';
import {careOverview,careSpecimenKey,overviewGrowthLabel} from '../src/plant-care-overview.js';
import {specimenImage} from '../src/specimen-image.js';
import {getCultivarCollection} from '../src/cultivar-collection.js';
import {emptyPlantCare} from '../src/plant-care-state.js';

const anchor='bed/meadow/0/0';

test('overview opens the ranked reading and links each category to a real metric',()=>{
  const view=inspectPlantCare({farm:createFarm()},anchor),html=careOverview(view);
  assert.match(html,/뿌리 수분이 낮아요/);
  assert.match(html,/현재 34% · 적정 40–69%/);
  assert.match(html,/care-overview-cta" data-care="overview-metric" data-id="moisture"/);
  const rows=[...html.matchAll(/data-group="([^"]+)" data-id="([^"]+)"/g)];
  assert.deepEqual(rows.map(row=>row[1]),['water','soil','air','health','nutrients']);
  for(const [,group,metricId] of rows){
    assert.equal(view.metrics.find(m=>m.id===metricId)?.group,group);
  }
});

test('a normal group average cannot conceal dry and wet plants in the same bed',()=>{
  const farm=createFarm(),ctx={farm};
  farm.plantCare=emptyPlantCare();farm.plantCare.xp=6;
  farm.regions.meadow.beds[0][0].moisture=.13;
  farm.regions.meadow.beds[0][3].moisture=.93;
  const selection=careSelection(ctx,anchor,2,[anchor,'bed/meadow/0/3']);
  const view=inspectPlantCare(ctx,selection),metric=view.metrics.find(m=>m.id==='moisture');
  assert.equal(metric.value,53);assert.equal(metric.status,'mixed');
  const html=careOverview(view);
  assert.match(html,/2포기 중 2포기가 적정 범위를 벗어났어요/);
  assert.match(html,/1번 칸 13% · 적정 40–69%/);
  assert.match(html,/뿌리 수분 13–93%/);
  assert.match(html,/포기별 차이/);
});

test('two cultivars at the same reading keep their separate ideal ranges',()=>{
  const farm=createFarm(),ctx={farm};
  farm.plantCare=emptyPlantCare();farm.plantCare.xp=6;
  farm.regions.meadow.beds[0][0].moisture=.52;
  Object.assign(farm.regions.meadow.beds[0][3],{cropId:'lettuce',varietyId:'standard',moisture:.52});
  const view=inspectPlantCare(ctx,careSelection(ctx,anchor,2,[anchor,'bed/meadow/0/3']));
  view.metrics=view.metrics.filter(m=>m.id==='moisture');
  view.findings=view.findings.filter(f=>f.metricId==='moisture');
  const html=careOverview(view);
  assert.match(html,/2포기 중 1포기가 적정 범위를 벗어났어요/);
  assert.match(html,/상추 52% · 적정 53–79%/);
  assert.match(html,/포기별 차이/);
});

test('a view in range has no treatment recommendation and borderline readings keep the deviation visible',()=>{
  const view=inspectPlantCare({farm:createFarm()},anchor);
  const moisture=view.metrics.find(m=>m.id==='moisture');
  view.metrics=[moisture];view.findings=[];moisture.status='ok';
  assert.match(careOverview(view),/모든 측정값이 적정해요/);
  assert.doesNotMatch(careOverview(view),/care-overview-cta/);
  moisture.status='low';moisture.value=39.98;view.targets[0].readings.moisture=39.98;
  assert.match(careOverview(view),/현재 39.98% · 적정 40–69%/);
});

test('overview plant growth uses the selected range without rounding an unripe bed to 100%',()=>{
  const farm=createFarm(),ctx={farm};
  farm.plantCare=emptyPlantCare();farm.plantCare.xp=6;
  farm.regions.meadow.beds[0][0].growth=.9999;
  farm.regions.meadow.beds[0][3].growth=.326;
  assert.equal(overviewGrowthLabel(inspectPlantCare(ctx,anchor)),'생장 99%');
  const group=careSelection(ctx,anchor,2,[anchor,'bed/meadow/0/3']);
  assert.equal(overviewGrowthLabel(inspectPlantCare(ctx,group)),'생장 33–99%');
});

test('an adult tree shows its fruiting stage and a mother plus rooting daughter retain distinct clocks',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm),runners=restoreRunners(null,farm),ctx={farm,orchard,runners};
  const tree=orchard.gardens.meadow[0];tree.maturity=1;tree.ripeness=.03;
  assert.equal(overviewGrowthLabel(inspectPlantCare(ctx,'tree/meadow/0')),'잎이 자라는 중');
  tree.ripeness=1;assert.equal(overviewGrowthLabel(inspectPlantCare(ctx,'tree/meadow/0')),'수확 가능');
  const cup='runner/meadow/3/0',mother='bed/meadow/3/0';
  assert.ok(runnerWork(runners,{farm},'pin',3,0,runners.gardens.meadow[3].revision).ok);
  assert.equal(overviewGrowthLabel(inspectPlantCare(ctx,cup)),'새 뿌리 내리는 중');
  farm.plantCare=emptyPlantCare();farm.plantCare.xp=6;
  const group=careSelection(ctx,cup,2,[cup,mother]);
  assert.equal(group.targets.length,2);assert.equal(overviewGrowthLabel(inspectPlantCare(ctx,group)),'1개 품종');
});

test('the inspection header uses the actual cultivar illustration, including transferred and grafted plants',()=>{
  const kinds={'밭작물':'bed','육성 품종':'bed','과수':'tree','논벼':'rice','뿌리작물':'mist','섬 과실':'island','창가 허브':'basil','밭감자':'potato','해안 과수':'olive'};
  const catalog=getCultivarCollection({});
  for(const entry of catalog.regions.flatMap(r=>r.entries)){
    const plant={cropId:entry.cropId,varietyId:entry.varietyId,address:{kind:kinds[entry.kind]}};
    assert.ok(plant.address.kind,entry.kind);
    assert.equal(specimenImage(careSpecimenKey([plant])),entry.art);
    if(['island','mist','tree'].includes(plant.address.kind)){
      const moved={...plant,address:{kind:plant.address.kind==='tree'?'graft':'case'}};
      assert.equal(careSpecimenKey([moved]),careSpecimenKey([plant]));
    }
  }
  const lettuce={cropId:'lettuce',varietyId:'early',address:{kind:'bed'}};
  assert.equal(careSpecimenKey([lettuce,{...lettuce,varietyId:'standard'}]),'');
  assert.equal(careSpecimenKey([{cropId:'clover',varietyId:'standard',address:{kind:'cover'}}]),'');
});
