import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ShaderLib,Texture,TextureLoader,SRGBColorSpace,NoColorSpace,RepeatWrapping} from 'three';
import {terrainMaterial} from '../src/terrain-material.js';

test('terrain requests the six active regional scan pairs before the first shader and shares them on recompilation',t=>{
  globalThis.Image=class {};
  t.after(()=>delete globalThis.Image);
  const requests=[];
  t.mock.method(TextureLoader.prototype,'load',url=>{requests.push(url);return new Texture();});
  const garden=terrainMaterial('meadow');
  const names=['grass','litter','woodland-path','garden-track','garden-and-river-gravel','exposed-earth'];
  assert.deepEqual(requests,names.flatMap(n=>['color','surface'].map(channel=>'/surfaces/'+n+'-'+channel+'.webp')));
  function uniforms(material){
    const shader={uniforms:{},vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader};
    material.onBeforeCompile(shader);return shader.uniforms;
  }
  const first=uniforms(garden),again=uniforms(garden);
  const coast=terrainMaterial('coast'),shore=uniforms(coast);
  assert.equal(requests.length,16);
  assert.equal(shore.turfPhoto.value.name,'coastal-grass-color');
  assert.equal(shore.duffPhoto.value.name,'woodland-and-shore-color');
  assert.equal(shore.gritShape.value,first.gritShape.value);
  const highland=terrainMaterial('highland'),ridge=uniforms(highland);
  assert.equal(requests.length,18);
  assert.equal(ridge.turfPhoto.value.name,'upland-turf-color');
  assert.equal(ridge.duffPhoto.value,first.duffPhoto.value);
  for(const slot of ['turf','duff','lane','track','grit','bank']){
    for(const [suffix,space] of [['Photo',SRGBColorSpace],['Shape',NoColorSpace]]){
      const texture=first[slot+suffix].value;
      assert.equal(again[slot+suffix].value,texture);
      assert.equal(texture.colorSpace,space);assert.equal(texture.wrapS,RepeatWrapping);assert.equal(texture.wrapT,RepeatWrapping);
    }
  }
  garden.dispose();coast.dispose();highland.dispose();
});
