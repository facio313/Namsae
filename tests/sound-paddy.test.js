import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleLandscape} from '../src/sound-acoustics.js';
import {PADDY_PLOTS,PADDY_WHEEL} from '../src/rice-paddy-layout.js';
import {TRAIL_SPECS} from '../src/trail-world-paths.js';
import {gardenSound} from '../src/sound.js';

const day={hour:12,minute:0,temperature:18};
const gate=i=>({x:PADDY_PLOTS[i].x-PADDY_PLOTS[i].width/2-.12,z:PADDY_PLOTS[i].z,yaw:0});
const fill={gate:'fill',water:0},hold={gate:'hold',water:.8},drain={gate:'drain',water:.75};
const at=(listener,plots,region='meadow',indoor=false,trail=null)=>sampleLandscape(region,'clear',day,listener,5,trail,indoor,plots).paddy;

test('local inlet overflow thins out at full depth and a drained outlet goes quiet',()=>{
  const position=gate(0);
  const empty=at(position,[fill,hold]),full=at(position,[{gate:'fill',water:1},hold]);
  assert.equal(empty.sluice,1);assert.ok(full.sluice>0&&full.sluice<empty.sluice*.2);
  assert.ok(full.sluiceHz>empty.sluiceHz);
  const deep=at(position,[drain,hold]),shallow=at(position,[{gate:'drain',water:.1},hold]);
  assert.ok(deep.sluice>shallow.sluice*3);
  assert.equal(at(position,[{gate:'drain',water:0},hold])?.sluice??0,0);
  assert.equal(at(position,[hold,hold])?.sluice??0,0);
});

test('the other sluice and the wheel remain at their own physical map coordinates',()=>{
  const pos=gate(0),upper=gate(1),p={...pos,x:pos.x-1.2,yaw:0};
  assert.equal(at(upper,[fill,hold])?.sluice??0,0);
  assert.equal(at(pos,[hold,fill])?.sluice??0,0);
  const facing=at(p,[fill,hold]),turned=at({...p,yaw:Math.PI},[fill,hold]);
  assert.ok(facing.sluice<1&&facing.sluice>.45);assert.ok(facing.sluicePan>.5);
  assert.ok(Math.abs(facing.sluicePan+turned.sluicePan)<1e-10);
  const near=at({...PADDY_WHEEL,x:PADDY_WHEEL.x-1.3,yaw:0},[hold,hold]);
  const reverse=at({...PADDY_WHEEL,x:PADDY_WHEEL.x-1.3,yaw:Math.PI},[hold,hold]);
  assert.ok(near.wheel>.7&&near.wheelPan>.5);assert.ok(Math.abs(near.wheelPan+reverse.wheelPan)<1e-10);
  assert.equal(at(upper,[hold,hold])?.wheel??0,0);assert.equal(at({x:0,z:5},[fill,drain]),null);
});

test('rice waterworks are excluded indoors, on the interregional trail, and in other climates',async()=>{
  assert.equal(at(PADDY_WHEEL,[fill,drain],'coast')??null,null);
  assert.equal(at(PADDY_WHEEL,[fill,drain],'highland')??null,null);
  assert.equal(at(PADDY_WHEEL,[fill,drain],'meadow',true)??null,null);
  assert.equal(at(PADDY_WHEEL,[fill,drain],'meadow',false,TRAIL_SPECS.pass)??null,null);
  const sound=gardenSound();
  const plots=new Proxy([],{get(){throw new Error('mute must not sample the paddies');}});
  sound.environment('meadow','clear',day);sound.tick(1,PADDY_WHEEL,plots);
  await sound.dispose();
});
