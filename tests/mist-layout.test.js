import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {findPath,clearSegment} from '../src/navigation.js';
import {createMistLandscape} from '../src/mist-landscape.js';
import {MIST_BEDS,MIST_BRIDGES,MIST_SPAWN,MIST_STATIONS,MIST_STREAMS,mistCanWalk,mistChannelX,mistEarthHeight,mistGround,mistSurface} from '../src/mist-layout.js';

test('gardeners can reach each station and can cross the branching stream only on a bridge',()=>{
  for(const station of MIST_STATIONS){
    assert.ok(mistCanWalk(station.x,station.z),station.id);
    let at=MIST_SPAWN;const route=findPath(at,station,mistCanWalk);
    assert.ok(route.length,station.id);assert.deepEqual(route.at(-1),station);
    for(const p of route){assert.ok(clearSegment(at,p,mistCanWalk));at=p;}
  }
  for(const b of MIST_BEDS){
    assert.equal(mistCanWalk(b.x,b.z),false);
    assert.equal(mistCanWalk(b.pin.x,b.pin.z),true);
    assert.equal(mistEarthHeight(b.x,b.z),b.y-.21);
  }
  for(const [index,z] of [[0,-12.3],[1,-4],[1,7.32],[2,-1.6],[2,11]]){
    const x=mistChannelX(MIST_STREAMS[index],z);
    assert.equal(mistSurface(x,z),'water');assert.equal(mistCanWalk(x,z),false);
  }
  for(const b of MIST_BRIDGES){
    assert.equal(mistSurface(b.x,b.z),'wood');assert.ok(mistCanWalk(b.x,b.z));
    for(const side of [-1,1]){
      const d=b.length*.5*side,x=b.x+d*Math.cos(b.angle),z=b.z+d*Math.sin(b.angle);
      assert.ok(Math.abs(mistEarthHeight(x,z)-b.y)<.06,'gentle bank approaches');
    }
  }
  for(const [x,z] of [[0,-18],[-19,5],[5,25],[NaN,8]])assert.equal(mistCanWalk(x,z),false);
});

test('both approaches to a stream bridge use a bank within one step of the deck',()=>{
  const bed=MIST_STATIONS.find(s=>s.id==='mist-bed-0'),lookout=MIST_STATIONS.find(s=>s.id==='mist-lookout');
  for(const [from,to] of [[bed,lookout],[lookout,bed]]){
    const route=findPath(from,to,mistCanWalk);assert.ok(route.length);
    let here=from,wood=mistSurface(from.x,from.z)==='wood',height=mistGround(from.x,from.z),crossings=0;
    for(const point of route){
      const dx=point.x-here.x,dz=point.z-here.z,n=Math.ceil(Math.hypot(dx,dz)/.03);
      for(let i=1;i<=n;i++){
        const x=here.x+dx*i/n,z=here.z+dz*i/n,onDeck=mistSurface(x,z)==='wood',y=mistGround(x,z);
        if(onDeck!==wood){assert.ok(Math.abs(y-height)<.17);crossings++;}
        height=y;wood=onDeck;
      }
      here=point;
    }
    assert.ok(crossings>=2);
  }
});

test('visible landings and a stone step take ground picks; the screen, pool and water gate react without rebuilding geometry',()=>{
  const scene=new THREE.Scene(),land=createMistLandscape(scene),ray=new THREE.Raycaster();
  const meshes=[],geometries=new Set(),materials=new Set();
  land.object.traverse(m=>{
    if(!m.isMesh&&!m.isPoints)return;
    meshes.push(m);geometries.add(m.geometry);
    for(const mat of Array.isArray(m.material)?m.material:[m.material])materials.add(mat);
  });
  const triangles=meshes.reduce((sum,m)=>sum+(m.isPoints?0:(m.geometry.index?.count??m.geometry.attributes.position.count)/3*(m.isInstancedMesh?m.count:1)),0);
  assert.ok(meshes.length<=28&&triangles<160000,'bounded fixed landscape on a phone');
  land.object.updateMatrixWorld(true);
  for(const p of [...MIST_STATIONS,...MIST_BRIDGES]){
    ray.set(new THREE.Vector3(p.x,15,p.z),new THREE.Vector3(0,-1,0));
    const hit=ray.intersectObject(land.ground,false)[0];
    assert.ok(hit&&Math.abs(hit.point.y-mistGround(p.x,p.z))<.05,p.id??'deck');
  }
  const gate=land.object.getObjectByName('돌물꼬의 미닫이 수문'),mat=land.object.getObjectByName('갈대발 · 대숲 두둑');
  const soil=land.object.getObjectByName('강물 머금은 두둑 흙 1'),puddle=land.object.getObjectByName('물 고인 자리 1');
  const state={drain:'soft-drain',plots:[{shade:false,moisture:.32,waterlogging:0},{shade:true,moisture:1,waterlogging:.85},{shade:false,moisture:.4,waterlogging:0}]};
  land.update(0,12,{hour:13,weatherId:'rain'},state);
  const gateOpen=gate.position.y,wet=soil.material.color.r;
  assert.ok(puddle.visible);assert.equal(mat.morphTargetInfluences[0],1);
  assert.equal(land.object.getObjectByName('갈대발 · 샘안 두둑').morphTargetInfluences[0],0);
  const bed=MIST_BEDS[1],kinds=new Set(),lands=(x,z)=>{
    const hit={y:0,water:false};land.rainSurface(bed.x+x,bed.z+z,hit);return hit;
  };
  for(let i=0;i<65;i++){
    const h=lands(.41,-.82+i*.026);kinds.add(h.y>bed.y+1?'reed':'below');
  }
  assert.deepEqual([...kinds].sort(),['below','reed']);
  state.plots[1].moisture=.66;land.update(.1,12.2,{weatherId:'rain'},state);
  assert(!puddle.visible,'a drained bed loses its surface pool while roots are still waterlogged');
  state.drain='hold';state.plots[1]={shade:false,moisture:.28,waterlogging:0};
  for(let k=0;k<80;k++)land.update(.018,12+k*.018,{hour:18,weatherId:'clear'},state);
  assert.ok(mat.morphTargetInfluences[0]<.001);assert.ok(gateOpen-gate.position.y>.51);
  assert.equal(puddle.visible,false);assert.ok(soil.material.color.r>wet);
  for(const m of meshes)assert.ok(geometries.has(m.geometry));
  let freed=0;for(const resource of [...geometries,...materials])resource.addEventListener('dispose',()=>freed++);
  land.dispose();land.dispose();assert.equal(freed,geometries.size+materials.size);assert.equal(scene.children.length,0);
});

test('the five nursery treads descend underfoot while the original spring and nursery approach stay usable',async()=>{
  const [{HABITATS,NURSERY_STAIR,nurseryStairPoint,nurseryTreadY,habitatWater},{terrainHeight},{makeHabitat},{Scenery,disposeGroup}]=await Promise.all([
    import('../src/world-habitats.js'),import('../src/world-terrain.js'),import('../src/world-habitat-scene.js'),import('../src/world-geometry.js')
  ]);
  const local=new THREE.Group(),scenery=new Scenery(local),site=HABITATS.meadow,h=makeHabitat(local,scenery,'meadow',152);
  scenery.finish();assert.deepEqual(h.landmark,{id:'springNursery',...site.pin});
  const asWorld=(p)=>({x:site.cx+p.x,z:site.cz+p.z});
  assert.ok(h.canWalk(site.pin.x,site.pin.z));
  for(let i=0;i<5;i++){
    const p=asWorld(nurseryStairPoint(NURSERY_STAIR.run*(i+.5)/NURSERY_STAIR.count));
    assert.ok(Math.abs(terrainHeight('meadow',p.x,p.z)-nurseryTreadY(i))<.001);
    assert.ok(h.canWalk(p.x,p.z));
    assert.ok(Math.hypot(p.x-site.pin.x,p.z-site.pin.z)<1.9,'existing nursery action remains in reach');
  }
  const [sx,sz]=site.trail.at(-3);
  assert.ok(findPath({x:sx,z:sz},site.pin,h.canWalk).length);
  const pool=asWorld(site.pool);assert.ok(habitatWater('meadow',pool.x,pool.z));assert.equal(h.canWalk(pool.x,pool.z),false);
  const bin=asWorld({x:-1.4,z:1.85});assert.equal(h.canWalk(bin.x,bin.z),false);
  disposeGroup(local);
});
