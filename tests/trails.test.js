import {test} from 'node:test';
import assert from 'node:assert/strict';
import {trailProgress,restoreTrail,trailBetween,trailDirections} from '../src/trails.js';

test('travel directions name both neighbouring regions and reverse the same trail',()=>{
  const exits=trailDirections('meadow');
  assert.deepEqual(exits.map(item=>item.to),['coast','highland']);
  assert.equal(trailBetween('coast','meadow'),trailBetween('meadow','coast'));
  assert.equal(trailBetween('coast','coast'),null);
});

test('route progress measures the remaining path around a corner from either side',()=>{
  const points=[{x:0,z:0},{x:0,z:5},{x:5,z:5}];
  const status=trailProgress(points,{x:2,z:6});
  assert.equal(status.total,10);
  assert.equal(status.remaining,3);
  assert.deepEqual(status.projected,{x:2,z:5});
  assert.equal(trailProgress(points.toReversed(),{x:2,z:6}).remaining,7);
});

test('restoring a trail keeps a valid position only in its departure garden',()=>{
  const raw={from:'coast',to:'highland',position:{x:1,z:-28,angle:1,yaw:2}};
  assert.deepEqual(restoreTrail(raw,'coast'),raw);
  assert.equal(restoreTrail(raw,'meadow'),null);
  assert.equal(restoreTrail({...raw,to:'unknown'},'coast'),null);
  assert.equal(restoreTrail({...raw,position:{...raw.position,z:Infinity}},'coast'),null);
});

test('a saved journey keeps both orbit controls and old four-coordinate files inherit the departure view',()=>{
  const position={x:-.25,z:13.5,angle:.94,yaw:-2.3},raw={from:'meadow',to:'highland',position};
  const current={...raw,position:{...position,pitch:.79,distance:7.1}};
  assert.deepEqual(restoreTrail(current,'meadow'),current);
  assert.deepEqual(restoreTrail(raw,'meadow'),raw);
  assert.deepEqual(restoreTrail({...raw,position:{...position,pitch:'0.59',distance:15}},'meadow').position,{...position,distance:15});
});
