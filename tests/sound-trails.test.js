import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleLandscape} from '../src/sound-acoustics.js';
import {gardenSound} from '../src/sound.js';
import {TRAIL_SPECS,describeTrail,trailSpec,trailWaterways} from '../src/trail-world-paths.js';

const spring={hour:12,minute:15,seasonId:'spring',temperature:20};
const sample=(s,x,z,conditions=spring,yaw=0,weather='clear')=>sampleLandscape('meadow',weather,conditions,{x,z,yaw},6,s);

test('all six walking directions hear the same physical river and deck, with footfalls ending at the abutment',()=>{
  for(const spec of Object.values(TRAIL_SPECS)){
    const [[x,z]]=spec.route,mid=spec.bridge;
    const rev=describeTrail(spec.regions[1],spec.regions[0]);
    const returned=trailSpec(rev.from,rev.to);
    assert.strictEqual(spec,returned);
    assert.deepEqual(sample(spec,x,z),sample(returned,x,z));
    const deck=sample(spec,mid.x,0),edge=sample(spec,mid.x,mid.half+.15);
    assert.equal(deck.bridgeStyle,mid.style);
    assert.equal(deck.surface,mid.style==='arch'?'stone':'wood');
    assert.equal(edge.bridgeStyle,null);assert.equal(edge.surface,'earth');
    assert.equal(sample(spec,mid.x+mid.width,0).bridgeStyle,null);
    assert.ok(deck.stream>sample(spec,x,z).stream+.03);
  }
});

test('estuary shore is east, headland shore west, and the pass spring pulls the brook toward the stone bridge’s east side',()=>{
  const {estuary,pass,headland}=TRAIL_SPECS;
  assert.ok(sample(estuary,estuary.bridge.x,0).seaPan>.4);
  assert.ok(sample(headland,headland.bridge.x,0).seaPan<-.4);
  assert.ok(sample(pass,pass.bridge.x,0).brookPan>.12);
  assert.equal(sample(pass,pass.bridge.x,0).surf,0);
  for(const spec of [estuary,headland]){
    const west=spec===headland;
    const nearShore=sample(spec,trailWaterways(spec).shore(0)+(west?2:-2),0);
    const inland=sample(spec,west?21:-21,0);
    assert.ok(nearShore.surf>inland.surf*3);
    const x=spec.bridge.x;
    assert.ok(Math.abs(sample(spec,x,0,spring,Math.PI).seaPan+sample(spec,x,0).seaPan)<1e-9);
  }
  const m=trailWaterways(pass),x=pass.bridge.x+6.35;
  assert.ok(sample(pass,x,m.creekZ(x)).stream>sample(pass,pass.bridge.x-7,m.creekZ(pass.bridge.x-7)).stream);
});

test('warm reed beds call at dusk, cold peaks gain wind and snow, and garden inputs still use the home landscape',()=>{
  const {estuary,pass,headland}=TRAIL_SPECS;
  const autumnDusk={...spring,hour:18,minute:25,seasonId:'autumn'};
  const winter={hour:23,minute:0,temperature:-3,seasonId:'winter'};
  const marsh=sample(estuary,estuary.bridge.x,0,autumnDusk);
  assert.ok(marsh.reeds>.8&&marsh.dusk>.9&&marsh.insectActivity>.9);
  assert.ok(sample(estuary,estuary.bridge.x,0).dusk<.1);
  for(const s of [pass,headland]){
    const a=s.route[0],b=s.route.at(-1),base=sample(s,...a),peak=sample(s,...b);
    assert.ok(peak.pines>base.pines+.6&&peak.wind>base.wind+.06);
    assert.equal(base.region,s.regions[0]);assert.equal(peak.region,s.regions[1]);
    const snow=sample(s,...b,winter,0,'snow');
    assert.equal(snow.surface,'snow');assert.equal(snow.day,0);assert.equal(snow.insectActivity,0);
    assert.equal(sample(s,s.bridge.x,0,winter,0,'snow').surface,s.bridge.style==='arch'?'stone':'wood');
    assert.ok(sample(s,s.bridge.x,0,winter).stream<sample(s,s.bridge.x,0).stream*.65);
  }
  assert.equal(sampleLandscape('meadow','clear',spring,{x:estuary.bridge.x,z:0},6).bridgeStyle,undefined);
});

test('opting into a trail before activating audio never reads the live world or renderer',async()=>{
  const sound=gardenSound(),trail={from:'coast',to:'highland',get world(){throw Error('renderer access');},get points(){throw Error('points access');}};
  sound.environment('coast','clear',spring,trail);
  sound.tick(3,{x:0,z:0});sound.environment('coast','clear',spring,null);
  await sound.dispose();
});
