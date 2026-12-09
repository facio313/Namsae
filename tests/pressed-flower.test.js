import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,DAY_SECONDS} from '../src/farm.js';
import {restoreBorders} from '../src/flower-borders.js';
import {SEASON_DAYS,YEAR_DAYS} from '../src/seasons.js';
import {restoreRainGarden,advanceRainGarden,serializeRainGarden,rainGardenView,workRainGarden,
  workFlowerVase,pressedFlowerSpecimens,flowerPressView} from '../src/rain-garden.js';
import {rainGardenPanel,flowerVaseCard} from '../src/rain-garden-ui.js';

function garden(){
  const farm=createFarm(),state=restoreRainGarden(null,farm),borders=restoreBorders(null,farm);
  const work=(action,bed=0,choice='')=>workRainGarden(state,farm,borders,action,bed,choice,state.revision);
  const vase=(action,rev=state.revision)=>workFlowerVase(state,farm,action,rev);
  const go=at=>{farm.elapsed=at;advanceRainGarden(state,farm);};
  farm.coins=40;work('build');work('plant',0,'iris');work('plant',1,'daisy');work('expand');
  go(SEASON_DAYS*DAY_SECONDS);work('divide-into',0,'2');go((SEASON_DAYS+4)*DAY_SECONDS);
  return {farm,state,borders,work,vase,go};
}

test('fresh cut stems take one real garden day on a single press before a first specimen enters the herbarium',()=>{
  const {state,farm,work,vase,go}=garden();
  assert.equal(state.version,3);assert.equal(state.flowerPress,undefined);assert.deepEqual(pressedFlowerSpecimens(state),[]);
  assert.equal(vase('press').ok,false);assert.equal(state.version,3);
  assert.ok(work('cut',0).ok);assert.ok(vase('arrange').ok);const displayed=structuredClone(state.vaseStem);
  assert.ok(work('cut',2).ok);const stem=structuredClone(state.carriedStem),beds=structuredClone(state.beds);
  const collectedOn=stem.cutAt;go(farm.elapsed+7);const pressedAt=farm.elapsed,rev=state.revision;
  const roots=structuredClone(state.beds);assert.ok(vase('press').ok);assert.equal(state.version,4);
  assert.deepEqual(state.beds,roots);assert.deepEqual(state.vaseStem,displayed);assert.equal(state.carriedStem,null);
  assert.equal(vase('press',rev).ok,false);assert.equal(vase('collect-press').ok,false);assert.equal(farm.coins,0);
  assert.deepEqual(state.flowerPress.active,{stem,pressedAt});assert.deepEqual(pressedFlowerSpecimens(state),[]);
  go(pressedAt+DAY_SECONDS-1);assert.equal(flowerPressView(state,farm).active.hoursLeft,1);assert.equal(vase('collect-press').ok,false);
  assert.deepEqual(restoreRainGarden(JSON.parse(JSON.stringify(serializeRainGarden(state))),farm),state);
  go(pressedAt+DAY_SECONDS);assert.equal(flowerPressView(state,farm).active.ready,true);
  assert.deepEqual(pressedFlowerSpecimens(state),[]);const ticket=state.revision;
  assert.ok(vase('collect-press').ok);assert.equal(vase('collect-press',ticket).ok,false);assert.equal(vase('collect-press').ok,false);
  assert.deepEqual(pressedFlowerSpecimens(state),[{species:'iris',name:'꽃창포',regionId:'meadow',bed:2,source:'반그늘 돌단',
    cutAt:collectedOn,day:13,date:'1년 차 여름 5일',pressedAt,collectedAt:farm.elapsed}]);
  const fresh=restoreRainGarden(JSON.parse(JSON.stringify(serializeRainGarden(state))),farm);assert.deepEqual(fresh,state);
  assert.deepEqual(state.vaseStem,displayed);assert.deepEqual(state.beds.map(b=>b.plant.plantedAt),beds.map(b=>b.plant.plantedAt));
});

test('a full board, wilted flowers and an already represented species never consume the held stem',()=>{
  const {farm,state,work,vase,go}=garden();
  assert.ok(work('cut',2).ok);go(farm.elapsed+DAY_SECONDS*3);assert.equal(flowerPressView(state,farm).canPress,false);
  const oldHeld=structuredClone(state.carriedStem);assert.equal(vase('press').ok,false);assert.deepEqual(state.carriedStem,oldHeld);assert.equal(state.version,3);
  assert.ok(vase('arrange').ok);assert.ok(work('cut',0).ok);assert.ok(vase('press').ok);
  go(2*SEASON_DAYS*DAY_SECONDS);assert.ok(work('cut',1).ok);const daisy=structuredClone(state.carriedStem);
  const revision=state.revision;assert.equal(vase('press').ok,false);assert.equal(state.revision,revision);assert.deepEqual(state.carriedStem,daisy);
  assert.ok(vase('collect-press').ok);assert.ok(vase('press').ok);
  go(farm.elapsed+DAY_SECONDS);assert.ok(vase('collect-press').ok);
  const firstRecords=structuredClone(pressedFlowerSpecimens(state));assert.deepEqual(firstRecords.map(r=>r.species),['iris','daisy']);
  go((YEAR_DAYS+SEASON_DAYS)*DAY_SECONDS);assert.ok(work('cut',0).ok);
  const duplicate=structuredClone(state.carriedStem);assert.match(flowerPressView(state,farm).reason,/이미 표본첩/);
  assert.equal(vase('press').ok,false);assert.deepEqual(state.carriedStem,duplicate);assert.deepEqual(pressedFlowerSpecimens(state),firstRecords);
  assert.ok(vase('arrange').ok);assert.deepEqual(state.vaseStem,duplicate);
});

test('future, damaged and duplicate press records preserve the exact original data',()=>{
  const {farm,state,work,vase,go}=garden();work('cut',2);vase('press');
  const active=structuredClone(state),a=active.flowerPress.active;
  go(farm.elapsed+DAY_SECONDS);vase('collect-press');const complete=structuredClone(state),sample=complete.flowerPress.specimens.iris;
  for(const raw of [{...active,version:5},{...active,version:3},{...active,carriedStem:a.stem},
    {...active,flowerPress:{active:{...a,pressedAt:a.stem.cutAt-1},specimens:{}}},
    {...active,flowerPress:{active:{...a,pressedAt:a.stem.cutAt+3*DAY_SECONDS},specimens:{}}},
    {...complete,flowerPress:{active:null,specimens:{iris:{...sample,collectedAt:sample.pressedAt+DAY_SECONDS-1}}}},
    {...complete,flowerPress:{active:a,specimens:{iris:sample}}},
    {...complete,flowerPress:{active:null,specimens:{daisy:sample}}},
    {...complete,flowerPress:{active:null,specimens:{unknown:sample}}}]){
    const locked=restoreRainGarden(raw,farm);assert.ok(rainGardenView(locked,farm).locked);assert.deepEqual(serializeRainGarden(locked),raw);
    assert.deepEqual(pressedFlowerSpecimens(locked),[]);assert.equal(workFlowerVase(locked,farm,'collect-press',locked.revision).ok,false);
  }
});

test('only the local cottage exhibit can press and collect, and the garden announces a recorded species before a new cut',()=>{
  const {farm,state,borders,work,go}=garden(),scene={indoor:true,building:'cottage',place:{id:'cottage-shelf'}};
  const panel=rainGardenPanel({farm,borders,rainGarden:state,scene}),ctx={changed(){},refresh(){},hint(){}};
  work('cut',2);const card=()=>flowerVaseCard(state,farm);
  assert.match(card(),/꽃창포 한 줄기 눌러 말리기/);
  panel.handle('vase-press',String(state.revision),ctx);assert.ok(state.carriedStem);
  scene.place.id='cottage-exhibit';farm.regionId='coast';panel.handle('vase-press',String(state.revision),ctx);assert.ok(state.carriedStem);
  farm.regionId='meadow';panel.handle('vase-press',String(state.revision),ctx);assert.equal(state.carriedStem,null);
  assert.match(card(),/회수까지 정원 시간 24시간/);assert.doesNotMatch(card(),/data-cmd="vase-collect-press"/);
  go(farm.elapsed+DAY_SECONDS);assert.match(card(),/꽃창포 압화 꺼내 표본첩에 붙이기/);
  panel.handle('vase-collect-press',String(state.revision),ctx);assert.equal(pressedFlowerSpecimens(state).length,1);
  assert.match(panel.render(),/이 종의 압화는 표본첩에 있어요/);assert.doesNotMatch(card(),/data-cmd="vase-press"/);
});
