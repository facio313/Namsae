import * as THREE from 'three';
import {fieldCultivar,NEAR_BED_DISTANCE} from './crop-inspection-tag.js';

const bounds=new THREE.Box3(),extent=new THREE.Vector3(),center=new THREE.Vector3();
const clamp=THREE.MathUtils.clamp;
export function nearbyCropFrame({player,eye,local,ground,plots,garden,nearest,runnerCups}){
  const localPart=local?.photoPart?.(player,eye);
  if(localPart)return frameGeometry(localPart,localPart.name??local.name);
  if(local?.anchor){
    const p=local.anchor,base=ground(p.x,p.z),height=Math.max(.18,p.y-base-.10);
    return {x:p.x,y:base+height*.62,z:p.z,reach:clamp(.55+height*1.25,.65,4.5),name:local.name};
  }
  if(!garden||!plots)return null;
  let chosen=null,best=Infinity;
  garden.beds.forEach((row,b)=>row.forEach((cell,c)=>{
    const plant=plots.get(b*6+c)?.mesh,runner=runnerCups?.photoAt(b,c);
    const tag=fieldCultivar(cell),mesh=runner?.mesh??plant;
    if(!mesh||!tag&&!runner)return;
    const d=Math.hypot(mesh.position.x-player.x,mesh.position.z-player.z);
    if(d>NEAR_BED_DISTANCE+.46)return;
    const score=d-(nearest?.b===b&&nearest.c===c?2:0);
    if(score<best){
      best=score;
      const sameMother=runner?.attached&&cell.cropId==='strawberry'&&cell.varietyId===runner.varietyId;
      const name=runner?.name??tag.name;
      chosen={mesh,companion:sameMother?plant:null,cell,name,runner};
    }
  }));
  if(!chosen)return null;
  const {mesh,cell,name,companion,runner}=chosen;
  const floor=!runner&&cell.cropId==='carrot'?mesh.getWorldPosition(center).y-.003:-Infinity;
  return frameGeometry({mesh,floor,companion},name);
}

function frameGeometry({mesh,floor=-Infinity,range,instance,pose,viewYaw,companion},name){
  const vertex=new THREE.Vector3();
  // Keep the current hydrated or wilted pose. A pot includes its visible
  // vessel, while buried roots and neighbouring rice hills stay outside.
  bounds.makeEmpty();
  const outlines=[];
  function trace(part){
    const position=part.geometry?.getAttribute('position');
    if(!part.isMesh||!position)return;
    const first=range?.[0]??0,last=range?.[1]??position.count;
    const points=new Float32Array((last-first)*3);let end=0;
    for(let i=first;i<last;i++){
      part.getVertexPosition(i,vertex);
      if(pose)pose(i,vertex);
      if(instance)vertex.applyMatrix4(instance);
      vertex.applyMatrix4(part.matrixWorld);
      if(vertex.y<floor)continue;
      bounds.expandByPoint(vertex);
      points[end++]=vertex.x;points[end++]=vertex.y;points[end++]=vertex.z;
    }
    if(end)outlines.push(points.subarray(0,end));
  }
  mesh.updateWorldMatrix(true,true);mesh.traverse(trace);
  if(companion){companion.updateWorldMatrix(true,true);companion.traverse(trace);}
  if(bounds.isEmpty())return null;
  bounds.getSize(extent);bounds.getCenter(center);
  return {x:center.x,y:center.y,z:center.z,reach:clamp(Math.max(extent.y*1.52,extent.x*1.29,extent.z*1.29),.52,3.9),name,outlines,viewYaw};
}

// Fit the actual leaves inside the chosen paper shape. An oblong fallen leaf
// and a tall tassel at the same distance occupy different parts of the paper.
// The photographer can still choose a tighter composition with the zoom.
export function fieldCropPhotoReach(subject,yaw,pitch,ratio,framing,minimum=.31){
  if(!subject?.outlines||!framing||ratio<=0)return subject?.reach;
  const {focal,centerX,centerY}=framing,border=.071;
  const left=Math.max(.07,centerX-border),right=Math.max(.07,1-border-centerX);
  const above=Math.max(.07,centerY-border),below=Math.max(.07,1-border-centerY);
  const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
  let reach=minimum;
  for(const points of subject.outlines)for(let i=0;i<points.length;i+=3){
    const dx=points[i]-subject.x,dy=points[i+1]-subject.y,dz=points[i+2]-subject.z;
    const flat=dx*sy+dz*cy,depth=flat*cp+dy*sp;
    const horizontal=dx*cy-dz*sy,vertical=dy*cp-flat*sp;
    const wide=Math.abs(horizontal)*focal/(ratio*(horizontal<0?left:right));
    const tall=Math.abs(vertical)*focal/(vertical>0?above:below);
    reach=Math.max(reach,depth+wide,depth+tall);
  }
  return Math.min(6,reach);
}
// A bud can be only millimetres across. Keep enough working distance for
// the near clipping plane and use the lens to reveal its surface.
export function fieldCropPhotoLens(subject,yaw,pitch,ratio,framing){
  const fitted=fieldCropPhotoReach(subject,yaw,pitch,ratio,framing,0);
  const magnification=clamp(.31/Math.max(.001,fitted),1,6);
  if(magnification===1)return {reach:fitted,magnification};
  const lens={...framing,focal:framing.focal*magnification};
  return {reach:fieldCropPhotoReach(subject,yaw,pitch,ratio,lens),magnification};
}
// Frame the face and breast lamp using the articulated keeper's current pose.
export function gardenerPortrait(keeper){
  const visor=keeper.getObjectByName('Visor and sapling'),lamp=keeper.getObjectByName('Lit chest lens');
  if(!visor||!lamp)return null;
  visor.localToWorld(center.set(0,.17,.14));lamp.getWorldPosition(extent);
  const target=extent.lerp(center,.31);
  return {kind:'gardener',x:target.x,y:target.y,z:target.z,reach:2.17};
}
export function cropOrbit(camera,subject,yaw,pitch,ground,clearance){
  center.set(subject.x,subject.y,subject.z);
  const reach=subject.reach,flat=Math.cos(pitch)*reach;
  camera.position.set(center.x+Math.sin(yaw)*flat,center.y+Math.sin(pitch)*reach,center.z+Math.cos(yaw)*flat);
  camera.position.y=Math.max(camera.position.y,ground(camera.position.x,camera.position.z)+.115);
  if(clearance){
    const length=center.distanceTo(camera.position),free=clearance(center,camera.position);
    if(free<length)camera.position.lerpVectors(center,camera.position,clamp(free/length,.18,1));
  }
  camera.lookAt(center);camera.updateMatrixWorld();
  camera.userData.gardenPhotoFocus=center;
  camera.userData.plantFocusDistance=camera.position.distanceTo(center);
}
