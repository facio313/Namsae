import assert from 'node:assert/strict';
import test from 'node:test';
import {footprintSurface} from '../src/garden-footfalls.js';
import {Vector3} from 'three';
import {createGardener} from '../src/gardener-rig.js';
import {WALK_PACE} from '../src/walking-pace.js';
import {sampleLandscape} from '../src/sound-acoustics.js';
import {BRIDGE_X,riverZ} from '../src/world-terrain.js';
import {TRAIL_SPECS} from '../src/trail-world-paths.js';

function straightWalking(hz){
  const avatar=createGardener(),root=avatar.object,boots=[],marks=[],point=new Vector3();
  root.traverse(node=>{if(node.isGroup&&node.name==='Work boot')boots.push(node);});
  let frame=0;
  try{
    avatar.setGroundSampler(()=>0);
    avatar.setFootfallListener(step=>marks.push({...step,frame}));
    for(;frame<hz*6;frame++){
      if(frame)root.position.z+=WALK_PACE/hz;
      avatar.update(1/hz,frame>0,'idle',frame>0?WALK_PACE:0);
      const step=marks.at(-1);
      if(step?.frame===frame){
        boots[step.left?0:1].localToWorld(point.set(0,-.1325,.047));
        assert.ok(Math.hypot(step.x-point.x,step.z-point.z)<.012);
      }
    }
    return marks;
  }finally{avatar.dispose();}
}

test('render rates preserve the number, order and position of actual shoe contacts over six seconds',()=>{
  const reference=straightWalking(60);assert.ok(reference.length>=16);
  for(const hz of [15,30,120]){
    const steps=straightWalking(hz);assert.equal(steps.length,reference.length);
    steps.forEach((step,i)=>{
      assert.equal(step.left,reference[i].left);
      assert.ok(i===0||step.left!==steps[i-1].left);
      assert.ok(Math.abs(step.z-reference[i].z)<.15);
    });
  }
});

test('the last settling steps are quiet, then a standing character and a relocation leave no trail',()=>{
  const avatar=createGardener(),root=avatar.object,marks=[];
  try{
    avatar.setGroundSampler(()=>0);avatar.setFootfallListener(step=>marks.push(step));
    avatar.update(1/60,false,'idle',0);
    for(let i=0;i<150;i++){
      root.position.z+=WALK_PACE/60;avatar.update(1/60,true,'idle',WALK_PACE);
    }
    const before=marks.length;assert.ok(before>3);
    for(let i=0;i<75;i++)avatar.update(1/60,false,'idle',0);
    const settled=marks.length;assert.ok(settled>before);
    for(const mark of marks.slice(before)){
      assert.ok(mark.impact<.8&&Math.abs(mark.z-root.position.z)<.22);
    }
    for(let i=0;i<75;i++)avatar.update(1/60,false,'idle',0);
    root.position.set(31,4,-16);avatar.resetFooting();avatar.update(1/60,false,'idle',0);
    for(let i=0;i<75;i++)avatar.update(1/60,false,'idle',0);
    assert.equal(marks.length,settled);
  }finally{avatar.dispose();}
});

test('only accumulated or falling snow, soft wetted soil, and mainland or basalt sand hold imprints',()=>{
  for(const surface of ['wood','stone','rock','water','ice','unknown',null]){
    assert.equal(footprintSurface(surface,{weatherId:'snow',snowCover:.8,wetness:1}),null);
  }
  assert.equal(footprintSurface('grass',{weatherId:'rain',wetness:1}),null);
  assert.equal(footprintSurface('earth',{weatherId:'clear',wetness:.31}),null);assert.equal(footprintSurface('earth',{wetness:.32}),'mud');
  assert.equal(footprintSurface('earth',{rain:true}),'mud');assert.equal(footprintSurface('grass',{weatherId:'winter'}),null);
  for(const c of [{snowCover:.21},{snow:.3},{snow:true},{weatherId:'snow'}])assert.equal(footprintSurface('earth',c),'snow');
  assert.equal(footprintSurface('grass',{snowCover:.2}),null);assert.equal(footprintSurface('grass',{snowCover:.3}),'snow');
  assert.equal(footprintSurface('snow',{}),'snow');assert.equal(footprintSurface('sand',{rain:true}),'sand');assert.equal(footprintSurface('sand',{},true),'basalt');
  assert.equal(footprintSurface('sand',{indoor:true},true),null);
});

test('real sound-surface classifications exclude mainland and trail bridges and the cottage floor',()=>{
  const weather={hour:11,minute:0,weatherId:'rain',wetness:1,seasonId:'spring'};
  for(const r of ['meadow','coast','highland']){
    const bridge=sampleLandscape(r,'rain',weather,{x:BRIDGE_X,z:riverZ(BRIDGE_X)},0);
    assert.equal(footprintSurface(bridge.surface,bridge),null);
    const inside=sampleLandscape(r,'rain',weather,{x:1,z:0},0,null,true);
    assert.equal(footprintSurface(inside.surface,inside),null);
  }
  for(const route of Object.values(TRAIL_SPECS)){
    const bridge=sampleLandscape(route.regions[0],'snow',weather,{x:route.bridge.x,z:0},0,route);
    assert.equal(footprintSurface(bridge.surface,bridge),null);
  }
});
