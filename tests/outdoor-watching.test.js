import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Scene,Vector3} from 'three';
import {watchingSpot,aimAtHabitat,frameHabitatLens,restoreHabitatLens} from '../src/outdoor-watching.js';
import {createOutdoorFauna,OUTDOOR_HABITATS} from '../src/outdoor-fauna.js';
import {mistGround,mistCanWalk,MIST_SPAWN} from '../src/mist-layout.js';
import {islandGround,islandCanWalk,ISLAND_SPAWN} from '../src/island-layout.js';
import {findPath} from '../src/navigation.js';
import {candidatesFor} from '../src/wildlife-sight.js';

test('the habitat path ends on land and its animal is inside the real lens in wide and shoulder views on both screens',()=>{
  for(const [id,ground,walk,spawn] of [['mist',mistGround,mistCanWalk,MIST_SPAWN],['island',islandGround,islandCanWalk,ISLAND_SPAWN]]){
    const spot=watchingSpot(id),animal=OUTDOOR_HABITATS[id];assert.ok(walk(spot.x,spot.z));
    const path=findPath(spawn,spot,walk);assert.ok(path.length>0);
    const person=new Vector3(spot.x,ground(spot.x,spot.z),spot.z),target=new Vector3(animal.x,ground(animal.x,animal.z)+.16,animal.z);
    for(const [mode,w,h] of [['wide',320,690],['wide',1100,625],['shoulder',320,690],['shoulder',1100,625]]){
      const cam=new PerspectiveCamera(w/h<.87?56:44,w/h,.12,190);
      const aim=aimAtHabitat(id,person,target,cam,mode,ground);assert.ok(aim);
      const initial=cam.projectionMatrix.clone();
      frameHabitatLens(cam,person,aim.yaw,aim.pitch,aim.distance,ground);cam.updateMatrixWorld();
      const items=candidatesFor([{id:animal.speciesId,position:target,behavior:'resting'}],cam,person,w,h,'meadow');
      assert.equal(items.length,1,id+' '+mode+' '+w);
      assert.ok(Math.abs(items[0].y-.46)<.001);
      assert.ok(cam.zoom>2&&cam.position.distanceTo(person)<1.5);
      const raised=target.clone();raised.y+=.15;
      const visibleHeight=Math.abs(raised.project(cam).y-target.clone().project(cam).y)*h/2;
      assert.ok(visibleHeight>h*.08);
      assert.ok(restoreHabitatLens(cam));assert.deepEqual(cam.projectionMatrix,initial);
      assert.equal(restoreHabitatLens(cam),false);
    }
  }
});

test('an empty perch is framed where its resident will appear when the weather changes',()=>{
  const w=390,h=844;
  for(const [kind,ground,weather] of [['mist',mistGround,{weatherId:'rain',humidity:96}],['island',islandGround,{weatherId:'clear',phase:'day'}]]){
    const fauna=createOutdoorFauna(new Scene(),kind),stop=watchingSpot(kind);
    const player=new Vector3(stop.x,ground(stop.x,stop.z),stop.z);
    fauna.update(.1,0,{weatherId:'clear',phase:'night'},player);
    assert.equal(fauna.getObservations().length,0);
    const camera=new PerspectiveCamera(56,w/h,.12,190),aim=aimAtHabitat(kind,player,fauna.restingFocus(),camera,'wide',ground);
    frameHabitatLens(camera,player,aim.yaw,aim.pitch,aim.distance,ground);camera.updateMatrixWorld();
    let inSight=0;
    const region=kind==='mist'?'meadow':'coast';
    // A frog's calling and hopping loop lasts 28 seconds.
    for(let i=0;i<112;i++){
      fauna.update(.25,i/4,weather,player);
      if(candidatesFor(fauna.getObservations(),camera,player,w,h,region).length)inSight++;
    }
    if(kind==='mist')assert.equal(inSight,112);
    else assert.ok(inSight>0);
    fauna.dispose();
  }
});

test('a mainland lens can follow a high blossom and retain its original camera projection after wheel zoom',()=>{
  const player=new Vector3(0,0,1.9),camera=new PerspectiveCamera(56,320/680,.12,190);
  camera.zoom=1.14;camera.updateProjectionMatrix();
  const original=camera.projectionMatrix.clone(),ground=()=>0;
  frameHabitatLens(camera,player,0,-.31,5.5,ground);camera.updateMatrixWorld();
  const forward=camera.getWorldDirection(new Vector3());
  assert.ok(forward.y>.3&&camera.zoom>3);
  const blossom=camera.position.clone().addScaledVector(forward,2.3);
  assert.equal(candidatesFor([{id:'bee',position:blossom,behavior:'hovering'}],camera,player,320,680,'meadow').length,1);
  frameHabitatLens(camera,player,.93,.82,21,ground);camera.updateMatrixWorld();
  assert.ok(camera.zoom<1.25);assert.ok(restoreHabitatLens(camera));
  assert.deepEqual(camera.projectionMatrix,original);
});
