import {DAY_SECONDS,getConditions,getWateringPlan} from './farm.js';
import {resolveCareSite} from './care-sites.js';
import {advanceCareSimulation,copyCareSimulation} from './plant-care-forecast.js';

// The notebook samples the actual field or pot each garden hour, including
// rain, surface seepage and the existing automatic irrigation supply.
export function forecastWaterVisit(context,key){
  const site=resolveCareSite(context,key);
  if(!site||!['bed','pot'].includes(site.address.kind))return null;
  const hour=DAY_SECONDS/24;
  let world=context,plant=site.plant;
  for(let hours=0;hours<=24;hours++){
    const climate=getConditions(world.farm,site.address.regionId);
    const visit={hours,day:climate.day,hour:climate.hour,minute:climate.minute};
    if(plant.growth>=1)return {...visit,reason:'harvest'};
    const plan=getWateringPlan(plant,world.farm,key);
    if(plan.recommendedMl)return {...visit,reason:'water',ml:plan.recommendedMl};
    if(hours===24)return {...visit,reason:'enough'};
    if(hours===0){
      world=copyCareSimulation(context,[site]);
      plant=resolveCareSite(world,key).plant;
    }
    advanceCareSimulation(world,hour);
  }
}
