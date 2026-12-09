import {coverFieldKey} from './care-address.js';
import {forCareInterval} from './plant-care-state.js';

// Each patch in a tray or glasshouse wing contributes to drying its single
// water reservoir. The plant rooted in that patch has its own growth rate.
export function forSharedSoilInterval(farm,prefix,plants,start,seconds,step){
  const state=farm.plantCare;
  if(!state||!plants.some((plant,i)=>{
    const key=prefix+i;
    return state.soils[key]||state.plants[key]||prefix.startsWith('cover/')&&state.soils[coverFieldKey(key,plant?.cropId)];
  })){
    step(seconds,null,1,0,1);
    return;
  }
  const patches=plants.map((plant,i)=>{
    const spans=[];
    let until=start;
    forCareInterval(farm,prefix+i,plant?.cropId,start,seconds,(length,factors)=>{
      until+=length;
      spans.push({until,factors});
    },{varietyId:plant?.varietyId,identity:plant?.plantedDay});
    return {spans,index:0};
  });
  let cursor=start;
  while(cursor<start+seconds){
    const current=patches.map(p=>p.spans[p.index]);
    const next=Math.min(...current.map(span=>span.until));
    const evaporation=current.reduce((sum,span)=>sum+span.factors.evaporation,0)/plants.length;
    const infiltration=current.reduce((sum,span)=>sum+span.factors.infiltration,0)/plants.length;
    const rain=current.reduce((sum,span)=>sum+span.factors.rain,0)/plants.length;
    step(next-cursor,current.map(span=>span.factors.growth),evaporation,infiltration,rain);
    for(const p of patches)if(p.spans[p.index].until===next)p.index++;
    cursor=next;
  }
}
