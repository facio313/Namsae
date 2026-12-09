import assert from 'node:assert/strict';
import test from 'node:test';
import {setImmediate} from 'node:timers/promises';
import {Texture} from 'three';
import {paintGardenTexture} from '../src/garden-lettering.js';

test('signs created during font loading repaint together, preserving disposed signs',async t=>{
  let release,calls=0;
  const pending=new Promise(resolve=>{release=resolve;});
  const face={family:'"Namsae Sans"',status:'loading',async load(){
    calls++;
    await pending;this.status='loaded';return this;
  }};
  const fonts=new Set([face]);
  const previous=globalThis.document;
  globalThis.document={fonts};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});

  const signs=[new Texture(),new Texture(),new Texture()];
  const ink=[0,0,0];
  signs.forEach((sign,i)=>paintGardenTexture(sign,()=>{ink[i]++;}));
  signs[2].dispose();
  assert.deepEqual(ink,[1,1,1]);
  assert.equal(calls,1);
  release();await setImmediate();
  assert.deepEqual(ink,[2,2,1]);
  assert.deepEqual(signs.map(sign=>sign.version),[2,2,1]);
  signs[0].dispose();signs[1].dispose();
});
