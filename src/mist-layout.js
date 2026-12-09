import {distanceToPaths} from './path-distance.js';

const clamp=(v,lo=0,hi=1)=>Math.min(hi,Math.max(lo,v));
function smooth(a,b,v){const t=clamp((v-a)/(b-a));return t*t*(3-2*t);}

export const MIST_SPAWN={x:-.5,z:16.95,angle:Math.PI,yaw:.10,pitch:.31,distance:8.9};
export const MIST_BEDS=[
  ['샘안 두둑',.6,8,1.18],['대숲 두둑',-10.5,-.3,1.69],['볕바위 두둑',10.9,-4.9,1.86],
].map(([name,x,z,y],i)=>({id:'mist-bed-'+i,name,x,z,y,width:3.35,depth:2.25,angle:0,pin:{x,z:z+1.8}}));
export const MIST_STATIONS=[
  {id:'mist-entry',name:'샘가 돌계단',action:'이슬골로 돌아가기',x:-.5,z:18.65},
  ...MIST_BEDS.map(b=>({id:b.id,name:b.name,action:b.name+' 돌보기',...b.pin})),
  {id:'mist-drain',name:'돌물꼬',action:'배수 수문 살펴보기',x:4.7,z:4.8},
  {id:'mist-lookout',name:'물소리 쉼터',action:'상류 살펴보기',x:-8.35,z:-11.95},
];
// Each stream centre line runs downstream. The spring bifurcates at (-1,-9).
export const MIST_STREAMS=[
  [[-2,-17.5],[-2.4,-14],[-1.65,-11],[-1,-9]],
  [[-1,-9],[-4.4,-5.2],[-5.1,-.2],[-6.7,5.5],[-6.35,10.5],[-4.7,15.1],[-4.1,20.4],[-5.6,28]],
  [[-1,-9],[2.1,-6.5],[4.6,-3.4],[6.0,1.3],[7.25,5.9],[8.8,11.8],[10.2,18.2],[11.9,28]],
];
export const MIST_PATHS=[
  [[-.5,18.65],[-.5,16.95],[.4,13.3],[.6,9.8]],
  [[.6,9.8],[-2.0,7.7],[-2.15,3.25],[-4.0,3.0],[-7.9,1.88],[-10.5,1.5]],
  [[-10.5,1.5],[-12.6,.95],[-13.0,-3.45],[-11.0,-7.8],[-8.35,-11.95]],
  [[.6,9.8],[2.9,8.4],[3.0,6.4],[4.7,4.8]],
  [[-2.15,3.25],[.15,.8],[1.2,-2.1],[1.75,-2.95],[5.9,-5.65],[7.74,-6.2],[8.2,-3.45],[10.9,-3.1]],
];
export const MIST_BRIDGES=[
  {x:-5.86,z:2.39,angle:.275,length:4.64,width:1.66,y:1.13},
  {x:3.85,z:-4.36,angle:-.56,length:5.15,width:1.73,y:1.33},
];
export const MIST_THICKETS=[
  [-11.7,8.5,1.2],[-13.65,4.9,.92],[-14.6,-4.9,1.02],[-12.1,-10.8,.78],[-15.2,-10.3,1.28],
  [13.8,4.9,.96],[10.15,9.0,1.08],[13,-9.6,.94],[6.3,-11.5,1.2],[-.75,-6.5,.75],
];
export const MIST_FERNS=[
  [-1.9,10.4,.26],[2.9,1.35,.25],[-9.65,6.1,.24],[-9.3,-6.6,.29],[-5.5,-11.4,.25],
  [9.4,-.4,.28],[11.9,-8.65,.32],[4.15,-9.65,.24],[-7.35,12.8,.27],[5.05,14.3,.27],
];
export const MIST_STONES=[
  [-9.2,10.4,.85],[-13.3,-6.7,.56],[12.5,1.35,.74],[10.7,-10.4,.82],[-6.15,-13.9,.75],
  [-5.55,-14.85,.62],[-3.6,-14.5,.58],[1.1,-12.6,.65],[1.45,14.9,.45],[.1,-5.15,.47],
];
const bridgeAxes=MIST_BRIDGES.map(b=>({bridge:b,c:Math.cos(b.angle),s:Math.sin(b.angle)}));
const blockedCircles=[...MIST_THICKETS,...MIST_FERNS,...MIST_STONES];
export function mistChannelX(points,z){
  let i=0;
  while(i<points.length-2 && z>points[i+1][1])i++;
  const a=points[i],b=points[i+1],a0=points[Math.max(0,i-1)],b1=points[Math.min(points.length-1,i+2)];
  const dz=b[1]-a[1],u=clamp((z-a[1])/dz),u2=u*u,u3=u2*u;
  return (2*u3-3*u2+1)*a[0]+(u3-2*u2+u)*dz*(b[0]-a0[0])/(b[1]-a0[1])
    +(-2*u3+3*u2)*b[0]+(u3-u2)*dz*(b1[0]-a[0])/(b1[1]-a[1]);
}
export function mistChannelWidth(id,z){
  if(id===0)return .99+.66*(1-smooth(-16.4,-13.2,z));
  return (id===1?1.02:.96)+.13*Math.sin(.51*z+id)+.12*Math.cos(.23*z+.7);
}
// Signed horizontal distance to the wet channel. Negative lies in water.
export function mistBankDistance(x,z){
  if(z< -17.5||z>28)return Infinity;
  let d=Infinity;
  for(let j=0;j<MIST_STREAMS.length;j++){
    const path=MIST_STREAMS[j];
    if(z<path[0][1]||z>path[path.length-1][1])continue;
    d=Math.min(d,Math.abs(x-mistChannelX(path,z))-mistChannelWidth(j,z));
  }
  return d;
}
export const mistWaterY=z=>.36+(16-z)*.027;
export const mistPathDistance=distanceToPaths(MIST_PATHS);
export function mistBasinRadius(x,z){
  const a=Math.atan2((z-1.5)/21.8,x/18.6);
  return Math.hypot(x/18.6,(z-1.5)/21.8)/(1+.037*Math.sin(3*a-.6)+.043*Math.cos(5*a+1.25));
}
export function mistEarthHeight(x,z){
  const r=mistBasinRadius(x,z),bank=mistBankDistance(x,z);
  const low=.72+(16-z)*.04+.22*Math.sin(x*.36+z*.16)+.13*Math.cos(z*.45-x*.13);
  const rise=3.3*Math.exp(-((x+9)**2/43+(z+14.2)**2/32));
  const wall=(4.4+1.1*Math.sin(x*.38)+.9*Math.cos(z*.42))*smooth(.86,1.24,r);
  let y=low+rise+wall;
  // The spring pours through a notch in the rear rock, above the plunge pool.
  if(z< -16.4)y+=3.1*smooth(16.4,18.7,-z)*Math.exp(-((x+2)**2/24));
  if(bank<1.65){
    const bed=mistWaterY(z)-.25+.24*smooth(-.67,-.03,bank);
    y=bed+(y-bed)*smooth(-.035,1.55,bank);
  }
  // Erode the immediate bridge landings into low, level banks on both sides.
  for(const {bridge:b,c,s} of bridgeAxes){
    const dx=x-b.x,dz=z-b.z,u=Math.abs(dx*c+dz*s),w=Math.abs(-dx*s+dz*c);
    const blend=(1-smooth(.16,.94,Math.abs(u-b.length/2)))*(1-smooth(b.width*.48,b.width*.73,w));
    if(blend>0)y+=(b.y-.044-y)*blend;
  }
  for(const b of MIST_BEDS){
    const edge=Math.max(Math.abs(x-b.x)-b.width/2,Math.abs(z-b.z)-b.depth/2);
    if(edge<1.2)y=b.y-.21+(y-b.y+.21)*smooth(-.02,1.14,edge);
  }
  return y;
}
export function mistBridgeAt(x,z,sideMargin=0){
  for(const {bridge:b,c,s} of bridgeAxes){
    const dx=x-b.x,dz=z-b.z;
    if(Math.abs(dx*c+dz*s)<=b.length*.5 && Math.abs(-dx*s+dz*c)<=b.width*.5+sideMargin)return b;
  }
  return null;
}
export function mistBridgeHeight(b,u){return b.y+.105*Math.cos(Math.PI*u/b.length);}
export function mistStepHeight(x,z){
  if(Math.abs(x+.5)>1.42||z<17.2||z>=20.45)return null;
  return .91+.105*Math.floor((z-17.2)/.465);
}
export function mistGround(x,z){
  const b=mistBridgeAt(x,z);
  if(b){const u=(x-b.x)*Math.cos(b.angle)+(z-b.z)*Math.sin(b.angle);return mistBridgeHeight(b,u);}
  return mistStepHeight(x,z)??mistEarthHeight(x,z);
}
export function mistSurface(x,z){
  if(mistBridgeAt(x,z))return 'wood';
  if(mistStepHeight(x,z)!==null)return 'stone';
  if(mistBankDistance(x,z)<.04)return 'water';
  return mistPathDistance(x,z)<.98?'earth':'grass';
}
export function mistCanWalk(x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z)||mistBasinRadius(x,z)>=.917)return false;
  if(z< -15.7 || z>20.3)return false;
  const nearDeck=mistBridgeAt(x,z,.23),bridge=nearDeck&&mistBridgeAt(x,z);
  if(nearDeck&&!mistBridgeAt(x,z,-.23)){
    const along=(x-nearDeck.x)*Math.cos(nearDeck.angle)+(z-nearDeck.z)*Math.sin(nearDeck.angle);
    // Enter and leave at the banks. The sides over the stream stand much
    // higher than the mud and a boot cannot step up from the channel.
    if(mistBridgeHeight(nearDeck,along)-mistEarthHeight(x,z)>.15)return false;
  }
  if(!bridge&&mistBankDistance(x,z)<.24)return false;
  for(const b of MIST_BEDS)if(Math.abs(x-b.x)<b.width/2+.14&&Math.abs(z-b.z)<b.depth/2+.14)return false;
  for(const [a,b,r] of blockedCircles)if((x-a)**2+(z-b)**2<(r+.17)**2)return false;
  if(Math.abs(x-5.9)<.54&&Math.abs(z-4.85)<.81)return false;
  const sx=x+9.82,sz=z+12.67;
  if(Math.abs(-sx*.413-sz*.911)<1.04&&Math.abs(sx*.911-sz*.413)<.50)return false;
  return true;
}
