// Compare the same tree and one paid plot across one complete 32-day game year.
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,DAY_SECONDS} from '../../src/farm.js';
import {YEAR_DAYS} from '../../src/seasons.js';
import {restoreBasket} from '../../src/harvest-basket.js';
import {OLIVE,OLIVE_LAND_PRICE,workOliveTerrace,advanceOliveTerrace,restoreOliveTerrace,oliveView} from '../../src/olive-terrace.js';

function oneYear(startDay,interval,early,water){
  const farm=createFarm();farm.regionId='coast';farm.coins=OLIVE_LAND_PRICE;farm.elapsed=(startDay-1)*DAY_SECONDS;
  const tree=restoreOliveTerrace(null,farm),basket=restoreBasket(),start=farm.elapsed;
  function act(action){
    const result=workOliveTerrace(tree,farm,basket,action,tree.revision);
    assert.ok(result.ok,result.message);
  }
  act('buy');assert.equal(farm.coins,0);
  let watering=0,visits=0,firstHarvest=null;
  for(let offset=interval;offset<=YEAR_DAYS*DAY_SECONDS;offset+=interval){
    advanceFarm(farm,interval);advanceOliveTerrace(tree,farm);visits++;
    const view=oliveView(tree,farm);
    if(water&&view.canWater){act('water');watering++;}
    const {stage}=oliveView(tree,farm);
    if(stage==='ripe'||early&&stage==='green'){
      act('pick-'+stage);firstHarvest??=farm.elapsed-start;
    }
  }
  const accounted=Object.entries(tree.harvests).reduce((sum,[grade,n])=>sum+n*OLIVE.varieties[grade].unitValue,0);
  assert.equal(accounted,farm.coins);
  return {startDay,interval,goal:early?'firstAvailable':'ripe',water,visits,firstHarvest,watering,
    harvests:tree.harvests,sales:farm.coins,netAfterLand:farm.coins-OLIVE_LAND_PRICE};
}
const result=[];
for(const day of [1,9,17,25]){
  for(const interval of [30,60,120,240,480,960]){
    for(const early of [true,false])for(const water of [true,false])result.push(oneYear(day,interval,early,water));
  }
}
console.log(JSON.stringify(result,null,2));
