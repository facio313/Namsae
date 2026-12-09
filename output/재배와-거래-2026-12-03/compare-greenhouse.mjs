// Compare an actual 48-coin purchase with keeping those coins, across one eight-day season.
import assert from 'node:assert/strict';
import {createFarm,emptyCell,CROPS,DAY_SECONDS,advanceFarm,getWateringPlan,plant,water,harvest} from '../../src/farm.js';
import {SEASON_DAYS} from '../../src/seasons.js';
import {restoreArchive} from '../../src/seed-archive.js';
import {setGreenhouseBed,GREENHOUSE_PRICE} from '../../src/greenhouse.js';

function seasonRun(crop,seasonIndex,interval,withWater,roof){
  const farm=createFarm(),archive=restoreArchive(),regionId=crop.regionId;
  farm.regionId=regionId;farm.elapsed=seasonIndex*SEASON_DAYS*DAY_SECONDS;
  farm.coins=GREENHOUSE_PRICE;
  const bed=farm.regions[regionId].beds[3].map(()=>({...emptyCell(),moisture:.42}));
  farm.regions[regionId].beds[3]=bed;
  farm.seeds[crop.id]=bed.length;
  if(crop.discovery)farm.discoveries[crop.id]=true;
  if(roof)assert.ok(setGreenhouseBed(farm,archive,3,null,null,{purchase:true}).ok);
  let waterMl=0,waterings=0,harvests=0,firstHarvest=null;
  const limit=SEASON_DAYS*DAY_SECONDS;
  let elapsed=0;
  while(true){
    for(const [i,cell] of bed.entries()){
      if(cell.growth===1){
        const result=harvest(farm,3,i);
        assert.ok(result.ok,result.message);harvests++;firstHarvest??=elapsed;
      }
      if(elapsed===limit)continue;
      if(!cell.cropId){
        const result=plant(farm,3,i,crop.id,'standard');
        assert.ok(result.ok,result.message);
      }
      if(withWater){
        const dose=getWateringPlan(cell,farm,'bed/'+regionId+'/3/'+i).recommendedMl;
        if(dose){
          const result=water(farm,3,i,dose);assert.ok(result.ok,result.message);
          waterings++;waterMl+=dose;
        }
      }
    }
    if(elapsed===limit)break;
    const span=Math.min(interval,limit-elapsed);
    advanceFarm(farm,span);elapsed+=span;
  }
  assert.equal(farm.coins,GREENHOUSE_PRICE*(roof?0:1)+harvests*crop.varieties.standard.value);
  return {crop:crop.id,regionId,seasonIndex,interval,withWater,roof,harvests,firstHarvest,coins:farm.coins,waterMl,waterings};
}
const rows=[];
for(const crop of Object.values(CROPS)){
  for(const season of [0,1,2,3])for(const interval of [30,90,180]){
    for(const water of [true,false])for(const roof of [false,true])rows.push(seasonRun(crop,season,interval,water,roof));
  }
}
console.log(JSON.stringify(rows));
