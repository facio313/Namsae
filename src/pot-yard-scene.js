import * as THREE from 'three';
import {createPotYard} from './pot-yard-3d.js';
import {POT_YARD,yardEdge} from './pot-yard-layout.js';
import {fitPlacementCamera} from './placement-camera-fit.js';
import {fieldCultivar} from './crop-inspection-tag.js';

export function outdoorPotYard(parent,region,ground,rows){
  const view=createPotYard(parent,region,ground),rayHits=[];
  const box=new THREE.Box3(),pos=new THREE.Vector3(),size=new THREE.Vector3(),hit=new THREE.Vector3();
  const bodyRadius=.38,standingRadius=.89;
  const marker=p=>({id:'yard-pot-'+p.id,potId:p.id,name:(p.id+1)+'번 토분'});
  function occupied(x,z){
    if(yardEdge(x,z)>1)return false;
    return rows.some(p=>p&&Math.hypot(x-p.x,z-p.z)<bodyRadius+.13);
  }
  function nearest(p){
    let best=Infinity,found=null;
    for(const pot of rows){
      if(!pot)continue;
      const d=Math.hypot(p.x-pot.x,p.z-pot.z);
      if(d<1.29&&d<best){found=pot;best=d;}
    }
    return found?marker(found):null;
  }
  // Test only actual triangles once a ray enters the row's pot-sized bounds.
  // Transparent placement marks and empty space between leaves are ignored.
  function pick(ray){
    let best=Infinity,found=null;
    for(const pot of rows){
      if(!pot)continue;
      const y=ground(pot.x,pot.z);
      box.setFromCenterAndSize(pos.set(pot.x,y+1.1,pot.z),size.set(2.3,2.3,2.3));
      if(!ray.ray.intersectBox(box,hit))continue;
      rayHits.length=0;
      const body=view.meshFor(pot.id);if(!body)continue;
      ray.intersectObject(body,true,rayHits);
      for(const h of rayHits)if(h.distance<best){best=h.distance;found=pot;}
    }
    return found?{pot:found,distance:best}:null;
  }
  function approach(pot,player,walkable){
    const angle=Math.atan2(player.z-pot.z,player.x-pot.x);
    for(const turn of [0,.52,-.52,1.05,-1.05,1.57,-1.57,2.1,-2.1,Math.PI]){
      const x=pot.x+Math.cos(angle+turn)*standingRadius,z=pot.z+Math.sin(angle+turn)*standingRadius;
      if(walkable(x,z)&&nearest({x,z})?.potId===pot.id)return {x,z};
    }
    return null;
  }
  function inspectCultivar(id){
    const pot=rows.find(row=>row?.id===id);
    const tag=fieldCultivar(pot),mesh=view.meshFor(id);
    if(!tag||!mesh)return null;
    const bounds=box.setFromObject(mesh);
    return {...tag,cropId:pot.cropId,varietyId:pot.varietyId,anchor:{x:pot.x,y:bounds.max.y+.06,z:pot.z},
      photoPart:()=>{const shell=view.meshFor(id);return shell?{mesh:shell,floor:ground(pot.x,pot.z)-.002}:null;}};
  }
  return {view,occupied,nearest,pick,approach,marker,inspectCultivar,dispose:view.dispose};
}

// North stays up while placing, so a screen tap and a compass nudge agree.
const pitch=1.32;
const yardBack=new THREE.Vector3(0,Math.sin(pitch),Math.cos(pitch));
const yardUp=new THREE.Vector3(0,Math.cos(pitch),-Math.sin(pitch));
const yardFrames=new WeakMap();
export function framePotYard(camera,ground){
  const p=POT_YARD,y=ground(p.x,p.z);
  const doc=globalThis.document;
  const w=globalThis.innerWidth||800,h=globalThis.innerHeight||w/camera.aspect;
  const view=doc?.getElementById('view')?.getBoundingClientRect()??{left:0,top:0,right:w,bottom:h,width:w,height:h};
  const card=doc?.querySelector('#pot-placer[open] .pot-placement-card')?.getBoundingClientRect();
  const key=[view.left,view.top,view.width,view.height,card?.left,card?.top,card?.width,card?.height,camera.aspect,camera.fov,camera.zoom].join('/');
  let frame=yardFrames.get(camera);
  if(!frame||frame.ground!==ground||frame.key!==key){
    const points=[];
    for(const dx of [-p.width*.5-.18,p.width*.5+.18]){
      for(const dz of [-p.depth*.5-.18,p.depth*.5+.18]){
        for(const height of [0,.72]){
          const offset=new THREE.Vector3(dx,ground(p.x+dx,p.z+dz)+height-y,dz);
          points.push({x:dx,y:offset.dot(yardUp),z:offset.dot(yardBack)});
        }
      }
    }
    const layout=fitPlacementCamera(view,card,points,camera,6.6);
    const lookAt=new THREE.Vector3(p.x+layout.x,y,p.z).addScaledVector(yardUp,layout.y);
    frame={key,ground,lookAt,position:lookAt.clone().addScaledVector(yardBack,layout.distance)};
    yardFrames.set(camera,frame);
  }
  camera.position.copy(frame.position);camera.lookAt(frame.lookAt);camera.updateMatrixWorld();
  return y;
}
