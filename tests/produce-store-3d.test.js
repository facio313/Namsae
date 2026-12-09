import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,MeshStandardMaterial} from 'three';
import {createProduceStoreDisplay} from '../src/produce-store-3d.js';
import {restoreProduceStore} from '../src/produce-store.js';

test('the cabinet keeps its mesh while unchanged and a green olive and a ripe olive have different fruit colours',()=>{
  const cabinet=new Group(),material=new MeshStandardMaterial(),store=restoreProduceStore(),shelf=store.gardens.coast;
  shelf.stock={'olive/green':1};
  const display=createProduceStoreDisplay(cabinet,material,store,'coast');
  const fresh=cabinet.children[0],oldGeometry=fresh.geometry;
  let disposed=0;oldGeometry.addEventListener('dispose',()=>disposed++);
  display.sync();assert.equal(cabinet.children[0],fresh);
  shelf.stock={'olive/ripe':1};shelf.revision++;display.sync();
  const ripe=cabinet.children[0];
  assert.equal(cabinet.children.length,1);assert.equal(disposed,1);
  assert.deepEqual(oldGeometry.getAttribute('position').array,ripe.geometry.getAttribute('position').array);
  assert.notDeepEqual(oldGeometry.getAttribute('color').array,ripe.geometry.getAttribute('color').array);
  ripe.geometry.dispose();material.dispose();
});
