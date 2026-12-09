import assert from 'node:assert/strict';
import fs from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {createFarm,emptyCell,plant,water,harvest,advanceFarm,getWateringPlan,getConditions,CROPS,DAY_SECONDS}=
  await import(pathToFileURL(resolve('src/farm.js')));
const {SEASON_DAYS}=await import(pathToFileURL(resolve('src/seasons.js')));
const policies=['recommended','half','full','rainOnly'];
const rows=[];
for(const {id:crop,regionId} of Object.values(CROPS))for(const season of [0,1,2,3])
for(const day of [0,3])for(const roof of [false,true])for(const revisit of [20,90]){
  const farm=createFarm();
  farm.elapsed=(season*SEASON_DAYS+day)*DAY_SECONDS;
  farm.regionId=regionId;
  const start=farm.elapsed,climate=getConditions(farm),garden=farm.regions[regionId];
  garden.greenhouseBed=roof?3:null;
  garden.beds[3]=garden.beds[3].map(()=>emptyCell());
  farm.seeds[crop]=4;
  if(CROPS[crop].discovery)farm.discoveries[crop]=true;
  const results=policies.map((policy,i)=>{
    const cell=garden.beds[3][i];
    cell.moisture=.20;
    assert.ok(plant(farm,3,i,crop).ok);
    return {policy,doses:0,ml:0,harvestAt:null};
  });
  for(let t=0;t<=DAY_SECONDS*2;t++){
    for(const [i,r] of results.entries()){
      const cell=garden.beds[3][i];
      if(r.harvestAt!==null)continue;
      if(cell.growth===1){
        assert.ok(harvest(farm,3,i).ok);r.harvestAt=t;continue;
      }
      if(t%revisit||r.policy==='rainOnly'||t===DAY_SECONDS*2)continue;
      const plan=getWateringPlan(cell,farm,'bed/'+regionId+'/3/'+i);
      if(!plan.recommendedMl)continue;
      const dose=r.policy==='full'?plan.capacityMl:r.policy==='half'?Math.max(1,Math.round(plan.recommendedMl/2)):'recommended';
      const out=water(farm,3,i,dose);
      assert.ok(out.ok,out.message);r.doses++;r.ml+=out.appliedMl;
    }
    if(t<DAY_SECONDS*2)advanceFarm(farm,1);
  }
  rows.push({crop,regionId,start,season:climate.seasonId,weather:climate.weatherId,roof,revisit,results:results.map(r=>({...r,ml:Math.round(r.ml)}))});
}
fs.writeFileSync(new URL('crop-strategies.json',import.meta.url),JSON.stringify(rows));
console.log('Conditions',rows.length,'plants',rows.length*policies.length,'all nine crops',new Set(rows.map(r=>r.crop)).size);
