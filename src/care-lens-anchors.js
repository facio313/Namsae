import {Box3,MathUtils,Vector3} from 'three';
import {BED_CELL_SPACING} from './navigation.js';

const clamp=MathUtils.clamp,coreBottom=.031,coreHeight=.777;
// The brass ruler, camera and probe use the same physical centimetres.
export const soilCoreHeight=depth=>coreBottom+coreHeight*(1-depth);
export const soilCoreDepth=y=>clamp(1-(y-coreBottom)/coreHeight,0,1);
export const coreSize=entry=>entry.layers?.length?entry.layers.at(-1).depth[1]/(100*coreHeight):clamp(entry.radius*.82,.073,.26);
const sampleRoom={cover:.18,border:.075,case:.092,tray:.079,pot:.21,hall:.32,runner:.12,rice:.46,tree:.36,graft:.36};

export function careSoilSample(entry,yaw,depth){
  const size=coreSize(entry),root=entry.soilRoot??entry.root;
  const dir=new Vector3(Math.sin(yaw),0,Math.cos(yaw)),side=new Vector3(dir.z,0,-dir.x);
  const sampleAngle=entry.sampleYaw??yaw,sampleDir=new Vector3(Math.sin(sampleAngle),0,Math.cos(sampleAngle));
  const sampleSide=new Vector3(sampleDir.z,0,-sampleDir.x),corners=entry.bounds;
  const extent=(sampleDir.x>=0?corners.max.x-root.x:corners.min.x-root.x)*sampleDir.x+
    (sampleDir.z>=0?corners.max.z-root.z:corners.min.z-root.z)*sampleDir.z;
  const maxReach=sampleRoom[entry.site?.kind]??.56;
  const reach=Number.isFinite(entry.sampleReach)?Math.min(maxReach,entry.sampleReach):clamp(extent+size*.18,size*.66,maxReach);
  const base=entry.sampleAt?.clone()??root.clone().addScaledVector(sampleDir,reach).addScaledVector(sampleSide,size*.37);
  if(!entry.sampleAt&&entry.site?.kind==='bed'){
    // A wide crown can overhang the other row. Take the full sampling shoe
    // from this cell's soil, including along the outside planting board.
    const shoeRadius=size*.26;
    const halfX=BED_CELL_SPACING.x/2-shoeRadius,halfZ=BED_CELL_SPACING.z/2-shoeRadius;
    base.x=clamp(base.x,root.x-halfX,root.x+halfX);
    base.z=clamp(base.z,root.z-halfZ,root.z+halfZ);
  }
  if(!entry.sampleAt&&entry.soilHeight){
    const y=entry.soilHeight(base.x,base.z);if(Number.isFinite(y))base.y=y;
  }
  const looking=Number.isFinite(depth),d=looking?clamp(depth,0,1):.50;
  const center=base.clone().addScaledVector(dir,size*.022);center.y+=size*soilCoreHeight(d);
  const width=size*(looking?.52:.82),height=size*(looking?.47:1.08),thickness=size*(looking?.19:.34);
  const diagonal=new Vector3(Math.abs(side.x)*width+Math.abs(dir.x)*thickness,height,Math.abs(side.z)*width+Math.abs(dir.z)*thickness);
  return {size,base,center,box:new Box3().setFromCenterAndSize(center,diagonal)};
}
export function soilBand(depth,layers){
  if(layers?.length){
    const cm=depth*layers.at(-1).depth[1];
    return (layers.find(l=>cm<=l.depth[1])??layers.at(-1)).id;
  }
  return depth<=.22?'surface':depth<=.68?'root':'subsoil';
}
export function soilDepthOf(id,layers){
  const selected=layers?.find(l=>l.id===id);
  if(selected)return (selected.depth[0]+selected.depth[1])/(2*layers.at(-1).depth[1]);
  return ({surface:.12,root:.46,subsoil:.80})[id];
}

// A local +X vane points downwind. North in the garden is negative Z.
export const windFlowYaw=bearing=>-Math.PI/2-bearing*Math.PI/180;
