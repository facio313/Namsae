import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {riverReflections} from '../src/river-reflections.js';
import {meadowBridge} from '../src/bridge-architecture.js';
import {BRIDGE_X,riverZ,RIVER_Y} from '../src/world-terrain.js';
import {disposeGroup,seeded} from '../src/world-geometry.js';

test('low-cost river reflections preserve the built opening, both bridge faces and each planted bank',()=>{
  const root=new THREE.Group();
  meadowBridge(root,seeded(51));
  const channel={level:RIVER_Y,bridgeX:BRIDGE_X,centre:riverZ,width:()=>1.6,height:()=>0};
  const tree={x:8,z:riverZ(8)+4.5,h:6,pine:false};
  const result=riverReflections(root,channel,[tree],{trees:['#475940','#7e9568']});
  function alpha(map,u,v){const {width,height,data}=map.image;return data[4*(Math.floor(u*width)+Math.floor(v*height)*width)+3];}
  for(const side of [0,.5]){
    const archAt=(z,y)=>alpha(result.bridge,.5+z/8,side+.5*(y+.78)/2.8);
    assert.equal(archAt(0,-.32),0,'the arch admits the reflected sky');
    assert.equal(archAt(0,.29),255,'the real keystone appears above the opening');
    assert.equal(archAt(2.54,-.31),255,'the actual pier reaches the stream');
    assert.equal(archAt(3.86,1.12),0);
  }
  const crownAt=(x,bank)=>alpha(result.bank,.5+x/78,bank+.5*(.70+6*.70)/14);
  assert.ok(crownAt(8,.5)>190);assert.equal(crownAt(8,0),0);assert.equal(crownAt(-8,.5),0);
  let disposed=0;for(const map of [result.bank,result.bridge])map.addEventListener('dispose',()=>disposed++);
  result.dispose();assert.equal(disposed,2);disposeGroup(root);
});

test('offshore water contributes its real depth past the seabed edge while river weeds retain transparency',async()=>{
  const {createGardenWater}=await import('../src/world-water.js');
  const {PALETTES}=await import('../src/world-terrain.js');
  for(const region of ['coast','meadow']){
    const group=new THREE.Group(),channel={level:RIVER_Y,bridgeX:BRIDGE_X,centre:riverZ,width:()=>1.4,height:()=>-1.18,shore:region==='coast'?()=>-17:null};
    createGardenWater(group,region,PALETTES[region],seeded(717),channel,[]);
    const river=group.getObjectByName('water'),sea=group.getObjectByName('water-offshore');
    assert.ok(!river.material.depthWrite);
    if(region==='coast'){
      assert.ok(sea.material.depthWrite);assert.ok(river.material.forceSinglePass&&sea.material.forceSinglePass);
      for(const mesh of [river,sea]){
        const {index,attributes}=mesh.geometry,u=attributes.uv;
        assert.ok(index.count>0);
        for(let j=0;j<index.count;j++){
          const i=index.getX(j);assert.ok(i<u.count);assert.equal(u.getX(i)>=2,mesh===sea);
        }
      }
    }else assert.equal(sea,undefined);
    disposeGroup(group);
  }
});

test('five exposed coastal reefs meet their measured seabed and hold continuous faces across the waterline',async()=>{
  const {addCoastalReefs,coastalReefProfiles}=await import('../src/coastal-reefs.js');
  const {HABITATS}=await import('../src/world-habitats.js');
  const {terrainHeight}=await import('../src/world-terrain.js');
  const root=new THREE.Group(),{cx,cz}=HABITATS.coast,height=(x,z)=>terrainHeight('coast',x+cx,z+cz);
  root.position.set(cx,0,cz);const stones=addCoastalReefs(root,height);root.updateMatrixWorld(true);
  const positions=stones.geometry.attributes.position,water=RIVER_Y-.018;
  for(const reef of coastalReefProfiles()){
    const top=new THREE.Raycaster(new THREE.Vector3(reef.x,6,reef.y),new THREE.Vector3(0,-1,0)).intersectObject(stones)[0];
    assert.ok(top&&top.point.y>water+reef.w*.55);
    let atFloor=false,crossings=0;
    for(let i=0;i<positions.count;i+=3){
      const x=cx+positions.getX(i),z=cz+positions.getZ(i);
      if(Math.hypot(x-reef.x,z-reef.y)>reef.z*1.75)continue;
      const y=[positions.getY(i),positions.getY(i+1),positions.getY(i+2)];
      if(Math.min(...y)<=terrainHeight('coast',x,z))atFloor=true;
      if(Math.min(...y)<water&&Math.max(...y)>water)crossings++;
    }
    assert.ok(atFloor);assert.ok(crossings>=3);
  }
  disposeGroup(root);
});

test('eroded crater has a continuous inner basin while the separate marine arch really opens through',async()=>{
  const {volcanicHorizon}=await import('../src/volcanic-lava.js');
  const group=new THREE.Group(),tide=volcanicHorizon(group,-.66);
  const rock=group.getObjectByName('수평선 너머 침식된 화산섬'),surf=group.getObjectByName('먼 화산 해안의 파도 거품');
  const camera=new THREE.PerspectiveCamera(44,1.6,.1,160);
  camera.position.set(-10.58825,6.70964,-10.12028);
  camera.lookAt(camera.position.clone().add(new THREE.Vector3(-.623487,-.129634,-.771011)));camera.updateMatrixWorld();
  const ray=new THREE.Raycaster(),forward=new THREE.Vector3(Math.sin(.91),0,-Math.cos(.91));
  const high=rock.geometry.attributes.position.count;
  for(const small of [true,false]){
    rock.userData.setSceneryLight(small);
    if(small)assert.ok(rock.geometry.attributes.position.count<high*.52);
    ray.far=120;ray.setFromCamera(new THREE.Vector2(.68*2-1,1-.516*2),camera);
    const crater=ray.intersectObject(rock)[0];assert.ok(crater&&crater.point.y>-.66);
    ray.far=12;ray.set(new THREE.Vector3(-45,1.2,34).addScaledVector(forward,-6),forward);
    assert.equal(ray.intersectObject(rock).length,0);
    ray.ray.origin.y=3.86;assert.ok(ray.intersectObject(rock).length>0);
  }
  assert.ok(surf.geometry.index.count>300);
  for(let i=0;i<surf.geometry.attributes.position.count;i++)assert.ok(Math.abs(surf.geometry.attributes.position.getY(i)+.628)<1e-5);
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
  surf.material.onBeforeCompile(shader);tide(181,'rain',.32);
  assert.equal(shader.uniforms.squall.value,1);assert.equal(shader.uniforms.seaDay.value,.32);
  disposeGroup(group);
});
