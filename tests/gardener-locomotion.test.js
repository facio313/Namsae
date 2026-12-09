import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {createGardener} from '../src/gardener-rig.js';
import {createWalkingDrive,WALK_PACE,RUN_PACE} from '../src/walking-pace.js';

function observeCourse(hz,ground,course,bearing=0){
  const avatar=createGardener(),root=avatar.object,drive=createWalkingDrive();
  const head=root.getObjectByName('Visor and sapling'),hips=root.getObjectByName('Step'),joints=[],hulls=[];
  const v=new Vector3();
  root.traverse(node=>{
    if(node.isGroup&&node.name==='Knee')joints.push(node);
    if(!node.isMesh||node.name!=='Work boot')return;
    const attr=node.geometry.attributes.position,points=new Map();
    for(let i=0;i<attr.count;i++){
      if(Math.abs(attr.getY(i)+.1325)>.00005)continue;
      const p=new Vector3().fromBufferAttribute(attr,i);
      points.set(p.x+','+p.z,p);
    }
    hulls.push({node,points:[...points.values()]});
  });
  try{
    avatar.setGroundSampler(ground);root.rotation.y=bearing;let previous=null,ankles=null;
    return course.map(([seconds,heading,pace])=>{
      const samples=[];
      for(let t=0;t<seconds-1e-8;){
        const dt=Math.min(1/hz,seconds-t);
        const dx=heading*Math.sin(bearing),dz=heading*Math.cos(bearing);
        const tread=avatar.stepTerrain(root.position.x,root.position.z,dx,dz);
        const travel=drive.advance(dt,dx,dz,Math.min(pace,tread.pace),root.rotation.y);
        root.rotation.y=travel.yaw;root.position.x+=travel.x;root.position.z+=travel.z;
        root.position.y=ground(root.position.x,root.position.z);
        const speed=Math.hypot(travel.x,travel.z)/dt;avatar.update(dt,speed>.00001,'idle',speed);
        root.updateMatrixWorld(true);
        const gaps=hulls.map(({node,points})=>Math.min(...points.map(p=>{
          v.copy(p).applyMatrix4(node.matrixWorld);return v.y-ground(v.x,v.z);
        })));
        const headY=head.getWorldPosition(v).y,now=hulls.map(({node})=>node.getWorldPosition(v).y);
        samples.push({near:Math.min(...gaps),pelvis:hips.position.y,knee:Math.max(...joints.map(j=>j.rotation.x)),
          vertical:previous===null?0:Math.abs(headY-previous)/dt,
          ankle:ankles?Math.max(...now.map((y,i)=>Math.abs(y-ankles[i])/dt)):0,z:root.position.z});
        previous=headY;ankles=now;t+=dt;
      }
      return samples;
    });
  }finally{avatar.dispose();}
}

test('walking retains support, running has flight, and a sprint stop keeps both knees under the body',()=>{
  const stages=[[.35,0,0],[3,1,WALK_PACE],[.66,0,0],[1.65,1,RUN_PACE],[.68,0,0],[1.7,-1,WALK_PACE],[1.1,1,WALK_PACE],[.7,0,0]];
  for(const hz of [22,60]){
    const sample=observeCourse(hz,()=>0,stages);
    assert.ok(sample[1].every(f=>Math.abs(f.near)<.006));
    const running=sample[3].slice(Math.ceil(.48*hz));
    const flight=running.filter(f=>f.near>.010).length/running.length;
    assert.ok(flight>.08&&flight<.42,'running flight '+flight);
    assert.ok(sample.flat().every(f=>f.near>-.001&&f.pelvis>-.15));
  }
});

test('the actual boot hull clears eight stair risers in both directions while hips descend before the leading heel lands',()=>{
  const ground=(_x,z)=>Math.min(8,Math.max(0,Math.floor((z-.74)/.285)+1))*.163;
  const stages=[[.35,0,0],[3.85,1,WALK_PACE],[.63,0,0],[4.35,-1,WALK_PACE],[.66,0,0]];
  for(const hz of [18,30,60]){
    const samples=observeCourse(hz,ground,stages);
    for(const list of [samples[1],samples[3]]){
      assert.ok(list.every(f=>f.near>-.001),'the heel or toe crossed a riser');
      assert.ok(list.every(f=>f.knee<150*Math.PI/180),'the leg folded back into the knee');
      assert.ok(list.every(f=>f.vertical<1.85),'the head jumped a tread in a frame');
    }
  }
});

test('reversing on a tread releases the settling heel before the next walking step',()=>{
  const ground=(_x,z)=>.173*Math.max(0,Math.min(9,Math.floor((z-.72)/.284)+1));
  // Stops of less than half a second can interrupt the last settling step.
  for(const [hz,climb] of [[12,2.704],[20,3.448],[24,3.262]]){
    const course=observeCourse(hz,ground,[[.24,0,0],[climb,1,WALK_PACE],[.38,0,0],[climb+1,-1,WALK_PACE]]);
    assert.ok(course[3].every(f=>f.near>-.001&&f.near<.018),'lost the support tread at '+hz+' Hz');
  }
});

test('an intermediate route point carries a nearly landed heel through a corner',()=>{
  const dt=1/60;
  for(const [degrees,frames] of [[20,60],[47,45],[47,57]]){
    const actor=createGardener(),root=actor.object,hips=root.getObjectByName('Step');
    const angle=degrees*Math.PI/180;let lowest=0;
    function advance(speed,heading,yaw,passedWaypoint=false){
      root.rotation.y=yaw;root.position.x+=Math.sin(heading)*speed*dt;root.position.z+=Math.cos(heading)*speed*dt;
      actor.update(dt,speed>.00001,'idle',speed,passedWaypoint);lowest=Math.min(lowest,hips.position.y);
    }
    try{
      actor.setGroundSampler(()=>0);
      for(let i=0;i<20;i++)advance(0,0,0);
      for(let i=0;i<frames;i++)advance(Math.min(2.58,(i+1)*.16),0,0);
      for(let i=0;i<14;i++)advance(2.58-(i+1)*.175,0,0);
      advance(.018,0,0,true);
      for(let i=1;i<=49;i++)advance(Math.min(2.58,.52+i*.16),angle,Math.min(angle,i*7.2*dt));
      assert.ok(lowest>-.12,'the support leg buckled at the corner');
    }finally{actor.dispose();}
  }
});

test('the torso leans into an incline and the head stays steadier as the stride shortens',()=>{
  const angle=(node,v)=>{
    const base=node.getWorldPosition(new Vector3());
    node.localToWorld(v.set(0,1,0)).sub(base);
    return Math.atan2(v.z,v.y);
  };
  function incline(grade){
    const avatar=createGardener(),root=avatar.object,body=root.getObjectByName('Apron and shell'),head=root.getObjectByName('Visor and sapling');
    const v=new Vector3(),steps=[];let chest=0,sight=0,count=0;
    try{
      avatar.setGroundSampler((_x,z)=>z*grade);avatar.setFootfallListener(f=>{if(f.left)steps.push(f.z);});
      for(let i=0;i<255;i++){
        root.position.z+=1.39/60;root.position.y=root.position.z*grade;
        avatar.update(1/60,true,'idle',1.39);
        if(i>75){chest+=angle(body,v);sight+=angle(head,v);count++;}
      }
      return {chest:chest/count,head:sight/count,stride:(steps.at(-1)-steps[1])/(steps.length-2)};
    }finally{avatar.dispose();}
  }
  const down=incline(-.34),flat=incline(0),up=incline(.34);
  assert.ok(up.chest>flat.chest+.09&&down.chest<flat.chest-.04);
  assert.ok(Math.abs(up.head-down.head)<(up.chest-down.chest)*.42);
  assert.ok(up.stride<flat.stride*.95&&down.stride<flat.stride*.95);
});

test('a diagonal boot crosses the stair nosing before descending without snapping the knee or body',()=>{
  const ground=(_x,z)=>Math.min(8,Math.max(0,Math.floor((z-.75)/.285)+1))*.163;
  for(const degrees of [0,40,55]){
    const angle=degrees*Math.PI/180,seconds=3.6/Math.cos(angle)/.78;
    const stages=[[.25,0,0],[seconds,1,WALK_PACE],[.5,0,0],[seconds,-1,WALK_PACE]];
    const course=observeCourse(60,ground,stages,angle);
    const treads=[...course[1],...course[3]].filter(f=>f.z>.49&&f.z<3.05);
    const ankleSpeeds=treads.map(f=>f.ankle).sort((a,b)=>a-b);
    assert.ok(treads.length>200);
    assert.ok(treads.every(f=>f.near>-.001&&f.knee<150*Math.PI/180&&f.vertical<2.25));
    assert.ok(ankleSpeeds[Math.floor(ankleSpeeds.length*.95)]<3.8);
  }
});

test('contact shadows lie on the occupied treads with no triangle across the riser',()=>{
  const actor=createGardener(),root=actor.object,ground=(x,z)=>z-.27*x>.018?.18:0,v=new Vector3();
  try{
    actor.setGroundSampler(ground);root.rotation.y=.31;
    for(let i=0;i<40;i++)actor.update(1/60,false,'idle',0);
    root.updateMatrixWorld(true);
    const patch=root.getObjectByName('장화 밑의 접촉 그림자'),points=patch.geometry.attributes.position,index=patch.geometry.index.array;
    const heights=[];
    for(let i=0;i<points.count;i++){
      v.fromBufferAttribute(points,i).applyMatrix4(patch.matrixWorld);heights.push(ground(v.x,v.z));
      assert.ok(Math.abs(v.y-heights[i]-.0036)<.0001);
    }
    assert.equal(new Set(heights).size,2);
    let drawn=0;
    for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2];if(a===c)continue;
      assert.equal(heights[a],heights[b]);assert.equal(heights[a],heights[c]);drawn++;
    }
    assert.ok(drawn>80);
  }finally{actor.dispose();}
});

test('the work boot rolls through toe-off when the next stride shortens at a bend',()=>{
  const avatar=createGardener(),root=avatar.object,boots=['Left hip','Right hip'].map(side=>root.getObjectByName(side).getObjectByName('Work boot'));
  const intervals=[.017,.033,.009,.044,.006];let t=0,previous=null,peak=0;
  try{
    avatar.setGroundSampler(()=>0);
    for(let i=0;i<225;i++){
      const dt=intervals[i%intervals.length],speed=Math.max(0,Math.min(2.62,(t-.3)*6.9));
      const angle=t<1.1?0:t<2.2?.65:0,difference=angle-root.rotation.y;
      root.rotation.y+=Math.sign(difference)*Math.min(Math.abs(difference),6.8*dt);
      root.position.x+=Math.sin(angle)*speed*dt;root.position.z+=Math.cos(angle)*speed*dt;
      avatar.update(dt,speed>.0001,'idle',speed);root.updateMatrixWorld(true);
      const roll=boots.map(boot=>{
        const m=boot.matrixWorld.elements;
        return Math.atan2(-m[9],Math.hypot(m[8],m[10]));
      });
      if(previous)for(let j=0;j<2;j++)peak=Math.max(peak,Math.abs(roll[j]-previous[j])/dt);
      previous=roll;t+=dt;
    }
    assert.ok(peak>4&&peak<16,'peak boot pitch speed '+peak);
  }finally{avatar.dispose();}
});
