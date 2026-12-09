import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWalkingKeys} from '../src/walking-keys.js';
import {createWalkingDrive,WALK_PACE} from '../src/walking-pace.js';

const capture=(keys,at,dt)=>{
  const parts=[];
  keys.sample(at,dt,s=>parts.push({s,forward:keys.has('KeyW')||keys.has('ArrowUp'),right:keys.has('KeyD'),sprint:keys.has('ShiftLeft')}));
  return parts;
};

test('a key released during a blocking draw contributes its real held interval only once',()=>{
  const keys=createWalkingKeys(),drive=createWalkingDrive();
  let z=0;
  const frame=(at,dt)=>keys.sample(at,dt,s=>{
    const count=Math.max(1,Math.ceil(s/.05));
    for(let i=0;i<count;i++){
      const move=drive.advance(s/count,0,keys.has('KeyW')?1:0,keys.has('KeyW')?WALK_PACE:0,0);
      z+=move.z;
    }
  });
  frame(0,.016);keys.add('KeyW',8);frame(23,.0022);
  assert.ok(z>0&&z<.001);
  keys.delete('KeyW',708);frame(724,.25);
  assert.ok(z>.1&&z<.25*WALK_PACE);
  assert.deepEqual(capture(keys,740,.016),[{s:.016,forward:false,right:false,sprint:false}]);
});

test('intervening releases retain the order of direction and sprint changes without adding simulation time',()=>{
  const keys=createWalkingKeys();capture(keys,10,.016);
  keys.add('KeyW',20);keys.add('ShiftLeft',25);keys.delete('KeyW',70);keys.add('KeyD',72);keys.delete('ShiftLeft',80);
  const parts=capture(keys,110,.1);
  const rounded=parts.map(p=>[Math.round(p.s*1000),p.forward,p.right,p.sprint]);
  assert.deepEqual(rounded,[[10,false,false,false],[5,true,false,false],[45,true,false,true],[2,false,false,true],[8,false,true,true],[30,false,true,false]]);
});

test('held, aliased and repeated keys keep the immediate normal-frame response and reset cancels replay',()=>{
  const keys=createWalkingKeys();capture(keys,0,.016);
  keys.add('KeyW',14);keys.add('KeyW',15);
  assert.deepEqual(capture(keys,16,.016),[{s:.016,forward:true,right:false,sprint:false}]);
  keys.add('ArrowUp',18);keys.delete('KeyW',22);
  assert.ok(capture(keys,32,.016).every(p=>p.forward));
  keys.delete('ArrowUp',40);keys.clear();
  assert.deepEqual(capture(keys,210,.02),[{s:.02,forward:false,right:false,sprint:false}]);
});

test('rapid taps between two draws survive while the unrelated orbit key stays physical',()=>{
  const keys=createWalkingKeys();capture(keys,100,.016);
  keys.add('KeyQ',120);keys.add('KeyW',130);keys.delete('KeyW',160);keys.delete('KeyQ',175);
  const parts=capture(keys,510,.25);
  assert.ok(parts.some(p=>p.forward&&p.s>0&&p.s<.03));assert.equal(keys.has('KeyQ'),false);
  assert.ok(Math.abs(parts.reduce((sum,p)=>sum+p.s,0)-.25)<1e-9);
});

test('ordinary release immediately brakes as before, and a new action excludes earlier travel edges',()=>{
  const keys=createWalkingKeys();capture(keys,12,.016);
  keys.add('KeyW',16);capture(keys,28,.016);keys.delete('KeyW',36);
  assert.deepEqual(capture(keys,44,.016),[{s:.016,forward:false,right:false,sprint:false}]);
  keys.add('KeyW',60);keys.delete('KeyW',150);keys.resetHistory(160);
  assert.deepEqual(capture(keys,400,.25),[{s:.25,forward:false,right:false,sprint:false}]);
  keys.add('KeyW',410);keys.delete('KeyW',550);
  assert.ok(capture(keys,670,.25).some(p=>p.forward));
});

test('a location, modal or focus reset during catch-up never replays later old-world directions',()=>{
  const keys=createWalkingKeys();capture(keys,0,.016);
  keys.add('KeyW',20);keys.delete('KeyW',85);keys.add('KeyD',90);keys.delete('KeyD',160);
  const seen=[];
  keys.sample(360,.25,s=>{
    seen.push([keys.has('KeyW'),keys.has('KeyD'),s]);
    if(keys.has('KeyW'))keys.clear();
  });
  assert.ok(seen.some(([w])=>w));assert.ok(seen.every(([,right])=>!right));
  assert.deepEqual(capture(keys,380,.016),[{s:.016,forward:false,right:false,sprint:false}]);
});

test('held diagonal sprint persists across a fresh action until its genuine release',()=>{
  const keys=createWalkingKeys();
  keys.add('KeyW',0);keys.add('KeyD',1);keys.add('ShiftLeft',2);capture(keys,16,.016);
  keys.resetHistory(80);
  keys.delete('KeyD',100);keys.delete('ShiftLeft',165);keys.delete('KeyW',170);
  const parts=capture(keys,280,.2);
  assert.deepEqual(parts.map(({forward,right,sprint})=>[forward,right,sprint]),[[true,true,true],[true,false,true],[true,false,false],[false,false,false]]);
});

test('opposite commands are applied in their native order during one long frame',()=>{
  const keys=createWalkingKeys();capture(keys,10,.016);
  keys.add('KeyW',20);keys.delete('KeyW',45);keys.add('KeyS',50);keys.delete('KeyS',95);keys.add('ArrowUp',110);
  const directions=[];
  keys.sample(210,.2,dt=>directions.push([Math.round(dt*1000),Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS'))]));
  assert.deepEqual(directions,[[10,0],[25,1],[5,0],[45,-1],[15,0],[100,1]]);
});

test('an overdue RAF does not compress input from its future into a 16ms step',()=>{
  const keys=createWalkingKeys();capture(keys,840,.016);
  keys.add('KeyW',904);keys.delete('KeyW',1007);
  // The browser delivered both events after 1262ms, before running a queued
  // callback whose RAF timestamp was still 856ms.
  assert.deepEqual(capture(keys,856,.016),[{s:.016,forward:false,right:false,sprint:false}]);
  const parts=capture(keys,1270,.25);
  const held=parts.filter(p=>p.forward).reduce((n,p)=>n+p.s,0);
  assert.ok(Math.abs(held-.25*103/414)<1e-8);
  assert.deepEqual(capture(keys,1286,.016),[{s:.016,forward:false,right:false,sprint:false}]);
});

test('a press seen by a stale RAF does not extend a later release across the whole stall',()=>{
  const keys=createWalkingKeys();capture(keys,840,.016);
  keys.add('KeyW',1240);
  // Actual wall time is now after 1240ms. The player sees a held key
  // immediately, but the saved timestamp must still delimit the next frame.
  assert.ok(capture(keys,856,.016)[0].forward);
  keys.delete('KeyW',1260);
  const held=capture(keys,1270,.25).filter(p=>p.forward).reduce((n,p)=>n+p.s,0);
  assert.ok(Math.abs(held-.25*20/414)<1e-8);
});

test('a complete unobserved 25ms walking tap between normal 30Hz frames moves for its own duration',()=>{
  const keys=createWalkingKeys(),drive=createWalkingDrive(),pivot=createWalkingDrive();
  capture(keys,0,.016);
  keys.add('KeyW',3);keys.delete('KeyW',28);
  const parts=capture(keys,33.333,.033333);
  assert.deepEqual(parts.map(p=>[Math.round(p.s*1000),p.forward]),[[3,false],[25,true],[5,false]]);
  let distance=0,angle=0;
  for(const {s,forward} of parts){
    const pace=forward?WALK_PACE:0;
    distance+=drive.advance(s,0,forward?1:0,pace,0).z;
    const target=.65-Math.PI;
    const movement=pivot.advance(s,forward?Math.sin(target):0,forward?Math.cos(target):0,pace,angle);
    angle=movement.yaw;assert.equal(Math.hypot(movement.x,movement.z),0);
  }
  assert.ok(distance>.001);assert.ok(Math.abs(angle)>.001);
  assert.ok(capture(keys,66.666,.033333).every(p=>!p.forward));
});

test('a seen press, an already-held direction alias and a modifier alone keep normal-frame braking',()=>{
  const keys=createWalkingKeys();capture(keys,100,.016);
  keys.add('KeyW',122);assert.ok(capture(keys,110,.010)[0].forward);
  keys.delete('KeyW',125);
  assert.deepEqual(capture(keys,140,.03),[{s:.03,forward:false,right:false,sprint:false}]);
  keys.add('KeyW',146);capture(keys,155,.015);
  keys.add('ArrowUp',160);keys.delete('ArrowUp',175);
  assert.deepEqual(capture(keys,185,.03),[{s:.03,forward:true,right:false,sprint:false}]);
  keys.delete('KeyW',186);keys.add('ShiftLeft',190);keys.delete('ShiftLeft',205);
  assert.deepEqual(capture(keys,215,.03),[{s:.03,forward:false,right:false,sprint:false}]);
});

test('overlapping forward aliases form one new short directional tap',()=>{
  const keys=createWalkingKeys();capture(keys,0,.016);
  keys.add('KeyW',2);keys.add('ArrowUp',7);keys.delete('KeyW',22);keys.delete('ArrowUp',29);
  const parts=capture(keys,33,.033);
  assert.ok(Math.abs(parts.filter(p=>p.forward).reduce((s,p)=>s+p.s,0)-.027)<1e-9);
});

test('a zero-duration tap on a repeated RAF timestamp does not skip other simulation time',()=>{
  const keys=createWalkingKeys();capture(keys,37,.016);
  keys.add('KeyW',37);keys.delete('KeyW',37);
  assert.deepEqual(capture(keys,37,.016),[{s:.016,forward:false,right:false,sprint:false}]);
});
