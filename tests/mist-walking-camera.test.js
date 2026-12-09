import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Raycaster,Vector3} from 'three';
import {createFarm} from '../src/farm.js';
import {restoreMistGarden} from '../src/mist-garden.js';
import {MIST_BEDS,mistGround} from '../src/mist-layout.js';
import {createMistRoom} from '../src/mist-room.js';
import {createOutdoorOrbit} from '../src/outdoor-orbit.js';

function start(shade){
  const farm=createFarm(),mistGarden=restoreMistGarden(null,farm);
  for(const plot of mistGarden.plots)plot.shade=shade;
  const room=createMistRoom('meadow',{farm,mistGarden});
  room.scene.updateMatrixWorld(true);
  return {room,mistGarden};
}
function feetAt(x,z){return new Vector3(x,mistGround(x,z),z);}
function blockedSamples(mat,eye,feet){
  const ray=new Raycaster(),direction=new Vector3();
  return [.15,.37,.59,.81,1.03,1.25,1.47].filter(h=>{
    direction.copy(feet);direction.y+=h;direction.sub(eye);
    ray.far=direction.length();ray.set(eye,direction.normalize());
    return ray.intersectObject(mat,false).length>0;
  }).length;
}

test('the walking lens sees the gardener through the open side of each real reed blind at the original orbit reach',()=>{
  const {room}=start(true),raw=createOutdoorOrbit(mistGround),cam=new PerspectiveCamera(44,1.6,.12,190);
  try{
    for(const [index,b] of MIST_BEDS.entries()){
      const feet=feetAt(b.x,b.z+1.8),mat=room.careFixtures({slot:index})[0];
      for(const [yaw,mode] of [[2.5,'wide'],[Math.PI,'wide'],[2.5,'shoulder']]){
        raw(cam,feet,yaw,.44,7.7,mode);const before=cam.position.clone();
        const blocked=blockedSamples(mat,before,feet);
        room.camera(cam,feet,yaw,.44,7.7,mode);
        assert.deepEqual([cam.position.x,cam.position.z],[before.x,before.z],b.name+' '+mode);
        assert.equal(blockedSamples(mat,cam.position,feet),0,b.name+' '+mode);
        if(mode==='wide')assert.ok(blocked>=5,'unadjusted blind covers the body');
      }
      const feetOnSide=feetAt(b.x+2.05,b.z);
      room.camera(cam,feetOnSide,1.5*Math.PI,.75,7.7);
      assert.ok(blockedSamples(mat,cam.position,feetOnSide)<=1,b.name+' side-on');
      room.camera(cam,feet,.7,.44,7.7);const open=cam.position.clone();raw(cam,feet,.7,.44,7.7);
      assert.deepEqual(open,cam.position,'clear outward view retains its height');
    }
    const b=MIST_BEDS[0],feet=feetAt(b.x,b.z+1.8);
    raw(cam,feet,2.5,.44,7.7);const photo=cam.position.clone();
    room.camera(cam,feet,2.5,.44,7.7,'wide',true);assert.deepEqual(cam.position,photo);
    const custom=new Vector3(8,6,1);
    room.camera(cam,feet,2.5,.44,7.7,'wide',true,c=>c.position.copy(custom));
    assert.deepEqual(cam.position,custom);
  }finally{room.dispose();}
});

test('walking sight follows the animated blind and returns gradually to the clear view as the gardener turns',()=>{
  const {room,mistGarden}=start(false),cam=new PerspectiveCamera(44,1.6,.12,190);
  const b=MIST_BEDS[0],feet=feetAt(b.x,b.z+1.8),height=()=>{
    room.camera(cam,feet,2,.44,7.7);return cam.position.y;
  };
  try{
    const rolled=height();mistGarden.plots[0].shade=true;
    room.animateWork(.09);const halfway=height();
    for(let i=0;i<60;i++)room.animateWork(.04);
    const extended=height();
    assert.ok(rolled>halfway+.1 && halfway>extended+.4);
    const last=new Vector3();let largest=0;
    for(let i=0;i<=1260;i++){
      room.camera(cam,feet,i*.005,.44,7.7);
      if(i)largest=Math.max(largest,last.distanceTo(cam.position));
      last.copy(cam.position);
    }
    assert.ok(largest<.095,'no sudden jump along the edge of the mat: '+largest);
  }finally{room.dispose();}
});
