import assert from 'node:assert/strict';
import {after,before,test} from 'node:test';
import * as THREE from 'three';
import {addVolcanicLand} from '../src/volcanic-land.js';
import {ISLAND_LAYOUT as layout} from '../src/island-layout.js';

const parent=new THREE.Group();
let land;
before(()=>{land=addVolcanicLand(parent,layout);parent.updateMatrixWorld(true);});
after(()=>land.dispose());

test('the drawn sand follows the same dune heights as the player and the pier meets the landing',()=>{
  const ground=parent.getObjectByName('검은 화산 모래와 닳은 산책길');
  const p=ground.geometry.attributes.position;
  for(let i=0;i<p.count;i+=11)assert.ok(Math.abs(p.getY(i)-layout.ground(p.getX(i),p.getZ(i)))<.00001);
  const ray=new THREE.Raycaster(),down=new THREE.Vector3(0,-1,0),decks=parent.getObjectByName('scenery-box'),dock=layout.dock;
  for(const z of [dock.z-4.40,dock.z-1.95,dock.z+1.19,dock.z+4.45]){
    // A foot spans the finger-width drains between adjacent deck boards.
    const support=[-.055,0,.055].some(offset=>{
      ray.set(new THREE.Vector3(dock.x,12,z+offset),down);
      const top=ray.intersectObject(decks,false)[0];
      return top&&Math.abs(top.point.y-layout.footing(dock.x,z))<.025;
    });
    assert.ok(support);
  }
  const boat=parent.getObjectByName('밧줄에 매인 나룻배'),bounds=new THREE.Box3().setFromObject(boat),center=bounds.getCenter(new THREE.Vector3());
  assert.ok(!layout.canWalk(center.x,center.z));
  assert.ok(bounds.max.x<dock.x-dock.width/2&&bounds.min.y<layout.seaY&&bounds.max.y>layout.seaY+1.6);
});

test('all windbreak blocks stay outside plant soil and leave a visible southward entrance at each pit',()=>{
  const wall=parent.getObjectByName('돌담밭 세 곳의 바람막이 현무암'),points=wall.geometry.attributes.position,counts=[0,0,0];
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i),y=points.getY(i);
    const index=layout.pits.findIndex(p=>Math.hypot(x-p.x,z-p.z)<p.r+.07);
    assert.notEqual(index,-1);counts[index]++;
    const pit=layout.pits[index],dx=x-pit.x,dz=z-pit.z;
    assert.ok(Math.hypot(dx,dz)>1.75);assert.ok(dz<1.0||Math.abs(dx)>.74);
    assert.ok(y>layout.ground(x,z)-.030&&y<layout.ground(x,z)+.72);
  }
  assert.ok(counts.every(n=>n>2000));
});

test('fog, sea and offshore boat respond to the clock and weather without changing any geometry',()=>{
  const cloth=parent.getObjectByName('바람을 받는 안개 그물의 날실과 씨실'),net=layout.net;
  const bb=new THREE.Box3().setFromObject(cloth);
  assert.ok(bb.min.x>=net.x-2.5&&bb.max.x<=net.x+2.5&&bb.min.z>=net.z-.60&&bb.max.z<=net.z+.60);
  const objects=[];parent.traverse(o=>{if(o.isMesh)objects.push([o,o.geometry,o.geometry.attributes.position.version]);});
  land.update(.5,{hour:12,weatherId:'clear'});const light=cloth.material.uniforms.daylight.value;
  const boat=parent.getObjectByName('밧줄에 매인 나룻배'),height=boat.position.y;
  land.update(2,{hour:2,weatherId:'mist'});
  assert.ok(cloth.material.uniforms.waterBeads.value>.7);
  assert.ok(cloth.material.uniforms.daylight.value<light);assert.notEqual(boat.position.y,height);
  for(const [o,g,version] of objects){assert.equal(o.geometry,g);assert.equal(g.attributes.position.version,version);}
});

test('leaving the island disposes each furnishing, shared material and landscape geometry exactly once',()=>{
  const scene=new THREE.Group(),isle=addVolcanicLand(scene,layout),owned=new Map();
  scene.traverse(o=>{
    for(const obj of [o.geometry,o.material,o.isInstancedMesh?o:null]){
      if(!obj||owned.has(obj))continue;owned.set(obj,0);
      obj.addEventListener('dispose',()=>owned.set(obj,owned.get(obj)+1));
    }
  });
  isle.dispose();isle.dispose();isle.update(4,{weatherId:'rain'});
  assert.equal(scene.children.length,0);
  for(const count of owned.values())assert.equal(count,1);
});
