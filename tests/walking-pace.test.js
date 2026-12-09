import assert from 'node:assert/strict';
import test from 'node:test';
import {createWalkingDrive,pathPace,WALK_PACE,RUN_PACE} from '../src/walking-pace.js';

test('a manual walk starts under load, reaches walking speed and brakes before one boot length',()=>{
  const drive=createWalkingDrive(),dt=1/60;
  let yaw=0,last=0;
  for(let i=0;i<90;i++){
    const move=drive.advance(dt,0,1,WALK_PACE,yaw);yaw=move.yaw;
    assert.ok(move.z>=last-1e-9&&move.z<=WALK_PACE*dt+.000001);
    if(i===0)assert.ok(move.z<WALK_PACE*dt*.2);
    last=move.z;
  }
  assert.equal(last,WALK_PACE*dt);
  let stoppedDistance=0;
  for(let i=0;i<50;i++)stoppedDistance+=drive.advance(dt,0,0,0,yaw).z;
  assert.ok(stoppedDistance>.025&&stoppedDistance<.15);
  assert.equal(drive.advance(dt,0,0,0,yaw).z,0);
});

test('reversals turn through the shortest angle, then leave in the new direction',()=>{
  const drive=createWalkingDrive(),dt=1/60;
  let yaw=0,z=0;
  for(let i=0;i<45;i++)drive.advance(dt,0,1,RUN_PACE,0);
  for(let i=0;i<100;i++){
    const move=drive.advance(dt,0,-1,WALK_PACE,yaw);
    assert.ok(Math.abs(move.yaw-yaw)<8*dt);
    if(i===0)assert.ok(move.z>0);
    if(i>60)assert.ok(move.z<-.9*WALK_PACE*dt);
    yaw=move.yaw;z+=move.z;
  }
  assert.ok(Math.abs(Math.abs(yaw)-Math.PI)<1e-5);
  assert.ok(z<-.4);
});

test('automatic travel slows at the last station and lands exactly on checked path segments',()=>{
  for(const hz of [15,30,60,144]){
    const drive=createWalkingDrive(),dt=1/hz;
    let x=0,z=0,yaw=2.1,peak=0;
    for(let i=0;i<12*hz;i++){
      const remaining=8.4-z;
      if(remaining<.00001)break;
      const v=drive.advance(dt,0,remaining,pathPace(remaining),yaw,remaining);
      x+=v.x;z+=v.z;yaw=v.yaw;peak=Math.max(peak,v.z/dt);
      assert.ok(z<=8.4+1e-7&&Math.abs(x)<1e-8);
    }
    assert.ok(peak>WALK_PACE*1.45);
    assert.ok(Math.abs(z-8.4)<.00001);
    drive.stop();assert.deepEqual(drive.advance(dt,0,0,0,yaw),{x:0,z:0,yaw});
  }
});

test('wall contacts discard the blocked velocity component',()=>{
  const drive=createWalkingDrive(),dt=1/60;
  for(let i=0;i<60;i++)drive.advance(dt,1,1,RUN_PACE,Math.PI/4);
  drive.blocked(true,false);
  const step=drive.advance(dt,0,0,0,Math.PI/4);
  assert.equal(step.x,0);assert.ok(step.z>0);
});

test('diagonal input follows a bed edge and resumes its diagonal at the first opening',()=>{
  const drive=createWalkingDrive(),dt=1/60;
  let yaw=3*Math.PI/4;
  for(let i=0;i<110;i++){
    const move=drive.advance(dt,1,-1,WALK_PACE,yaw);
    assert.ok(move.z<0);
    yaw=drive.blocked(false,true,yaw,dt);
  }
  assert.ok(Math.abs(yaw-Math.PI/2)<1e-6);
  for(let i=0;i<35;i++)yaw=drive.advance(dt,1,-1,WALK_PACE,yaw).yaw;
  assert.ok(Math.abs(yaw-3*Math.PI/4)<1e-6);
});
