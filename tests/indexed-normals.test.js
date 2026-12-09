import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BufferAttribute,BufferGeometry} from 'three';
import {setIndexedNormals} from '../src/indexed-normals.js';

test('packed terrain normals match Three at shared edges, isolated vertices and degenerate faces',()=>{
  for(const Index of [Uint16Array,Uint32Array]){
    const geometry=new BufferGeometry();
    geometry.setAttribute('position',new BufferAttribute(new Float32Array([
      -.4,.5,.3, 1.3,.71,.2, -.26,1.4,1.82, 2.41,-.43,1.73, 2.9,.03,1.01,
    ]),3));
    geometry.setIndex(new BufferAttribute(new Index([0,2,1, 1,2,3, 0,1,1]),1));
    geometry.computeVertexNormals();const expected=geometry.attributes.normal.array;
    setIndexedNormals(geometry);
    assert.deepEqual(geometry.attributes.normal.array,expected);
    geometry.dispose();
  }
});
