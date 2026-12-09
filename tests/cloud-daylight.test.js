import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cloudDensity} from '../src/cloud-daylight.js';
test('the sun samples the same azimuth, height and wrapping as the visible cloud photograph',()=>{
  const width=8,height=4,pixels=new Uint8Array(width*height*4);
  pixels.fill(255,((1*width)+4)*4,((1*width)+4)*4+3);
  const u=(4.5/width)-.57,a=u*Math.PI*2,y=Math.sin((1-1.5/height)*Math.PI*.5),r=Math.sqrt(1-y*y);
  const inCloud=cloudDensity(pixels,width,height,Math.cos(a)*r,y,Math.sin(a)*r,0,.18);
  const clear=cloudDensity(pixels,width,height,-Math.cos(a)*r,y,-Math.sin(a)*r,0,.18);
  assert.ok(inCloud>.88);assert.equal(clear,0);
  assert.ok(Math.abs(cloudDensity(pixels,width,height,Math.cos(a)*r,y,Math.sin(a)*r,1/.000073,.18)-inCloud)<1e-8);
  assert.equal(cloudDensity(pixels,width,height,1,-.5,0,0,.9),0);
});
