import {test} from 'node:test';
import assert from 'node:assert/strict';
import decode from '../src/surface-scan-worker.js';

test('ground worker transfers the oriented bitmap and the same compressed file for restoration',async t=>{
  const messages=[],blob=new Blob(['fixture'],{type:'image/webp'}),bitmap={width:896,height:896};
  globalThis.self={postMessage:(...args)=>messages.push(args)};
  globalThis.createImageBitmap=async(source,options)=>{
    assert.equal(source,blob);
    assert.deepEqual(options,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'});
    return bitmap;
  };
  t.after(()=>{delete globalThis.self;delete globalThis.createImageBitmap;});
  t.mock.method(globalThis,'fetch',async url=>{assert.equal(url,'https://local/ground-scan.webp');return {ok:true,blob:async()=>blob};});
  await decode({data:'https://local/ground-scan.webp'});
  assert.deepEqual(messages,[[{url:'https://local/ground-scan.webp',blob,bitmap},[bitmap]]]);
});
test('one unavailable ground scan reports its own URL so other pending photos can finish',async t=>{
  const sent=[];globalThis.self={postMessage:data=>sent.push(data)};t.after(()=>delete globalThis.self);
  t.mock.method(globalThis,'fetch',async()=>({ok:false,status:404}));
  await decode({data:'https://local/missing.webp'});
  assert.equal(sent[0].url,'https://local/missing.webp');assert.match(sent[0].error,/404/);assert.equal(sent[0].bitmap,undefined);
});

test('a web-served standalone garden supplies its embedded blob without a worker-origin request',async t=>{
  const photo={url:'blob:null/standalone-photo',blob:new Blob(['fixture'],{type:'image/webp'})};
  const bitmap={width:768,height:768},sent=[];
  globalThis.self={postMessage:(...args)=>sent.push(args)};
  globalThis.createImageBitmap=async blob=>{assert.equal(blob,photo.blob);return bitmap;};
  t.after(()=>{delete globalThis.self;delete globalThis.createImageBitmap;});
  t.mock.method(globalThis,'fetch',async()=>{throw Error('An opaque worker cannot open a document URL');});
  await decode({data:photo});
  assert.deepEqual(sent,[[{...photo,bitmap},[bitmap]]]);
});
