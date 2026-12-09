import * as THREE from 'three';
import { makeMaterial, point, randomSource } from './model-form.js';
import {insectBody,insectWing,insectGeometry} from './insect-anatomy.js';
import {scaledWingMap} from './insect-paint.js';
import { riverZ, terrainHeight } from './world-terrain.js';

import { INSECTS as residents, WILDLIFE } from './wildlife-species.js';

const TAU = Math.PI * 2;
const dummy = new THREE.Object3D();
const hinge = new THREE.Object3D();
const matrix = new THREE.Matrix4();

function instancePart(parent, form, material, count, name) {
  const geometry = insectGeometry(form, material, name);
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  parent.add(mesh);
  return mesh;
}

function makeBatch(parent, type, count, material, membrane) {
  const scaled=type==='butterfly'||type==='ringlet';
  const wingMaterial=scaled?material.clone():membrane;
  if(scaled){
    wingMaterial.map=scaledWingMap(type);wingMaterial.name=type==='ringlet'?'산그늘나비의 날개 비늘':'흰나비의 날개 비늘';
    wingMaterial.roughness=.87;wingMaterial.metalness=0;
  }
  return {
    body: instancePart(parent, insectBody(type), material, count, type),
    wings: [-1, 1].map(side => instancePart(parent, insectWing(type, side), wingMaterial, count, type + ' wing')),
    count: 0,close:false,scaledMaterial:scaled?wingMaterial:null,
  };
}

function spawn(region, type, index, r) {
  // The first meadow insects start by the raised beds. Dragonflies patrol the
  // stream to the north and do not use blossoms as nectar targets.
  const x = type === 'dragonfly' ? -3 + r() * 10 : (index % 2 ? -1 : 1) * (1.6 + r() * 4.5);
  const z = type === 'dragonfly' ? riverZ(x) + .75 + r() * 2 : -.8 + r() * 5.8;
  const home = point(x, Math.max(0, terrainHeight(region, x, z)) + .41 + r() * .51, z);
  return {
    id: region + '-' + type + '-' + index,
    type, home, position: home.clone(), from: home.clone(), to: home.clone(), flower: null,
    elapsed: 0, duration: .01, holding: false, phase: r() * TAU,
    yaw: r() * TAU, bank: 0, visibility: 0, startled: 0, serial: 0,
  };
}

function activeLevel(region, type, c) {
  if (c.weatherId === 'rain'||c.weatherId==='snow') return 0;
  const hour = (c.hour ?? 10) + (c.minute ?? 0) / 60;
  const low = region === 'highland' ? 8 : 6.4;
  const high = region === 'highland' ? 18 : 19.1;
  const daylight = THREE.MathUtils.smoothstep(hour, low, low + 0.7) * (1 - THREE.MathUtils.smoothstep(hour, high - 0.7, high));
  if (type === 'ringlet' && c.weatherId === 'mist') return daylight * 0.36;
  return daylight;
}

function chooseFlight(agent, region, flowers, r, fleePosition) {
  agent.elapsed = 0;
  agent.holding = false;
  agent.from.copy(agent.position);
  agent.flower = null;agent.flowerHost=null;
  agent.serial++;
  if (fleePosition) {
    const a = Math.atan2(agent.position.z - fleePosition.z, agent.position.x - fleePosition.x);
    agent.to.copy(agent.position);
    agent.to.x += Math.cos(a) * (1.1 + r());
    agent.to.z += Math.sin(a) * (1.1 + r());
    agent.to.y += .32 + r() * .35;
    agent.duration = .62 + r() * .28;
    return;
  }
  const forager = agent.type !== 'dragonfly';
  // Visit different crops on successive flights. Returning to the same flower
  // remains possible when the garden has exactly one flowering plant.
  const willVisit = forager && flowers?.length && (agent.serial % 4 !== 0);
  if (willVisit) {
    const index = Math.floor(r() * flowers.length);
    let candidate = flowers[index];
    if (candidate && flowers.length > 1 && agent.from.distanceToSquared(candidate) < .07) {
      candidate = flowers[(index + 1) % flowers.length];
    }
    if (candidate && Number.isFinite(candidate.x) && Number.isFinite(candidate.y) && Number.isFinite(candidate.z)) {
      agent.flower = point(candidate.x, candidate.y, candidate.z);
      if(candidate.cropId)agent.flowerHost={cropId:candidate.cropId,varietyId:candidate.varietyId};
      if(candidate.flowerId)agent.flowerHost={flowerId:candidate.flowerId};
      agent.to.copy(agent.flower);
      agent.to.y += agent.type === 'bee' ? .047 : .069;
    }
  }
  if (!agent.flower) {
    const a = r() * TAU;
    const far = agent.type === 'dragonfly' ? 4.4 : 2.4;
    agent.to.x = agent.home.x + Math.cos(a) * (.32 + r() * far);
    agent.to.z = agent.type === 'dragonfly' ? riverZ(agent.to.x) + .4 + r() * 2.8 : agent.home.z + Math.sin(a) * (.3 + r() * far);
    agent.to.y = Math.max(0, terrainHeight(region, agent.to.x, agent.to.z)) + .51 + r() * (agent.type === 'ringlet' ? .38 : .74);
  }
  const speed = { bee: 1.4, butterfly: .89, ringlet: .74, dragonfly: 2.8 }[agent.type];
  agent.duration = THREE.MathUtils.clamp(agent.from.distanceTo(agent.to) / speed, .65, 6.5);
}

function drawAgent(batch, a, time, reduced) {
  const i = batch.count++;
  a.instanceIndex=i;
  dummy.position.copy(a.position);
  const feeding=Boolean(a.holding&&a.flower),bee=a.type==='bee',fly=a.type==='dragonfly',rapid=bee||fly;
  const nose=feeding?(bee?.30:.24):a.holding?-.035:-.08;
  dummy.rotation.set(nose,a.yaw,a.bank,'YXZ');
  dummy.scale.setScalar(a.visibility);dummy.updateMatrix();batch.body.setMatrixAt(i,dummy.matrix);
  const rate=bee?48:fly?36:a.type==='ringlet'?14:17;
  const phase=time*rate+a.phase,flutter=reduced?.18:Math.sin(phase);
  let fold,sweep=0,twist=0;
  if(bee&&feeding){
    fold=.18+.028*flutter;sweep=.96;twist=.08;
  }else if(fly){
    fold=.09+(a.holding?.12:.33)*flutter;twist=reduced?0:.14*Math.cos(phase);
  }else if(rapid){
    fold=.15+.46*flutter;twist=reduced?0:.17*Math.cos(phase);
  }else if(feeding){
    fold=1.18+.22*(reduced?.06:Math.sin(time*2.3+a.phase));sweep=.07;
  }else{
    // Butterflies alternate a short powered bout with an open-wing glide.
    const drive=THREE.MathUtils.smoothstep(.5+.5*Math.sin(time*2.4+a.phase),.12,.78);
    fold=.16+drive*(.45+.64*flutter);twist=reduced?0:.10*drive*Math.cos(phase);
  }
  for(let k=0;k<2;k++){
    const sign=k===0?-1:1;
    hinge.position.set(sign*.007,.012,0);
    hinge.rotation.set(twist,sign*sweep,sign*fold,'YXZ');
    hinge.updateMatrix();
    batch.wings[k].setMatrixAt(i, matrix.multiplyMatrices(dummy.matrix, hinge.matrix));
  }
}

function fireflyGlow(parent, region, r) {
  const n = region === 'highland' ? 6 : 11;
  const anchors = Array.from({ length: n }, (_, i) => {
    const x = (i % 2 ? -1 : 1) * (2.2 + r() * 6.5);
    const z = -2 + r() * 10.5;
    return { id: region + '-firefly-' + i, x, z, y: Math.max(0, terrainHeight(region,x,z)) + .47 + r() * .8, phase: r() * TAU, speed: .42 + r() * .4, position: point(0,0,0), glow: 0 };
  });
  const g = new THREE.BufferGeometry();
  const positions = new THREE.Float32BufferAttribute(new Float32Array(n * 3),3).setUsage(THREE.DynamicDrawUsage);
  const levels = new THREE.Float32BufferAttribute(new Float32Array(n),1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position',positions); g.setAttribute('intensity',levels);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float intensity; varying float glow;
      void main(){ glow=intensity; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(89.0/-mv.z,2.0,13.0); }`,
    fragmentShader: `varying float glow; void main(){
      float r=length(gl_PointCoord-.5)*2.0;
      float core=1.0-smoothstep(.04,.30,r);
      float halo=pow(max(0.0,1.0-r),2.4);
      gl_FragColor=vec4(mix(vec3(.72,.87,.31),vec3(1.,.97,.66),core),(core*.85+halo*.45)*glow);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Points(g,mat); mesh.name='Fireflies';mesh.frustumCulled=false;parent.add(mesh);
  let beetles=null,beetleMaterial=null,strength=null;
  const clock={value:0},animal=new THREE.Object3D();
  function makeBeetles(){
    beetleMaterial=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});
    beetleMaterial.onBeforeCompile=shader=>{
      shader.uniforms.fireflyClock=clock;
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float fireWing,lantern,lanternPulse; varying float vLantern; uniform float fireflyClock;')
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          vLantern=lantern*lanternPulse;
          if(abs(fireWing)>.5){
            float beat=sin(fireflyClock*33.0+instanceMatrix[3].x*4.7+instanceMatrix[3].z*1.6);
            float angled=fireWing*(.17+.38*beat),c=cos(angled),s=sin(angled);
            vec2 root=vec2(fireWing*.007,.012),v=transformed.xy-root;
            transformed.xy=root+vec2(c*v.x-s*v.y,s*v.x+c*v.y);
          }`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vLantern;')
        .replace('#include <opaque_fragment>','outgoingLight+=vec3(.64,.85,.23)*vLantern;\n#include <opaque_fragment>');
    };
    const mesh=instancePart(parent,insectBody('firefly'),beetleMaterial,n,'반딧불이의 날개와 배끝');
    strength=new THREE.InstancedBufferAttribute(new Float32Array(n),1).setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.setAttribute('lanternPulse',strength);return mesh;
  }
  return {
    anchors,
    update(time,c,reduced,player) {
      const h = (c.hour ?? 10) + (c.minute ?? 0)/60;
      const night = c.weatherId === 'rain'||c.weatherId==='snow'||c.seasonId==='winter' ? 0 : Math.max(1-THREE.MathUtils.smoothstep(h,4.7,6.3), THREE.MathUtils.smoothstep(h,18.6,20.1));
      mesh.visible = night > .01;
      if (!mesh.visible) { for(const v of anchors)v.glow=0;if(beetles)beetles.visible=false;return; }
      clock.value=reduced?0:time;let count=0;
      for(let i=0;i<n;i++){
        const v=anchors[i], t=(reduced ? 0 : time)*v.speed + v.phase;
        v.position.set(v.x+Math.sin(t)*.32,v.y+Math.cos(t*.84)*.16,v.z+Math.cos(t*1.24)*.3);
        v.glow=night*(reduced ? .56 : (.14 + .86 * ((1 + Math.sin(t*2.02))*.5)**2));
        positions.setXYZ(i,v.position.x,v.position.y,v.position.z);levels.setX(i,v.glow);
        if(!player||v.position.distanceToSquared(player)<6.2**2){
          beetles??=makeBeetles();
          const dx=.32*Math.cos(t),dy=-.16*.84*Math.sin(t*.84),dz=-.3*1.24*Math.sin(t*1.24);
          const yaw=Math.atan2(dx,dz),pitch=-Math.atan2(dy,Math.hypot(dx,dz))*.62;
          animal.rotation.set(pitch,yaw,.09*Math.sin(t*.77),'YXZ');
          // The luminous point follows the lantern at the rear of the beetle.
          animal.position.set(0,.003,.042).applyQuaternion(animal.quaternion).add(v.position);animal.updateMatrix();
          strength.setX(count,v.glow);beetles.setMatrixAt(count++,animal.matrix);
        }
      }
      if(beetles){beetles.count=count;beetles.visible=count>0;beetles.instanceMatrix.needsUpdate=true;strength.needsUpdate=true;}
      positions.needsUpdate=true;levels.needsUpdate=true;
    },
    dispose(){
      if(beetles){beetles.dispose();beetles.geometry.dispose();beetleMaterial.dispose();beetles.removeFromParent();}
      mesh.removeFromParent();g.dispose();mat.dispose();
    },
  };
}

export function createWildlife(root, region) {
  const r = randomSource(({meadow:311,coast:673,highland:431})[region] || 311);
  const roster = residents[region] || residents.meadow;
  const material = makeMaterial();
  const membrane=new THREE.MeshPhongMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,depthWrite:false,
    shininess:42,specular:0x667a70,forceSinglePass:true});
  membrane.name='곤충의 투명한 날개막';
  const batches = new Map();
  for(const type of new Set(roster)) batches.set(type, makeBatch(root,type,roster.filter(t=>t===type).length,material,membrane));
  const agents=roster.map((type,i)=>spawn(region,type,i,r));
  const fireflies=fireflyGlow(root,region,r);
  const lastPlayer=point(0,0,0);
  let hasPlayer=false;
  return {
    update(dt,time,player,conditions,flowers,reduced){
      const walking=hasPlayer && player && lastPlayer.distanceToSquared(player)>.000009;
      if(player){lastPlayer.copy(player);hasPlayer=true;}
      for(const b of batches.values()){b.count=0;b.close=false;}
      for(const a of agents){
        const level=activeLevel(region,a.type,conditions);
        a.visibility=THREE.MathUtils.damp(a.visibility,level>0 ? Math.min(1,level*2) : 0,4,dt);
        if(a.visibility<.015)continue;
        a.startled=Math.max(0,a.startled-dt);
        if(a.flower && !flowers.some(f=>f && a.flower.distanceToSquared(f)<.043)){
          chooseFlight(a,region,flowers,r,null);
        }
        if(walking && !reduced && !a.startled && player && (a.position.x-player.x)**2+(a.position.z-player.z)**2<.51**2){
          chooseFlight(a,region,flowers,r,player);a.startled=2.1;
        }
        a.elapsed+=dt*(reduced ? .37 : 1);
        if(a.elapsed>=a.duration){
          if(!a.holding && a.serial){
            a.holding=true;a.elapsed=0;
            a.duration=a.flower ? 1.8+r()*3.8 : a.type==='dragonfly' ? .62+r()*1.1 : .28+r()*.65;
          } else chooseFlight(a,region,flowers,r,null);
        }
        if(a.holding){
          a.position.copy(a.to);
          if(!a.flower && !reduced)a.position.y+=Math.sin(time*2.5+a.phase)*.024;
          a.bank=0;
        } else {
          const t=Math.min(1,a.elapsed/a.duration),s=t*t*(3-2*t);
          const arc=Math.sin(Math.PI*t);
          a.position.lerpVectors(a.from,a.to,s);
          const flutter=reduced?0:Math.sin(t*TAU*1.4+a.phase);
          a.position.y+=arc*((a.type==='dragonfly'?.11:.19)+flutter*.073);
          const heading=Math.atan2(a.to.x-a.from.x,a.to.z-a.from.z);
          a.yaw+=Math.atan2(Math.sin(heading-a.yaw),Math.cos(heading-a.yaw))*Math.min(1,dt*7);
          const lateral=flutter*arc*(a.type==='bee'?.033:.086);
          a.position.x+=Math.cos(heading)*lateral; a.position.z-=Math.sin(heading)*lateral;
          a.bank=flutter*.11*arc;
        }
        const batch=batches.get(a.type);
        batch.close||=!player||a.position.distanceToSquared(player)<6.2**2;
        drawAgent(batch,a,time,reduced);
      }
      for(const b of batches.values())for(const part of [b.body,...b.wings]){
        part.count=b.count;part.visible=b.count>0;part.instanceMatrix.needsUpdate=true;
        part.geometry.setDrawRange(0,b.close?Infinity:part.geometry.userData.distantCount);
      }
      fireflies.update(time,conditions,reduced,player);
    },
    disturb(position){
      for(const a of agents){
        if(a.visibility>.2 && a.position.distanceToSquared(position)<1.45){
          chooseFlight(a,region,[],r,position);a.startled=2.1;
        }
      }
    },
    observationParts(id){
      const a=agents.find(agent=>agent.id===id&&agent.visibility>.25);
      if(!a)return null;
      const batch=batches.get(a.type);
      return {index:a.instanceIndex,meshes:[batch.body,...batch.wings]};
    },
    observations(){
      const items=agents.filter(a=>a.visibility>.25).map(a=>({
        id:a.id,speciesId:a.type,name:WILDLIFE[a.type].name,pollinator:a.type!=='dragonfly',
        behavior:a.holding&&a.flower?'visiting':a.holding?'hovering':'flying',
        position:a.position.clone(),flowerPosition:a.flower&&a.holding?a.flower.clone():null,
        flowerHost:a.flower&&a.holding&&a.flowerHost?{...a.flowerHost}:null,
      }));
      for(const v of fireflies.anchors) if(v.glow>.24) items.push({
        id:v.id,speciesId:'firefly',name:WILDLIFE.firefly.name,pollinator:false,behavior:'glowing',position:v.position.clone(),flowerPosition:null,
      });
      return items;
    },
    dispose(){
      fireflies.dispose();
      for(const b of batches.values())for(const part of [b.body,...b.wings]){
        part.dispose();part.geometry.dispose();
      }
      for(const b of batches.values())if(b.scaledMaterial)b.scaledMaterial.dispose();
      material.dispose();membrane.dispose();
    },
  };
}
