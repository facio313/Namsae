import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Group,Mesh,MeshStandardMaterial,Scene,Vector3} from 'three';
import {cottageWindowCamera,placeWindowCamera} from '../src/cottage-window-view.js';
import {createCottageWindowPreparation} from '../src/cottage-window-preparation.js';

function garden(){
  const scene=new Scene(),avatar=new Group(),world={landmarks:[{id:'cottage',x:-8.27,z:-2.10}]};
  const geometry=new BoxGeometry(),material=new MeshStandardMaterial(),camera=cottageWindowCamera();
  geometry.computeBoundingSphere();placeWindowCamera(camera,'highland',-1);
  const ahead=camera.getWorldDirection(new Vector3());
  const visible=new Mesh(geometry,material),behind=visible.clone(),shared=visible.clone(),hidden=visible.clone();
  visible.position.copy(camera.position).addScaledVector(ahead,7);shared.position.copy(visible.position);
  behind.position.copy(camera.position).addScaledVector(ahead,-12);hidden.position.copy(visible.position);hidden.visible=false;
  scene.add(visible,shared,hidden,behind,avatar);scene.updateMatrixWorld(true);
  const before={},program={id:42,usedTimes:1,isReady:()=>true,getUniforms(){stats.reflected++;}};
  const info={currentProgram:{id:3},programs:new Map()},stats={compiled:[],allocated:0,disposed:0,reflected:0};
  let bound=before;const targets=new WeakSet();
  const renderer={extensions:{has:()=>true},properties:{get:()=>info},getRenderTarget:()=>bound,getActiveCubeFace:()=>2,getActiveMipmapLevel:()=>3,
    setRenderTarget(target,face,level){
      bound=target;
      if(target===before){assert.equal(face,2);assert.equal(level,3);return;}
      if(!targets.has(target)){targets.add(target);stats.allocated++;target.addEventListener('dispose',()=>stats.disposed++);}
    },
    compile(group,view,context){
      assert.equal(context,scene);assert.notEqual(bound,before);assert.equal(bound.width,1);assert.equal(bound.depthBuffer,false);
      assert.deepEqual(view.position.toArray(),camera.position.toArray());
      stats.compiled.push(...group.children);info.programs.set('linear',program);
    }
  };
  return {scene,avatar,world,stats,renderer,info,program,visible,shared,behind,hidden,dispose(){geometry.dispose();material.dispose();}};
}

test('the nearby low-quality window prepares one visible layout and leaves the renderer target and actual scene intact',()=>{
  const g=garden(),prep=createCottageWindowPreparation();
  const step=(lit=false)=>prep.update(g.renderer,g.scene,g.world,'highland',g.avatar,lit,Infinity);
  try{
    g.avatar.position.set(20,0,18);step();assert.equal(g.stats.allocated,0);
    g.avatar.position.set(-8.27,0,-2.10);const realParent=g.visible.parent;
    for(let i=0;i<8;i++)step();
    assert.equal(g.stats.compiled.length,1);assert.ok([g.visible,g.shared].includes(g.stats.compiled[0]));
    assert.equal(g.visible.parent,realParent);assert.equal(g.stats.allocated,1);assert.equal(g.stats.disposed,1);
    assert.equal(g.stats.reflected,1);
    for(let i=0;i<4;i++)step(true);
    assert.equal(g.stats.compiled.length,2);assert.equal(g.stats.disposed,2);
  }finally{prep.clear();g.dispose();}
});

test('leaving a cottage approach releases unfinished preparation and unsupported GPU drivers receive no requests',()=>{
  const g=garden(),prep=createCottageWindowPreparation();g.avatar.position.set(-8.27,0,-2.10);
  const step=()=>prep.update(g.renderer,g.scene,g.world,'highland',g.avatar,false,Infinity);
  try{
    g.program.isReady=()=>false;g.renderer.extensions.has=()=>false;
    step();assert.equal(g.stats.allocated,0);g.renderer.extensions.has=()=>true;
    for(let i=0;i<3;i++)step();
    assert.equal(g.stats.allocated,1);assert.equal(g.stats.disposed,0);
    g.avatar.position.x=20;step();assert.equal(g.stats.disposed,1);
    g.program.isReady=()=>true;step();assert.equal(g.stats.reflected,0);
    prep.clear();assert.equal(g.stats.disposed,1);
  }finally{prep.clear();g.dispose();}
});

test('a bed trip leaves window programs alone while a cottage route and free walking at its stairs can prepare them',()=>{
  const g=garden(),prep=createCottageWindowPreparation(),door=g.world.landmarks[0],bed={x:-4.2,z:-1.53};
  const stay=destination=>{for(let i=0;i<5;i++)prep.update(g.renderer,g.scene,g.world,'highland',g.avatar,false,Infinity,destination);};
  try{
    g.avatar.position.set(-3.2,0,1.7);stay(bed);assert.equal(g.stats.allocated,0);
    g.avatar.position.set(bed.x,0,bed.z);stay();assert.equal(g.stats.allocated,0);
    g.avatar.position.set(-3.2,0,1.7);stay(door);assert.equal(g.stats.allocated,1);
    g.avatar.position.set(-6.35,0,.4);stay(bed);assert.equal(g.stats.allocated,1);
    stay();assert.equal(g.stats.allocated,2);
  }finally{prep.clear();g.dispose();}
});
