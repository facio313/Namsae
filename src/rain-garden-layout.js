// The first two shelves share an inlet; a third terrace joins their northern edge.
export const RAIN_GARDEN={id:'rainGarden',name:'이슬골 빗물정원',x:-3.24,z:8.92,rx:1.65,rz:1.02,pin:{x:-1.06,z:8.88}};
export const RAIN_EXTENSION={x:-3.16,z:7.72,rx:.83,rz:.72};
export const RAIN_BEDS=[
  {name:'낮은 물받이',light:'오전 볕',drainage:'빗물이 천천히 빠짐',x:-3.87,z:8.92},
  {name:'볕 드는 둑',light:'종일 볕',drainage:'물 빠짐이 빠름',x:-2.53,z:8.93},
  {name:'반그늘 돌단',light:'오후 반그늘',drainage:'중간 높이 · 보통 물빠짐',x:RAIN_EXTENSION.x,z:RAIN_EXTENSION.z}
];
export const RAIN_PATH=[[.9,11],[.18,10.06],[-.59,9.34],[RAIN_GARDEN.pin.x,RAIN_GARDEN.pin.z]];
const inside=(p,x,z,pad)=>((x-p.x)/(p.rx+pad))**2+((z-p.z)/(p.rz+pad))**2<=1;
export function inRainGarden(x,z,pad=0,expanded=false){
  return inside(RAIN_GARDEN,x,z,pad)||(expanded&&inside(RAIN_EXTENSION,x,z,pad));
}
