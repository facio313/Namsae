import * as THREE from 'three';
import { Form, makeMaterial, point, randomSource } from './model-form.js';
import { createWildlife } from './ecology-wildlife.js';
import {waterFlight} from './ground-watering.js';

const TAU = Math.PI * 2;
const LIMIT = 4;
const up = point(0, 1, 0);
const pose = new THREE.Object3D();
const color = new THREE.Color();

function batch(root, geometry, material, capacity, name) {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  root.add(mesh);
  return mesh;
}

function makeEffects(root) {
  const drops = new THREE.MeshStandardMaterial({
    color: '#b6e3e4', emissive: '#345e65', emissiveIntensity: .28,
    roughness: .28, metalness: .07, transparent: true, opacity: .92,
  });
  const grains = new THREE.MeshStandardMaterial({color:0xffffff,roughness:.94});
  const leafMaterial = makeMaterial();
  const ringMaterial = new THREE.MeshBasicMaterial({ color:0xffffff,transparent:true,opacity:.64,depthWrite:false,side:THREE.DoubleSide });
  const form = new Form();
  form.leaf(point(-.5,0,0),0,1,.23,.03,'#a2b85e',{arch:.17, curl:.11});
  const pools = {
    drop: batch(root,new THREE.SphereGeometry(1,8,6),drops,LIMIT*21,'Water drops'),
    grain: batch(root,new THREE.IcosahedronGeometry(1,0),grains,LIMIT*13,'Sown seed and turned soil'),
    leaf: batch(root,form.mesh(leafMaterial,'Leaf').geometry,leafMaterial,LIMIT*5,'Harvest leaves'),
    ring: batch(root,new THREE.RingGeometry(.77,1,28),ringMaterial,LIMIT*5,'Soil contact'),
  };
  pools.ring.renderOrder=1;
  const events=[];
  const r=randomSource(8731);
  const position=point(0,0,0), delta=point(0,0,0);
  const draw=(type,sx,sy,sz,tint)=>{
    const mesh=pools[type], i=mesh.count++;
    pose.position.copy(position);
    pose.scale.set(Math.max(.0001,sx),Math.max(.0001,sy),Math.max(.0001,sz));
    pose.updateMatrix();mesh.setMatrixAt(i,pose.matrix);
    if(tint)mesh.setColorAt(i,color.set(tint));
  };
  const ring=(center,t,maximum,tint)=>{
    position.copy(center);position.y+=.014;
    pose.rotation.set(-Math.PI/2,0,0);
    const scale=(.22+.78*t)*maximum;
    // Sink the edge below the surface near the end; the last circles vanish
    // where the water met the soil, even if there is a crop above it.
    position.y-=Math.max(0,t-.7)*.09;
    draw('ring',scale,scale,1,tint);
  };

  function action(kind, target, player, reduced, effectOrigin) {
    if (!['plant','water','harvest'].includes(kind) || !target ||
        !Number.isFinite(target.x) || !Number.isFinite(target.y) || !Number.isFinite(target.z)) return;
    for(const ongoing of events){
      if(ongoing.kind==='water')for(const drop of ongoing.bits)if(!drop.start)drop.cancelled=true;
    }
    const soil=point(target.x,target.y,target.z);
    // The avatar's hand and can are forward and a little to its right.
    const source=player ? point(player.x,player.y,player.z) : soil.clone().add(point(-.5,-.35,.7));
    const toward=soil.clone().sub(source);toward.y=0;
    const d=toward.length();
    if(d>.01)toward.divideScalar(d);
    else toward.set(0,0,1);
    if(d>2.25){source.x=soil.x-toward.x*1.45;source.z=soil.z-toward.z*1.45;source.y=soil.y-.35;}
    source.x+=toward.x*.31+toward.z*.26;
    source.z+=toward.z*.31-toward.x*.26;
    source.y+=kind==='water'?.91:1.0;
    const origin=(kind==='water'||kind==='plant')&&d<=2.25&&typeof effectOrigin==='function'?effectOrigin:null;
    const e={kind,soil,source,origin,age:0,duration:reduced?.48:1.25,quiet:reduced,bits:[]};
    if(events.length===LIMIT)events.shift();
    events.push(e);
    // The HUD keeps the receipt for this particular pour, including its last
    // landing and a delayed first release on a long rendered frame.
    const waterEffect=kind==='water'?{get active(){return events.includes(e);}}:null;
    if(reduced)return waterEffect;
    const n=kind==='water'?17:kind==='plant'?8:5;
    for(let i=0;i<n;i++){
      const a=r()*TAU, spread=r()*(kind==='water'?.18:.15);
      const end=soil.clone().add(point(Math.cos(a)*spread,.007,Math.sin(a)*spread));
      if(kind==='water'){
        e.bits.push({end,delay:.18+i*.027,life:.34+r()*.084,axis:new THREE.Vector3(),size:.015+r()*.009});
      }else if(kind==='plant'){
        e.bits.push({end,delay:(origin?.20:0)+i*.028,life:.28+r()*.13,arch:.08+r()*.1,size:.018+r()*.01,a});
      }else{
        e.bits.push({end,delay:i*.036,life:.66+r()*.19,lift:.27+r()*.23,drift:.12+r()*.24,size:.092+r()*.06,a});
      }
    }
    if(waterEffect)e.duration=Math.max(...e.bits.map(drop=>drop.delay+drop.life*1.54));
    return waterEffect;
  }

  function launch(e,b){
    const mouth=e.origin?.(b.axis);
    if(e.origin&&!mouth)return false;
    b.start=mouth?.clone()??e.source;
    if(b.axis&&!b.axis.lengthSq()){
      b.axis.subVectors(e.soil,b.start);b.axis.y*=.28;b.axis.normalize();
    }
    return true;
  }
  function render(e) {
    if(e.quiet){
      const u=e.age/e.duration;
      ring(e.soil,u,.16,e.kind==='water'?'#a4c9ca':e.kind==='harvest'?'#bcc980':'#b4a16d');
      return;
    }
    // A long frame can finish walking and turn toward the bed only in its
    // last movement substep. Wait for the actual tilted rose before release.
    const first=e.bits[0];
    if(e.kind==='water'&&e.origin&&first&&!first.start&&!first.cancelled&&e.age>=first.delay){
      if(!launch(e,first))return;
      if(first.axis.y>0){first.start=null;return;}
      const wait=e.age-first.delay;
      for(const drop of e.bits)drop.delay+=wait;
      e.duration+=wait;
    }
    for(let i=0;i<e.bits.length;i++){
      const b=e.bits[i], t=(e.age-b.delay)/b.life;
      if(t<0 || t>1.54 || b.cancelled)continue;
      if(e.kind==='harvest'){
        if(t>1)continue;
        const h=Math.sin(Math.PI*t);
        position.copy(b.end);position.y+=.12 + t*.14 + b.lift*h;
        position.x+=Math.cos(b.a)*t*b.drift;
        position.z+=Math.sin(b.a)*t*b.drift;
        pose.rotation.set(.18*Math.sin(t*TAU+b.a),b.a+2.1*t,Math.sin(t*4+b.a)*.49);
        const size=b.size*Math.min(t*6,1,(1-t)*3);
        draw('leaf',size,size,size);
      }else if(t<=1){
        // Capture a particle's actual departure once. Earlier droplets and
        // grains continue on their own when the rose or the hand moves.
        if(!b.start&&(!launch(e,b)||b.axis?.y>0)){
          b.cancelled=true;continue;
        }
        if(e.kind==='water'){
          waterFlight(position,b.start,b.end,b.axis,t,delta);
          pose.quaternion.setFromUnitVectors(up,delta.normalize());
          draw('drop',b.size,b.size*2.23,b.size);
        }else{
          // The palm opens above the bed; seeds fall close to the furrow.
          position.lerpVectors(b.start,b.end,t);position.y+=4*t*(1-t)*b.arch;
          if(!e.origin)position.lerp(b.end,.44);
          pose.rotation.set(b.a+t*3.2,.2,b.a*.7);
          draw('grain',b.size*.87,b.size*1.41,b.size*.76,'#ccae6c');
        }
      }else{
        const u=(t-1)/.54;
        position.copy(b.end);
        if(e.kind==='water' && i%5===0){
          ring(b.end,u,.063,'#a3c8c5');
        }else if(i%2===0){
          position.x+=Math.cos(i*2.4)*.072*u;position.z+=Math.sin(i*2.4)*.072*u;
          position.y+=Math.sin(Math.PI*u)*.052;
          pose.rotation.set(.18,i*.8,0);
          const scale=b.size*(1-u)*.69;
          draw(e.kind==='water'?'drop':'grain',scale,scale,scale,e.kind==='water'?undefined:'#9c805f');
        }
      }
    }
  }

  return {
    action,
    clear(){
      events.length=0;
      for(const p of Object.values(pools)){p.count=0;p.visible=false;}
    },
    update(dt){
      for(const p of Object.values(pools))p.count=0;
      for(let i=events.length-1;i>=0;i--){
        const e=events[i];e.age+=dt;
        if(e.age>e.duration)events.splice(i,1);
        else render(e);
      }
      for(const p of Object.values(pools)){
        p.visible=p.count>0;
        if(p.visible){p.instanceMatrix.needsUpdate=true;if(p.instanceColor)p.instanceColor.needsUpdate=true;}
      }
    },
    dispose(){
      for(const p of Object.values(pools)){p.geometry.dispose();p.material.dispose();p.dispose();}
      events.length=0;
    },
  };
}

/**
 * Ambient and action layer for one region. Flower positions are world-space
 * {x,y,z} at flower height. Action targets use the world-space soil contact.
 * getObservations() returns snapshots of visible animals. Each item has id,
 * speciesId, Korean name, pollinator, behavior, position and flowerPosition.
 * Nectar visits have behavior === 'visiting' and a non-null flowerPosition.
 */
export function createEcology(scene, regionId='meadow') {
  const group=new THREE.Group();
  group.name='Garden ecology ('+regionId+')';
  scene.add(group);
  const residents=createWildlife(group,regionId);
  const effects=makeEffects(group);
  const preference=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  return {
    update(dt,time,playerPosition,conditions={},floweringPositions=[]){
      const step=THREE.MathUtils.clamp(Number(dt)||0,0,.15);
      residents.update(step,Number(time)||0,playerPosition,conditions,floweringPositions,Boolean(preference?.matches));
      effects.update(THREE.MathUtils.clamp(Number(dt)||0,0,.25));
    },
    action(kind,target,playerPosition,effectOrigin){
      const effect=effects.action(kind,target,playerPosition,Boolean(preference?.matches),effectOrigin);
      if(target && !preference?.matches && (kind==='water' || kind==='harvest'))residents.disturb(target);
      return effect;
    },
    finishAction(){effects.clear();},
    getObservations(){return residents.observations();},
    observationParts(id){return residents.observationParts(id);},
    dispose(){
      scene.remove(group);residents.dispose();effects.dispose();
    },
  };
}
