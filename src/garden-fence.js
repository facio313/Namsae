import {REGIONS} from './farm.js';

export const FENCE_LINES=[
  [[-5.8,-2.2],[-3.0,-2.15],[-2.32,-2.13]],
  [[1.65,-2.35],[5.50,-2.34],[6.38,-1.5]],
  [[-6.15,5.1],[-6.2,2.1],[-6.32,1.2]],
  [[3.0,6.3],[5.6,6.3],[6.38,5.22]],
];
// A fence design changes the material and opening of these fixed runs.
const fenceClearanceSquared=.035;
const fenceBounds=FENCE_LINES.map(line=>{
  const pad=Math.sqrt(fenceClearanceSquared),xs=line.map(p=>p[0]),zs=line.map(p=>p[1]);
  return {left:Math.min(...xs)-pad,right:Math.max(...xs)+pad,near:Math.min(...zs)-pad,far:Math.max(...zs)+pad};
});
export const FENCE_SIDES=['북서쪽','북동쪽','서쪽','남동쪽'];
export const FENCE_STYLES={rail:'두 줄 난간',wattle:'버들 엮음',board:'널판 담장',open:'트인 길'};
export const GATE_STYLES={plain:'열린 입구',arbor:'덩굴 아치',swing:'두짝문'};
export const GARDEN_GATE={id:'gardenGate',name:'텃밭 문패',action:'내 텃밭 울타리 꾸미기',x:.76,z:-3.68};
const own=(list,key)=>typeof key==='string'&&Object.hasOwn(list,key);
const standard=()=>({sides:['rail','rail','rail','rail'],gate:'plain'});

const starterSides={meadow:['rail','board','wattle','rail'],coast:['wattle','rail','wattle','rail'],highland:['board','rail','rail','rail']};
export function restoreEnclosures(raw,{newGarden=false}={}){
  const gardens={};
  for(const id of Object.keys(REGIONS)){
    const prev=raw?.gardens?.[id],design=standard();
    if(newGarden&&!prev)design.sides=[...starterSides[id]];
    for(let i=0;i<4;i++)if(own(FENCE_STYLES,prev?.sides?.[i]))design.sides[i]=prev.sides[i];
    if(own(GATE_STYLES,prev?.gate))design.gate=prev.gate;
    gardens[id]=design;
  }
  return {version:1,gardens};
}
export function getFenceDesign(enclosures,regionId){
  if(!own(REGIONS,regionId))return null;
  const d=enclosures.gardens[regionId];
  return {sides:d.sides.slice(),gate:d.gate};
}
export function applyFenceDesign(enclosures,regionId,draft){
  if(!own(REGIONS,regionId)||!Array.isArray(draft?.sides)||draft.sides.length!==4||
    !Array.from(draft.sides).every(v=>own(FENCE_STYLES,v))||!own(GATE_STYLES,draft.gate)){
    return {ok:false,message:'울타리 네 구간과 입구 모양을 확인해 주세요.'};
  }
  enclosures.gardens[regionId]={sides:draft.sides.slice(),gate:draft.gate};
  return {ok:true,message:REGIONS[regionId].name+'의 울타리와 입구를 꾸몄어요.'};
}
function distanceBetween(x,z,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
  return (x-a[0]-dx*t)**2+(z-a[1]-dz*t)**2;
}
export function fenceSectionNear(x,z,radius=1.10){
  let best=radius*radius,at=null;
  for(const [i,line] of FENCE_LINES.entries())for(let j=1;j<line.length;j++){
    const d=distanceBetween(x,z,line[j-1],line[j]);if(d<best){best=d;at=i;}
  }
  const entrance=distanceBetween(x,z,FENCE_LINES[0].at(-1),FENCE_LINES[1][0]);
  return entrance<best?'gate':at;
}
export function fenceBlocks(design,x,z){
  // Keep the opening between the two northern sections walkable for automatic doors.
  for(let i=0;i<4;i++){
    const bounds=fenceBounds[i];
    if(x<bounds.left||x>bounds.right||z<bounds.near||z>bounds.far||design.sides[i]==='open')continue;
    const line=FENCE_LINES[i];
    for(let j=1;j<line.length;j++)if(distanceBetween(x,z,line[j-1],line[j])<fenceClearanceSquared)return true;
  }
  return false;
}

// Ray segments against a painted board panel. Low, open rails leave the view unobstructed.
function fenceRay(design,from,to,ground,raise){
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,length=Math.hypot(dx,dy,dz);
  let result=raise?0:length;
  for(let i=0;i<FENCE_LINES.length;i++){
    if(design.sides[i]!=='board')continue;
    const line=FENCE_LINES[i];
    for(let j=1;j<line.length;j++){
      const [ax,az]=line[j-1],[bx,bz]=line[j],ex=bx-ax,ez=bz-az;
      const determinant=dx*ez-dz*ex;if(Math.abs(determinant)<.0001)continue;
      const t=((ax-from.x)*ez-(az-from.z)*ex)/determinant;
      const u=((ax-from.x)*dz-(az-from.z)*dx)/determinant;
      if(t<=0||t>=1||u<0||u>1)continue;
      const floor=ground(from.x+dx*t,from.z+dz*t),y=from.y+dy*t;
      if(y>=floor-.05&&y<=floor+1.44){
        if(raise)result=Math.max(result,(floor+1.44-y)/t);
        else result=Math.min(result,Math.max(.12,t*length-.24));
      }
    }
  }
  return result;
}
export function fenceCameraDistance(design,from,to,ground){
  return fenceRay(design,from,to,ground,false);
}
// The saved wide orbit can clear the head but cross a board in front of the
// gardener's hands. Raise the eye only as far as that actual board requires.
export function fenceCameraLift(design,from,to,ground){
  return Math.min(1.9,fenceRay(design,from,to,ground,true));
}
