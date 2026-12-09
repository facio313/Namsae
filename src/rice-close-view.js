import {InstancedBufferAttribute,InstancedMesh,Vector3} from 'three';
import {RICE_HILLS} from './rice-paddy-layout.js';

const center=new Vector3(),screen=new Vector3(),eye=new Vector3();
export function nearRiceIndices(group,poses,scale,camera,pixels,last=[]){
  if(!camera?.isPerspectiveCamera)return [];
  const aim=camera.userData.plantFocusDistance>0?camera.userData.gardenPhotoFocus:null;
  const lens=camera.projectionMatrix.elements[5]*pixels*.5;
  eye.setFromMatrixPosition(camera.matrixWorld);group.getWorldPosition(center);
  if(Math.abs(eye.x-center.x)>8||Math.abs(eye.z-center.z)>7)return [];
  let best=Infinity,next=Infinity,a=-1,b=-1;
  for(let i=0;i<poses.length;i++){
    center.setFromMatrixPosition(poses[i]);center.y=.46*scale;center.applyMatrix4(group.matrixWorld);
    const saved=last.includes(i),distance=center.distanceTo(eye);
    if(distance>(saved?4.9:4.55)||lens/distance<(saved?180:205))continue;
    screen.copy(center).project(camera);
    if(screen.z< -1||screen.z>1||Math.abs(screen.x)>1.18||Math.abs(screen.y)>1.35)continue;
    let score=distance+.43*Math.abs(screen.x)+.17*Math.abs(screen.y)-(saved?.16:0);
    if(aim)score+=Math.min(3,Math.hypot(aim.x-center.x,aim.z-center.z))*3;
    if(score<best){next=best;b=a;best=score;a=i;}else if(score<next){next=score;b=i;}
  }
  return [a,b].filter(i=>i>=0);
}

export function closeRiceHills(group,field,build){
  const baseMaterial=field.material;
  let detail=null,near=[],low=[],poseStamp=-1,ageStamp=-1;
  function init(mesh,capacity){
    mesh.geometry.setAttribute('riceAge',new InstancedBufferAttribute(new Float32Array(capacity*4),4));
  }
  init(field,RICE_HILLS);
  function detailed(){
    if(detail)return detail;
    detail=new InstancedMesh(build(),baseMaterial,2);init(detail,2);
    detail.name=field.name+' 가까운 벼포기';detail.count=0;detail.visible=false;
    detail.receiveShadow=field.receiveShadow;detail.scale.copy(field.scale);group.add(detail);return detail;
  }
  function apply(mesh,indices,poses,stages,matrixDirty,ageDirty){
    mesh.count=indices.length;mesh.visible=mesh.count>0;
    if(!mesh.count)return;
    const attr=mesh.geometry.attributes.riceAge;
    for(let k=0;k<indices.length;k++){
      const i=indices[k],stage=stages[i];
      if(matrixDirty)mesh.setMatrixAt(k,poses[i]);
      if(ageDirty)attr.setXYZW(k,stage.young,stage.gold,stage.head,stage.air??1);
    }
    if(matrixDirty){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.boundingSphere.radius+=.18;}
    if(ageDirty)attr.needsUpdate=true;
  }
  const equal=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]);
  function assign(members,close,poses,stages,transformVersion,ageVersion){
    const nextNear=members.filter(i=>close.includes(i)),nextLow=members.filter(i=>!close.includes(i));
    const moved=transformVersion!==poseStamp,aged=ageVersion!==ageStamp;
    const newLow=!equal(low,nextLow),newNear=!equal(near,nextNear);
    if(moved||aged||newLow)apply(field,nextLow,poses,stages,moved||newLow,aged||newLow);
    if(aged||moved||newNear){
      const mesh=nextNear.length?detailed():detail;
      if(mesh)apply(mesh,nextNear,poses,stages,moved||newNear,aged||newNear);
    }
    low=nextLow;near=nextNear;poseStamp=transformVersion;ageStamp=ageVersion;
  }
  return {assign,detailed,displayed:i=>near.includes(i)?detail:field,meshes:()=>detail?[field,detail]:[field],scale(y){if(detail)detail.scale.y=y;},dispose(){
    if(detail){detail.removeFromParent();detail.geometry.dispose();detail.dispose();detail=null;}
  }};
}
