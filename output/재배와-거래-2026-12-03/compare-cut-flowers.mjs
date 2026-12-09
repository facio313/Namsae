// Run with Node. All eight gardens stay in memory; the JSON goes to stdout.
import assert from 'node:assert/strict';
import {createFarm,DAY_SECONDS,START_SECONDS,getConditions} from '../../src/farm.js';
import {SEASON_DAYS,YEAR_DAYS} from '../../src/seasons.js';
import {restoreBorders} from '../../src/flower-borders.js';
import {advanceRainGarden,cutStemView,rainGardenView,restoreRainGarden,workFlowerVase,workRainGarden} from '../../src/rain-garden.js';

function trial(species,bed,late){
  const farm=createFarm(),borders=restoreBorders(null,farm),garden=restoreRainGarden(null,farm);
  const act=(job,i=bed,id=species)=>workRainGarden(garden,farm,borders,job,i,id,garden.revision);
  const view=()=>rainGardenView(garden,farm).beds[bed];
  farm.coins=28;assert.ok(act('build').ok);assert.ok(act('plant').ok);
  const season=(species==='iris'?1:2)*SEASON_DAYS;
  farm.elapsed=(season+(late?SEASON_DAYS-1:0))*DAY_SECONDS+(late?DAY_SECONDS-10:90)-START_SECONDS;
  advanceRainGarden(garden,farm);assert.equal(view().stage,'bloom');
  const original=view().plant,uncut=structuredClone(garden),cutAt=farm.elapsed;
  assert.ok(act('cut').ok);assert.equal(view().stage,'leaf');
  let freshHoursAtDisplay,regrownAt,wiltedAt;
  while(wiltedAt===undefined||regrownAt===undefined){
    assert.ok(farm.elapsed-cutAt<=DAY_SECONDS*YEAR_DAYS);
    farm.elapsed++;advanceRainGarden(garden,farm);const delta=farm.elapsed-cutAt;
    if(delta===45){
      assert.ok(workFlowerVase(garden,farm,'arrange',garden.revision).ok);
      freshHoursAtDisplay=cutStemView(garden.vaseStem,farm).hoursLeft;
    }
    if(regrownAt===undefined&&view().stage==='bloom')regrownAt=delta;
    if(wiltedAt===undefined&&cutStemView(garden.vaseStem,farm)?.status==='wilted')wiltedAt=delta;
  }
  advanceRainGarden(uncut,farm);
  assert.equal(garden.beds[bed].plant,original);assert.equal(original.plantedAt,0);assert.equal(wiltedAt,3*DAY_SECONDS);
  assert.deepEqual(garden.beds[bed],uncut.beds[bed]);assert.equal(farm.coins,0);
  const cut=cutStemView(garden.vaseStem,farm),end=getConditions({elapsed:cutAt+regrownAt},'meadow');
  return {species:cut.name,position:cut.source,cutOn:cut.date,cutHour:late?'23:00':'09:00',
    secondsToRegrow:regrownAt,bloomAgain:`${end.year}년 차 ${end.season} ${end.seasonDay}일`,
    hoursOfFreshnessOnArrival:freshHoursAtDisplay,secondsFromCutToWilt:wiltedAt,originalRootStillInBed:true};
}
const trials=[];
for(const species of ['iris','daisy'])for(const bed of [0,1])for(const late of [false,true])trials.push(trial(species,bed,late));
console.log(JSON.stringify({conditions:'봄에 심은 한 포기. 제철 첫날 09:00 또는 마지막 날 23:00에 잘라 45 정원초 뒤 화병에 꽂았다. 물을 따로 주지 않고 같은 기상 조건의 미채취 포기를 대조했다. 정원 하루는 240초다.',trials},null,2));
