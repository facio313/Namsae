import {DAY_SECONDS,getConditions} from './farm.js';

const segment=DAY_SECONDS/8;
const initial=getConditions({elapsed:0},'meadow');
const offset=(initial.hour*60+initial.minute)*DAY_SECONDS/1440;
const clamp=n=>Math.max(0,Math.min(1,n));

/** Reconstruct recent precipitation so the ground matches after sleep or travel. */
export function groundWeather(farm,regionId) {
  const finish=Math.max(0,Math.floor(farm.elapsed));
  const first=Math.max(0,Math.floor((finish+offset-8*DAY_SECONDS)/segment)*segment-offset);
  let wetness=0,snowCover=0,t=first;
  while(t<finish) {
    const next=Math.min(finish,(Math.floor((t+offset)/segment)+1)*segment-offset);
    const span=next-t;
    const c=getConditions({elapsed:Math.floor((t+next)/2)},regionId);
    if(c.weatherId==='snow') {
      snowCover=clamp(snowCover+span/155);
      wetness=clamp(wetness+span/540);
    }else{
      const melt=Math.min(snowCover,span*Math.max(0,c.temperature+.5)/1150);
      snowCover-=melt;
      if(c.weatherId==='rain'){
        wetness=clamp(wetness+span/70+melt);
      }else{
        const drying=c.weatherId==='clear'?1:c.weatherId==='cloudy'?.65:.25;
        wetness=clamp(wetness+melt*.8-span*drying*(.5+Math.max(0,c.temperature)/25)/235);
      }
    }
    t=next;
  }
  return {wetness,snowCover};
}
