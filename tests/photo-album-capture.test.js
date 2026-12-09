import assert from 'node:assert/strict';
import test from 'node:test';
import {albumDimensions,encodeAlbumPhoto,hasScenePixels,isFrameInside} from '../src/photo-album-capture.js';

function canvasDocument(t,create){
  const previous=globalThis.document;
  globalThis.document={createElement:create};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
}
test('album thumbnails retain the exact viewfinder ratios and reject partially offscreen or empty frames',()=>{
  for(const [ratio,pair]of [['16:9',[16,9]],['4:5',[4,5]],['1:1',[1,1]]]){
    for(const n of [360,319,219,112]){
      const s=albumDimensions(ratio,n);assert.ok(Math.max(s.width,s.height)<=n);
      assert.equal(s.width*pair[1],s.height*pair[0]);
    }
  }
  const view={left:8,top:17,width:800,height:600};
  assert.ok(isFrameInside({left:8,top:17,width:800,height:600},view));
  for(const f of [{left:4,top:17,width:240,height:160},{left:10,top:10,width:240,height:160},{left:480,top:90,width:431,height:300},{left:10,top:100,width:100,height:600},{left:22,top:99,width:0,height:100},{left:NaN,top:1,width:5,height:3}])assert.equal(isFrameInside(f,view),false);
  assert.throws(()=>encodeAlbumPhoto({width:320,height:240},'16:9'),/사진 비율/);
});
test('a lost scene stays out of the album and a dark but visible night scene is accepted',t=>{
  const data=new Uint8ClampedArray(8*8*4),ctx={drawImage(){},getImageData:()=>({data})};
  canvasDocument(t,()=>({getContext:()=>ctx}));
  assert.equal(hasScenePixels({width:60,height:60}),false);
  for(let i=3;i<data.length;i+=4)data[i]=255;
  assert.equal(hasScenePixels({width:60,height:60}),false);data[40]=3;
  assert.equal(hasScenePixels({width:60,height:60}),true);
});
test('the encoder reduces quality and dimensions to bound the whole URL, then validates the actual JPEG before returning it',t=>{
  const jpeg='data:image/jpeg;base64,/9j/2wBDAAkGBggGBQkIBwgKCQkKDRYODQwMDRoTFBAWHxwhIB8cHh4jJzIqIyUvJR4eKzssLzM1ODg4ISo9QTw2QTI3ODX/2wBDAQkKCg0LDRkODhk1JB4kNTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTX/wAARCAA/AHADASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFgEBAQEAAAAAAAAAAAAAAAAAAAQF/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AiAMpcAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA//9k=';
  const tries=[],ctx={drawImage(){}},surface={getContext:()=>ctx,toDataURL(type,q){
    tries.push([this.width,this.height,q]);assert.equal(type,'image/jpeg');
    return this.width===112?jpeg:'x'.repeat(24001);
  }};
  canvasDocument(t,()=>surface);
  const encoded=encodeAlbumPhoto({width:704,height:396},'16:9');
  assert.deepEqual(encoded,{image:jpeg,width:112,height:63});assert.ok(encoded.image.length<=24000);
  assert.deepEqual(tries.slice(0,3).map(([, ,quality])=>quality),[.84,.70,.56]);assert.ok(tries.length>3);
  surface.toDataURL=()=>jpeg;assert.throws(()=>encodeAlbumPhoto({width:704,height:396},'16:9'),/읽을 수 없/);
  surface.toDataURL=()=>'data:image/jpeg;base64,/9j/2Q==';
  assert.throws(()=>encodeAlbumPhoto({width:112,height:63},'16:9'),/읽을 수 없/);
});
