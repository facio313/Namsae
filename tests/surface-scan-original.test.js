import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as nextTask} from 'node:timers/promises';
import {restoreScanImage,retainScanBitmap} from '../src/surface-scan-original.js';
import {loadSurfaceScan} from '../src/surface-scan-image.js';

const source='/surfaces/exposed-earth-color.webp';
test('a file document decodes its own embedded photo with the orientation used for GPU upload',async t=>{
  const url='blob:null/packed-ground',blob=new Blob(['photo'],{type:'image/webp'}),bitmap={width:8,height:8};
  globalThis.location=new URL('file:///garden.html');
  globalThis.document={baseURI:location.href};
  globalThis.createImageBitmap=async(file,options)=>{
    assert.equal(file,blob);
    assert.deepEqual(options,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
    return bitmap;
  };
  t.after(()=>{delete globalThis.location;delete globalThis.document;delete globalThis.createImageBitmap;});
  t.mock.method(globalThis,'fetch',async requested=>{assert.equal(requested,url);return {blob:async()=>blob};});
  let texture;
  await new Promise((resolve,reject)=>{texture=loadSurfaceScan(url,resolve,reject);});
  assert.equal(texture.image,bitmap);
  texture.dispose();
});

test('a failed blob URL uses the original URL once and revokes the temporary location',async t=>{
  const revoked=[];
  t.mock.method(URL,'createObjectURL',()=> 'blob:example');
  t.mock.method(URL,'revokeObjectURL',url=>revoked.push(url));
  const calls=[],image={width:768};
  const loader={async loadAsync(url){calls.push(url);if(url.startsWith('blob:'))throw Error('blocked blob URL');return image;}};
  assert.equal(await restoreScanImage(loader,{},source),image);
  assert.deepEqual(calls,['blob:example',source]);assert.deepEqual(revoked,['blob:example']);
});
test('an unavailable object URL factory still loads the original photo',async t=>{
  t.mock.method(URL,'createObjectURL',()=>{throw Error('unavailable');});
  const calls=[];assert.equal(await restoreScanImage({loadAsync:url=>{calls.push(url);return 42;}},{},source),42);
  assert.deepEqual(calls,[source]);
});
test('the first upload drops its bitmap only after a valid restoration source is available',async()=>{
  let closed=0,resolve;
  const bitmap={width:768,close(){closed++;}},texture={image:bitmap};
  retainScanBitmap(texture,bitmap,()=>new Promise(yes=>{resolve=yes;}));
  texture.onUpdate();
  assert.equal(texture.image,bitmap);assert.equal(closed,0);assert.equal(texture.onUpdate,null);
  const image={width:768};resolve(image);await nextTask();
  assert.equal(texture.image,image);assert.equal(closed,1);
});
test('failed originals leave a valid bitmap usable by new renderers',async t=>{
  const log=t.mock.method(console,'warn',()=>{}),bitmap={width:768,close(){assert.fail('closed a needed source');}},texture={image:bitmap};
  retainScanBitmap(texture,bitmap,async()=>{throw Error('unavailable original');});
  texture.onUpdate();await nextTask();assert.equal(log.mock.callCount(),1);assert.equal(texture.image,bitmap);assert.equal(texture.onUpdate,null);
});
