import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {WALK_PACE} from '../src/walking-pace.js';
import {createGardener} from '../src/gardener-rig.js';

test('the resting gardener plants both feet and folds the arms below the shoulder covers',()=>{
  const avatar=createGardener();
  try{
    avatar.setTool('inspect');avatar.setGroundSampler(()=>0);
    const joints=name=>{
      const result=[];
      avatar.object.traverse(o=>{if(o.isGroup&&o.name===name)result.push(o);});
      return result;
    };
    const shoulder=joints('Shoulder'),cover=joints('Shoulder cover'),elbow=joints('Elbow');
    const position=object=>object.getWorldPosition(new Vector3());
    for(let i=0;i<100;i++)avatar.update(1/60,false,'idle',0);
    const boots=joints('Work boot').map(position),hips=joints('Step')[0];
    assert.ok(hips.position.x>.01);
    for(let i=0;i<2;i++){
      const side=i===0?-1:1,outer=side*position(elbow[i]).x;
      assert.ok(outer>side*position(shoulder[i]).x+.06);
      assert.ok(outer>side*avatar.workGrip(i,new Vector3()).x+.02);
      assert.ok(Math.abs(cover[i].rotation.z)<Math.abs(shoulder[i].rotation.z)*.5);
    }
    for(let i=0;i<100;i++)avatar.update(1/60,false,'idle',0);
    joints('Work boot').forEach((boot,i)=>assert.ok(position(boot).distanceTo(boots[i])<.001));
    const pelvicCentre=new Vector3(),weightShift=[];
    for(let i=0;i<160;i++){
      avatar.object.position.z+=WALK_PACE/60;avatar.update(1/60,true,'idle',WALK_PACE);
      if(i>40)weightShift.push(hips.localToWorld(pelvicCentre.set(0,.6225,0)).x);
    }
    assert.ok(Math.min(...weightShift)<-.007&&Math.max(...weightShift)>.007);
    assert.ok(weightShift.slice(1).every((x,i)=>Math.abs(x-weightShift[i])<.025));
  }finally{avatar.dispose();}
});
