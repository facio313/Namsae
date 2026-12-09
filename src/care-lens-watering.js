import {
  Box3,BufferGeometry,Float32BufferAttribute,Group,InstancedMesh,MathUtils,Matrix4,
  Mesh,MeshBasicMaterial,MeshStandardMaterial,Quaternion,Ray,Vector3
} from 'three';
import {gardenerWateringCan} from './model-tools.js';
import {clone as cloneSkeleton} from 'three/addons/utils/SkeletonUtils.js';
import {gardenerMaterial} from './gardener-surface.js';
import {careCameraPose,careFrameRect} from './care-lens-framing.js';
import {handMount} from './gardener-reach.js';
import {windFlowVector} from './garden-wind.js';
import {careFixturePart,carePlantSource,careRootPatch,careSourceBounds,careSurfaceHit,metricValue,presentCareSites} from './care-lens-specimen.js';

const up=new Vector3(0,1,0),v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const canUnits=2.30;
// The can was authored in world metres. Only its carrying frame uses the
// normalized care-tool dimensions, regardless of the plant's growth stage.
export const careCanScale=1/canUnits;
export const careCanTool=id=>id==='water'||id==='rinse'||id==='sprinkle';

function canParts(assets){
  if(assets.can)return assets.can;
  const worn=assets.avatar?.getObjectByName('Verdigris watering can shell');
  if(worn?.userData.roseOutlets)return assets.can={outlets:worn.userData.roseOutlets,mat:worn.material,geo:worn.geometry};
  const mat=assets.avatar?.getObjectByName('정원사의 외장과 작업 배낭')?.material??(assets.mat.can=gardenerMaterial());
  const {mesh,outlets}=gardenerWateringCan(mat);assets.geo.can=mesh.geometry;
  return assets.can={outlets,mat,geo:mesh.geometry};
}

// The carried can and the close-up share their enamel body, brass rose and
// nine physical perforations. Tilting it rotates the holes as well as the shell.
export function makeCareCan(parent,assets){
  const {outlets,mat,geo}=canParts(assets),object=new Group(),pitch=new Group();
  parent.add(object);object.add(pitch);pitch.position.set(.64,1.35,.12);
  pitch.scale.setScalar(canUnits);pitch.rotation.order='YXZ';pitch.rotation.y=-1.36;
  const can=new Mesh(geo,mat);can.name='정원사의 황동 물뿌리개';pitch.add(can);
  const tip=v();
  function grip(t){
    pitch.rotation.x=.48+.73*t;
    pitch.updateMatrix();tip.copy(outlets[0]).applyMatrix4(pitch.matrix);
  }
  grip(0);
  return {object,tip,grip,can,outlets,handle:pitch.position};
}

// Keep the walking avatar and its saved joints in place. A single posing
// skeleton shares that avatar's original vertex buffers, textures and clothing.
export function holdCareCan(model,assets){
  if(!assets.avatar?.getObjectByName('정원사의 외장과 작업 배낭'))return;
  if(!assets.pourGardener){
    const actor=cloneSkeleton(assets.avatar),body=actor.getObjectByName('Apron and shell');
    const hidden=[];
    actor.traverse(o=>{
      if(o.isLight||o.isMesh&&!o.isSkinnedMesh&&!['Work boot','Eyes','Lit chest lens'].includes(o.name))hidden.push(o);
    });
    for(const node of hidden)node.removeFromParent();
    actor.name='물을 주는 정원사';actor.visible=true;actor.rotation.set(0,-1.80,0);
    const hips=actor.getObjectByName('Step'),head=actor.getObjectByName('Visor and sapling');
    hips.rotation.set(0,0,0);hips.position.set(0,-.12,0);body.rotation.set(.51,.05,-.08);
    head.rotation.set(.18,.14,.075);
    const shoulders=body.children.filter(n=>n.name==='Shoulder'),right=shoulders.find(n=>n.position.x>0);
    const elbow=right.getObjectByName('Elbow');
    for(const shoulder of shoulders){
      const side=Math.sign(shoulder.position.x);
      shoulder.rotation.set(side>0?-1.19:-.25,side*.11,side*.19);
      shoulder.getObjectByName('Elbow').rotation.set(side>0?-.55:-.41,0,side*-.09);
      shoulder.getObjectByName('Finger knuckles').rotation.x=side>0?-.34:-.06;
      const cover=body.children.find(n=>n.name==='Shoulder cover'&&Math.sign(n.position.x)===side);
      cover.quaternion.identity().slerp(shoulder.quaternion,.29);
    }
    for(const leg of ['Left hip','Right hip']){
      const hip=actor.getObjectByName(leg),side=Math.sign(hip.position.x);
      hip.rotation.set(-.56,side*.13,side*.075);
      const knee=hip.getObjectByName('Knee');knee.rotation.x=1.06;
      knee.getObjectByName('Work boot').rotation.x=-.50;
    }
    assets.pourGardener={actor,elbow};
  }
  const {actor,elbow}=assets.pourGardener;model.object.add(actor);
  actor.position.set(0,0,0);actor.scale.setScalar(canUnits);
  const hand=elbow.localToWorld(v(handMount.x,handMount.y,handMount.z));
  model.object.worldToLocal(hand);actor.position.copy(model.handle).sub(hand);
}

export function wateringContact(item,hit,camera){
  const {soilRoot:root,soilHeight}=item;
  if(hit?.waterSpot?.key===item.key){
    const x=root.x+hit.waterSpot.x/1000,z=root.z+hit.waterSpot.z/1000,y=soilHeight?soilHeight(x,z):root.y;
    if(Number.isFinite(y))return v(x,y,z);
  }
  if(hit?.soilFace==='ground'&&hit.point)return v(hit.point.x,hit.point.y,hit.point.z);
  if(item.sampleAt)return item.sampleAt.clone();
  const towards=camera?.position.clone().sub(root)??v(0,0,1);
  towards.y=0;towards.normalize();
  // Put the contact on the actual root patch, clear of its stem and visible
  // from the side the gardener is working on, even on a sloping terrace.
  const patch=careRootPatch(item);
  for(const reach of [.67,.42,.20,0]){
    const p=root.clone().addScaledVector(towards,patch*reach);
    const y=soilHeight?soilHeight(p.x,p.z):root.y;
    if(Number.isFinite(y)){p.y=y;return p;}
  }
  return root.clone();
}

function wateringFrame(item,at,scale,yaw){
  const right=v(Math.cos(yaw),0,-Math.sin(yaw)),near=v(Math.sin(yaw),0,Math.cos(yaw));
  const samples=[];
  for(const [x,y,z] of [[-.62,-.08,.10],[-.58,.65,-.18],[.62,1.55,.10],[1.64,1.56,.07],[1.75,1.25,.23],[.36,0,.27]]){
    samples.push(at.clone().addScaledVector(right,x*scale).addScaledVector(up,y*scale).addScaledVector(near,z*scale));
  }
  samples.push(item.soilRoot.clone());const box=new Box3().setFromPoints(samples);
  box.samples=samples;return {boxes:[box],center:box.getCenter(v())};
}

// Pick a physical landing place beside the crown. For a ground tap only the
// viewing angle may change. Prefer the current side, provided the water's
// contact, falling stream and rose can actually be seen through the foliage.
export function planWateringShot(item,hit,view,canvas,openRect,camera,ground,clearance,ctx,scale=careCanScale){
  const stage=careFrameRect(canvas,openRect),root=item.soilRoot,patch=careRootPatch(item);
  const onGround=hit?.waterSpot?wateringContact(item,hit,camera):hit?.soilFace==='ground'?hit.point:item.sampleAt,ray=new Ray(),delta=v();
  const supports=(ctx.trellisObjects??[]).filter(mesh=>Math.hypot(mesh.position.x-root.x,mesh.position.z-root.z)<3.8)
    .map(mesh=>({root,parts:[{mesh}]}));
  for(const fixture of ctx.room?.careFixtures?.(item.site)??[])supports.push({root,parts:[careFixturePart(fixture)]});
  const blockers=[item,...supports];
  for(const row of presentCareSites(ctx)){
    if(row.key===item.key||Math.hypot(row.position.x-root.x,row.position.z-root.z)>5)continue;
    const source=carePlantSource(ctx,row.address);if(source)blockers.push(source);
  }
  const geometry=blockers.map(source=>({source,box:careSourceBounds(source)}));
  const weights=[1,.64,.67,.82,.77,.65];let best=Infinity,chosen=null;
  for(const turn of [0,.38,-.38,.82,-.82,1.35,-1.35,1.95,-1.95,2.58,-2.58,Math.PI]){
    const yaw=view.yaw+turn,front=v(Math.sin(yaw),0,Math.cos(yaw)),side=v(front.z,0,-front.x);
    for(const across of (onGround?[0]:[0,-.32,.32])){
      const at=onGround?v(onGround.x,onGround.y,onGround.z):root.clone().addScaledVector(front,patch*.75).addScaledVector(side,patch*across);
      if(!onGround&&item.soilHeight){
        const y=item.soilHeight(at.x,at.z);if(!Number.isFinite(y))continue;at.y=y;
      }
      const frame=wateringFrame(item,at,scale,yaw);
      for(const pitch of [MathUtils.clamp(view.pitch,.35,.64),.74,.91,1.08]){
        let score=Math.abs(turn)*.08+Math.abs(across)*.06+Math.abs(pitch-view.pitch)*.10;
        if(score>=best)continue;
        const pose=careCameraPose(frame,{yaw,pitch,zoom:1},stage,canvas,camera.fov,ground,clearance);
        // The receipt can change the height of a phone stage after the can
        // starts moving. Keep its working lane clear at both optical reaches.
        const workingCenter=frame.center;
        const rigPoint=(x,y,z)=>at.clone().addScaledVector(side,scale*x).addScaledVector(up,scale*y).addScaledVector(front,scale*z);
        const points=[at,rigPoint(.23,.24,0),rigPoint(.55,.67,0),workingCenter,rigPoint(.78,1.21,.14),rigPoint(1.34,1.39,.11)];
        if(ctx.scenicSight)score+=ctx.scenicSight(pose.eye,workingCenter)*2;
        for(const [i,p] of points.entries()){
          ray.set(pose.eye,delta.subVectors(p,pose.eye).normalize());
          const distance=pose.eye.distanceTo(p);
          let cost=ctx.gearBlock?.(ray,p)?1:0;
          for(const {source,box} of geometry){
            const before=ray.intersectBox(box,delta);
            if(!before||!box.containsPoint(pose.eye)&&before.distanceToSquared(pose.eye)>=distance*distance)continue;
            // A narrow gap can close when either of the two adjacent plants
            // sways. Prefer an open lane for the hand and can shell as well.
            if(source!==item)cost=Math.max(cost,.23);
            const obstruction=careSurfaceHit(ray,source)?.distance;
            if(obstruction<distance-.004)cost=Math.max(cost,obstruction<distance*.22?2.9:1);
          }
          score+=cost*weights[i];if(score>=best)break;
        }
        if(score<best){
          const drift=pose.eye.clone().lerp(workingCenter,.13);
          for(const {source,box} of geometry){
            if(source===item||box.distanceToPoint(drift)>.16)continue;
            score+=1.2;break;
          }
        }
        if(score<best){best=score;chosen={at,frame,yaw,pitch};}
      }
      if(best<.001)return chosen;
    }
  }
  return chosen;
}

function groundPatch(){
  const n=22,pos=[],rgba=[],indices=[];
  for(let band=0;band<3;band++)for(let i=0;i<n;i++){
    const a=i*Math.PI*2/n,bump=1+.11*Math.sin(a*3+.56)+.079*Math.sin(a*7);
    const r=[0,.58,1][band]*bump;
    pos.push(Math.cos(a)*r,0,Math.sin(a)*r*.78);
    rgba.push(.076,.059,.038,[.51,.39,0][band]);
    if(band){
      const lo=(band-1)*n+i,ln=(band-1)*n+(i+1)%n,hi=band*n+i,hn=band*n+(i+1)%n;
      indices.push(lo,ln,hi,ln,hn,hi);
    }
  }
  const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(pos,3));g.setAttribute('color',new Float32BufferAttribute(rgba,4));g.setIndex(indices);return g;
}

export function makeCanFlow(parent,assets,model,light){
  const n=light?5:9,segments=light?6:9,flies=n*2;
  assets.mat.jet??=new MeshStandardMaterial({color:0xc1d5cb,metalness:.14,roughness:.14,transparent:true,opacity:.73,depthWrite:false});
  assets.mat.splash??=new MeshStandardMaterial({color:0xc2d9cf,metalness:.11,roughness:.11,transparent:true,opacity:.71,depthWrite:false});
  assets.mat.damp??=new MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  assets.geo.damp??=groundPatch();
  const jets=new InstancedMesh(assets.geo.tube,assets.mat.jet,n*segments),splash=new InstancedMesh(assets.geo.bead,assets.mat.splash,flies);
  const damp=new Mesh(assets.geo.damp,assets.mat.damp);damp.name='물이 닿은 흙';
  jets.name='살수판에서 흙으로 흐르는 물';splash.name='흙에 부딪힌 물방울';
  for(const mesh of [jets,splash]){mesh.frustumCulled=false;mesh.count=0;}
  damp.visible=false;parent.add(jets,splash,damp);
  const start=v(),land=v(),previous=v(),next=v(),mid=v(),dir=v(),size=v(),axis=v(),matrix=new Matrix4(),q=new Quaternion();
  const landings=Array.from({length:9},()=>v()),normal=v(0,1,0),flow=v(),previousAt=v();
  let previousYaw=NaN,previousItem=null;
  function place(item,at,yaw,scale,amount,patch){
    if(previousItem===item&&previousAt.distanceToSquared(at)<1e-8&&Math.abs(previousYaw-yaw)<.012)return;
    previousItem=item;previousAt.copy(at);previousYaw=yaw;
    const right=Math.cos(yaw),back=-Math.sin(yaw),spread=Math.min(patch*.46,scale*(.12+.15*amount));
    const h=Math.min(.035,patch*.2),gx=item.soilHeight?.(at.x+h,at.z),gz=item.soilHeight?.(at.x,at.z+h);
    normal.set(Number.isFinite(gx)?(at.y-gx)/h:0,1,Number.isFinite(gz)?(at.y-gz)/h:0).normalize();
    const wind=Number.isFinite(item.wind?.bearing)?windFlowVector(item.wind.bearing):{x:0,z:0};
    flow.set(wind.x,0,wind.z).multiplyScalar(Math.min(.022,metricValue(item.metrics,'wind',0)*.003));
    for(let hole=0;hole<landings.length;hole++){
      const angle=hole*2.4,offset=hole===0?0:hole<4?.55:1;
      const dx=Math.cos(angle)*offset*spread,dz=Math.sin(angle)*offset*spread*.76;
      const p=landings[hole].set(at.x+right*dx-back*dz,at.y,at.z+back*dx+right*dz);
      if(!item.soilHeight)continue;
      // A narrow seed tray or the ceramic lip of a pot can cut behind the
      // outside jets. Keep all the measured water on the intended substrate.
      let y=item.soilHeight(p.x,p.z);
      for(let retry=0;!Number.isFinite(y)&&retry<3;retry++){p.lerp(at,.5);y=item.soilHeight(p.x,p.z);}
      if(Number.isFinite(y))p.y=y;else p.copy(at);
    }
  }
  function reset(){jets.count=0;splash.count=0;damp.visible=false;}
  function pose(t,p,launch){
    p.lerpVectors(start,land,t);
    // The jet leaves the rose along its tilted face normal, then falls under
    // gravity. Independent filaments keep their swept, spreading landing.
    p.y+=(start.y-land.y)*(t-t*t)*.85;
    p.addScaledVector(axis,launch*t*(1-t));
    return p;
  }
  function update(t,amount,scale,at,yaw,item,still){
    reset();const begin=.14,stop=.77,tail=.14;
    if(t<begin)return;
    model.can.updateWorldMatrix(true,false);
    axis.set(0,1,1).transformDirection(model.can.matrixWorld);axis.y=0;axis.normalize();
    const count=Math.max(2,Math.round(n*(.37+.63*amount)));
    const patch=careRootPatch(item),wet=MathUtils.smoothstep(t,.25,.77);
    place(item,at,yaw,scale,amount,patch);
    damp.visible=wet>0;damp.position.copy(at);damp.position.y+=.0012;
    const r=Math.min(patch*.68,scale*(.16+.24*amount))*(.21+.79*wet);damp.scale.set(r,1,r);
    damp.quaternion.setFromUnitVectors(up,normal);damp.rotateY(yaw);
    if(t>stop+tail)return;
    const first=MathUtils.clamp((t-stop)/tail,0,1),last=MathUtils.clamp((t-begin)/tail,0,1);
    for(let i=0;i<count;i++){
      const hole=i===0?0:1+Math.floor((i-1)*8/(count-1));
      start.copy(model.outlets[hole]).applyMatrix4(model.can.matrixWorld);land.copy(landings[hole]);
      const launch=scale*(.13+.08*amount);
      pose(first,previous,launch);
      for(let k=0;k<segments;k++){
        const u=first+(last-first)*(k+1)/segments;
        pose(u,next,launch);
        const reach=dir.subVectors(next,previous).length();if(reach>.000001){
          q.setFromUnitVectors(up,dir.divideScalar(reach));mid.lerpVectors(previous,next,.5);
          const radius=scale*(.0054+.0024*amount)*(1-.29*u)*(.92+.08*Math.cos((still?0:t*27)+i+u*5));
          // The outer fine jets break into threads towards impact. The
          // heavier centre jet remains continuous down to the touched spot.
          const pinch=i&&u>.56&&u<.99?.86+.09*Math.sin((still?0:t*24)+i*1.71+u*14):1;
          size.set(radius,reach*pinch,radius);jets.setMatrixAt(jets.count++,matrix.compose(mid,q,size));
        }previous.copy(next);
      }
      if(last<1||first>.43||still)continue;
      for(let j=0;j<2;j++){
        const phase=(t*(j===0?4.7:5.95)+i*.371+j*.55)%1;
        const a=i*2.31+j*2.83+t*.37,reach=phase*scale*(.047+.068*amount);
        mid.copy(land);mid.x+=Math.cos(a)*reach+flow.x*phase;mid.z+=Math.sin(a)*reach+flow.z*phase;mid.y+=scale*(.021+.046*amount)*4*phase*(1-phase);
        size.setScalar(scale*(.004+.0024*amount)*(1-.38*phase));size.y*=1.55;
        splash.setMatrixAt(splash.count++,matrix.compose(mid,q.identity(),size));
      }
    }
    jets.instanceMatrix.needsUpdate=true;splash.instanceMatrix.needsUpdate=true;
  }
  return {update,reset};
}
