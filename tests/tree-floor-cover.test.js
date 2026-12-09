import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,Float32BufferAttribute} from 'three';
import {coverUnderTrees} from '../src/tree-floor-cover.js';

test('a crown deposits humus at the roots and leaves exposed grass, shore and traffic masks intact',()=>{
  for(const region of ['meadow','highland','coast']){
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute([0,0,0, 6,0,0, .1,0,.2, .4,0,0],3));
    const original=[.1,0,0,.18, .1,0,0,.34, 0,.83,.1,.17, .89,0,.25,.54];
    const mask=new Float32BufferAttribute(original,4);g.setAttribute('substrate',mask);
    coverUnderTrees(g,[{x:0,z:0,r:.37,h:6,species:'oak'}],region);
    assert.ok(region==='coast'?mask.getY(0)<-.90:mask.getY(0)>.90);
    assert.equal(mask.getY(1),0);if(region==='coast')assert.ok(Math.abs(mask.getY(2)-.83)<1e-6);
    assert.ok(Math.abs(mask.getX(3)-.89)<1e-6&&Math.abs(mask.getW(3)-.54)<1e-6);
  }
});
