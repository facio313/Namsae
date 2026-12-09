import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Matrix4,Quaternion,Scene,Vector3} from 'three';
import {createWalkingDrive,WALK_PACE,RUN_PACE} from '../src/walking-pace.js';
import {createEcology} from '../src/ecology.js';
import {createGardener} from '../src/models.js';

test('the comparison figure stays unequipped, selected gear is reused and water originates at the carried rose',()=>{
  const avatar=createGardener(),root=avatar.object,out=new Vector3();
  for(let i=0;i<90;i++)avatar.update(1/60,false);
  assert.equal(root.getObjectByName('Verdigris watering can'),undefined);
  avatar.setTool('plant','carrot');const bag=root.getObjectByName('Folded seed satchel');
  const shell=bag.children[0],colors=shell.geometry.attributes.color;
  avatar.setTool('plant','eggplant');
  assert.equal(shell.userData.cropId,'eggplant');assert.ok(colors.version>=2);
  avatar.setTool('water');
  for(let i=0;i<35;i++)avatar.update(1/60,false,'water');
  assert.equal(bag.visible,false);assert.strictEqual(avatar.waterSpout(out),out);
  assert.ok(out.y>.45&&out.y<.85&&out.z>.45&&out.x>.25);
  const old=out.clone();root.position.set(5,2,-3);
  assert.ok(avatar.waterSpout(out).distanceTo(old.add(root.position))<1e-6);
  avatar.setTool('inspect');assert.equal(avatar.waterSpout(out),null);
  avatar.setTool('plant','lavender');assert.strictEqual(root.getObjectByName('Folded seed satchel'),bag);
  avatar.dispose();
});

test('each crop appears in the basket for a timed interval, including after switching tools',()=>{
  const avatar=createGardener(),root=avatar.object;
  avatar.setTool('harvest');
  const ids=['carrot','tomato','pea','strawberry','pumpkin','lavender','lettuce','eggplant','corn'];
  for(const id of ids){
    avatar.harvested(id);
    const all=root.getObjectByName('Willow harvest basket').children.filter(m=>m.name.startsWith('Harvested ')&&m.visible);
    assert.equal(all.length,1);assert.equal(all[0].name,'Harvested '+id);
  }
  const corn=root.getObjectByName('Harvested corn');
  avatar.setTool('water');for(let i=0;i<25;i++)avatar.update(.1,true,'idle',3.25);
  avatar.setTool('harvest');assert.equal(corn.visible,true);
  for(let i=0;i<35;i++)avatar.update(.1,false,'idle');
  assert.equal(corn.visible,false);
  avatar.harvested('corn');assert.strictEqual(root.getObjectByName('Harvested corn'),corn);assert.equal(corn.visible,true);
  avatar.dispose();
});

test('slow travel, walking and running produce distinct footprints and forward lean',()=>{
  function gait(speed){
    const avatar=createGardener(),root=avatar.object,body=root.getObjectByName('Apron and shell');
    const contacts=[];let lean=0,samples=0;
    try{
      avatar.setGroundSampler(()=>0);
      avatar.setFootfallListener(step=>{if(step.left)contacts.push(step.z);});
      for(let i=0;i<360;i++){
        root.position.z+=speed/60;avatar.update(1/60,true,'idle',speed);
        if(i>60){lean+=body.rotation.x;samples++;}
      }
      const strides=contacts.slice(2).map((z,i)=>z-contacts[i+1]);
      assert.ok(strides.length>=4);
      return {stride:strides.reduce((a,b)=>a+b,0)/strides.length,lean:lean/samples};
    }finally{avatar.dispose();}
  }
  const slow=gait(.5),walk=gait(WALK_PACE),run=gait(RUN_PACE);
  assert.ok(slow.stride<walk.stride*.6);
  assert.ok(run.stride>walk.stride*1.35);
  assert.ok(run.lean>walk.lean+.07);
});

test('a hanging basket follows acceleration and braking while a full can is held steadier at the grip',()=>{
  function carry(tool,name,hand){
    const avatar=createGardener(),root=avatar.object,drive=createWalkingDrive();
    const direction=new Vector3(),rotation=new Quaternion(),mount=new Vector3(),palm=new Vector3();
    avatar.setGroundSampler(()=>0);avatar.setTool(tool);
    const prop=root.getObjectByName(name);
    function move(frames,pace){
      const angles=[];
      for(let i=0;i<frames;i++){
        const travel=drive.advance(1/60,0,pace?1:0,pace,0),speed=travel.z*60;
        root.position.z+=travel.z;avatar.update(1/60,speed>.00001,'idle',speed);
        prop.getWorldQuaternion(rotation);direction.set(0,-1,0).applyQuaternion(rotation);
        angles.push(Math.atan2(-direction.z,-direction.y));
        assert.ok(prop.getWorldPosition(mount).distanceTo(avatar.workGrip(hand,palm))<1e-7);
      }
      return angles;
    }
    try{
      move(75,0);const start=move(40,WALK_PACE);move(70,WALK_PACE);move(42,RUN_PACE);
      const stop=move(37,0),rest=move(80,0);
      return {start:Math.max(...start),stop:Math.min(...stop),rest:rest.at(-1)};
    }finally{avatar.dispose();}
  }
  const basket=carry('harvest','Willow harvest basket',0),can=carry('water','Verdigris watering can',1);
  assert.ok(basket.start>.15&&basket.stop<-.17);
  assert.ok(can.start>0&&can.start<basket.start*.78);
  assert.ok(can.stop<0&&Math.abs(can.stop)<Math.abs(basket.stop)*.78);
  assert.ok(Math.abs(basket.rest)<.018&&Math.abs(can.rest)<.018);
});

test('each water droplet starts at the current nozzle and continues independently in flight',()=>{
  const scene=new Scene(),ecology=createEcology(scene,'meadow'),player=new Vector3(0,0,0),origin=new Vector3(.41,.62,.59);
  const matrix=new Matrix4(),pos=i=>{drops.getMatrixAt(i,matrix);return new Vector3().setFromMatrixPosition(matrix);};
  const drops=scene.getObjectByName('Water drops');
  let launches=0;
  ecology.action('water',{x:0,y:.354,z:1},player,()=>{launches++;return origin;});
  ecology.update(.16,.16,player,{hour:11,minute:0,weatherId:'clear'},[]);
  assert.equal(drops.count,0);assert.equal(launches,0);
  ecology.update(.022,.182,player,{hour:11,minute:0,weatherId:'clear'},[]);
  const first=pos(0);assert.ok(first.distanceTo(origin)<.02);assert.equal(launches,1);
  origin.x=-.47;
  ecology.update(.028,.03,player,{hour:11,minute:0,weatherId:'clear'},[]);
  assert.equal(launches,2);assert.ok(pos(0).x>.28);assert.ok(pos(1).distanceTo(origin)<.03);
  ecology.dispose();
});

test('ground watering first tilts the physical rose, releases along its normal, and lands on the chosen cell at every heading',()=>{
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const scene=new Scene(),avatar=createGardener(),ecology=createEcology(scene);
    const player=avatar.object.position,soil=new Vector3(Math.sin(yaw)*1.03,.354,Math.cos(yaw)*1.03);
    const tip=new Vector3(),axis=new Vector3(),pos=new Vector3(),matrix=new Matrix4(),rotation=new Quaternion();
    const drops=scene.getObjectByName('Water drops'),rings=scene.getObjectByName('Soil contact');
    const dt=1/120,conditions={hour:11,minute:0,weatherId:'clear'};
    let launched=false,landed=false;
    try{
      avatar.setGroundSampler(()=>0);avatar.object.rotation.y=yaw;avatar.setTool('water');
      avatar.setWorkTarget('water',soil.x,soil.y+.006,soil.z);
      ecology.action('water',soil,player,normal=>avatar.waterSpout(tip,normal));
      for(let frame=1;frame<=120;frame++){
        avatar.update(dt,false,frame*dt<.85?'water':'idle');
        ecology.update(dt,frame*dt,player,conditions,[]);
        if(frame*dt<.18)assert.equal(drops.count,0);
        if(!launched&&drops.count){
          drops.getMatrixAt(0,matrix);matrix.decompose(pos,rotation,new Vector3());
          avatar.waterSpout(tip,axis);
          const mesh=avatar.object.getObjectByName('Verdigris watering can shell');
          const face=new Vector3(0,1,1).transformDirection(mesh.matrixWorld);
          assert.ok(axis.angleTo(face)<1e-6);
          assert.ok(axis.y<0&&new Vector3(0,1,0).applyQuaternion(rotation).angleTo(face)<.015);
          assert.ok(pos.distanceTo(tip)<.005);
          const target=soil.clone().sub(tip);target.y=0;axis.y=0;
          assert.ok(target.angleTo(axis)<.025);
          launched=true;
        }
        if(!landed&&rings.count){
          rings.getMatrixAt(0,matrix);pos.setFromMatrixPosition(matrix);
          assert.ok(Math.hypot(pos.x-soil.x,pos.z-soil.z)<.19&&Math.abs(pos.y-soil.y)<.04);
          landed=true;
        }
      }
      assert.ok(launched&&landed);
    }finally{avatar.dispose();ecology.dispose();}
  }
});

test('a watering receipt follows its own last drop and landing, including the reduced-motion ring',()=>{
  const previous=globalThis.matchMedia;
  try{
    for(const reduced of [false,true]){
      globalThis.matchMedia=()=>({matches:reduced});
      const scene=new Scene(),ecology=createEcology(scene),player=new Vector3();
      try{
        const at=new Vector3(0,.354,1),tip=new Vector3(.2,.65,.4);
        const drops=scene.getObjectByName('Water drops'),rings=scene.getObjectByName('Soil contact');
        const start=()=>ecology.action('water',at,player,axis=>{axis.set(0,-.3,1).normalize();return tip;});
        const first=start();
        let lateLanding=false,visible=false;
        for(let frame=1;frame<=100;frame++){
          ecology.update(1/60,frame/60,player);
          if(drops.count||rings.count){
            visible=true;
            assert.equal(first.active,true);
            if(frame/60>.85&&rings.count)lateLanding=true;
          }
        }
        assert.equal(visible,true);assert.equal(lateLanding,!reduced);
        assert.equal(first.active,false);
        const second=start();assert.equal(second.active,true);assert.equal(first.active,false);
        ecology.finishAction();assert.equal(second.active,false);
      }finally{ecology.dispose();}
    }
  }finally{
    if(previous)globalThis.matchMedia=previous;else delete globalThis.matchMedia;
  }
});

test('working boots maintain ground contact while kneeling, pouring, recovering and walking',()=>{
  const avatar=createGardener(),soleBounds=new Box3(),feet=[];
  avatar.object.traverse(m=>{if(m.isMesh&&m.name==='Work boot')feet.push(m);});
  for(const action of ['plant','harvest','water','inspect','idle']){
    if(action!=='idle')avatar.setTool(action);
    for(let frame=0;frame<40;frame++){
      const walking=action==='idle';if(walking)avatar.object.position.z+=WALK_PACE/60;
      avatar.update(1/60,walking,action,walking?WALK_PACE:0);
      avatar.object.updateWorldMatrix(true,true);
      const ground=Math.min(...feet.map(f=>soleBounds.setFromObject(f,true).min.y));
      assert.ok(ground>-.004&&ground<.006,action+' '+ground);
    }
  }
  avatar.dispose();
});

test('sown grains leave the moving palm separately after the seed packet is opened',()=>{
  const scene=new Scene(),ecology=createEcology(scene,'meadow'),player=new Vector3(),palm=new Vector3(.28,.68,.35);
  const grains=scene.getObjectByName('Sown seed and turned soil');let launches=0;
  try{
    ecology.action('plant',{x:.36,y:.354,z:.78},player,()=>{launches++;return palm;});
    ecology.update(.14,.14,player,{hour:10,minute:0},[]);assert.equal(grains.count,0);
    ecology.update(.0601,.2001,player,{hour:10,minute:0},[]);
    const m=new Matrix4(),at=i=>{grains.getMatrixAt(i,m);return new Vector3().setFromMatrixPosition(m);};
    assert.equal(launches,1);assert.ok(at(0).distanceTo(palm)<.004);
    palm.x=-.19;ecology.update(.029,.2291,player,{hour:10,minute:0},[]);
    assert.equal(launches,2);assert.ok(at(0).x>.26);assert.ok(at(1).x<-.16);
  }finally{ecology.dispose();}
});
