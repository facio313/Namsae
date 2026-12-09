import test from 'node:test';
import assert from 'node:assert/strict';
import { clearSegment, findPath, insideBed, clearsRoundObstacles } from '../src/navigation.js';

const walkable=(x,z)=>Math.abs(x)<24 && Math.abs(z)<24 && !insideBed(x,z,.18);

test('a work order crossing from the strawberry bed to the northwest plot goes around the tomato bed corner',()=>{
  const start={x:1.71,z:2.27}, goal={x:-4.29,z:-1.53};
  assert.equal(clearSegment(start,{x:.5,z:1},walkable),false);
  assertRoutableAtWalkingSpeed(start,goal);
});

test('the cottage walk from the southern beds clears the full edge of the raised bed',()=>{
  assert.equal(clearSegment({x:1,z:5.5},{x:-.5,z:3},walkable),false);
  assertRoutableAtWalkingSpeed({x:3,z:5.33},{x:-8.27,z:-2.10});
});

function assertRoutableAtWalkingSpeed(start,goal) {
  const route=findPath(start,goal,walkable);
  assert.ok(route.length>0);
  assert.deepEqual(route.at(-1),goal);
  let p=start;
  for (const next of route) {
    const distance=Math.hypot(next.x-p.x,next.z-p.z);
    const steps=Math.max(1,Math.ceil(distance/.015));
    for(let i=1;i<=steps;i++){
      assert.ok(walkable(p.x+(next.x-p.x)*i/steps,p.z+(next.z-p.z)*i/steps));
    }
    p=next;
  }
}


test('the creek photograph can be reached past the tangent of the meadow tree at any step length',()=>{
  const trees=[{x:8.2,z:-6.1,r:6.5*.071}],start={x:8,z:-5.5},goal={x:9,z:-5.5};
  const floor=(x,z)=>Math.abs(x)<24&&Math.abs(z)<24&&!trees.some(t=>Math.hypot(t.x-x,t.z-z)<t.r+.14);
  const across=(a,b)=>clearsRoundObstacles(a,b,trees,.14);
  assert.ok(floor(start.x,start.z)&&floor(goal.x,goal.z));
  assert.equal(across(start,goal),false);
  const path=findPath(start,goal,floor,across);assert.deepEqual(path.at(-1),goal);
  let last=start;
  for(const next of path){assert.ok(across(last,next));last=next;}
  assert.ok(clearsRoundObstacles(start,goal,trees,.14,()=>true));
});
