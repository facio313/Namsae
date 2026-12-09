import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleLandscape} from '../src/sound-acoustics.js';
import {gardenSound} from '../src/sound.js';
import {ISLAND_DOCK,ISLAND_LOOKOUT,ISLAND_PITS} from '../src/island-layout.js';
import {TRAIL_SPECS} from '../src/trail-world-paths.js';
import {PADDY_WHEEL} from '../src/rice-paddy-layout.js';
const day={hour:12,minute:0,temperature:25,seasonId:'summer'};
const at=(pt,weather='clear',yaw=0)=>sampleLandscape('coast',weather,day,{...pt,yaw},3,null,false,null,true);

test('volcanic shores sweep around both sides of the listener and the surf falls off inland',()=>{
  const east={x:18,z:0},west={x:-17,z:0},middle={x:0,z:1};
  const right=at(east),left=at(west),centre=at(middle);
  assert.ok(right.seaPan>.35&&left.seaPan<-.35);
  assert.ok(right.surf>centre.surf*5&&left.surf>centre.surf*5);
  assert.ok(Math.abs(right.seaPan+at(east,'clear',Math.PI).seaPan)<1e-8);
  assert.ok(right.sea>.65&&left.sea>.65&&centre.sea<.1);
  assert.equal(at(ISLAND_DOCK).surface,'wood');assert.equal(at(ISLAND_DOCK).bridgeStyle,'pier');assert.equal(at(ISLAND_LOOKOUT).surface,'stone');
});

test('ridge wind rises above the stone windbreaks and responds to fog, rain and camera bearing',()=>{
  const ridge=at(ISLAND_LOOKOUT),basin=at(ISLAND_PITS[0].pin);
  assert.ok(ridge.wind>basin.wind*2);assert.ok(ridge.windHz>basin.windHz);
  assert.ok(at(ISLAND_LOOKOUT,'rain').wind>ridge.wind);assert.ok(at(ISLAND_LOOKOUT,'mist').wind<ridge.wind);
  assert.ok(at(ISLAND_DOCK,'rain').surf>at(ISLAND_DOCK,'mist').surf*1.5);
  assert.ok(Math.abs(ridge.windPan+at(ISLAND_LOOKOUT,'clear',Math.PI).windPan)<1e-8);
});

test('island is explicitly outdoors and excludes mainland waterworks, estuary and cottage acoustics',async()=>{
  const plots=new Proxy([],{get(){throw Error('mainland paddy read');}});
  const island=sampleLandscape('meadow','rain',day,PADDY_WHEEL,3,TRAIL_SPECS.estuary,true,plots,true);
  assert.ok(island.island);assert.equal(island.region,'volcanic');assert.equal(island.indoor,false);
  assert.equal(island.paddy,null);assert.equal(island.brook,0);assert.equal(island.stream,0);assert.equal(island.trail,undefined);
  assert.equal(island.insectActivity,0);assert.ok(island.shower>.12&&island.surf>0);
  const c=sampleLandscape('coast','rain',day,ISLAND_DOCK,3,null,true,null,false);assert.ok(c.indoor);assert.equal(c.island,undefined);
  const sound=gardenSound();const staleRoute=new Proxy({},{get(){throw Error('old trail read');}});
  sound.environment('coast','mist',day,staleRoute,false,true);sound.tick(1,ISLAND_DOCK,plots);await sound.dispose();
});
