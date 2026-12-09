import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,Object3D,Vector3} from 'three';
import {rockLizard} from '../src/fauna-lizard.js';
import {treeFrog} from '../src/fauna-frog.js';

function sampler(animal){
  const world=new Object3D(),body=new Object3D(),matrix=new Matrix4(),aim=new Vector3();
  const rig={feet:new Map(),set(name,start,end){if(name.endsWith(' foot'))this.feet.set(name,end.clone());},flush(){}};
  function write(i,x,y,z,rx,ry,rz){if(i!==0)return;body.position.set(x,y,z);body.rotation.set(rx,ry,rz,'YXZ');body.updateMatrix();}
  return (t,still=false)=>{
    animal.pose(t,still,[rig,null,{set(){},flush(){}}],world,write,{x:0,z:0},0,aim);
    matrix.multiplyMatrices(world.matrix,body.matrix);
    return {center:world.position.clone(),aim:aim.clone(),
      feet:[...rig.feet].map(([key,at])=>({key,at:at.clone().applyMatrix4(matrix)}))};
  };
}

test('the lizard plants diagonal toes on the stone as its body crosses the resting place and rounds both turns',()=>{
  const sample=sampler(rockLizard());let previous=sample(10.2),steps=0,planted=0,slip=0,lift=0;
  for(let t=10.208;t<22;t+=.008){
    const now=sample(t);const moving=now.center.distanceTo(previous.center)>.00012;
    const grounded=now.feet.map(v=>v.at.y<.00321);
    if(moving){
      assert.ok(grounded.some(Boolean));
      for(let i=0;i<now.feet.length;i++){
        if(grounded[i]&&previous.feet[i].at.y<.00321){
          slip=Math.max(slip,now.feet[i].at.distanceTo(previous.feet[i].at));planted++;
        }else if(!grounded[i])lift=Math.max(lift,now.feet[i].at.y);
      }
      if(grounded.filter(Boolean).length===2){assert.equal(grounded[0],grounded[3]);assert.equal(grounded[1],grounded[2]);steps++;}
    }
    previous=now;
  }
  assert.ok(steps>60&&planted>200);assert.ok(lift>.01);assert.ok(slip<.00011,'largest planted toe movement '+slip);
  assert.ok(sample(4,true).aim.distanceTo(sample(15,true).aim)<.000001);
});

test('the frog pushes off with its hind legs and cushions the landing with its hands, all on the perch',()=>{
  const sample=sampler(treeFrog()),rest=sample(10.24);
  let air=0,landing=0,pushing=0,peak=0;
  for(let t=10.27;t<10.85;t+=.004){
    const {feet,aim}=sample(t),hands=feet.filter(f=>f.key.includes('hand')),hind=feet.filter(f=>!f.key.includes('hand'));
    const h=hands[0].at.y,r=hind[0].at.y;
    if(h>.006&&r<.0056)pushing++;
    if(h<.0056&&r>.006)landing++;
    if(h>.012&&r>.012)air++;
    peak=Math.max(peak,aim.y-rest.aim.y);
    assert.ok(feet.every(f=>f.at.y>=.00549&&Math.hypot(f.at.x,f.at.z)<.22));
  }
  assert.ok(pushing>4&&air>8&&landing>4&&peak>.045);
  const still1=sample(7,true),still2=sample(10.52,true);
  assert.deepEqual(still1.feet,still2.feet);
});
