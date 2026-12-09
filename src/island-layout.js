import {distanceToPaths} from './path-distance.js';

const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const smooth=(a,b,n)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t);};
export const ISLAND_NAME='검은모래섬';
export const ISLAND_SEA=-.66;
export const ISLAND_DOCK={x:-4.6,z:24.9,width:2.0,length:9.5,y:.57};
export const ISLAND_SPAWN={x:-4.6,z:26.0,angle:Math.PI,yaw:.08,pitch:.36,distance:11.6};
export const ISLAND_PITS=[
  {id:'isle-pit-0',name:'남쪽 돌담밭',x:-6.7,z:5.5,r:2.08,pin:{x:-6.7,z:7.95}},
  {id:'isle-pit-1',name:'동쪽 돌담밭',x:4.9,z:1,r:2.08,pin:{x:4.9,z:3.45}},
  {id:'isle-pit-2',name:'언덕 돌담밭',x:-2,z:-9.1,r:2.08,pin:{x:-2,z:-6.65}},
];
export const ISLAND_NET={x:11.4,z:-8.6,pin:{x:10.3,z:-6.6}};
export const ISLAND_LOOKOUT={x:-13.2,z:-13.35};
export const ISLAND_STATIONS=[
  {id:'isle-dock',name:'검은모래 선창',action:'파도곶으로 가는 배',x:-4.6,z:26.55},
  ...ISLAND_PITS.map(p=>({id:p.id,name:p.name,action:p.name+' 돌보기',...p.pin})),
  {id:'isle-net',name:'바람고개 안개 그물',action:'안개 그물과 물통 살펴보기',...ISLAND_NET.pin},
  {id:'isle-lookout',name:'분화구 전망대',action:'섬 날씨 살펴보기',...ISLAND_LOOKOUT},
];
export const ISLAND_PATHS=[
  [[-4.6,26],[-4.6,21.8],[-3.8,16.6],[-5.1,12.6],[-6.7,7.95]],
  [[-5.1,12.6],[-1.1,10.1],[2.4,6.0],[4.9,3.45]],
  [[2.4,6],[-.4,2.7],[-2.1,-1.9],[-2,-6.65]],
  [[4.9,3.45],[7.95,.3],[10.3,-3.2],[10.3,-6.6]],
  [[-2.1,-1.9],[-6.3,-3.7],[-9.4,-6.8],[-11.7,-10.3],[-13.2,-13.35]],
];
export const islandPathDistance=distanceToPaths(ISLAND_PATHS);
export function islandRadius(x,z){
  const a=Math.atan2(z/25,x/23);
  const shore=1+.065*Math.sin(3*a+.57)+.038*Math.cos(5*a-1.05)+.028*Math.sin(7*a+.4);
  return Math.hypot(x/23,z/25)/shore;
}
export function islandGround(x,z){
  const r=islandRadius(x,z);
  const ridge=3.85*Math.exp(-((x+13)**2/95+(z+13.5)**2/190));
  const swell=.75+.74*Math.cos((x+z*.31)*.15)*Math.sin((z+2)*.18)+ridge+.39*Math.cos(x*.32-z*.15);
  let y=-1.65+(swell+1.8)*(1-smooth(.79,1.075,r));
  const landing=(1-smooth(.82,2.05,Math.abs(x-ISLAND_DOCK.x)))*smooth(18,20.1,z)*(1-smooth(20.4,22,z));
  y+=(ISLAND_DOCK.y-.035-y)*landing;
  for(const p of ISLAND_PITS){
    const d=Math.hypot(x-p.x,z-p.z);if(d>3.25)continue;
    const base=.88+.027*(-p.z)+.009*Math.abs(p.x);
    const terrace=base-.16*(1-smooth(.86,1.85,d));
    y=terrace+(y-terrace)*smooth(1.85,3.25,d);
  }
  return y;
}
export function islandOnDock(x,z){return Math.abs(x-ISLAND_DOCK.x)<ISLAND_DOCK.width/2&&Math.abs(z-ISLAND_DOCK.z)<ISLAND_DOCK.length/2;}
export function islandFooting(x,z){
  const land=islandGround(x,z);
  return islandOnDock(x,z)?Math.max(land,ISLAND_DOCK.y):land;
}
export function islandCanWalk(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))return false;
  const side=Math.abs(x-ISLAND_DOCK.x)-ISLAND_DOCK.width*.5;
  const beside=Math.abs(z-ISLAND_DOCK.z)<ISLAND_DOCK.length*.5;
  // A boot needs space on either side of the pier. Cross onto the sand
  // where it meets the shore end instead of stepping off the raised edge.
  if(beside&&Math.abs(side)<.23&&islandGround(x,z)<ISLAND_DOCK.y-.15)return false;
  if(beside&&side<0)return true;
  if(islandRadius(x,z)>=.965||islandGround(x,z)<ISLAND_SEA+.21)return false;
  if(Math.hypot(x+14.65,z+13.75)<.62)return false;
  if(ISLAND_PITS.some(p=>Math.hypot(x-p.x,z-p.z)<p.r+.10))return false;
  if(Math.abs(x-ISLAND_NET.x)<2.5&&Math.abs(z-ISLAND_NET.z)<.60)return false;
  return true;
}
export function nearestIslandStation(x,z){
  let best=1.84,station=null;
  for(const s of ISLAND_STATIONS){const d=Math.hypot(s.x-x,s.z-z);if(d<best){best=d;station=s;}}
  return station;
}
export const ISLAND_LAYOUT={pits:ISLAND_PITS,dock:ISLAND_DOCK,net:ISLAND_NET,lookout:ISLAND_LOOKOUT,stations:ISLAND_STATIONS,paths:ISLAND_PATHS,
  seaY:ISLAND_SEA,ground:islandGround,footing:islandFooting,radius:islandRadius,pathDistance:islandPathDistance,canWalk:islandCanWalk};
