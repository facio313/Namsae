import {test} from 'node:test';
import assert from 'node:assert/strict';
import {restoreEnclosures,getFenceDesign,applyFenceDesign,fenceBlocks,fenceSectionNear,FENCE_LINES,fenceCameraDistance,fenceCameraLift} from '../src/garden-fence.js';

test('customising a boundary changes only the selected garden and never modifies a live draft',()=>{
  const fences=restoreEnclosures(null),draft=getFenceDesign(fences,'coast');
  draft.sides[0]='open';draft.sides[1]='wattle';draft.gate='arbor';
  assert.equal(fences.gardens.coast.sides[0],'rail');
  assert.ok(applyFenceDesign(fences,'coast',draft).ok);
  draft.sides[1]='board';assert.equal(fences.gardens.coast.sides[1],'wattle');
  assert.equal(fences.gardens.highland.gate,'plain');
  const reread=restoreEnclosures(structuredClone(fences));assert.deepEqual(reread,fences);
  const bad={sides:Array(4),gate:'swing'};assert.equal(applyFenceDesign(fences,'coast',bad).ok,false);assert.deepEqual(fences,reread);
});
test('opened northwestern boundary and gate are traversable while each remaining panel keeps its own collision',()=>{
  const f=restoreEnclosures(null).gardens.meadow;
  for(const [i,line] of FENCE_LINES.entries()){
    const [a,b]=line,p=[(a[0]+b[0])/2,(a[1]+b[1])/2];
    assert.equal(fenceSectionNear(...p),i);assert.equal(fenceBlocks(f,...p),true);
    f.sides[i]='open';assert.equal(fenceBlocks(f,...p),false);f.sides[i]='board';
  }
  assert.equal(fenceSectionNear(-.33,-2.24),'gate');assert.equal(fenceSectionNear(12,13),null);
  for(const gate of ['plain','arbor','swing']){f.gate=gate;assert.equal(fenceBlocks(f,-.33,-2.24),false);}
});

test('a shoulder-height board limits the camera across its face while an open side or an overhead view stays clear',()=>{
  const f=restoreEnclosures(null).gardens.meadow,ground=()=>0;
  const a={x:3.5,y:1.18,z:-1},b={x:3.5,y:1.31,z:-4};
  f.sides[1]='board';assert.ok(fenceCameraDistance(f,a,b,ground)<1.5);
  f.sides[1]='open';assert.ok(fenceCameraDistance(f,a,b,ground)>3);
  f.sides[1]='board';assert.ok(fenceCameraDistance(f,{...a,y:1.9},{...b,y:3.4},ground)>3);
});


test('a wide orbit clears a solid board in front of the hands without changing a high view or an open fence',()=>{
  const f=getFenceDesign(restoreEnclosures(null),'meadow'),flat=()=>0;
  const waist={x:-4.29,y:.70,z:-1.60},eye={x:-1.0184,y:4.3099,z:-5.9795};
  assert.equal(fenceCameraLift(f,waist,eye,flat),0);
  f.sides[0]='board';
  assert.equal(fenceCameraLift(f,waist,eye,flat),1.9);
  const high={...eye,y:7.683};
  assert.equal(fenceCameraLift(f,waist,high,flat),0);
  const near={...eye,y:5.8};
  const lift=fenceCameraLift(f,waist,near,flat);
  assert.ok(lift>0&&lift<1.9);
  assert.ok(fenceCameraLift(f,waist,{...near,y:near.y+lift+1e-6},flat)<1e-6);
  assert.equal(fenceCameraLift(f,waist,{...eye,z:3},flat),0);
});
