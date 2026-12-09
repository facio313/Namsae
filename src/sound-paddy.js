import { PADDY_PLOTS, PADDY_WHEEL } from './rice-paddy-layout.js';

const falloff=(distance,radius)=>Math.max(0,1-distance/radius)**1.5;

/** The wheel turns in the creek. Each sluice emits at its board on the west bank. */
export function samplePaddy(x,z,pan,plots) {
  const wheelX=PADDY_WHEEL.x-x,wheelZ=PADDY_WHEEL.z-z;
  const wheel=falloff(Math.hypot(wheelX,wheelZ),8.8);
  let sluice=0,sluicePan=0,sluiceHz=1600;
  for(const [i,site] of PADDY_PLOTS.entries()){
    const row=plots?.[i];
    if(!row || !Number.isFinite(row.water) || (row.gate!=='fill' && row.gate!=='drain'))continue;
    const dx=site.x-site.width/2-.12-x,dz=site.z-z;
    const distance=Math.hypot(dx,dz);
    if(distance>=4.7)continue;
    const water=Math.max(0,Math.min(1,row.water));
    const filling=row.gate==='fill';
    // A flooded inlet still has a thin overflow. An empty outlet is silent.
    const flow=filling?.16+.84*Math.sqrt(1-water):water**.72;
    const level=flow*falloff(distance,4.7);
    if(level<=sluice)continue;
    sluice=level;sluicePan=pan(dx,dz);
    sluiceHz=filling?1540+water*1650:880+water*540;
  }
  return wheel>0||sluice>0?{wheel,wheelPan:pan(wheelX,wheelZ),sluice,sluicePan,sluiceHz}:null;
}
