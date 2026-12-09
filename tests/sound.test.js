import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleLandscape} from '../src/sound-acoustics.js';
import {BRIDGE_X, DOCK, riverZ} from '../src/world-terrain.js';
import {gardenSound} from '../src/sound.js';

const midday={hour:12,minute:0,temperature:19};
const waterCrossing={x:BRIDGE_X,z:riverZ(BRIDGE_X),yaw:0};

test('water, ground and daylight follow real map positions and climate',()=>{
  const at=(region,weather,p,c=midday)=>sampleLandscape(region,weather,c,p,4);
  const sea=at('coast','clear',DOCK);
  assert.equal(sea.surface,'wood');
  assert.ok(sea.surf>at('coast','clear',{x:0,z:9}).surf*2);
  assert.equal(at('meadow','clear',DOCK).surf,0);
  assert.equal(at('meadow','clear',waterCrossing).surface,'stone');
  assert.equal(at('meadow','clear',waterCrossing).bridgeStyle,'arch');
  assert.equal(at('coast','clear',waterCrossing).surface,'wood');
  assert.equal(at('highland','clear',waterCrossing).surface,'stone');
  assert.ok(at('meadow','clear',waterCrossing).stream>at('meadow','clear',{x:0,z:6}).stream);
  const winter=at('highland','snow',{x:0,z:2},{hour:22,temperature:-3});
  assert.equal(winter.day,0);assert.equal(winter.surface,'snow');assert.equal(winter.insectActivity,0);
  assert.ok(at('meadow','rain',{x:0,z:0}).shower>0);
});

test('changing scenery and volume before a user gesture does not request an audio device',async()=>{
  // Node provides no audio output. These normal startup operations must work.
  const sound=gardenSound();sound.environment('coast','rain',midday);
  sound.tick(3,waterCrossing);sound.footstep('stone',1.48,0,'arch');sound.action('water');sound.visibility(true);
  sound.tick(4,()=>assert.fail('silent frames do not need the listener position'));
  assert.equal(sound.setVolume(2),1);assert.equal(sound.setVolume(-.1),0);
  await sound.dispose();
});
