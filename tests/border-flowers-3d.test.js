import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,Vector3} from 'three';
import {createBorderFlowers} from '../src/border-flowers-3d.js';
import {BEDS} from '../src/navigation.js';

const bed=(flowerId,stage,growth=.68)=>({flowerId,stage,growth});

test('flower heads share the visible bloom geometry and disappear when a garden is hidden or dormant',()=>{
  const layer=new Group(),garden=createBorderFlowers(layer);
  garden.sync([]);assert.equal(layer.children.length,0);assert.deepEqual(garden.flowers(),[]);
  const initial=[bed('daisy','bloom'),bed('pink','bud'),null,bed('gentian','bloom')];
  garden.sync(initial);
  const heads=garden.flowers();assert.equal(heads.length,20);
  const bounds=new Box3().setFromObject(layer,true);
  assert.ok(heads.every(p=>bounds.containsPoint(new Vector3(p.x,p.y,p.z))));
  layer.position.set(8,.31,-5);const moved=garden.flowers();
  heads.forEach((p,i)=>{const actual=new Vector3(moved[i].x,moved[i].y,moved[i].z);
    assert.ok(actual.distanceTo(new Vector3(p.x+8,p.y+.31,p.z-5))<1e-8);});
  layer.visible=false;assert.deepEqual(garden.flowers(),[]);layer.visible=true;
  garden.sync([bed('daisy','dormant'),bed('pink','bloom')]);
  assert.equal(layer.children.length,2);assert.equal(garden.flowers().length,10);
  garden.dispose();assert.equal(layer.children.length,0);assert.deepEqual(garden.flowers(),[]);
});

test('growing within one stage reuses its geometry while stage and region changes release old meshes',()=>{
  const layer=new Group(),garden=createBorderFlowers(layer);
  garden.sync([bed('daisy','leaf',.22),bed('gentian','sprout',0)]);
  const [trough,plant]=layer.children[0].children,otherTrough=layer.children[1].children[0];
  assert.strictEqual(trough.geometry,otherTrough.geometry);
  let discarded=0,edgesDisposed=0,materialDisposed=0;
  plant.geometry.addEventListener('dispose',()=>discarded++);
  trough.geometry.addEventListener('dispose',()=>edgesDisposed++);plant.material.addEventListener('dispose',()=>materialDisposed++);
  const height=plant.scale.y;
  garden.sync([bed('daisy','leaf',.38)]);
  assert.strictEqual(plant,layer.children[0].children[1]);assert.ok(plant.scale.y>height);assert.equal(discarded,0);
  garden.sync([bed('daisy','bud')]);assert.equal(discarded,1);assert.equal(edgesDisposed,0);
  garden.sync([null,null,null,null]);assert.equal(edgesDisposed,1);assert.equal(materialDisposed,1);
  garden.dispose();garden.dispose();assert.equal(edgesDisposed,1);
});

test('all flower stages fit between the largest neighbouring kabocha leaves and the greenhouse end-post',()=>{
  const layer=new Group(),garden=createBorderFlowers(layer);
  const box=new Box3();
  // The mature pumpkin reaches x=1.8211 in the right-hand planting column.
  // The inner face of the glasshouse end-post is x=2.0325 above the bed.
  for(const id of ['daisy','pink','gentian'])for(const stage of ['sprout','leaf','bud','bloom','dormant']){
    garden.sync(BEDS.map(()=>bed(id,stage,1)));layer.updateWorldMatrix(true,true);
    for(const [i,group] of layer.children.entries()){
      box.setFromObject(group,true);
      assert.ok(box.min.x-BEDS[i][0]>1.8211&&box.max.x-BEDS[i][0]<2.0325,id+' '+stage);
      assert.ok(box.min.z-BEDS[i][1]>-.90&&box.max.z-BEDS[i][1]<.90);
      assert.ok(box.min.y>.35&&box.max.y<.87);
      assert.equal(group.children.length,2);
    }
    assert.equal(garden.flowers().length,stage==='bloom'?40:0);
  }
  garden.dispose();
});

test('mixed crowns retain distinct petals, native pollinator landings and independent visible growth',async()=>{
  const {borderCrownPosition}=await import('../src/navigation.js');
  const {careSurfaceHit}=await import('../src/care-lens-specimen.js');
  const {createCareSilhouettes}=await import('../src/care-lens-optics.js');
  const {Ray,Triangle}=await import('three');
  const layer=new Group(),garden=createBorderFlowers(layer),marks=createCareSilhouettes();
  const state={flowerId:'daisy',stage:'bloom',growth:.65,moisture:.6,crowns:[.12,.34,.79,1,.25,1,.92],crownStages:['sprout','leaf','bud','bloom','sprout','bloom','bud']};
  const sites=[0,1,2,3,4,5,6].map(crown=>({kind:'border',regionId:'meadow',bed:0,crown}));
  try{
    garden.sync([state]);layer.updateMatrixWorld(true,true);
    const entries=sites.map(s=>garden.careSpecimen(s));
    assert.equal(garden.flowers().length,4);
    for(const i of [3,5])assert.equal(garden.flowers().filter(o=>Math.abs(o.z-entries[i].root.z)<.105).length,2);
    for(const i of sites.keys()){
      const pos=borderCrownPosition(0,i,'daisy');assert(Math.hypot(entries[i].root.x-pos.x,entries[i].root.z-pos.z)<1e-7);
      const part=entries[i].parts[0];
      assert.equal(part.mesh,entries[0].parts[0].mesh);
      if(i)assert.equal(part.range[0],entries[i-1].parts[0].range[1]);
    }
    const target=entries[3],part=target.parts[0],g=part.mesh.geometry,[lo,hi]=part.organs.flowers[0];
    const indices=g.index;
    for(let n=0;n<indices.count;n+=3){
      const ids=[indices.getX(n),indices.getX(n+1),indices.getX(n+2)];if(!ids.every(v=>v>=lo&&v<hi))continue;
      const tri=new Triangle(...ids.map(i=>part.mesh.localToWorld(part.mesh.getVertexPosition(i,new Vector3()))));
      if(tri.getArea()<1e-6)continue;
      const normal=tri.getNormal(new Vector3()),mid=tri.getMidpoint(new Vector3());
      const hit=careSurfaceHit(new Ray(mid.clone().addScaledVector(normal,.0005),normal.negate()),target);
      assert.equal(hit?.part,'flower');break;
    }
    marks.sync(entries.slice(1,7),'plant');const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};
    part.mesh.material.onBeforeCompile(shader);
    assert.equal(shader.uniforms.careSpanCount.value,6);
    assert.deepEqual(shader.uniforms.careSpans.value.map(v=>v.toArray()),entries.slice(1).map(e=>e.parts[0].range));
    marks.clear();
    const young=entries[0].parts[0],other=entries[4].parts[0],rangeY=x=>[...new Set([x.range[0],x.range[1]-1])].map(i=>g.attributes.position.getY(i));
    const before=rangeY(young),same=rangeY(other);state.crowns[0]=.28;garden.sync([state]);
    assert.equal(young.mesh.geometry,g);assert.notDeepEqual(rangeY(young),before);assert.deepEqual(rangeY(other),same);
  }finally{marks.clear();garden.dispose();}
});
