import assert from 'node:assert/strict';
import test from 'node:test';
import {Scene} from 'three';
import {createWorld} from '../src/world.js';

test('a coastal trunk blocks its full walking clearance across spatial cell edges',t=>{
  const world=createWorld(new Scene(),'coast');
  t.after(()=>world.dispose());
  const cell=v=>Math.floor((v+24)/4);
  let crossings=0;
  for(const tree of world.trees){
    const radius=tree.r+.14;
    for(let direction=0;direction<16;direction++){
      const dx=Math.cos(direction*Math.PI/8),dz=Math.sin(direction*Math.PI/8);
      const x=tree.x+radius*dx,z=tree.z+radius*dz;
      if(cell(x)===cell(tree.x)&&cell(z)===cell(tree.z))continue;
      if(!world.canWalk(x+dx*1e-6,z+dz*1e-6))continue;
      assert.equal(world.canWalk(x-dx*1e-6,z-dz*1e-6),false);
      crossings++;
    }
  }
  assert.ok(crossings>0);
});
