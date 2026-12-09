import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleLandscape} from '../src/sound-acoustics.js';
import {gardenSound} from '../src/sound.js';
import {MIST_BRIDGES,MIST_STATIONS,MIST_THICKETS,mistSurface} from '../src/mist-layout.js';
import {getMistConditions} from '../src/mist-garden.js';
import {TRAIL_SPECS} from '../src/trail-world-paths.js';

const c=getMistConditions({elapsed:0});
const at=(x,z,yaw=0,weather='clear',hour=11)=>sampleLandscape('meadow',weather,{...c,hour},{x,z,yaw},3,null,false,null,false,true);
test('both streams pass beneath actual footbridges and the upstream waterfall carries from its source across the clearing',()=>{
  const east=at(2,-14),reverse=at(2,-14,Math.PI),west=at(-8,-14);
  assert.ok(west.fallsPan>.4 && east.fallsPan<-.4);
  assert.ok(Math.abs(east.fallsPan+reverse.fallsPan)<1e-9);
  assert.ok(Math.abs(east.brookPan+reverse.brookPan)<1e-9);
  assert.ok(east.fallsNoise>at(.6,9.8).fallsNoise+.13);
  assert.ok(at(2,-14,0,'rain').fallsNoise>east.fallsNoise);
  for(const b of MIST_BRIDGES){assert.equal(at(b.x,b.z).surface,'wood');assert.ok(at(b.x,b.z).stream>at(.6,9.8).stream*3);}
});
test('footsteps match the bridge decks, stone entry, garden path, foliage and unwalkable river in the actual forest',()=>{
  for(const [x,z,expected] of [[-.5,18.65,'stone'],[.6,9.8,'earth'],[3,10,'grass'],[-2,-16,'water']]){
    assert.equal(at(x,z).surface,mistSurface(x,z));assert.equal(at(x,z).surface,expected);
  }
  const [x,z]=MIST_THICKETS[0],grove=at(x+.8,z),entrance=MIST_STATIONS[0],open=at(entrance.x,entrance.z);
  assert.ok(grove.canopy>open.canopy+.9);assert.ok(grove.insectActivity>open.insectActivity);
  assert.ok(Math.abs(grove.leafPan+at(x+.8,z,Math.PI).leafPan)<1e-9);
  assert.ok(at(x,z,0,'rain').rain);assert.ok(at(x,z,0,'mist',6).dawn>.4);
  assert.ok(at(x,z,0,'clear',23).day===0&&at(x,z,0,'clear',23).insectActivity>.75);
});
test('the forest entrance resets the outgoing island, trail and home waterworks while preserving silent startup',async()=>{
  const plots=new Proxy([],{get(){throw Error('mainland paddy read in forest');}});
  const sky=sampleLandscape('coast','rain',c,{x:-2,z:-16},5,TRAIL_SPECS.estuary,true,plots,true,true);
  assert.equal(sky.region,'mist');assert.equal(sky.indoor,false);assert.equal(sky.island,false);
  assert.equal(sky.trail,undefined);assert.equal(sky.paddy,null);assert.equal(sky.surf,0);assert.ok(sky.fallsNoise>0);
  assert.equal(sampleLandscape('meadow','clear',c,{x:-2,z:-16},5).mistGarden,undefined);
  assert.equal(sampleLandscape('coast','clear',c,{x:-2,z:-16},5,null,false,null,true).island,true);
  const audio=gardenSound();audio.environment('meadow','rain',c,null,false,false,true);
  audio.tick(4,{x:-2,z:-16},plots);audio.environment('meadow','clear',c);await audio.dispose();
});
