import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,InstancedMesh,Matrix4,Mesh,MeshStandardMaterial} from 'three';
import {createNativeOrganMasks} from '../src/plant-organ-masks.js';

function shaderOf(material){
  const shader={uniforms:{},vertexShader:'#include <project_vertex>'};
  material.onBeforeCompile(shader);
  return shader;
}
test('instance and crown masks update their own colour and shadow uniforms without recompiling the batch',()=>{
  const g=new BoxGeometry(),base=new MeshStandardMaterial();
  const a=new InstancedMesh(g,base,3),b=new InstancedMesh(g,base,2),c=new Mesh(g,base);
  const at=x=>new Matrix4().makeTranslation(x,0,-2.5);
  const masks=createNativeOrganMasks();
  const collect=(xs,range)=>masks.collect([{parts:[...xs.map(x=>({mesh:a,instance:at(x)})),
    {mesh:b,instance:at(8)},{mesh:c,range}]}]);
  collect([1.123456789],[3,13]);
  let first,depth,aColor,aDepth,bColor,cColor,cDepth;
  masks.during(()=>{
    first=a.material;depth=a.customDepthMaterial;
    aColor=shaderOf(first);aDepth=shaderOf(depth);bColor=shaderOf(b.material);
    cColor=shaderOf(c.material);cDepth=shaderOf(c.customDepthMaterial);
    assert.notEqual(first,b.material);
    assert.equal(aColor.uniforms.fieldHills.value[0],Math.fround(1.123457));
    assert.equal(bColor.uniforms.fieldHills.value[0],8);
    assert.deepEqual([...cColor.uniforms.fieldSpans.value.slice(0,2)],[3,13]);
  });
  assert.equal(a.material,base);assert.equal(a.customDepthMaterial,undefined);
  collect([2,4,4],[7,21]);
  masks.during(()=>{
    assert.equal(a.material,first);assert.equal(a.customDepthMaterial,depth);
    for(const shader of [aColor,aDepth]){
      assert.equal(shader.uniforms.fieldHillCount.value,2);
      assert.deepEqual([...shader.uniforms.fieldHills.value.slice(0,4)],[2,-2.5,4,-2.5]);
    }
    for(const shader of [cColor,cDepth])assert.deepEqual([...shader.uniforms.fieldSpans.value.slice(0,2)],[7,21]);
  });
  let disposed=0;first.addEventListener('dispose',()=>disposed++);
  masks.collect([{parts:[{mesh:a,instance:at(4)},{mesh:a}]}]);
  assert.equal(disposed,1);
  assert.throws(()=>masks.during(()=>{assert.equal(a.visible,false);throw Error('draw failed');}),/draw failed/);
  assert.equal(a.visible,true);assert.equal(a.material,base);
  masks.dispose();g.dispose();base.dispose();a.dispose();b.dispose();
});
