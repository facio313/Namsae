import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,emptyCell,getWateringPlan} from '../src/farm.js';
import {restoreHomestead,installFixture,takeDownFixture} from '../src/homestead.js';
import {restoreBorders} from '../src/flower-borders.js';
import {advanceGarden} from '../src/garden-clock.js';
import {createJournal} from '../src/journal.js';
import {exportGame,parseGameFile} from '../src/save-game.js';
import {fixturePanel} from '../src/homestead-ui.js';
import {coverWateringPlan,restoreCoverCrops,sowCoverCrop} from '../src/cover-crops.js';
import {DRIP_BRANCH_PRICE,DRIP_PRICE,connectDrip,applyDrip,pauseDrip,restoreIrrigation} from '../src/irrigation.js';

function installed() {
  const farm=createFarm(),home=restoreHomestead(),borders=restoreBorders(null,farm),line=restoreIrrigation(null,farm);
  farm.coins=50;
  installFixture(home,farm,'west','barrel');
  return {farm,home,borders,line};
}
test('a single kit is paid once and can be reconnected and paused without buying another',()=>{
  const {farm,home,line}=installed(),coins=farm.coins;
  assert.equal(connectDrip(line,home,farm,'east',0).ok,false);assert.equal(farm.coins,coins);
  assert.equal(connectDrip(line,home,farm,'west',0).ok,true);
  assert.equal(connectDrip(line,home,farm,'west',0).ok,false);
  assert.equal(pauseDrip(line,farm,'west').ok,true);
  assert.equal(connectDrip(line,home,farm,'west',2).ok,true);
  assert.equal(farm.coins,coins-DRIP_PRICE);assert.deepEqual(restoreIrrigation(line,farm),line);
});
test('a short barrel is shared by immature dry plants without watering empty or ripe slots',()=>{
  const {farm,home,line}=installed(),bed=farm.regions.meadow.beds[0],barrel=home.sites.meadow.west;
  connectDrip(line,home,farm,'west',0);
  for(const c of bed)c.moisture=.8;
  bed[0].moisture=.10;bed[1].moisture=.2;bed[2].moisture=.35;bed[5].moisture=.10;
  const before=bed.map(c=>c.moisture);barrel.rain=.9;farm.elapsed=15;
  applyDrip(line,home,farm);applyDrip(line,home,farm);
  assert.equal(line.gardens.meadow.pulses,1);assert.deepEqual(line.gardens.meadow.lastCells,[1,2]);assert.equal(barrel.rain,0);
  assert.equal(bed[0].moisture,.10);assert.equal(bed[5].moisture,.10);
  assert.ok(bed[1].moisture>before[1]&&bed[2].moisture>before[2]);
  assert.ok(Math.abs((bed[1].moisture-before[1]+bed[2].moisture-before[2])*6-.9)<1e-9);
  takeDownFixture(home,farm,'west');applyDrip(line,home,farm);assert.equal(line.gardens.meadow.pulses,1);
});
test('sleep and regular fractional frames deliver the same water and growth across regions',()=>{
  const a=installed();connectDrip(a.line,a.home,a.farm,'west',0);
  a.farm.regions.meadow.beds[0][1].moisture=.1;
  a.home.sites.meadow.west.rain=35;a.farm.regionId='coast';
  const b=structuredClone(a);
  advanceGarden(a.farm,a.borders,a.home,a.line,265.5);
  for(let i=0;i<1062;i++)advanceGarden(b.farm,b.borders,b.home,b.line,.25);
  assert.deepEqual(a.line,b.line);
  assert.ok(a.line.gardens.meadow.pulses>0);
  assert.ok(Math.abs(a.home.sites.meadow.west.rain-b.home.sites.meadow.west.rain)<1e-9);
  for(const [i,c] of a.farm.regions.meadow.beds[0].entries()){
    const other=b.farm.regions.meadow.beds[0][i];
    assert.ok(Math.abs(c.moisture-other.moisture)<1e-9);assert.ok(Math.abs(c.growth-other.growth)<1e-9);
  }
});

test('the fixture panel charges only once per outlet, rejects duplicate beds, and moves both outlets to a new barrel',()=>{
  const {farm,home,line}=installed(),panel=fixturePanel(home,farm,{},line);
  const network=line.gardens.meadow,ctx={changed(){},hint(){},refresh(){}};
  const action=(cmd,id='')=>panel.handle('fixture-'+cmd,''+id,ctx);
  action('drip',0);const remaining=farm.coins;
  assert.match(panel.render(),/분기 점적관 · 18동전/);
  action('drip-branch',1);assert.equal(farm.coins,remaining);assert.equal(network.branch,null);
  farm.coins=80;
  action('drip-branch',0);assert.equal(network.branch,null);
  action('drip-branch',1);action('drip-branch',1);
  assert.equal(farm.coins,80-DRIP_BRANCH_PRICE);assert.equal(network.branch.bed,1);
  action('drip',1);assert.equal(network.bed,0);
  action('drip-pause');assert.equal(network.enabled,false);assert.equal(network.branch.enabled,true);
  action('drip-branch-pause');action('drip-branch',2);assert.equal(network.branch.bed,2);
  assert.equal(farm.coins,80-DRIP_BRANCH_PRICE);
  const restored=restoreIrrigation(line,farm);
  assert.deepEqual(restored,line);
  const legacy=structuredClone(line);delete legacy.gardens.meadow.branch;delete legacy.gardens.meadow.lastMl;
  assert.equal(restoreIrrigation(legacy,farm).gardens.meadow.branch,null);
  const corrupt=structuredClone(line);corrupt.gardens.meadow.branch.bed=0;
  assert.equal(restoreIrrigation(corrupt,farm).gardens.meadow.branch.bed,null);
  installFixture(home,farm,'east','barrel');action('site','east');const coins=farm.coins;
  action('drip-branch',1);assert.equal(network.siteId,'west');
  action('drip',3);assert.equal(network.siteId,'east');assert.equal(network.branch.bed,2);
  action('ask-remove');action('remove');assert.equal(network.siteId,null);assert.equal(network.branch.bed,null);
  assert.equal(network.branch.owned,true);
  action('site','west');action('drip',1);action('drip-branch',3);
  assert.equal(network.branch.enabled,true);assert.equal(farm.coins,coins+6);
});

test('both outlets divide a short tank by crop and cover root deficit, then a closed outlet leaves all water for its neighbour',()=>{
  const {farm,home,line}=installed(),garden=farm.regions.meadow,standBed=3;
  farm.coins=80;garden.beds[standBed]=garden.beds[standBed].map(emptyCell);
  const cover=restoreCoverCrops(null,farm);assert.ok(sowCoverCrop(cover,farm,standBed,'clover').ok);
  const stand=cover.gardens.meadow[standBed];stand.moisture=.2;
  const crop=garden.beds[0][1];crop.moisture=.11;
  for(const [i,c] of garden.beds[0].entries())if(i!==1)c.moisture=.91;
  connectDrip(line,home,farm,'west',0);connectDrip(line,home,farm,'west',standBed,true);
  const network=line.gardens.meadow,tank=home.sites.meadow.west;tank.rain=1.8;
  const cropNeed=getWateringPlan(crop,farm,'bed/meadow/0/1').recommendedMl;
  const coverNeed=coverWateringPlan(farm,'meadow',stand).recommendedMl;
  const ratio=1800/(cropNeed+coverNeed);
  applyDrip(line,home,farm,cover);applyDrip(line,home,farm,cover);
  assert.equal(tank.rain,0);
  assert.ok(Math.abs(crop.moisture-(.11+ratio*cropNeed/6000))<1e-9);
  assert.ok(Math.abs(stand.moisture-(.20+ratio*coverNeed/36000))<1e-9);
  assert.deepEqual(network.lastCells,[1]);assert.deepEqual(network.branch.lastCells,[0,1,2,3,4,5]);
  assert.equal(network.lastMl,Math.round(ratio*cropNeed));assert.equal(network.branch.lastMl,Math.round(ratio*coverNeed));
  assert.equal(network.pulses,1);assert.equal(network.branch.pulses,1);
  const panel=fixturePanel(home,farm,{},line,cover);
  assert.match(panel.render(),/토끼풀 풋거름/);assert.match(panel.render(),new RegExp(network.branch.lastMl.toLocaleString('ko-KR')+' mL 공급'));
  pauseDrip(line,farm,'west');const before=crop.moisture,coverBefore=stand.moisture;
  farm.elapsed+=15;tank.rain=.35;applyDrip(line,home,farm,cover);
  assert.equal(crop.moisture,before);assert.ok(Math.abs(stand.moisture-coverBefore-350/36000)<1e-9);
  assert.equal(network.branch.pulses,2);
});

test('mid-pulse file export and sleeping away preserve both valves and the same distribution as fractional play',()=>{
  const a=installed();a.farm.coins=80;
  connectDrip(a.line,a.home,a.farm,'west',0);
  connectDrip(a.line,a.home,a.farm,'west',1,true);
  for(const bed of a.farm.regions.meadow.beds.slice(0,2))for(const cell of bed)cell.moisture=.12;
  a.home.sites.meadow.west.rain=17.3;a.farm.regionId='coast';
  advanceGarden(a.farm,a.borders,a.home,a.line,15.5);
  const network=a.line.gardens.meadow;
  assert.ok(network.lastMl>0&&network.branch.lastMl>0);
  const file=exportGame({farm:a.farm,journal:createJournal(),extensions:{homestead:a.home,irrigation:a.line,borders:a.borders}});
  assert.ok(file.ok);
  const {data}=parseGameFile(file.text),{farm,extensions}=data;
  const home=restoreHomestead(extensions.homestead),line=restoreIrrigation(extensions.irrigation,farm),borders=restoreBorders(extensions.borders,farm);
  assert.deepEqual(a.line,line);
  advanceGarden(a.farm,a.borders,a.home,a.line,70.25);
  for(let i=0;i<281;i++)advanceGarden(farm,borders,home,line,.25);
  assert.deepEqual(a.line,line);
  assert.ok(Math.abs(a.home.sites.meadow.west.rain-home.sites.meadow.west.rain)<1e-9);
  for(const b of [0,1])for(const [c,cell] of a.farm.regions.meadow.beds[b].entries()){
    const after=farm.regions.meadow.beds[b][c];
    assert.ok(Math.abs(cell.moisture-after.moisture)<1e-9);
    assert.ok(Math.abs(cell.growth-after.growth)<1e-9);
  }
});
