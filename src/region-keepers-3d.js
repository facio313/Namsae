import * as THREE from 'three';
import {gardenerMaterial,wardrobeClimate} from './gardener-surface.js';
import {createFooting} from './gardener-footing.js';
import {soleOutline} from './gardener-sole-contact.js';
import {KeeperForm,P} from './keeper-form.js';
import {dressKeeper,KEEPERS} from './region-keeper-models.js';
import {keeperSpecimens} from './keeper-work-items.js';
import {keeperProfession} from './keeper-profession.js';
import {smokerBellows} from './keeper-meadow.js';
import {createKeeperSmoke} from './keeper-smoker.js';

const clamp=THREE.MathUtils.clamp,damp=THREE.MathUtils.damp;
const regions={
  meadow:{eye:.166,free:0,pace:2.55,blink:4.83,crouch:.34,scarf:null,gear:null},
  coast:{eye:.179,free:1,pace:1.73,blink:5.31,crouch:.68,scarf:[-.158,.279,-.103],gear:[.191,.049,-.016]},
  highland:{eye:.169,free:0,pace:2.03,blink:4.46,crouch:.47,scarf:null,gear:[.006,.299,-.224]},
};

function bindSkin(parts){
  const geometry=new THREE.BufferGeometry();
  const vertices=parts.reduce((n,p)=>n+p.form.positions.length/3,0);
  const position=new Float32Array(vertices*3),normal=new Float32Array(vertices*3),colors=new Float32Array(vertices*3);
  const joints=new Uint16Array(vertices*4),weight=new Uint8Array(vertices*4),surface=new Uint8Array(vertices);
  const Index=vertices>65535?Uint32Array:Uint16Array;
  const distant=parts.map(part=>part.form.farIndices());
  const indices=new Index(parts.reduce((n,p)=>n+p.form.indices.length,0)),farIndices=new Index(distant.reduce((n,a)=>n+a.length,0));
  let base=0,index=0,farIndex=0;
  for(const [p,part] of parts.entries()){
    const src=part.form,offset=base*3;
    normal.set(src.normals,offset);colors.set(src.colors,offset);surface.set(src.finishes(),base);
    for(let i=0;i<src.positions.length;i+=3){
      position[offset+i]=src.positions[i]+part.origin.x;
      position[offset+i+1]=src.positions[i+1]+part.origin.y;
      position[offset+i+2]=src.positions[i+2]+part.origin.z;
      const skin=(base+i/3)*4;joints[skin]=part.index;weight[skin]=255;
    }
    for(const i of src.indices)indices[index++]=i+base;
    for(const i of distant[p])farIndices[farIndex++]=i+base;
    base+=src.positions.length/3;part.form=null;
  }
  geometry.setAttribute('position',new THREE.BufferAttribute(position,3));
  geometry.setAttribute('normal',new THREE.BufferAttribute(normal,3));
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geometry.setAttribute('surfaceFinish',new THREE.BufferAttribute(surface,1));
  geometry.setAttribute('skinIndex',new THREE.BufferAttribute(joints,4));
  geometry.setAttribute('skinWeight',new THREE.BufferAttribute(weight,4,true));
  geometry.setIndex(new THREE.BufferAttribute(indices,1));geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const far=new THREE.BufferGeometry();
  for(const [key,attribute] of Object.entries(geometry.attributes))far.setAttribute(key,attribute);
  far.setIndex(new THREE.BufferAttribute(farIndices,1));far.boundingBox=geometry.boundingBox;far.boundingSphere=geometry.boundingSphere;
  return [geometry,far];
}

function articulatedModel(region,c,style){
  const parts=[];
  function joint(name,parent,x,y,z){
    const bone=new THREE.Bone();bone.name=name;bone.position.set(x,y,z);
    if(parent)parent.bone.add(bone);
    const origin=parent?parent.origin.clone().add(bone.position):bone.position.clone();
    const part={bone,origin,form:new KeeperForm(),index:parts.length};
    parts.push(part);return part;
  }
  const ground=joint('Foot contact',null,0,0,0),hips=joint('Pelvis',ground,0,c.hip,0);
  const body=joint('Coat and working gear',hips,0,0,0),head=joint('Pottery head',body,0,c.body+.067,0);
  const eyes=joint('Blink',head,0,style.eye,0);
  const scarf=style.scarf?joint('두건 매듭',head,...style.scarf):null;
  const gear=style.gear?joint('메고 다니는 짐',body,...style.gear):null;
  const specimen=joint({meadow:'밀랍 검사틀',coast:'염생 묘컵',highland:'접붙임용 어린 가지'}[region],body,0,0,0);
  keeperSpecimens[region](specimen.form);
  const drops=[];
  if(region==='coast')for(let i=0;i<3;i++){
    const drop=joint('조개 국자의 물방울 '+i,body,0,0,0);
    drop.form.coat(3,()=>drop.form.rock(P(0,0,0),P(.0046,.0084,.0046),'#a5d9d3',true));drops.push(drop.bone);
  }
  const legs=[],arms=[];
  for(const side of[-1,1]){
    const thigh=joint('Hip '+side,hips,c.spread*side,0,0),shin=joint('Knee '+side,thigh,0,-c.thigh,0);
    const foot=joint('Boot '+side,shin,0,-c.shin,0);
    const upper=joint('Shoulder '+side,body,side*c.shoulder,c.body*.80,0),lower=joint('Elbow '+side,upper,side*.014,-c.upper,.006);
    const hand=joint('Wrist '+side,lower,0,-c.lower,.011);
    legs.push({thigh,shin,foot});arms.push({upper,lower,hand});
  }
  const pump=region==='meadow'?joint('훈연기 가죽 풀무',arms[1].hand,.011,-.038,.038):null;
  if(pump)smokerBellows(pump.form);
  dressKeeper(region,c,{body:body.form,head:head.form,eyes:eyes.form,hips:hips.form,
    arms:arms.map(a=>({upper:a.upper.form,lower:a.lower.form,hand:a.hand.form})),
    legs:legs.map(a=>({thigh:a.thigh.form,shin:a.shin.form,foot:a.foot.form})),
    scarf:scarf?.form,gear:gear?.form});
  // Capture the actual tread before binding the boots into the resident's skin.
  for(const leg of legs)leg.outline=soleOutline(leg.foot.form.positions,-c.sole);
  // The two distances share vertices, pigment, skeleton and materials. Only
  // the small index buffer changes. Each camera renders exactly one skin.
  const [geometry,farGeometry]=bindSkin(parts),climate=wardrobeClimate(),material=gardenerMaterial(climate.value);
  const object=new THREE.Group();object.name='region-keeper-'+region;
  const level=new THREE.LOD();level.name='정원지기 거리별 표현';object.add(level,ground.bone);
  object.updateMatrixWorld(true);
  const skeleton=new THREE.Skeleton(parts.map(p=>p.bone));
  const envelope=new THREE.Sphere(P(0,.86,0),1.31);
  for(const [data,distance] of [[geometry,0],[farGeometry,8.8]]){
    const mesh=new THREE.SkinnedMesh(data,material);mesh.name=c.name+' articulated pottery and field clothes';
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.bind(skeleton,new THREE.Matrix4());
    mesh.boundingSphere=envelope;level.addLevel(mesh,distance,.12);
  }
  return {object,setClimate:climate.set,ground:ground.bone,body:body.bone,head:head.bone,eyes:eyes.bone,gear:gear?.bone,scarf:scarf?.bone,
    specimen:specimen.bone,drops,pump:pump?.bone,
    legs:legs.map(a=>({hip:a.thigh.bone,knee:a.shin.bone,foot:a.foot.bone,outline:a.outline})),
    arms:arms.map(a=>({shoulder:a.upper.bone,elbow:a.lower.bone,wrist:a.hand.bone})),
    dispose(){object.removeFromParent();geometry.dispose();farGeometry.dispose();material.dispose();skeleton.dispose();}};
}

export function createRegionKeeper(layer,regionId){
  const c=KEEPERS[regionId],style=regions[regionId];
  if(!c)throw new RangeError('Unknown keeper region: '+regionId);
  const model=articulatedModel(regionId,c,style);layer.add(model.object);
  const workWithSpecimen=keeperProfession(regionId,model);
  let smoke=null;
  const coast=regionId==='coast',meadow=regionId==='meadow';
  const footing=createFooting(model.object,model.ground,model.legs,
    {boot:{height:-c.sole,toe:regionId==='highland'?.168:.154,heel:-.080},hipOffset:c.hip,strideScale:c.stride*.80});
  let elapsed=coast?1.41:meadow?.44:2.31,workPhase=0,walk=0,velocity=0,talk=0,work=0,wave=0,greeting=0;
  let wasTalking=false,disposed=false;

  function update(seconds,state={}){
    if(disposed)return;
    const dt=Number.isFinite(seconds)?clamp(seconds,0,.20):0;
    const talking=!!state.talking,working=!!state.working&&!talking;
    if(talking&&!wasTalking)greeting=1.75;
    wasTalking=talking;
    const speed=Number.isFinite(state.speed)?clamp(state.speed,0,6):1.36;
    elapsed+=dt;workPhase+=dt*style.pace;greeting=Math.max(0,greeting-dt);
    velocity=damp(velocity,state.moving?speed:0,14,dt);
    walk=damp(walk,state.moving?clamp(speed/.76,0,1):0,10,dt);
    talk=damp(talk,talking?1:0,9,dt);work=damp(work,working?1:0,7,dt);
    const greet=!!state.waving||(greeting>0&&talking);
    wave=damp(wave,greet?1:0,greet?9:5.5,dt);
    const pulse=.5+.5*Math.sin(workPhase),rest=1-walk,kneel=work*style.crouch*(.56+.44*pulse);
    const stride=footing.update(dt,velocity,walk,0,kneel,pulse,0,state.moving?speed:0);
    const gait=footing.motion,hill=Math.atan(footing.motion.grade)*.31*walk;
    model.body.rotation.set(gait.chestPitch*.68*walk+hill+work*(coast?.24:meadow?.073:.15)+kneel*.16+.013*Math.sin(elapsed*1.65)*rest,
      gait.chestYaw*.78*walk-gait.hipYaw+work*.075*Math.sin(workPhase*.57),gait.chestRoll*.70*walk-gait.hipRoll+.014*Math.sin(elapsed*1.17)*rest);
    model.body.position.y=Math.sin(elapsed*1.8)*.0035*rest;
    model.head.rotation.set(.021*Math.sin(elapsed*1.51)+work*(.10+.10*pulse)+talk*.047*Math.sin(elapsed*4.08)+(gait.headPitch-gait.chestPitch*.50)*walk-hill*.70,
      .075*Math.sin(elapsed*.73)*rest*(1-talk)-gait.chestYaw*.58*walk+talk*.040*Math.sin(elapsed*1.67)+work*(meadow?.058:coast?-.074:.11),
      talk*.028*Math.sin(elapsed*2.11)+work*.027*Math.cos(workPhase*.68));
    const blink=elapsed%style.blink;
    model.eyes.scale.y=blink<.16?Math.max(.085,Math.abs(blink-.08)/.08):1;
    if(model.gear){
      model.gear.rotation.x=damp(model.gear.rotation.x,walk*(.012+.045*Math.abs(stride))-.045*kneel,7,dt);
      model.gear.rotation.z=damp(model.gear.rotation.z,walk*stride*(coast?.080:.055)+.010*Math.sin(elapsed*1.52),7,dt);
    }
    if(model.scarf){
      model.scarf.rotation.x=damp(model.scarf.rotation.x,.047*Math.sin(elapsed*1.2)+.14*walk+.045*stride*walk,8,dt);
      model.scarf.rotation.z=damp(model.scarf.rotation.z,.060*Math.sin(elapsed*1.51)-.085*stride*walk,8,dt);
    }
    for(let i=0;i<2;i++){
      const side=i?1:-1,arm=model.arms[i],loaded=i!==style.free;
      const shoulder=(i?gait.rightArm:gait.leftArm)-gait.chestPitch*.44;
      const elbow=i?gait.rightElbow:gait.leftElbow;
      const workReach=loaded?(coast?.78:meadow?.33:.58):(coast?.22:meadow?.32:.63);
      const swing=(loaded?.55:1)*walk;
      const casualTalk=talk*(1-wave)*(.5+.5*Math.sin(3.21*elapsed+i*.7));
      arm.shoulder.rotation.x=-.055+shoulder*1.15*swing-(loaded?.18:.025)-work*(workReach+pulse*(loaded?.29:.16))-.16*casualTalk;
      arm.shoulder.rotation.z=side*(.09+.018*Math.sin(elapsed*1.05+i)+work*(loaded?.11:.16)+casualTalk*.12);
      arm.shoulder.rotation.y=-side*work*(meadow?.19:coast?.24:.41);
      arm.elbow.rotation.set(-.13-(loaded?.20:.03)+(elbow+.13)*swing*.79-work*((meadow&&loaded?.93:.57)-pulse*.22)-.22*casualTalk,0,0);
      arm.wrist.rotation.set((loaded?-.08:-.03)+work*(loaded?(coast?.37:meadow?-.13:.25):.09)*Math.sin(workPhase+.40),
        side*((loaded?.08:.045)+work*.22*Math.sin(workPhase)),side*(loaded?.023:-.030));
      if(i===style.free){
        arm.shoulder.rotation.x=THREE.MathUtils.lerp(arm.shoulder.rotation.x,-.22,wave);
        arm.shoulder.rotation.z=THREE.MathUtils.lerp(arm.shoulder.rotation.z,side*(1.73+.085*Math.sin(elapsed*5.4)),wave);
        arm.elbow.rotation.x=THREE.MathUtils.lerp(arm.elbow.rotation.x,-.20,wave);
        arm.elbow.rotation.z=side*(1.02+.20*Math.sin(elapsed*7.3))*wave;
        arm.wrist.rotation.y+=side*.63*wave;arm.wrist.rotation.z+=side*.38*Math.sin(elapsed*8.4)*wave;
      }
    }
    workWithSpecimen(work,workPhase);
    if(model.pump){
      model.pump.scale.z=1-work*(.16+.29*(.5+.5*Math.sin(workPhase*1.87)));
      if(work>.72&&!smoke)smoke=createKeeperSmoke(model.object,model.arms[1].wrist);
      smoke?.update(dt,work,workPhase);
    }
  }
  update(0);
  return {object:model.object,update,setClimate:model.setClimate,setGroundSampler:footing.setGroundSampler,
    dispose(){if(disposed)return;disposed=true;smoke?.dispose();footing.dispose();model.dispose();}};
}
