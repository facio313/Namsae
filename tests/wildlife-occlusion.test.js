import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene} from 'three';
import {createGardenLighting} from '../src/garden-lighting-pass.js';

test('the lens probes the shaded world depth before post-processing, including when the destination is a photo target',()=>{
  const photo={name:'photo'},history=[];let target=photo;
  const renderer={
    extensions:{has:()=>true},capabilities:{maxSamples:4},info:{autoReset:true,reset(){}},
    getDrawingBufferSize:v=>v.set(760,460),getRenderTarget:()=>target,setRenderTarget:value=>{target=value;},
    render:(scene,camera)=>history.push({scene,camera,target}),
  };
  const lighting=createGardenLighting(renderer),garden=new Scene(),camera=new PerspectiveCamera();
  let calls=0;
  lighting.render(garden,camera,()=>{
    assert.equal(history.length,1);assert.equal(history[0].scene,garden);assert.equal(history[0].target,target);
    assert.ok(target.depthTexture?.isDepthTexture&&target.samples>0);assert.notEqual(target,photo);calls++;
  });
  assert.equal(calls,1);assert.equal(history.length,3);assert.equal(history[2].target,photo);assert.equal(target,photo);
  assert.throws(()=>lighting.render(garden,camera,()=>{throw Error('context changed');}),/context changed/);
  assert.equal(target,photo);assert.equal(renderer.info.autoReset,true);lighting.dispose();
});
