import {randomSource} from './random-source.js';

// The sluices face the walking path on the west bank of each terrace.
export const PADDY_MUD_TOP=-.003;
export const PADDY_ANNEX={id:'riceAnnex',name:'다랑논 동쪽 곁논',x:19.2,z:-15.6,width:5,depth:2.8,bedY:.39,bankY:.75,pin:{x:15.82,z:-15.6}};
export function paddyLandLabel(phase){
  return phase==='ready'?'동쪽 곁논':phase==='owned'?'매입한 곁논 터':phase==='locked'?'동쪽 곁논':'매입할 곁논 터';
}
export const PADDY_PLOTS=[
  {id:'riceLower',name:'다랑논 아랫논',x:12,z:-15.8,width:6.4,depth:3.2,bedY:.30,bankY:.66,pin:{x:7.85,z:-15.8}},
  {id:'riceUpper',name:'다랑논 윗논',x:13.1,z:-20.7,width:6.4,depth:3.2,bedY:.99,bankY:1.35,pin:{x:8.95,z:-20.7}},
  PADDY_ANNEX,
];
export const RICE_COLS=7,RICE_ROWS=4,RICE_HILLS=RICE_COLS*RICE_ROWS;
export const RICE_BANK_HILL=RICE_COLS;

// The planter, picker and roots share the same staggered transplants.
// Coordinates stay fixed as individual hills change growth stage.
const hillPoses=PADDY_PLOTS.map((plot,slot)=>{
  const random=randomSource(301+slot);
  return Array.from({length:RICE_HILLS},(_,hill)=>{
    const col=hill%RICE_COLS,row=Math.floor(hill/RICE_COLS);
    const x=plot.x+(col+.5-RICE_COLS/2)*(plot.width-.70)/RICE_COLS+(random()-.5)*.088;
    const z=plot.z+(row+.5-RICE_ROWS/2)*(plot.depth-.52)/RICE_ROWS+(random()-.5)*.072;
    return Object.freeze({x,z,sx:.88+random()*.23,sy:.92+random()*.16,turn:random()*Math.PI*2});
  });
});
export function riceHillPose(slot,hill){return hillPoses[slot]?.[hill]??null;}
export function riceHillLabel(hill){return (Math.floor(hill/RICE_COLS)+1)+'줄 '+(hill%RICE_COLS+1)+'번째 포기';}
export const PADDY_PATH=[[3.1,-13.2],[4.62,-14.13],[6.13,-14.49],[7.85,-15.8],[8.08,-18.34],[8.95,-20.7]];
export const PADDY_WHEEL={x:10.6,z:-9.74};
export const PADDY_CISTERN={x:9.50,z:-12.47,r:.69,level:1.56};

function edgeDistance(plot,x,z){
  return Math.max(Math.abs(x-plot.x)-plot.width/2,Math.abs(z-plot.z)-plot.depth/2);
}
const ease=value=>{
  const t=Math.min(1,Math.max(0,value));
  return t*t*(3-2*t);
};
export function ricePlotAt(x,z,margin=0){
  return PADDY_PLOTS.find(plot=>edgeDistance(plot,x,z)<=margin);
}
export function annexTerrain(x,z,original){
  const d=edgeDistance(PADDY_ANNEX,x,z),p=PADDY_ANNEX;
  const grading=p.bedY-.12+(p.bankY-p.bedY+.12)*ease((d+.16)/.75);
  return grading+(original-grading)*ease((d-.94)/.56);
}
export function inPaddyAnnex(x,z,margin=0){return edgeDistance(PADDY_ANNEX,x,z)<=margin;}
export function riceTerrain(x,z,original){
  if(x<6||x>19||z< -24.8||z> -11.9)return original;
  // Recess the terrain beneath the rendered mud. Keep a level footing
  // at each sluice, then blend the path into the surrounding hillside.
  function height(plot,d){
    const bank=plot.bedY-.12+(plot.bankY-plot.bedY+.12)*ease((d+.16)/.75);
    return bank+(original-bank)*ease((d-1.03)/1.18);
  }
  const [lower,upper]=PADDY_PLOTS,lo=edgeDistance(lower,x,z),hi=edgeDistance(upper,x,z);
  const lowerY=height(lower,lo),upperY=height(upper,hi);
  return lowerY+(upperY-lowerY)*ease(.5+(lo-hi)/1.4);
}
