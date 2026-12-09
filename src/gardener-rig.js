import * as THREE from 'three';
import {point,withDispose} from './model-form.js';
import {carryingArm,createGardenTools} from './model-tools.js';
import {GardenerForm,gardenerMaterial,wardrobeClimate} from './gardener-surface.js';
import {chest,helmet,eyeGlass,capSprout} from './gardener-armor.js';
import {shoulderShell,upperArm,lowerArm,fingers,thigh,shin,boot} from './gardener-limbs.js';

import {createCarryMotion} from './gardener-carry.js';
import {createFooting} from './gardener-footing.js';
import {WALK_PACE,RUN_PACE} from './walking-pace.js';
import {createArmReach,handMount} from './gardener-reach.js';
import {bindGardenerShell} from './gardener-skin.js';
import {fieldPack} from './gardener-pack.js';

function joint(parent,material,name,origin,draw){
  const group=new THREE.Group();group.name=name;group.position.copy(origin);
  const form=new GardenerForm();draw(form);group.add(form.mesh(material,name));
  parent.add(group);return group;
}

export function createGardener(){
  const object=new THREE.Group();object.name='Orchard keeper';
  const climate=wardrobeClimate(),material=gardenerMaterial(climate.value),hips=new THREE.Group();hips.name='Step';object.add(hips);
  const legs=[-1,1].map(s=>{
    const hip=joint(hips,material,s<0?'Left hip':'Right hip',point(s*.127,.6225,0),f=>thigh(f,s));
    const knee=joint(hip,material,'Knee',point(0,-.237,0),f=>shin(f,s));
    const foot=joint(knee,material,'Work boot',point(0,-.253,0),f=>boot(f,s));
    hip.children[0].scale.y=.237/.205;knee.children[0].scale.y=.253/.218;
    return {hip,knee,foot};
  });
  const body=joint(hips,material,'Apron and shell',point(0,.655,0),chest);
  const pack=joint(body,material,'Field pack straps',point(0,.374,-.198),fieldPack);
  pack.children[0].position.copy(pack.position).negate();
  const head=joint(body,material,'Visor and sapling',point(0,.516,.001),helmet);
  head.scale.set(.706,.744,.815);
  const sprout=joint(head,material,'Living cap sprout',point(-.095,.351,-.024),capSprout);
  sprout.children[0].position.copy(sprout.position).negate();
  const eyes=joint(head,material,'Eyes',point(0,.228,.185),eyeGlass);
  const arms=[-1,1].map(s=>{
    const socket=point(s*.289,.385,.003);
    const shoulder=joint(body,material,'Shoulder',socket,f=>upperArm(f,s));
    const pauldron=joint(body,material,'Shoulder cover',socket,f=>shoulderShell(f,s));
    const elbow=joint(shoulder,material,'Elbow',point(s*.012,-.207,0),f=>lowerArm(f,s));
    const handForm=new GardenerForm();fingers(handForm,s);
    const digits=new THREE.Bone();digits.name='Finger knuckles';
    digits.position.set(0,-.222,.023);digits.add(handForm.mesh(material,'Articulated fingers'));elbow.add(digits);
    return {shoulder,pauldron,elbow,fingers:digits};
  });
  const shell=bindGardenerShell(object,material);
  const footing=createFooting(object,hips,legs);
  const tools=createGardenTools(arms,material,object);
  const carry=createCarryMotion(),movingGrip=new THREE.Vector3();
  const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp;
  const weights = {plant: 0, water: 0, harvest: 0, inspect: 0};
  const load = [0, 0];
  const reach=createArmReach(body,head,arms[1]);
  const fieldTarget=new THREE.Vector3(),reachPoint=new THREE.Vector3(),leftPalm=new THREE.Vector3();
  const shoulderAt=new THREE.Vector3(),raisedGrip=new THREE.Vector3();
  function pourInto(intake,weight){
    const amount=clamp(weight,0,1),tilt=.12+.44*amount;
    arms[1].shoulder.getWorldPosition(shoulderAt);
    const dx=intake.x-shoulderAt.x,dz=intake.z-shoulderAt.z;
    const yaw=Math.atan2(dx,dz),flat=Math.hypot(dx,dz);
    // Lift the handle enough for gravity to carry the water into a raised cup.
    // The can's rose is below and in front of its grip even when the elbow is high.
    const rise=clamp(intake.y+.12+.075*Math.cos(tilt)+.271*Math.sin(tilt)-shoulderAt.y,-.18,.409);
    const spoutFront=.271*Math.cos(tilt)-.075*Math.sin(tilt);
    const travel=clamp(flat-spoutFront,0,Math.sqrt(Math.max(.002,.443*.443-rise*rise)));
    raisedGrip.set(shoulderAt.x+Math.sin(yaw)*travel,shoulderAt.y+rise,shoulderAt.z+Math.cos(yaw)*travel);
    reach(raisedGrip,amount);
    arms[1].pauldron.quaternion.identity().slerp(arms[1].shoulder.quaternion,.29);
    tools.orient(hips,body,tilt,yaw-object.rotation.y,0);
  }
  function aimGroundWater(soil,amount){
    // The central hole and the can handle lie in one vertical plane. Turn that
    // plane from the working hand toward the soil rather than from the hips.
    arms[1].elbow.localToWorld(movingGrip.copy(handMount));
    const dx=soil.x-movingGrip.x,dz=soil.z-movingGrip.z;
    const heading=Math.atan2(dx,dz)-object.rotation.y;
    const yawOffset=Math.atan2(Math.sin(heading-.12),Math.cos(heading-.12));
    const slope=Math.atan2((movingGrip.y-soil.y)*.28,Math.max(.08,Math.hypot(dx,dz)-.12));
    const tilt=Math.PI/4+clamp(slope,.08,.82);
    tools.orient(hips,body,tilt*amount,.12+yawOffset*amount,0);
  }
  let workingCell=null,lastYaw=null,turn=0,greetingYaw=null;
  let time = 0, velocity = 0, phase = 0, lastAction = 'idle',disposed=false;
  function resetMotion(){
    footing.reset();carry.reset();velocity=0;turn=0;lastYaw=null;
  }
  withDispose(object, material);
  const disposeGeometry = object.userData.dispose;
  object.userData.dispose = () => {
    if(disposed)return;disposed=true;tools.finishGather();footing.dispose();shell.dispose();disposeGeometry();tools.dispose();
  };
  return {
    object, dispose: object.userData.dispose, setTool: tools.setTool, harvested: tools.harvested, waterSpout: tools.waterSpout,
    overrideTool:tools.overrideTool,portraitTool:tools.portraitTool,wearPortraitTool:gear=>tools.wearPortraitTool(gear,hips,body),
    setGroundSampler:footing.setGroundSampler,fitContactShadows:footing.fitContactShadows,setFootfallListener:footing.listen,resetFooting:resetMotion,stepTerrain:footing.stepTerrain,setClimate:climate.set,
    workGrip(side,out){return arms[side].elbow.localToWorld(out.copy(handMount));},
    workReach:reach,pourInto,aimGroundWater,
    greetAt(other){
      if(!other||!Number.isFinite(other.x)||!Number.isFinite(other.z))return;
      greetingYaw=Math.atan2(other.x-object.position.x,other.z-object.position.z);
      if(lastAction==='talk')phase=0;
    },
    clearFieldWork(){workingCell=null;tools.finishGather();},
    setWorkTarget(kind,x,y,z,atPlant=false,release=null){
      tools.finishGather();
      if(!['plant','water','harvest'].includes(kind)||![x,y,z].every(Number.isFinite)){workingCell=null;release?.();return;}
      workingCell=kind;phase=0;fieldTarget.set(x,y,z);tools.beginField(kind);
      if(kind==='harvest')tools.beginGather(atPlant?fieldTarget:null,release);
    },
    update(dt, moving, action = 'idle', speed, passedWaypoint=false) {
      const elapsed = Math.max(0, Number.isFinite(dt) ? dt : 0);
      dt = Math.min(elapsed, .25);
      time += dt;
      if(workingCell!==action){workingCell=null;tools.finishGather();}
      if(action==='talk'&&greetingYaw!==null){
        const r=object.rotation.y,remaining=Math.atan2(Math.sin(greetingYaw-r),Math.cos(greetingYaw-r));
        object.rotation.y+=remaining*(1-Math.exp(-dt*6));
      }else if(action!=='talk')greetingYaw=null;
      const yaw=object.rotation.y,dy=lastYaw===null?0:Math.atan2(Math.sin(yaw-lastYaw),Math.cos(yaw-lastYaw));
      lastYaw=yaw;turn=damp(turn,dt>0?clamp(dy/dt,-4,4):0,7,dt);
      const targetSpeed = moving ? clamp(Number.isFinite(speed) ? speed : WALK_PACE, 0, 7) : 0;
      velocity = damp(velocity, targetSpeed, 12, dt);
      const walk = clamp(velocity / 1.35, 0, 1);
      const run = THREE.MathUtils.smoothstep(velocity,WALK_PACE+.25,RUN_PACE);
      if (lastAction !== action) phase = 0;
      phase += dt;
      lastAction = action;
      const active = tools.tick(elapsed, action);
      for (const key in weights) weights[key] = damp(weights[key], action === key ? 1 : 0, action === key ? 10 : 11, dt);
      const {plant:sow,water:pour,harvest:harvestWeight,inspect:study}=weights;
      const pick=workingCell==='harvest'?harvestWeight*(1-.92*THREE.MathUtils.smoothstep(phase/.83,.68,1)):harvestWeight;
      const pulse = .5 - .5 * Math.cos(phase * 7.1);
      const gathering = sow + pick;
      const kneel = clamp(sow * .92 + pick * .58 + study * .15, 0, 1) * (1 - walk * .65);
      const handsBusy=clamp(sow+pour+harvestWeight+study,0,1);
      const resting=(1-walk)*(1-handsBusy)*(action==='talk'?0:1);
      // Shift between the two planted boots over several breaths.
      const relaxedSide=Math.tanh(2.15*Math.cos(time*.36+.18*Math.sin(time*.097)));
      const balance=resting*(.023*relaxedSide+.002*Math.sin(time*.43));
      const sway=footing.update(dt,velocity,walk,run,kneel,pulse,balance,targetSpeed,passedWaypoint);
      const gait=footing.motion;
      const lookingTurn=action==='idle'?turn*(1-handsBusy):0;
      const hillPitch=Math.atan(gait.grade)*(gait.grade>0?.40:.23)*walk;
      const hillRoll=-Math.atan(gait.crossGrade)*.18*walk;
      sprout.rotation.z=damp(sprout.rotation.z,.065*Math.sin(time*1.67)+sway*(.11+.06*run)*walk+turn*.025,8,dt);
      sprout.rotation.x=damp(sprout.rotation.x,.042*Math.sin(time*1.14)-.12*walk-.09*kneel,7,dt);
      pack.rotation.x=damp(pack.rotation.x,.016*Math.sin(time*1.6)+.065*Math.abs(sway)*walk-.06*kneel,9,dt);
      pack.rotation.z=damp(pack.rotation.z,-.043*sway*walk+.021*turn,9,dt);
      const lean = sow * (.32 + pulse * .09) + pick * (.27 + pulse * .12) + pour * .16 + study * .13;
      const stride = walk * (1 - .70 * kneel);
      body.position.y = .655 + Math.sin(time * 2.15) * .004 * (1 - walk);
      body.rotation.x = gait.chestPitch*.68*stride + hillPitch + lean;
      body.rotation.y = -sow * .08 + pick * (.02 + .10 * pulse) + study * .055 + gait.chestYaw*.85*stride-gait.hipYaw+lookingTurn*(.029+.009*walk);
      body.rotation.z = gait.chestRoll*.79*stride-gait.hipRoll-turn*.020*walk+hillRoll+.039*resting*relaxedSide;
      body.rotation.y+=resting*.052;
      head.rotation.y = Math.sin(time*.77)*.085*(1-walk)-gait.chestYaw*.60*stride+lookingTurn*.087+study*.17;
      head.rotation.x = (gait.headPitch*.85-gait.chestPitch*.57)*stride - hillPitch*.70 + gathering * .19 + pour * .17 + study * .21 + Math.sin(time * 1.36) * .021;
      head.rotation.z= -gait.chestRoll*.66*stride + Math.sin(time*.51)*.022*(1-walk)-resting*.032*relaxedSide-hillRoll*.60;
      eyes.position.x=.003*Math.sin(time*.65)*(1-walk);
      const blink = time % 5.1;
      eyes.scale.y = blink < .15 ? Math.max(.12, Math.abs(blink - .075) / .075) : 1;
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? -1 : 1;
        const arm=arms[i];
        // The loaded arm follows the gait in a smaller arc to steady its load.
        load[i] = damp(load[i], carryingArm[active] === i ? 1 : 0, 11, dt);
        const upper=i===0?gait.leftArm:gait.rightArm,elbow=i===0?gait.leftElbow:gait.rightElbow;
        const armSwing=(upper-gait.chestPitch*.48)*(.94+.18*(1-run));
        arm.shoulder.rotation.x=armSwing*stride*(1-.74*load[i])-load[i]*.12;
        arm.shoulder.rotation.z = side * (.152 + load[i] * .12 + Math.cos(time * 1.7+i) * .017);
        arm.shoulder.rotation.y=side*.065*(1-walk)-turn*.014*walk;
        arm.elbow.rotation.y=0;arm.elbow.rotation.z=-side*(.09-.03*load[i]);
        const elbowBend=clamp(elbow*(.90-.17*run),-1.51,-.15);
        arm.elbow.rotation.x=THREE.MathUtils.lerp(-.13,elbowBend,stride*(1-.78*load[i]))-load[i]*.34;
        // The elbow is away from the ribcage. The forearm returns towards
        // the belt, with the occupied hand slightly forward of the free one.
        arm.shoulder.rotation.z+=side*resting*(i===0?.43:.34);
        arm.shoulder.rotation.x+=resting*(i===0?.095:.05);
        arm.elbow.rotation.z-=side*resting*(i===0?.72:.59);
        arm.elbow.rotation.x-=resting*(.29+.13*load[i]);
        arm.fingers.rotation.x = -.08 - .18 * load[i] - (i===1 ? .19*pick*(1-pulse) : 0);
      }
      const left = arms[0], right = arms[1];
      // The left hand steadies the packet or basket. The free hand pinches
      // seeds and reaches toward the crop, then draws back toward the basket.
      left.shoulder.rotation.x -= sow * .48 + pick * .18 + pour * .21;
      left.elbow.rotation.x -= sow * .24;
      right.shoulder.rotation.x -= sow * (.54 + .38 * pulse) + pick * (.64 + .39 * pulse) + pour * .79 + study * .67;
      right.shoulder.rotation.z -= gathering * (.23 - .15 * pulse);
      right.elbow.rotation.x -= sow * (.69 - .56 * pulse) + pick * (.51 - .40 * pulse) + pour * .28 + study * .73;
      if(action==='talk'){
        const rise=THREE.MathUtils.smoothstep(phase,0,.31),hold=1-THREE.MathUtils.smoothstep(phase,.90,1.44);
        const wave=rise*hold,free=carryingArm[active]===0?1:0,arm=arms[free],side=free===0?-1:1;
        arm.shoulder.rotation.x=THREE.MathUtils.lerp(arm.shoulder.rotation.x,-.58,wave);
        arm.shoulder.rotation.z=THREE.MathUtils.lerp(arm.shoulder.rotation.z,side*1.12,wave);
        arm.elbow.rotation.z=THREE.MathUtils.lerp(arm.elbow.rotation.z,side*(1.37+.21*Math.sin(phase*13)),wave);
        arm.elbow.rotation.x=THREE.MathUtils.lerp(arm.elbow.rotation.x,-.57,wave);
        arm.fingers.rotation.x+=.28*wave;
        head.rotation.x+=.105*Math.sin(Math.min(1,phase/.65)*Math.PI);
        head.rotation.z+=side*.055*rise*(1-hold);
      }
      body.position.z=0;
      if(workingCell){
        const t=clamp(phase/.83,0,1),extend=THREE.MathUtils.smoothstep(t,.02,.33)*(1-THREE.MathUtils.smoothstep(t,.64,1));
        reachPoint.copy(fieldTarget);
        if(action==='harvest'){
          // Shift weight toward the raised edge before opening the gripper.
          // The boots stay on their actual two points of ground contact.
          const overBed=THREE.MathUtils.smoothstep(t,.015,.23)*(1-THREE.MathUtils.smoothstep(t,.48,.78));
          body.rotation.x+=.27*overBed;body.position.z=.114*overBed;
          arms[0].elbow.localToWorld(leftPalm.copy(handMount));leftPalm.y+=.016;
          reachPoint.lerp(leftPalm,THREE.MathUtils.smoothstep(t,.48,.88));
        }else if(action==='water'){reachPoint.y+=.40;}
        else {reachPoint.y+=.13+.06*Math.sin(t*Math.PI*2);}
        reach(reachPoint,extend*(action==='water'?.62:.98));
      }
      // The pauldrons pivot a little on the chest sockets while the upper
      // arms swing underneath. Their moss stays upright as the hands work.
      for(const arm of arms)arm.pauldron.quaternion.identity().slerp(arm.shoulder.quaternion,.29);
      if (active) {
        const pitch = active === 'water' ? .75 * pour : active === 'plant' ? .16 + .34 * sow :
          active === 'inspect' ? -.32 + study * .47 : .04 * pick;
        const yaw = active === 'inspect' ? -.49 + study * .18 : active === 'plant' ? -.30 : .12;
        arms[carryingArm[active]].elbow.localToWorld(movingGrip.copy(handMount));
        const lag=carry.update(dt,active,movingGrip,object.rotation.y,handsBusy);
        if(workingCell==='water'){
          const tilt=THREE.MathUtils.smoothstep(phase,.015,.15)*(1-THREE.MathUtils.smoothstep(phase,.68,.85));
          aimGroundWater(fieldTarget,tilt);
        }else tools.orient(hips,body,pitch+lag.pitch,yaw,lag.roll);
      }
      if(workingCell==='harvest')tools.gatherAt(clamp(phase/.83,0,1));
    },
  };
}

