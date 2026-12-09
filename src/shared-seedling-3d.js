import * as THREE from 'three';
import {createPlant} from './models.js';
import {potBody} from './pot-yard-3d.js';
import {DISCOVERY_CROPS} from './farm.js';
import {NURSERY_GROWTH} from './transplant.js';

const sites={springNursery:[1.51,.65],tidePool:[.41,-.32],alpineTerrace:[1.37,.33]};

// The day's offered plant uses the same species, age, seed and variety as the
// seedling in the gardener's carrier. The pot stays behind when the plug lifts.
export function sharedSeedling({local,site,height,block,timers}){
  const [x,z]=sites[site.id],crop=DISCOVERY_CROPS[site.id];
  const vessel=potBody(0,26),pot=vessel.mesh;
  pot.name='오늘의 나눔 모종 화분';pot.position.set(x,height(x,z)+.005,z);pot.scale.set(.53,.63,.53);
  pot.castShadow=pot.receiveShadow=true;local.add(pot);block(x,z,.27,.27);
  const sample=createPlant(crop,NURSERY_GROWTH,97,'standard');
  const size=new THREE.Box3().setFromObject(sample,true).getSize(new THREE.Vector3());
  sample.scale.multiplyScalar(Math.min(1,.29/Math.max(size.x,size.z),.30/size.y));
  sample.position.set(x,pot.position.y+vessel.soil*pot.scale.y,z);sample.name='나눔 모종 '+crop;local.add(sample);
  const {position,normal,color,isPotSoil}=pot.geometry.attributes,changed=[];
  for(let i=0;i<position.count;i++){
    const dx=position.getX(i),dz=position.getZ(i),rad=Math.hypot(dx,dz);
    if(!isPotSoil.getX(i)||rad>=.14)continue;
    changed.push({i,dx,dz,rad,y:position.getY(i),n:new THREE.Vector3().fromBufferAttribute(normal,i),c:new THREE.Color().fromBufferAttribute(color,i)});
  }
  let claimed=0,date=1;
  const surfaceNormal=new THREE.Vector3();
  function show(){
    const available=date!==claimed;
    if(sample.visible===available)return;
    sample.visible=available;
    for(const p of changed){
      const r=p.rad/.14,inset=(1-r*r)**2,darken=available?1:1.-.36*inset;
      position.setY(p.i,p.y-(available?0:.067*inset));
      surfaceNormal.copy(p.n);
      if(!available){
        const grade=.067*4*(1-r*r)/(.14*.14);
        surfaceNormal.x-=grade*p.dx;surfaceNormal.z-=grade*p.dz;surfaceNormal.normalize();
      }
      normal.setXYZ(p.i,surfaceNormal.x,surfaceNormal.y,surfaceNormal.z);
      color.setXYZ(p.i,p.c.r*darken,p.c.g*darken,p.c.b*darken);
    }
    position.needsUpdate=normal.needsUpdate=color.needsUpdate=true;
  }
  timers.push((_,c)=>{if(c?.day)date=c.day;vessel.wetness.value=.39+.48*(c?.wetness??0);show();});
  return {sync(lastGiftDay){claimed=lastGiftDay;show();},dispose(){sample.removeFromParent();sample.userData.dispose();}};
}
