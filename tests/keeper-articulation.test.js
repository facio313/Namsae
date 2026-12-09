import assert from 'node:assert/strict';
import test from 'node:test';
import {Group,PerspectiveCamera,Vector3} from 'three';
import {createRegionKeeper} from '../src/region-keepers-3d.js';
import {gardenerMaterial,wardrobeClimate} from '../src/gardener-surface.js';

test('a restored gardener and a newly visited resident share and release the same texture generation',()=>{
  const original=gardenerMaterial(),resident=gardenerMaterial();
  const compile=material=>{
    const shader={uniforms:{},vertexShader:'',fragmentShader:''};
    material.onBeforeCompile(shader);return shader.uniforms.keeperGrain.value;
  };
  const first=compile(original);let released=0;
  first.addEventListener('dispose',()=>released++);
  assert.equal(compile(resident),first);
  original.dispose();resident.dispose();assert.equal(released,1);
  const nextKeeper=gardenerMaterial(),restored=compile(original);
  assert.notEqual(restored,first);assert.equal(compile(nextKeeper),restored);
  restored.addEventListener('dispose',()=>released++);
  original.dispose();original.dispose();assert.equal(released,1);
  nextKeeper.dispose();assert.equal(released,2);
});

test('the three working keepers retain one active skin, the same animated vertices and the same eyes across distances',()=>{
  const layer=new Group(),camera=new PerspectiveCamera();
  for(const region of ['meadow','coast','highland']){
    const keeper=createRegionKeeper(layer,region),level=keeper.object.getObjectByName('정원지기 거리별 표현');
    try{
      const [near,far]=level.levels.map(item=>item.object),eyes=keeper.object.getObjectByName('Blink');
      assert.ok(near.isSkinnedMesh&&far.isSkinnedMesh);assert.equal(near.skeleton,far.skeleton);
      assert.equal(near.material,far.material);assert.equal(near.geometry.attributes.position,far.geometry.attributes.position);
      assert.ok(far.geometry.index.count<near.geometry.index.count*.69);
      const warm=region==='coast'?1:-1,free=keeper.object.getObjectByName('Wrist '+warm);
      const before=free.getWorldPosition(new Vector3());
      for(let i=0;i<27;i++)keeper.update(1/60,{talking:true,speed:0});
      assert.ok(before.distanceTo(free.getWorldPosition(new Vector3()))>.14);assert.ok(eyes.scale.y>0);
      for(const [z,expected] of [[2,near],[12,far],[2,near]]){
        camera.position.set(0,1,z);camera.updateMatrixWorld();level.updateMatrixWorld();level.update(camera);
        assert.deepEqual([near,far].filter(mesh=>mesh.visible),[expected]);
      }
    }finally{keeper.dispose();keeper.dispose();}
    assert.equal(layer.children.length,0);
  }
});

test('night frost and rain follow the same real weather for the gardener and residents, and shelter dries their clothes',()=>{
  const c=wardrobeClimate(),winter={seasonId:'winter',temperature:-4,hour:4};
  c.set({...winter,weatherId:'clear'});assert.deepEqual(c.value.toArray(),[0,.18]);
  c.set({...winter,weatherId:'snow'},{dt:.4});
  assert.ok(c.value.y>.18&&c.value.y<.95);
  c.set({...winter,weatherId:'snow'},{inside:true,dt:.4});assert.deepEqual(c.value.toArray(),[0,0]);
  c.set({weatherId:'rain',seasonId:'summer',hour:12},{dt:.4});
  assert.ok(c.value.x>0&&c.value.x<1);assert.equal(c.value.y,0);
  const start=c.value.x;c.set({weatherId:'clear',seasonId:'summer',hour:12},{dt:.4});assert.ok(c.value.x<start);
});

test('resident boots conform to the occupied slope without uploading new contact geometry while standing still',()=>{
  const layer=new Group(),keeper=createRegionKeeper(layer,'coast'),root=keeper.object,g=(x,z)=>.12*x-.05*z;
  try{
    root.position.set(2,g(2,1),1);root.rotation.y=.28;keeper.setGroundSampler(g);
    for(let i=0;i<90;i++)keeper.update(1/60,{speed:0,working:false});
    const shadow=root.getObjectByName('장화 밑의 접촉 그림자'),pos=shadow.geometry.attributes.position,version=pos.version;
    const v=new Vector3();
    for(let i=0;i<pos.count;i+=11){
      shadow.localToWorld(v.fromBufferAttribute(pos,i));assert.ok(Math.abs(v.y-g(v.x,v.z)-.0036)<.001);
    }
    for(let i=0;i<90;i++)keeper.update(1/60,{speed:0});
    assert.equal(pos.version,version);
    for(let i=0;i<25;i++)keeper.update(1/60,{moving:true,speed:1.3});
    assert.ok(pos.version>version);keeper.setGroundSampler(null);assert.equal(root.getObjectByName('장화 밑의 접촉 그림자'),undefined);
  }finally{keeper.dispose();}
});

test('each resident plants its own skinned boot across stone edges',()=>{
  const layer=new Group(),v=new Vector3(),ground=(x,z)=>Math.floor((z+.42*x)*3.3)%2===0?.026:0;
  for(const region of ['meadow','coast','highland']){
    const keeper=createRegionKeeper(layer,region),root=keeper.object;
    try{
      const skin=root.getObjectByName('정원지기 거리별 표현').levels[0].object;
      const {position,skinIndex}=skin.geometry.attributes,soles=[];
      for(let i=0;i<position.count;i++){
        if(Math.abs(position.getY(i))>.00005)continue;
        const index=skinIndex.getX(i),bone=skin.skeleton.bones[index];
        if(!bone.name.startsWith('Boot '))continue;
        const local=new Vector3().fromBufferAttribute(position,i).applyMatrix4(skin.skeleton.boneInverses[index]);
        soles.push({bone,local});
      }
      assert.ok(soles.length>20);keeper.setGroundSampler(ground);
      for(let i=0;i<195;i++){
        const speed=i<20?0:.78;
        root.position.z+=speed/60;root.position.y=ground(root.position.x,root.position.z);
        keeper.update(1/60,{moving:!!speed,speed});root.updateMatrixWorld(true);
        for(const {bone,local} of soles){
          v.copy(local).applyMatrix4(bone.matrixWorld);
          assert.ok(v.y-ground(v.x,v.z)>-.0005,region+' tread went through a stone edge');
        }
      }
    }finally{keeper.dispose();}
  }
});
