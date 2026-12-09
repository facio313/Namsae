import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Raycaster,Vector3} from 'three';
import {createTrialTags} from '../src/cultivar-trial-tags.js';
import {cellPosition,insideBed} from '../src/navigation.js';

test('only planted local trial cells have labels; clearing the final entry releases the shared material',()=>{
  const layer=new Group(),tags=createTrialTags(layer);
  const a={regionId:'meadow',b:1,c:4,status:'growing'},b={...a,c:5};
  tags.sync('meadow',{});assert.equal(layer.children.length,0);
  tags.sync('meadow',{A:a,B:{...b,regionId:'coast'}});assert.equal(layer.children.length,1);
  const labelA=layer.children[0];
  tags.sync('meadow',{A:a,B:b});const [,labelB]=layer.children;
  assert.equal(labelA,layer.children[0]);assert.equal(labelA.material,labelB.material);
  assert.notEqual(labelA.geometry.attributes.position.count,labelB.geometry.attributes.position.count);
  for(const [label,slot] of [[labelA,a],[labelB,b]]){
    const at=cellPosition(slot.b,slot.c);
    assert.ok(insideBed(label.position.x,label.position.z));
    assert.ok(Math.hypot(label.position.x-at.x,label.position.z-at.z)>.50);
    assert.equal(label.castShadow,false);
    assert.deepEqual(new Raycaster(new Vector3(0,2,0),new Vector3(0,-1,0)).intersectObject(label),[]);
  }
  let geometries=0,materials=0;
  for(const label of [labelA,labelB])label.geometry.addEventListener('dispose',()=>geometries++);
  labelA.material.addEventListener('dispose',()=>materials++);
  tags.sync('meadow',{A:{...a,status:'harvested'},B:b});
  assert.deepEqual(layer.children,[labelB]);assert.deepEqual([geometries,materials],[1,0]);
  tags.sync(null,null);assert.deepEqual([geometries,materials],[2,1]);assert.equal(layer.children.length,0);
  tags.sync('meadow',{A:{...a,b:9},B:b});assert.equal(layer.children.length,1);
  assert.notEqual(layer.children[0].material,labelA.material);
  tags.dispose();tags.dispose();tags.sync('meadow',{A:a,B:b});assert.equal(layer.children.length,0);
});
