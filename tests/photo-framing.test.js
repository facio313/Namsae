import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {measurePhotoFraming,fitPhotoFraming} from '../src/photo-framing.js';

const desktop={left:4,top:8,width:1180,height:720};
const phone={left:0,top:16,width:320,height:750};
function snapshotPoint(camera,area,frame,p){
  const v=new Vector3(...p).project(camera);
  return [((v.x+1)*area.width/2+area.left-frame.left)/frame.width,
    ((1-v.y)*area.height/2+area.top-frame.top)/frame.height];
}
for(const [w,h] of [[16,9],[4,5],[1,1]]){
  test('Reopening a '+w+':'+h+' album frame preserves foreground and background positions after a viewport change',()=>{
    const a=new PerspectiveCamera(44,desktop.width/desktop.height,.12,190);
    const b=new PerspectiveCamera(56,phone.width/phone.height,.12,190);
    const frameA={left:310,top:90,width:400,height:400*h/w};
    const frameB={left:11,top:159,width:297,height:297*h/w};
    const framing=measurePhotoFraming(a,desktop,frameA);
    fitPhotoFraming(b,phone,frameB,framing);
    for(const p of [[.63,1.1,-8],[-3.8,1,-27],[0,0,-5]]){
      const before=snapshotPoint(a,desktop,frameA,p),after=snapshotPoint(b,phone,frameB,p);
      assert.ok(Math.hypot(before[0]-after[0],before[1]-after[1])<1e-12);
    }
  });
}
