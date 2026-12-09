import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createGardenFence} from '../src/garden-fence-3d.js';
import {FENCE_LINES} from '../src/garden-fence.js';

const design=(sides,gate='plain')=>({sides,gate}),rail=Array(4).fill('rail'),open=Array(4).fill('open');
function fixture(){
  const parent=new THREE.Group(),views=createGardenFence(parent,'meadow',FENCE_LINES,(x,z)=>x*.004-z*.005,4263);
  return {parent,views,root:parent.children[0]};
}

test('open stretches cast no geometry, solid styles share a single draw and actual ray faces belong to the individual sides',()=>{
  const {views,root}=fixture();views.sync(design(rail));
  assert.equal(root.children.length,1);const fixed=root.children[0];const section=fixed.userData.fenceSelectionForFace;
  assert.equal(section(-1),null);assert.equal(section(fixed.geometry.index.count/3),null);
  const all=new Set();for(let i=0;i<fixed.geometry.index.count/3;i++)all.add(section(i));
  assert.deepEqual([...all],[0,1,2,3]);
  views.sync(design(['board','open','wattle','open'],'arbor'));const replacement=root.children[0];
  assert.notEqual(fixed,replacement);assert.equal(fixed.parent,null);
  const reached=new Set();for(let i=0;i<replacement.geometry.index.count/3;i++)reached.add(replacement.userData.fenceSelectionForFace(i));
  assert.deepEqual([...reached],[0,2,'gate']);assert.equal(replacement.geometry.attributes.fibre.count,replacement.geometry.attributes.position.count);
  views.sync(design(open));assert.equal(root.children.length,0);views.dispose();
});

test('paired doors start open for an arriving player, swing north clear of beds and do not close in the entrance',()=>{
  const {views,parent,root}=fixture();views.sync(design(rail,'swing'));const left=root.children[1],right=root.children[2];
  const rest=left.rotation.y;views.update(.016,0,{x:-.32,z:-2.24},{});
  assert.ok(left.rotation.y>rest+1.42&&right.rotation.y<rest-1.42);
  parent.updateMatrixWorld(true);
  for(const leaf of [left,right]){
    assert.equal(leaf.userData.fenceSelection,'gate');const b=new THREE.Box3().setFromObject(leaf);
    assert.ok(b.min.z<-3.77&&b.max.z<-1.90);assert.ok(b.max.x<-1.5||b.min.x>.85);
  }
  const g=left.geometry;for(let i=0;i<60;i++)views.update(1/60,i/60,{x:-.33,z:1.52},{});
  assert.equal(left.geometry,g);assert.ok(left.rotation.y>rest+1.42);
  for(let i=0;i<240;i++)views.update(1/60,1+i/60,{x:-.33,z:4.1},{});
  assert.ok(Math.abs(left.rotation.y-rest)<.002);views.dispose();
});

test('renaming keeps timber and door geometry, removes the plaque when blank and releases each owned resource once',()=>{
  const {views,root,parent}=fixture(),d=design(rail,'arbor');
  views.sync(d,'우리 밭');const timber=root.children[0],label=root.getObjectByName('정원 이름 문패'),events=new Map();
  function track(object){object.traverse(n=>{for(const item of [n.geometry,n.material])if(item&&!events.has(item)){
    events.set(item,0);item.addEventListener('dispose',()=>events.set(item,events.get(item)+1));
  }});}
  track(root);views.sync(d,'바닷바람이 스치는 이른 아침 텃밭');assert.equal(root.children[0],timber);assert.equal(label.parent,null);
  track(root);const next=root.getObjectByName('정원 이름 문패');views.sync(d,'바닷바람이 스치는 이른 아침 텃밭');assert.equal(next,root.getObjectByName('정원 이름 문패'));
  views.sync(d,'');assert.equal(root.children.length,1);
  views.dispose();views.dispose();assert.equal(parent.children.length,0);for(const n of events.values())assert.equal(n,1);
});
