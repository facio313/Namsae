import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3,Matrix4} from 'three';
import {createWildlife} from '../src/ecology-wildlife.js';

const noon={hour:12,minute:0,weatherId:'clear',seasonId:'summer'};
const night={...noon,hour:22,seasonId:'spring'};

test('a nectar visitor folds its paired wings and feeds near the real blossom; flight still uses the same lens geometry',()=>{
  const scene=new Group(),wild=createWildlife(scene,'meadow'),flower={x:1,y:.7,z:2,cropId:'tomato',varietyId:'early'};
  const player=new Vector3(0,0,2),model=new Matrix4(),wing=new Matrix4(),relative=new Matrix4();
  let visiting=null;
  for(let f=1;f<650;f++){
    wild.update(.033,f*.033,player,noon,[flower],false);
    visiting=wild.observations().find(a=>a.speciesId==='bee'&&a.behavior==='visiting');
    if(visiting)break;
  }
  assert.ok(visiting);assert.equal(visiting.flowerHost.varietyId,'early');
  const {meshes,index}=wild.observationParts(visiting.id);
  meshes[0].getMatrixAt(index,model);meshes[2].getMatrixAt(index,wing);
  relative.copy(model).invert().multiply(wing);
  const end=new Vector3(.095,0,.02).applyMatrix4(relative);
  assert.ok(end.z<-.045,'right wing is swept over the abdomen on landing');
  const tongue=new Vector3(.002,-.023,.085).applyMatrix4(model);
  assert.ok(Math.abs(tongue.y-flower.y)<.007);
  for(const surface of meshes.slice(1)){
    const alpha=surface.geometry.attributes.color;
    assert.equal(alpha.itemSize,4);assert.ok(surface.material.transparent&&!surface.material.depthWrite);
    let lo=1,hi=0;for(let i=0;i<alpha.count;i++){lo=Math.min(lo,alpha.getW(i));hi=Math.max(hi,alpha.getW(i));}
    assert.ok(lo<.4&&hi>.85,'the veins stay visible across the translucent wing cells');
  }
  wild.update(.033,20,new Vector3(80,0,80),noon,[],false);
  for(const mesh of meshes)assert.ok(mesh.geometry.drawRange.count<mesh.geometry.index.count);
  wild.dispose();
});

test('night lanterns follow the underside of actual nearby fireflies and daytime keeps both layers out of view',()=>{
  const scene=new Group(),wild=createWildlife(scene,'meadow'),player=new Vector3(0,0,2);
  wild.update(.1,0,player,noon,[],false);assert.equal(scene.getObjectByName('반딧불이의 날개와 배끝'),undefined);
  wild.update(.1,3,player,night,[],false);
  const beetles=scene.getObjectByName('반딧불이의 날개와 배끝'),lights=scene.getObjectByName('Fireflies');
  assert.ok(lights.visible&&beetles.visible&&beetles.count>0);
  assert.deepEqual(new Set(beetles.geometry.attributes.fireWing.array),new Set([0,1,-1]));
  const matrix=new Matrix4(),core=new Vector3(),light=new Vector3(),positions=lights.geometry.attributes.position;
  for(let i=0;i<beetles.count;i++){
    beetles.getMatrixAt(i,matrix);core.set(0,-.003,-.042).applyMatrix4(matrix);
    let distance=Infinity;
    for(let j=0;j<positions.count;j++)distance=Math.min(distance,light.fromBufferAttribute(positions,j).distanceTo(core));
    assert.ok(distance<.00001);
  }
  wild.update(.1,4,new Vector3(60,0,60),night,[],false);assert.equal(beetles.visible,false);assert.equal(lights.visible,true);
  wild.update(.1,5,player,noon,[],false);assert.equal(beetles.visible,false);assert.equal(lights.visible,false);
  let removed=0;for(const r of [beetles,beetles.geometry,beetles.material])r.addEventListener('dispose',()=>removed++);
  wild.dispose();assert.equal(removed,3);
});
