import {careIdeal,limit} from './plant-care-catalog.js';

const ranges=new Map();
function cropLimits(cropId,varietyId){
  const key=(cropId??'')+'/'+(varietyId??'standard');
  if(ranges.has(key))return ranges.get(key);
  const ideal=id=>careIdeal(id,cropId,varietyId),temperature=ideal('temperature'),humidity=ideal('humidity');
  const result={temperature,humidity,water:cropId==='rice'?null:ideal('moisture')[1],
    drainage:cropId==='rice'?null:ideal('drainage')[0],nitrogen:ideal('nitrogen')[1],
    wind:ideal('wind')[0],pollution:ideal('pollution')[1]};
  // Only the finite game catalog needs to be cached, even when reading an
  // old save whose plant was supplied by a different game version.
  if(ranges.size<192)ranges.set(key,result);
  return result;
}
const above=(value,maximum)=>Math.max(0,value-maximum);
const below=(value,minimum)=>Math.max(0,minimum-value);
const inside=(value,band)=>limit((value-band[0])/(band[1]-band[0]),0,1);
export function cropFoliageRisk(site,soil,air,moisture,variance,withDrivers=false){
  const b=cropLimits(site.cropId,site.varietyId),s=soil.values;
  const heat=.82*above(air.temperature,b.temperature[1]),excessN=.64*above(s.nitrogen,b.nitrogen);
  const dust=.31*above(s.pollution,b.pollution),shelter=3.1*below(air.wind,b.wind);
  const humid=.92*above(air.humidity,b.humidity[1]),wet=b.water===null?0:.44*above(100*moisture,b.water);
  const clods=b.drainage===null?0:.29*below(s.drainage,b.drainage),still=4.5*below(air.wind,b.wind);
  // Standing water in a terrace is a measured flood depth. It cannot be
  // interpreted as the saturation of an upland plant's root medium.
  const pests=limit(7+variance*12+4*inside(air.temperature,b.temperature)+heat+excessN+dust+shelter,2,91);
  const disease=limit(6+(1-variance)*10+3*inside(air.humidity,b.humidity)+humid+wet+clods+still,2,94);
  if(!withDrivers)return {pests,disease};
  const rank=values=>values.filter(([,points])=>points>.1).sort((a,b)=>b[1]-a[1])
    .map(([metricId,points,bound,direction])=>({metricId,points,bound,direction}));
  return {pests,disease,drivers:{
    pests:rank([['temperature',heat,b.temperature[1],'above'],['nitrogen',excessN,b.nitrogen,'above'],
      ['pollution',dust,b.pollution,'above'],['wind',shelter,b.wind,'below']]),
    disease:rank([['humidity',humid,b.humidity[1],'above'],['moisture',wet,b.water,'above'],
      ['drainage',clods,b.drainage,'below'],['wind',still,b.wind,'below']]),
  }};
}
