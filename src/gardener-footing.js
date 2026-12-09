import * as THREE from 'three';
import {sole} from './gardener-limbs.js';
import {createStridePlanner} from './gardener-turn-steps.js';
import {sampleStrideBody} from './gardener-stride-curves.js';
import {createSoleContact,soleOutline} from './gardener-sole-contact.js';
import {createStepTerrain} from './gardener-step-terrain.js';
import {createStairSwing} from './gardener-stair-swing.js';

const clamp=THREE.MathUtils.clamp;
const sides=18;

// Both contact shadows share one small, feathered mesh. Black alpha darkens
// the light already on the floor, so the shadows also follow night lighting.
function contactShadows(object,boot,ground){
  const perFoot=1+3*sides,count=perFoot*2,pts=new Float32Array(count*3),rgba=new Float32Array(count*4),indices=[];
  const geometry=new THREE.BufferGeometry();
  const pos=new THREE.BufferAttribute(pts,3).setUsage(THREE.DynamicDrawUsage);
  const colors=new THREE.BufferAttribute(rgba,4).setUsage(THREE.DynamicDrawUsage);
  for(let which=0;which<2;which++){
    const first=which*perFoot;
    for(let i=0;i<sides;i++){
      const next=(i+1)%sides;
      indices.push(first,first+1+next,first+1+i);
      for(let ring=0;ring<2;ring++){
        const a=first+1+ring*sides+i,b=first+1+ring*sides+next;
        indices.push(a,b,b+sides,a,b+sides,a+sides);
      }
    }
  }
  geometry.setAttribute('position',pos);geometry.setAttribute('color',colors);geometry.setIndex(indices);
  const triangles=geometry.index.setUsage(THREE.DynamicDrawUsage);
  const cacheX=new Float64Array(count).fill(Infinity),cacheZ=new Float64Array(count),floor=new Float64Array(count);
  const residual=new Float32Array(count);
  const material=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,side:THREE.DoubleSide,forceSinglePass:true});
  const mesh=new THREE.Mesh(geometry,material);mesh.name='장화 밑의 접촉 그림자';
  mesh.frustumCulled=false;mesh.renderOrder=1;mesh.raycast=()=>{};object.add(mesh);
  const rings=[.40,.73,1],opacity=[.23,.10,0];
  const ca=Array.from({length:sides},(_,i)=>Math.cos(i*2*Math.PI/sides));
  const sa=Array.from({length:sides},(_,i)=>Math.sin(i*2*Math.PI/sides));
  const last=[null,null];
  let dirty=false,indexDirty=false;
  function update(i,x,z,height,dx,dz,lift,rock,yaw){
    const base=object.position,heading=object.rotation.y,sy=Math.sin(heading),cy=Math.cos(heading);
    const previous=last[i];
    if(previous&&Math.abs(previous.wx-base.x)+Math.abs(previous.wz-base.z)+Math.abs(previous.wy-base.y)+
      Math.abs(previous.heading-heading)+Math.abs(previous.x-x)+Math.abs(previous.z-z)+Math.abs(previous.height-height)+
      Math.abs(previous.dx-dx)+Math.abs(previous.dz-dz)+Math.abs(previous.lift-lift)+Math.abs(previous.rock-rock)+Math.abs(previous.yaw-yaw)<.00004)return;
    last[i]??={};
    Object.assign(last[i],{x,z,height,dx,dz,lift,rock,yaw,wx:base.x,wz:base.z,wy:base.y,heading});dirty=true;
    const k=i*perFoot,fade=clamp(1-lift/.23,.22,1);
    const spread=1+Math.min(.46,lift*2.8);
    const offset=(boot.toe+boot.heel)*.50+rock*.034;
    const length=(boot.toe-boot.heel)*.625;
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    function vertex(v,u,w,alpha){
      const lz=w+offset;
      const px=u*cos+lz*sin,pz=lz*cos-u*sin;
      const lx=x+px,lzFoot=z+pz,wx=base.x+lx*cy+lzFoot*sy,wz=base.z-lx*sy+lzFoot*cy;
      if(Math.abs(cacheX[v]-wx)+Math.abs(cacheZ[v]-wz)>.00001){
        cacheX[v]=wx;cacheZ[v]=wz;floor[v]=ground(wx,wz);
      }
      const above=base.y+height+dx*px+dz*pz-floor[v];residual[v]=above;
      pos.setXYZ(v,lx,floor[v]-base.y+.0036,lzFoot);
      colors.setW(v,alpha*fade*(1-THREE.MathUtils.smoothstep(above,.036,.21)));
    }
    vertex(k,0,0,.30);
    for(let r=0;r<3;r++)for(let j=0;j<sides;j++){
      const width=(.103+.013*(sa[j]+1)*.5)*spread;
      vertex(k+1+r*sides+j,ca[j]*rings[r]*width,sa[j]*rings[r]*length*spread,opacity[r]);
    }
    // A shadow can fall onto either tread. Skip triangles spanning the
    // vertical riser so the contact patch never floats between the two.
    const from=i*indices.length/2,to=(i+1)*indices.length/2;
    for(let j=from;j<to;j+=3){
      const a=indices[j],b=indices[j+1],c=indices[j+2];
      const spread=Math.max(residual[a],residual[b],residual[c])-Math.min(residual[a],residual[b],residual[c]);
      const end=spread>.056?a:c;
      if(triangles.array[j+2]!==end){triangles.array[j+2]=end;indexDirty=true;}
    }
  }
  return {update,reset(){last.fill(null);cacheX.fill(Infinity);},commit(){
    if(dirty){pos.needsUpdate=true;colors.needsUpdate=true;dirty=false;}
    if(indexDirty){triangles.needsUpdate=true;indexDirty=false;}
  },dispose(){mesh.removeFromParent();geometry.dispose();material.dispose();}};
}

export function createFooting(object,hips,legs,{boot=sole,hipOffset=0,strideScale=1}={}){
  const outlines=legs.map(leg=>leg.outline??soleOutline(leg.foot.children.find(o=>o.isMesh).geometry.attributes.position.array,boot.height));
  const terrain=createStepTerrain(ground,outlines);
  const stairSwing=createStairSwing(ground,outlines);
  const planner=createStridePlanner(legs,strideScale,terrain,(boot.toe+boot.heel)*.5,
    (f,u,x,z,marked)=>{if(sampler)stairSwing(f,u,x,z,marked);});
  const soles=outlines.map(ring=>createSoleContact(ring,boot));
  const points=legs.map(()=>new THREE.Vector3()),offsets=legs.map(()=>new THREE.Vector3());
  const inverse=new THREE.Quaternion(),target=new THREE.Vector3(),axis=new THREE.Vector3();
  const lift=legs[0].hip.position.y+hipOffset,l1=-legs[0].knee.position.y,l2=-legs[0].foot.position.y;
  const length=l1+l2-.0003,motion={};
  const folded=l1*l1+l2*l2+2*l1*l2*Math.cos(134*Math.PI/180);
  const transfer=legs.map(()=>({swing:false,startY:NaN,ankle:NaN}));
  let sampler=null,shadows=null,worldHeight=NaN,balanceX=0,balanceZ=0;
  function reset(){
    planner.reset();terrain.reset();shadows?.reset();for(const s of soles)s.reset();
    for(const f of transfer){f.swing=false;f.startY=NaN;f.ankle=NaN;}
    worldHeight=NaN;motion.grade=0;motion.crossGrade=0;balanceX=balanceZ=0;
  }
  function setGroundSampler(fn){
    sampler=typeof fn==='function'?fn:null;reset();
    if(sampler&&!shadows)shadows=contactShadows(object,boot,ground);
    if(!sampler&&shadows){shadows.dispose();shadows=null;}
  }
  function ground(x,z){
    const value=sampler?.(x,z);
    return Number.isFinite(value)?value:object.position.y;
  }
  function fitContactShadows(){
    if(!shadows)return;
    // An album portrait restores joint angles directly. Fit its shadows to
    // those boots without advancing the live gait or emitting a footstep.
    object.updateWorldMatrix(true,true);
    const mid=(boot.toe+boot.heel)*.5;
    for(const [i,leg] of legs.entries()){
      const matrix=leg.foot.matrixWorld;
      let gap=Infinity;
      for(const [x,z] of outlines[i]){
        target.set(x,boot.height,z).applyMatrix4(matrix);
        gap=Math.min(gap,target.y-ground(target.x,target.z));
      }
      target.set(0,boot.height,mid).applyMatrix4(matrix);
      const surface=target.y-Math.max(0,gap)-object.position.y;
      object.worldToLocal(target);const x=target.x,z=target.z;
      axis.set(0,boot.height,boot.toe).applyMatrix4(matrix);object.worldToLocal(axis);
      const yaw=Math.atan2(axis.x-x,axis.z-z);
      shadows.update(i,x-mid*Math.sin(yaw),z-mid*Math.cos(yaw),surface,0,0,Math.max(0,gap),0,yaw);
    }
    shadows.commit();
  }
  function update(dt,velocity,walk,run,kneel,pulse,weightShift=0,measured=velocity,passedWaypoint=false){
    const gait=planner.update(dt,object,measured,run,kneel,passedWaypoint),strength=walk*(1-kneel*.70);
    sampleStrideBody(gait.phase,run,motion);motion.phase=gait.phase;
    motion.hipYaw=motion.pelvisYaw*strength*.75;motion.hipRoll=motion.pelvisRoll*strength*.56;
    hips.rotation.set(0,motion.hipYaw,motion.hipRoll,'YXZ');
    // Rotate about the pelvic centre, not about the sole-height origin of
    // the actor's hierarchy. Then the shoulders can counter-rotate freely.
    axis.set(0,lift,0).applyQuaternion(hips.quaternion);
    hips.position.x=weightShift+motion.pelvisSide*.73*strength-axis.x;hips.position.z=-axis.z;
    let maximum=Infinity,weightedSurface=0,alongSlope=0,acrossSlope=0,totalWeight=0,descending=Infinity;
    let supportX=0,supportZ=0,supportShift=0;
    for(let i=0;i<legs.length;i++){
      const f=gait.feet[i],p=soles[i].resolve(dt,object,f,ground,!!sampler);
      points[i].set(p.x,p.y,p.z);
      const o=offsets[i].copy(legs[i].hip.position);o.y+=hipOffset;o.applyQuaternion(hips.quaternion);
      const liftOff=transfer[i];
      if(f.swing&&!liftOff.swing)liftOff.startY=worldHeight;
      liftOff.swing=f.swing;
      const dx=p.x-hips.position.x-o.x,dz=p.z-hips.position.z-o.z;
      if(!f.swing){
        const span=Math.hypot(dx,dz),shift=Math.min(.16*strideScale,span-.228*strideScale);
        if(shift>supportShift){supportShift=shift;supportX=dx*shift/span;supportZ=dz*shift/span;}
      }
      if(f.awaitContact){
        const reach=Math.sqrt(Math.max(.001,length*length-dx*dx-dz*dz));
        descending=Math.min(descending,object.position.y+p.y+reach-o.y-.003);
      }else if(Number.isFinite(p.nextFloor)&&Number.isFinite(liftOff.startY)){
        // Lower the centre of mass over the support knee before the leading
        // heel lands on the next tread. The longer leg then accepts weight.
        const x=f.destinationX-object.position.x-f.approachX,z=f.destinationZ-object.position.z-f.approachZ;
        const yaw=object.rotation.y,s=Math.sin(yaw),c=Math.cos(yaw);
        const forward=clamp(x*s+z*c,-.31*strideScale,.333*strideScale);
        const dx=x*c-z*s-hips.position.x-o.x,dz=forward-hips.position.z-o.z;
        const span=f.stairCurve?.nodes?clamp(dx*dx+dz*dz,(.14*strideScale)**2,(.285*strideScale)**2):(.17*strideScale)**2;
        const newContact=p.nextFloor-boot.height+Math.sqrt(length*length-span)-o.y;
        const loading=THREE.MathUtils.smoothstep(f.swingU,.025,.90);
        descending=Math.min(descending,THREE.MathUtils.lerp(liftOff.startY,newContact,loading));
      }
      const weight=f.swing?.24:1;weightedSurface+=p.surface*weight;totalWeight+=weight;
      alongSlope+=p.dz*weight;acrossSlope+=p.dx*weight;
      shadows?.update(i,f.localX,f.localZ,p.surface,p.dx,p.dz,p.lift,p.rock,f.yaw);
      f.footRotation=p.rotation;f.minimumY=p.y-p.lift;f.surface=p.surface;
    }
    // Across a flight of stairs the pelvis moves over the boot on the lower
    // tread. It gives the lower leg more vertical reach and the raised knee
    // room in front of the body, including when crossing diagonally.
    const lower=gait.feet[0].surface<gait.feet[1].surface?0:1,low=gait.feet[lower],high=gait.feet[1-lower];
    const transferWeight=THREE.MathUtils.smoothstep(high.surface-low.surface,.055,.25)*
      (low.swing?THREE.MathUtils.smoothstep(low.swingU,.42,.92):1);
    const towardX=points[lower].x-hips.position.x-offsets[lower].x,towardZ=points[lower].z-hips.position.z-offsets[lower].z;
    // At a corner or the edge of a landing, keep mass over the planted boot
    // as it trails the body. Otherwise the extended knee can pull the hips
    // all the way down before the leading boot accepts weight.
    const weight=1-.82*transferWeight;
    const shiftX=clamp(towardX*.69,-.08,.08)*transferWeight+supportX*weight;
    const shiftZ=clamp(towardZ*.69,-.125,.125)*transferWeight+supportZ*weight;
    balanceX=THREE.MathUtils.damp(balanceX,clamp(shiftX,-.12,.12),24,dt);
    balanceZ=THREE.MathUtils.damp(balanceZ,clamp(shiftZ,-.16,.16),24,dt);
    hips.position.x+=balanceX;hips.position.z+=balanceZ;
    for(let i=0;i<legs.length;i++)if(!gait.feet[i].swing){
      const p=points[i],o=offsets[i],dx=p.x-hips.position.x-o.x,dz=p.z-hips.position.z-o.z;
      maximum=Math.min(maximum,p.y+Math.sqrt(Math.max(.00001,length*length-dx*dx-dz*dz))-o.y);
    }
    const forwardGrade=clamp(gait.stairGrade??alongSlope/totalWeight,-.64,.64);
    motion.grade=THREE.MathUtils.damp(motion.grade??forwardGrade,forwardGrade,8,dt);
    motion.crossGrade=THREE.MathUtils.damp(motion.crossGrade??0,acrossSlope/totalWeight,8,dt);
    // A diagonal foot placement can move its destination to a lower tread
    // during swing. The supporting leg lowers the body over time.
    if(Number.isFinite(worldHeight))descending=Math.max(descending,worldHeight-dt*1.43);
    const nominal=Math.min(descending,object.position.y+weightedSurface/totalWeight-.008-.025*strength-.023*run
      +motion.pelvisRise*.70*strength-kneel*(.084+.014*pulse)+lift-axis.y);
    // A stair riser makes the navigation origin step vertically at once.
    // Body mass follows the supporting treads continuously, subject to reach.
    if(!Number.isFinite(worldHeight)||Math.abs(nominal-worldHeight)>.72)worldHeight=nominal;
    else{
      const next=THREE.MathUtils.damp(worldHeight,nominal,run>0?18:13,dt);
      worldHeight=Math.min(next,worldHeight+dt*1.18);
    }
    worldHeight=Math.min(worldHeight,descending+.002,object.position.y+maximum);
    hips.position.y=worldHeight-object.position.y;
    inverse.copy(hips.quaternion).invert();
    for(let i=0;i<legs.length;i++){
      const leg=legs[i],f=gait.feet[i];
      const point=points[i];
      if(f.swing){
        // Preserve world-space x/z even when the airborne leg cannot yet
        // reach down to a tread. Pulling it sideways would cut the riser.
        const dx=point.x-hips.position.x-offsets[i].x,dz=point.z-hips.position.z-offsets[i].z;
        const hipY=hips.position.y+offsets[i].y,span=dx*dx+dz*dz;
        const drop=Math.sqrt(Math.max(.00001,length*length-span));
        // A foot crossing the stair diagonally may already be one tread
        // above the support foot. Spend less of its free swing on toe lift.
        const clearance=Math.sqrt(Math.max(0,folded-span));
        const lowest=Math.max(f.minimumY,hipY-drop);
        point.y=Math.max(lowest,Math.min(point.y,hipY-clearance));
        const previous=transfer[i].ankle;
        if(f.stairCurve?.nodes&&Number.isFinite(previous)){
          const last=previous-object.position.y;
          point.y=Math.max(lowest,clamp(point.y,last-dt*3.55,last+dt*3.75));
        }
      }
      transfer[i].ankle=point.y+object.position.y;f.contactGap=point.y-f.minimumY;
      target.copy(point).sub(hips.position).applyQuaternion(inverse).sub(leg.hip.position);target.y-=hipOffset;
      const vertical=-target.y,down=Math.hypot(vertical,target.x);
      const bend=Math.acos(clamp((down*down+target.z*target.z-l1*l1-l2*l2)/(2*l1*l2),-1,1));
      const hip=Math.atan2(-target.z,down)-Math.atan2(l2*Math.sin(bend),l1+l2*Math.cos(bend));
      leg.hip.rotation.set(hip,0,Math.atan2(target.x,vertical),'ZXY');leg.knee.rotation.x=bend;
      leg.foot.quaternion.copy(hips.quaternion).multiply(leg.hip.quaternion).multiply(leg.knee.quaternion)
        .invert().multiply(f.footRotation);
    }
    shadows?.commit();
    return Math.cos(gait.phase*2*Math.PI);
  }
  return {motion,update,reset,fitContactShadows,stepTerrain:terrain.read,listen:planner.listen,setGroundSampler,dispose(){shadows?.dispose();shadows=null;sampler=null;}};
}
