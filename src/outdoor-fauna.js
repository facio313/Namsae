import * as THREE from 'three';
import {makeMaterial} from './model-form.js';
import {faunaPerch} from './fauna-perch.js';
import {disposeGroup} from './world-geometry.js';
import {fitFaunaLimbs} from './fauna-anatomy.js';
import {habitatSkin} from './fauna-skin.js';
import {FROG_FOCUS_HEIGHT,treeFrog} from './fauna-frog.js';
import {LIZARD_FOCUS_HEIGHT,rockLizard} from './fauna-lizard.js';

export const OUTDOOR_HABITATS={
  mist:{speciesId:'mist-frog',name:'청개구리',x:-4.14,z:11.68},
  island:{speciesId:'island-lizard',name:'바위도마뱀',x:-4.83,z:7.28},
};
export function outdoorAnimalPresent(kind,c){
  if(!c)return false;
  if(kind==='island')return c.weatherId==='clear'&&c.phase==='day';
  if(kind==='mist')return c.weatherId==='rain'||c.weatherId==='mist'||
    (c.weatherId==='cloudy'&&(c.humidity>=88||c.wetness>=.55));
  return false;
}
export function createOutdoorFauna(scene,kind){
  if(!Object.hasOwn(OUTDOOR_HABITATS,kind))throw new Error('Unknown outdoor wildlife habitat: '+kind);
  const site=OUTDOOR_HABITATS[kind];
  const root=new THREE.Group();root.name=site.name+' 서식지';scene.add(root);
  const shelf=faunaPerch(root,kind,site),isFrog=kind==='mist',id=site.speciesId+'-0';
  const reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  const world=new THREE.Object3D(),joint=new THREE.Object3D(),instance=new THREE.Matrix4(),position=new THREE.Vector3();
  let parts=null,rigs=null,animate=null,seen=false,behavior='resting',disposed=false;
  function build(){
    const animal=isFrog?treeFrog():rockLizard(),m=makeMaterial();
    const {shapes}=animal;animate=animal.pose;rigs=[];
    m.roughness=isFrog?.53:.79;m.metalness=0;
    const bind=habitatSkin(m,isFrog);
    const labels=isFrog?['몸과 발바닥','금빛 눈과 머리','울음주머니']:['등줄과 네 다리','머리와 눈','휘어지는 꼬리'];
    const meshes=shapes.map((form,i)=>{
      const geometry=form.mesh(m,labels[i]).geometry,mesh=new THREE.InstancedMesh(geometry,m,1);
      bind(geometry);rigs.push(fitFaunaLimbs(form,geometry));
      mesh.name=site.name+' · '+labels[i];mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // The animal moves only within its perch. One conservative bound works for every joint pose.
      mesh.boundingSphere=new THREE.Sphere(new THREE.Vector3(site.x,shelf+.058,site.z),.43);
      mesh.castShadow=i===0;mesh.receiveShadow=true;root.add(mesh);return mesh;
    });
    return {meshes,index:0};
  }
  function write(i,x,y,z,rx,ry,rz,sx=1,sy=1,sz=1){
    joint.position.set(x,y,z);joint.rotation.set(rx,ry,rz,'YXZ');joint.scale.set(sx,sy,sz);joint.updateMatrix();
    instance.multiplyMatrices(world.matrix,joint.matrix);
    const mesh=parts.meshes[i];mesh.setMatrixAt(0,instance);mesh.instanceMatrix.needsUpdate=true;mesh.visible=true;
  }
  function update(_dt,time,c,player){
    if(disposed)return;
    const inRange=!player||(player.x-site.x)**2+(player.z-site.z)**2<20**2;
    const active=outdoorAnimalPresent(kind,c)&&inRange;
    if(!active){
      if(seen&&parts)for(const part of parts.meshes)part.visible=false;
      seen=false;return;
    }
    if(!parts)parts=build();
    const t=Number.isFinite(time)?time:0,still=!!reduced?.matches;
    behavior=animate(t,still,rigs,world,write,site,shelf,position);
    root.localToWorld(position);seen=true;
  }
  function visibleObservation(){
    return seen&&!disposed?[{id,speciesId:site.speciesId,name:site.name,habitatId:kind,pollinator:false,behavior,position:position.clone()}]:[];
  }
  function restingFocus(){
    const height=isFrog?FROG_FOCUS_HEIGHT:LIZARD_FOCUS_HEIGHT;
    return root.localToWorld(new THREE.Vector3(site.x,shelf+height,site.z));
  }
  return {update,getObservations:visibleObservation,restingFocus,observationParts(candidate){return seen&&candidate===id?parts:null;},
    dispose(){if(disposed)return;seen=false;disposed=true;disposeGroup(root);parts=null;rigs=null;animate=null;}};
}
