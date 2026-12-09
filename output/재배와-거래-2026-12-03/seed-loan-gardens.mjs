// node output/재배와-거래-2026-12-03/seed-loan-gardens.mjs
import assert from 'node:assert/strict';
import * as F from '../../src/farm.js';
import {createJournal,recordGardenAction} from '../../src/journal.js';
import {borrowSeed,returnSeed,seedLending} from '../../src/seed-lending.js';
import {offersFor,restoreArchive,archiveTotal,withdrawSeeds} from '../../src/seed-archive.js';
import {restoreFieldwork} from '../../src/fieldwork.js';
import * as Save from '../../src/save-game.js';
import {restoreRunners} from '../../src/strawberry-runners.js';
import {restoreBorders} from '../../src/flower-borders.js';
import {setGreenhouseBed} from '../../src/greenhouse.js';
const landmarks={meadow:'springNursery',coast:'tidePool',highland:'alpineTerrace'};
function run(region){
  let farm=F.createFarm(),journal=createJournal(),archive=restoreArchive();
  F.travel(farm,region);
  farm.coins=0;for(const key of Object.keys(farm.seeds))farm.seeds[key]=0;
  const fieldwork=restoreFieldwork(),prefs={cropId:'carrot',varietyId:'standard',tool:'plant'};
  const steps=[];let restores=0;
  function archiveAndRestore(){
    const saved=Save.exportGame({farm,fieldwork,prefs,journal,positions:{},extensions:{archive}});
    assert.ok(saved.ok,saved.message);const read=Save.parseGameFile(saved.text);assert.ok(read.ok,read.message);
    const restored=restoreArchive(read.data.extensions.archive);assert.deepEqual(restored,archive);
    farm=read.data.farm;journal=read.data.journal;archive=restored;restores++;
  }
  const growable=()=>offersFor(archive,farm,journal).filter(o=>!o.day&&F.varietyAvailable(farm,o.cropId,o.varietyId));
  for(let i=0;i<6;i++){
    if(!growable().length)assert.ok(F.discoverLocalCrop(farm,landmarks[region]).ok);
    const offer=growable()[0],crop=offer.cropId,v=offer.varietyId,b=0,c=5,initial=farm.seeds[crop];
    assert.ok(borrowSeed(archive,farm,journal,region,crop,v,seedLending(archive).revision).ok);archiveAndRestore();
    assert.ok(F.plant(farm,b,c,crop,v).ok);assert.equal(farm.seeds[crop],initial);
    const cell=farm.regions[region].beds[b][c];
    let waters=0,visits=0;
    while(cell.growth<1&&visits++<200){
      if(F.getWateringPlan(cell,farm,'bed/'+region+'/'+b+'/'+c).recommendedMl>0&&F.water(farm,b,c).ok)waters++;
      F.advanceFarm(farm,30);
    }
    assert.ok(F.harvest(farm,b,c).ok);recordGardenAction(journal,{type:'harvest',regionId:region,cropId:crop,varietyId:v});
    assert.equal(farm.seeds[crop],initial+1);
    assert.ok(returnSeed(archive,farm,journal,region,seedLending(archive).revision,true).ok);
    assert.equal(farm.seeds[crop],initial);assert.equal(archiveTotal(archive,region),i+1);
    archiveAndRestore();steps.push({species:crop,variety:v,day:F.getConditions(farm).day,seconds:farm.elapsed,waters,coins:farm.coins});
  }
  const balance=farm.coins,runners=restoreRunners(null,farm),borders=restoreBorders(null,farm);
  assert.ok(setGreenhouseBed(farm,archive,0,runners,borders).ok);
  assert.equal(farm.coins,balance);assert.equal(farm.regions[region].greenhouseBed,0);
  const first=steps[0],before=farm.seeds[first.species];
  assert.ok(withdrawSeeds(archive,farm,first.species,first.variety).ok);assert.equal(farm.seeds[first.species],before+2);
  assert.equal(withdrawSeeds(archive,farm,first.species,first.variety).ok,false);archiveAndRestore();
  return {region,steps,restores,greenhouseBed:farm.regions[region].greenhouseBed,samples:archiveTotal(archive,region),balance,returned:Object.keys(seedLending(archive).returns).length};
}
console.log(JSON.stringify({initial:'지역별 종자·지갑 0, 가까운 1번 재배상자의 비어 있는 6번 칸만 사용, 일반 게임 시계 30초마다 돌봄. 지역 발견 씨앗은 실제 모델 지급분을 보존.',results:Object.keys(landmarks).map(run)},null,2));
