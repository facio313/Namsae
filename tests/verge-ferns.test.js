import assert from 'node:assert/strict';
import {test} from 'node:test';
import {Group,ShaderLib} from 'three';
import {vergeFerns} from '../src/verge-ferns.js';
import {disposeGroup} from '../src/world-geometry.js';

test('near and distant fern crowns share one shader but keep their own leaf cutout and stem geometry',()=>{
  const group=new Group(),verge=vergeFerns(group);
  verge.add(0,0,0,1);
  verge.finish();
  const [near,far]=group.children[0].children;
  function shader(material){
    const {vertexShader,fragmentShader}=ShaderLib.lambert;
    const program={vertexShader,fragmentShader,uniforms:{}};
    material.onBeforeCompile(program);
    return [material.customProgramCacheKey(),program.vertexShader,program.fragmentShader];
  }
  assert.deepEqual(shader(near.material),shader(far.material));
  assert.notEqual(near.material.map,far.material.map);
  assert.deepEqual([near.material.alphaTest,far.material.alphaTest],[.32,.27]);
  const distantParts=far.geometry.getAttribute('fernPart');
  assert.equal(distantParts.count,far.geometry.getAttribute('position').count);
  assert.ok(distantParts.array.every(part=>part===0));
  const detail=near.geometry.getAttribute('fernPart').array;
  assert.equal(distantParts.array.constructor,detail.constructor);
  assert.deepEqual([...new Set(detail)].sort(),[0,1,2]);
  const indices=near.geometry.index.array;
  for(let i=0;i<indices.length;i+=3){
    assert.equal(detail[indices[i]],detail[indices[i+1]]);
    assert.equal(detail[indices[i]],detail[indices[i+2]]);
  }
  disposeGroup(group);
});
