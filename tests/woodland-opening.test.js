import assert from 'node:assert/strict';
import test from 'node:test';
import {Texture,TextureLoader} from 'three';
import {landscapeAtlas,prepareWoodlandPhotos,woodlandAtlas} from '../src/landscape-atlas.js';

test('opening reuses forest photos and skips uploads that finish after leaving the garden',async t=>{
  const requests=new Map();
  t.mock.method(TextureLoader.prototype,'load',(url,loaded,progress,failed)=>{
    const texture=new Texture();
    requests.set(url,{finish(){
      texture.image={width:4,height:4,decode:()=>Promise.resolve()};
      texture.needsUpdate=true;loaded(texture);
    },failed});
    return texture;
  });
  globalThis.Image=class {};
  t.after(()=>{delete globalThis.Image;});
  const url=new URL('https://example.test/trunk.webp'),broken=new URL('https://example.test/needles.webp');
  const trunk=woodlandAtlas(url,'tree bark',4),needles=woodlandAtlas(broken,'shoots',2);
  const meadow=landscapeAtlas(new URL('https://example.test/meadow.webp'),'meadow',2);
  assert.equal(requests.size,0);
  const original=trunk(),prepare=prepareWoodlandPhotos(),uploads=[];
  assert.deepEqual([...requests.keys()],[url.href,broken.href]);
  assert.equal(trunk(),original);
  const renderer={initTexture(texture){uploads.push(texture);}};
  let current=true;
  const waiting=prepare(renderer,()=>current);
  current=false;
  requests.get(url.href).finish();requests.get(broken.href).failed(Error('unavailable'));
  await waiting;
  assert.equal(uploads.length,0);
  await prepare(renderer,()=>true);
  assert.deepEqual(uploads,[original]);
  assert.equal(needles().version,0);
  assert.equal(meadow().name,'meadow');
  assert.equal(requests.size,3);
});
