import test from 'node:test';
import assert from 'node:assert/strict';
import {cultivarStart} from '../src/cultivar-start.js';
import {getCultivarCollection} from '../src/cultivar-collection.js';
import {createFarm,discoverLocalCrop,travel} from '../src/farm.js';
import {restoreOrchard} from '../src/orchard.js';
import {restorePaddy} from '../src/rice-paddy.js';
import {restoreVolcanicGarden,enterVolcanicGarden} from '../src/volcanic-garden.js';
import {restoreMistGarden,enterMistGarden} from '../src/mist-garden.js';

function garden(){
  const farm=createFarm();
  return {farm,orchard:restoreOrchard(null,farm),paddy:restorePaddy(null,farm),
    mistGarden:restoreMistGarden(null,farm),volcanicGarden:restoreVolcanicGarden(null,farm)};
}
function entries(context){
  return Object.fromEntries(getCultivarCollection(context).regions.flatMap(r=>r.entries.map(e=>[e.id,e])));
}
const guide=(entry,context)=>cultivarStart(entry,context).steps.join(' ');

test('all 40 starting guides are read-only and show inventory in the correct unit',()=>{
  const g=garden(),all=entries(g),before=structuredClone(g);
  assert.equal(Object.keys(all).length,40);
  for(const e of Object.values(all)){
    const start=cultivarStart(e,g);
    assert.ok(start.steps.length>=2);
    assert.doesNotMatch(start.steps.join(' '),/undefined|NaN/);
    assert.equal(!!start.seedBook,e.kind==='밭작물'||e.kind==='육성 품종');
  }
  assert.match(guide(all['strawberry/early'],g),/3알이에요/);
  assert.match(guide(all['strawberry/early'],g),/3알을 6동전에/);
  assert.match(guide(all['plum/early'],g),/1그루예요.*8동전.*빈 과수 자리/s);
  assert.match(guide(all['rice/noeul'],g),/1개예요.*30% 이상.*씨나락 2개/s);
  assert.deepEqual(g,before);
});

test('locked cultivars show the local gift or both flowering parents and stop suggesting it after discovery',()=>{
  const g=garden(),all=entries(g);
  assert.match(guide(all['lettuce/early'],g),/샘가 모종원.*품종 배우기.*씨앗 3알/);
  assert.ok(discoverLocalCrop(g.farm,'springNursery').ok);
  assert.doesNotMatch(guide(all['lettuce/early'],g),/품종 배우기/);
  assert.match(guide(all['lettuce/early'],g),/씨앗은 3알/);
  assert.match(guide(all['eggplant/standard'],g),/조간대 텃밭/);
  assert.match(guide(all['corn/early'],g),/고원 관측밭/);
  for(const crop of ['pea','tomato','pumpkin']){
    assert.match(guide(all[crop+'/heirloom'],g),/같은 재배상자.*30% 이상 85% 미만.*꽃가루 나누기.*표식.*수확/s);
  }
  g.farm.bred={pea:true};
  assert.doesNotMatch(guide(all['pea/heirloom'],g),/꽃가루/);
  assert.equal(cultivarStart(all['pea/early'],{...g,scene:{outdoorKind:'mist'}}).seedBook,false);
});

test('guides reflect the actual stock before and after first visiting the island and forest',()=>{
  const g=garden(),all=entries(g);
  assert.match(guide(all['ginger/early'],g),/0개예요/);
  assert.ok(enterMistGarden(g.mistGarden,g.farm).ok);
  assert.match(guide(all['ginger/early'],g),/샘가 모종원.*1개예요.*캐면.*씨뿌리 하나/s);
  assert.match(guide(all['grape/standard'],g),/0포기예요/);
  travel(g.farm,'coast');assert.ok(enterVolcanicGarden(g.volcanicGarden,g.farm).ok);
  assert.match(guide(all['grape/standard'],g),/조수 선착장.*1포기예요.*교체.*회수/s);
});
