import {
  BoxGeometry,Color,CylinderGeometry,DoubleSide,Group,IcosahedronGeometry,
  InstancedMesh,MathUtils,Matrix4,MeshStandardMaterial,Quaternion,Raycaster,SphereGeometry,Vector3
} from 'three';
import {createCareFill} from './care-lens-light.js';
import {careMarkedMaterial} from './care-lens-optics.js';
import {makeCareLeaf,makeLeafPickup} from './care-lens-leaf.js';
import {CARE_METRICS} from './plant-care-catalog.js';
import {careMetricLeaf,careRootPatch,metricValue} from './care-lens-specimen.js';

import {makeCareTool,careWaterTool,careLeafTool,careParticleColor} from './care-lens-tools.js';
import {frameSoilProbe} from './care-lens-instrument.js';
import {bedCoreOffset,bedGroundReach} from './care-soil-position.js';
import {makeCanFlow,holdCareCan,wateringContact,careCanTool,careCanScale} from './care-lens-watering.js';
import {createSoilCore} from './care-lens-soil.js';
import {coreSize,careSoilSample,soilBand,soilCoreDepth,soilCoreHeight,windFlowYaw} from './care-lens-anchors.js';

const clamp=MathUtils.clamp,axis=new Vector3(0,1,0),tau=Math.PI*2;
const np=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const random=(seed)=>{let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};};
function hash(key){let n=23;for(const c of key)n=Math.imul(n,31)+c.charCodeAt(0)|0;return n;}


// Small repeated parts share draw calls. The transforms are in metres and
// represent scales on the plant, not pixels taped to the screen.
function builder(host,assets,entry,part){
  const buckets=new Map(),m=new Matrix4(),q=new Quaternion(),delta=np();let bound=null,leafMark=null;
  function add(shape,p,scale,color,rotation=q.identity(),surface='matte'){
    const key=shape+'/'+surface;
    if(!buckets.has(key))buckets.set(key,{shape,surface,items:[]});
    buckets.get(key).items.push({m:m.compose(p,rotation,scale).clone(),color:new Color(color),bound,leafMark});
  }
  function rod(a,b,r,color,surface='matte'){
    const length=delta.subVectors(b,a).length();if(length<.00001)return;
    const rotation=new Quaternion().setFromUnitVectors(axis,delta.multiplyScalar(1/length));
    add('tube',a.clone().lerp(b,.5),np(r,length,r),color,rotation,surface);
  }
  function bake(){
    const result=[];
    for(const {shape,surface,items} of buckets.values()){
      const mesh=new InstancedMesh(assets.geo[shape],assets.mat[surface],items.length);
      items.forEach((item,i)=>{mesh.setMatrixAt(i,item.m);mesh.setColorAt(i,item.color);});
      mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
      mesh.receiveShadow=true;mesh.userData.careHit=part?{site:entry.site,part}:null;
      mesh.computeBoundingSphere();
      if(items.some(item=>item.leafMark))mesh.userData.careLeafMarks=items.map(item=>item.leafMark);
      if(items.some(item=>item.bound)){
        mesh.boundingSphere.radius+=.15;
        mesh.userData.followLeaf=frame=>{
          for(const [i,item] of items.entries())if(item.bound)mesh.setMatrixAt(i,m.multiplyMatrices(item.bound(frame),item.m));
          mesh.instanceMatrix.needsUpdate=true;
        };
      }
      host.add(mesh);result.push(mesh);
    }
    return result;
  }
  return {add,rod,bake,bind(value,mark=null){bound=value;leafMark=mark;}};
}
function markPickableGround(entry,parent,assets){
  const line=builder(parent,assets,entry,null),root=entry.soilRoot,segments=44;
  function onSoil(turn){
    const angle=turn*tau/segments,r=bedGroundReach(angle)-.005;
    const x=root.x+r*Math.cos(angle),z=root.z+r*Math.sin(angle);
    const y=entry.soilHeight?entry.soilHeight(x,z):root.y;
    return Number.isFinite(y)?np(x,y+.009,z):null;
  }
  for(let i=0;i<segments;i++){
    const start=onSoil(i),end=onSoil(i+.58);
    if(start&&end)line.rod(start,end,.0045,'#eee2b4');
  }
  for(const mesh of line.bake())mesh.name='고를 수 있는 밭흙의 테두리';
}
function makeCore(entry,parent,assets){
  const s=new Group();parent.add(s);
  createSoilCore(entry,s,assets,builder);s.scale.setScalar(coreSize(entry));return s;
}
function wipe(group){
  group.traverse(n=>{if(n.isInstancedMesh)n.dispose();if(n.userData.careOwnedGeometry)n.geometry.dispose();if(n.userData.careOwnedMaterial)n.material.dispose();});group.clear();
}
function makeAssets(){
  return {geo:{tube:new CylinderGeometry(1,1,1,7),disk:new CylinderGeometry(1,1,1,22),
    half:new CylinderGeometry(1,1,1,16,1,false,Math.PI*.5,Math.PI),back:new CylinderGeometry(1,1,1,16,1,true,Math.PI*.5,Math.PI),
    bead:new SphereGeometry(1,9,6),stone:new IcosahedronGeometry(1,0),box:new BoxGeometry(1,1,1)},
    mat:{matte:new MeshStandardMaterial({roughness:.89}),metal:new MeshStandardMaterial({metalness:.52,roughness:.37,side:DoubleSide}),
      glass:new MeshStandardMaterial({roughness:.11,metalness:.18,transparent:true,opacity:.20,depthWrite:false}),
      water:new MeshStandardMaterial({roughness:.14,metalness:.13,transparent:true,opacity:.86,depthWrite:false})}};
}
export function createCareSceneDetails(scene,light,avatar){
  const host=new Group(),decor=new Group(),effects=new Group();host.name='재배지 정밀 관찰';effects.name='돌봄 도구 작업';const aiming=new Group();host.add(decor,effects,aiming);
  scene.add(host);const assets=makeAssets();assets.soils=new Map();assets.light=light;assets.avatar=avatar;
  for(const mat of [assets.mat.matte,assets.mat.metal])careMarkedMaterial(mat,{owned:true});
  const drawWithFill=createCareFill(scene,host);
  let core=null,coreEntry=null,soilBox=null,entries=[],activeEffect=null,pickables=[],ribbon=null,air=0,airYaw=0,age=0,leafFrame=0,preview=null,decorKey='';
  const rim=[[-.265,.012],[.302,.012],[-.265,.842],[.302,.842]].map(([x,y])=>np(x,y,.015));
  const corners=rim.map(v=>v.clone());
  const removedMarks=new Map();let currentLayer='plant',currentYaw=0;
  function orient(yaw){
    currentYaw=yaw;
    if(core){const sample=careSoilSample(coreEntry,yaw);soilBox=sample.box;core.position.copy(sample.base);core.rotation.y=yaw;
    }
  }
  function set(next,layer,yaw){
    currentLayer=layer;
    if(layer==='soil'&&next[0].site.kind==='bed'){
      const e=next[0],mm=bedCoreOffset(e.soilRoot,careSoilSample(e,yaw).base);
      e.coreOffsetMm=mm;e.coreOffsetCm=mm?{x:Math.round(mm.x/10),z:Math.round(mm.z/10)}:null;
    }
    const signature=next.map(e=>[e.key,e.revision,e.leaf.sampleId??'',layer==='soil'?e.coreOffsetCm?.x:'',layer==='soil'?e.coreOffsetCm?.z:'',...['pests','disease','moisture','surfaceMoisture','waterlogging','rootGrowth','organic','compaction','humidity','nitrogen','salinity','pollution'].map(m=>Math.round(metricValue(e.metrics,m)/4)),...Object.values(e.settings??{})].join('/')).join('|')+layer;
    entries=next;
    const bearing=next[0].wind?.bearing;if(Number.isFinite(bearing))airYaw=windFlowYaw(bearing);
    if(signature===decorKey){if(coreEntry){coreEntry=next[0];core.userData.careFlow.sync(coreEntry);}air=metricValue(next[0].metrics,'wind',1.8);orient(yaw);return;}
    decorKey=signature;wipe(decor);core=null;coreEntry=null;soilBox=null;ribbon=null;pickables=[];const e=next[0];
    for(const item of next){
      if(layer==='leaf'||layer==='plant'&&next.length===1)pickables.push(...makeCareLeaf(item,builder(decor,assets,item,'pest'),builder(decor,assets,item,'leaf'),random(hash(item.key)),light,removedMarks.get(item.key)));
    }
    if(layer==='ground'&&e.site.kind==='bed')markPickableGround(e,decor,assets);
    if(layer==='soil'){coreEntry=e;core=makeCore(e,decor,assets);orient(yaw);core.traverse(n=>{if(n.userData.careHit)pickables.push(n);});}
    if(layer==='air'){
      const r=careRootPatch(e),post=builder(decor,assets,e,'air'),at=e.soilRoot.clone().add(np(-r*.84,0,r*.72));
      const h=clamp(e.bounds.max.y-e.root.y,.04,1.6)*.80+r*.28;
      const top=at.clone().add(np(0,h,0));post.rod(at,top,r*.018,'#9a7954');
      post.add('bead',top,np(r*.031,r*.032,r*.031),'#b18d52',undefined,'metal');
      pickables.push(...post.bake());ribbon=new Group();decor.add(ribbon);ribbon.position.copy(top);
      const cloth=builder(ribbon,assets,e,'air');
      cloth.rod(np(),np(r*.53,-r*.085,0),r*.023,'#a5b6a6');
      cloth.rod(np(r*.53,-r*.085,0),np(r*.80,-r*.16,r*.024),r*.017,'#c7c4a0');
      pickables.push(...cloth.bake());air=metricValue(e.metrics,'wind',1.8);
    }
  }
  function toolTarget(item,at,action,camera){
    if(careCanTool(action))return wateringContact(item,at,camera);
    if(at?.point)return np(at.point.x,at.point.y,at.point.z);
    if(careLeafTool(action)){
      const leaf=careMetricLeaf(item,action==='pruneSick'?'disease':'pests');
      const p=leaf.point.clone();leaf.follow?.(p,np());return p;
    }
    if(core&&item.key===coreEntry.key)return core.localToWorld(np(.04,.80,.045));
    return item.soilRoot.clone();
  }
  function toolScale(item,action){
    if(careCanTool(action))return careCanScale;
    return clamp(item.radius*(careLeafTool(action)?.32:.53),.032,core&&item.key===coreEntry?.key?coreSize(item)*.83:.27);
  }
  function toolPreview(cmd,item,camera,window){
    if(!cmd||cmd.phase==='clear'||cmd.phase==='release'||!item||!cmd.hit){
      wipe(aiming);preview=null;return;
    }
    if(!preview||preview.action!==cmd.actionId||preview.metric!==cmd.metricId||preview.key!==item.key){
      wipe(aiming);preview={action:cmd.actionId,metric:cmd.metricId,key:item.key,model:makeCareTool(aiming,assets,builder,cmd.actionId,item,cmd.metricId)};
    }
    let at=toolTarget(item,cmd.hit,cmd.actionId,camera);
    if(cmd.actionId==='measure'&&(!cmd.hit.point||cmd.hit.part!=='soil')&&!['air','health'].includes(CARE_METRICS[cmd.metricId]?.group)){
      // A leaf identifies its plant. A probe always enters this specimen's
      // own substrate, including trays, pots and the exposed core face.
      if(core&&coreEntry.key===item.key){
        const cm=cmd.layer?.depth,maximum=coreEntry.layers?.at(-1)?.depth[1];
        const depth=Array.isArray(cm)&&maximum?(cm[0]+cm[1])/(2*maximum):.08;
        at=core.localToWorld(core.userData.careContact(depth));
      }
      else {
        at=item.soilRoot.clone();
        const towards=camera.position.clone().sub(at);towards.y=0;towards.normalize();
        at.addScaledVector(towards,clamp(item.radius*.23,.015,.07));
      }
    }
    const scale=toolScale(item,cmd.actionId),model=preview.model;
    preview.linger=cmd.phase==='read'?.95:null;
    if(preview.model.instrument)preview.model.instrument.read(cmd.value??metricValue(item.metrics,cmd.metricId,NaN));
    const yaw=Math.atan2(camera.position.x-at.x,camera.position.z-at.z),press=cmd.phase==='press'||cmd.phase==='read';
    model.object.rotation.y=yaw;model.instrument?.orient?.(yaw,item.wind?.bearing);model.object.scale.setScalar(scale);model.grip(press?clamp((cmd.dose??1)/3,.15,1):0);
    model.object.position.copy(at);
    if(!model.can)model.object.position.sub(model.tip.clone().multiplyScalar(scale).applyAxisAngle(axis,yaw));
    const soilProbe=!!window&&coreEntry?.key===item.key&&cmd.actionId==='measure'&&
      !['air','health'].includes(CARE_METRICS[cmd.metricId]?.group);
    model.object.position.y+=scale*(press?(soilProbe?0:.018):.12);
    preview.probe=soilProbe?{scale,...window}:null;
    if(soilProbe)frameSoilProbe(model.object,scale,camera,window.canvas,window.stage);
  }
  function stepWork(f,item,hit){
    f.item=item;f.age=0;f.at=f.shot?.at??toolTarget(item,hit,f.action,f.camera);f.scale=toolScale(item,f.action);
    f.harness.scale.setScalar(f.scale);f.harness.position.copy(f.at);
    if(f.pickup){wipe(f.pickup);f.pickup.removeFromParent();f.pickup=null;}
    if(f.action==='removePests'||f.action==='pruneSick')f.pickup=makeLeafPickup(effects,assets,builder,item,f.action,f.at);
  }
  function feedback(action,amount,item,hit,following=[],camera,shot){
    const mark=hit?.mark,matched=action==='removePests'&&mark?.kind==='pest'||action==='pruneSick'&&mark?.kind==='lesion';
    if(matched){
      let hidden=removedMarks.get(item.key);if(!hidden)removedMarks.set(item.key,hidden=new Set());
      hidden.add(mark.kind+'/'+mark.id);decorKey='';set(entries,currentLayer,currentYaw);
    }
    wipe(aiming);preview=null;wipe(effects);
    const model=makeCareTool(effects,assets,builder,action,item),harness=model.object;
    activeEffect={harness,model,amount,action,camera,shot,age:0,duration:following.length?clamp(2.65/(following.length+1),.46,.98):model.can?2.05:1.55,following:[...following],particles:[]};
    stepWork(activeEffect,item,hit);
    if(model.can){
      if(shot)holdCareCan(model,assets);
      activeEffect.flow=makeCanFlow(effects,assets,model,light);
      return;
    }
    if(activeEffect.pickup)return;
    if(['screen','shade','vent'].includes(action))return;
    const n=light?9:19,geo=assets.geo[careWaterTool(action)?'bead':'stone'];
    const drops=new InstancedMesh(geo,assets.mat[careWaterTool(action)?'water':'matte'],n);
    const c=new Color(careParticleColor(action));
    for(let i=0;i<n;i++)drops.setColorAt(i,c);
    drops.frustumCulled=false;effects.add(drops);activeEffect.drops=drops;
    const rnd=random(hash(item.key+action));for(let i=0;i<n;i++)activeEffect.particles.push([rnd(),rnd(),rnd()]);
  }
  function tick(dt,still,camera){
    core?.userData.careFlow?.tick(dt,still);
    leafFrame++;for(const mesh of pickables)mesh.userData.followLeaf?.(leafFrame);
    if(preview){
      preview.model.instrument?.tick(dt,still);
      if(preview.probe){
        const f=preview.probe;
        if(!f.view?.equals(camera.matrixWorld)||!f.projection?.equals(camera.projectionMatrix)){
          frameSoilProbe(preview.model.object,f.scale,camera,f.canvas,f.stage);
          (f.view??=new Matrix4()).copy(camera.matrixWorld);(f.projection??=new Matrix4()).copy(camera.projectionMatrix);
        }
      }
      if(preview.linger!=null){preview.linger-=dt;if(preview.linger<=0){wipe(aiming);preview=null;}}
    }
    age+=dt;
    if(ribbon){ribbon.rotation.y=airYaw+(still?0:Math.sin(age*(1.4+air*.48))*.15);ribbon.rotation.z=clamp(air*.066-.29,-.31,.21);}
    if(!activeEffect)return;
    const f=activeEffect;f.age+=dt;
    if(f.age>=f.duration){
      if(!f.following.length){wipe(effects);activeEffect=null;return;}
      f.depart=f.at.clone();stepWork(f,f.following.shift(),null);
    }
    const t=Math.min(1,f.age/f.duration);
    const yaw=f.shot?.yaw??Math.atan2(camera.position.x-f.at.x,camera.position.z-f.at.z);
    f.harness.rotation.y=yaw;f.model.grip(f.flow?MathUtils.smoothstep(t,0,.23)*(1-MathUtils.smoothstep(t,.74,1)):Math.sin(Math.PI*t));
    const rise=still?0:.38*(Math.max(0,1-t*5)+Math.max(0,t*4-3));
    f.harness.position.copy(f.at);f.harness.position.y+=f.scale*rise;
    if(f.depart&&!still&&t<.19){
      const travel=MathUtils.smoothstep(t,0,.19);
      f.harness.position.lerpVectors(f.depart,f.at,travel);f.harness.position.y+=f.scale*(.23+.48*Math.sin(Math.PI*travel));
      if(f.drops)f.drops.count=0;f.flow?.reset();return;
    }
    if(f.flow){f.flow.update(t,f.amount,f.scale,f.at,yaw,f.item,still);return;}
    if(f.drops)f.drops.count=f.particles.length;
    if(f.pickup){
      const touch=f.model.tip.clone().multiplyScalar(f.scale).applyAxisAngle(axis,yaw);
      const lift=still?0:MathUtils.smoothstep(t,.46,.87),approach=still?0:1-MathUtils.smoothstep(t,0,.38);
      const travel=np((approach*.20+lift*.42)*f.scale,(approach*.40+lift*.58)*f.scale,0).applyAxisAngle(axis,yaw);
      f.harness.position.copy(f.at).add(travel).sub(touch);
      f.model.grip(MathUtils.smoothstep(t,.25,.46));f.pickup.visible=t>.41;
      f.pickup.position.copy(f.at).add(travel);return;
    }
    if(!f.drops)return;
    const m=new Matrix4(),q=new Quaternion();
    f.particles.forEach(([phase,w,z],i)=>{
      const progress=(t*2+phase)%1,visible=t>.16&&t<.83&&(i/(f.particles.length-1))<.28+.72*f.amount;
      const spread=f.action==='mist'?.41:.14;
      const tip=f.model.tip;
      const p=np(tip.x*(1-progress)+(w-.5)*spread,tip.y*(1-progress*progress),(z-.5)*spread).multiplyScalar(f.scale);
      p.applyAxisAngle(axis,yaw).add(f.at);
      const unit=visible?f.scale*(.014+(i%3)*.004):0;
      f.drops.setMatrixAt(i,m.compose(p,q,np(unit,unit*(careWaterTool(f.action)?1.85:1),unit)));
    });f.drops.instanceMatrix.needsUpdate=true;
  }
  function corePoint(key,cm,u){
    if(!core?.visible||key!==coreEntry.key||!Number.isFinite(cm)||!coreEntry.layers?.length)return null;
    const maximum=coreEntry.layers.at(-1).depth[1];if(cm<0||cm>maximum)return null;
    const depth=cm/maximum,local=core.userData.careContact(depth,u);
    // Intersect the irregular real front at the exact physical elevation used
    // by the pointer readout. Its embedded pebbles and roots are checked by
    // the normal camera ray afterwards.
    local.y=soilCoreHeight(depth);local.z=.72;
    const origin=core.localToWorld(local),into=core.localToWorld(np(0,0,-1)).sub(core.localToWorld(np())).normalize();
    core.updateWorldMatrix(true,true);
    return new Raycaster(origin,into,0,coreSize(coreEntry)*1.4).intersectObject(core.userData.careFace,false)[0]?.point??null;
  }
  function stopWork(){wipe(effects);activeEffect=null;}
  return {set,orient,feedback,toolPreview,tick,corePoint,stopWork,drawWithFill,
    coreOffset(key){
      return core?.visible&&coreEntry.key===key&&coreEntry.site.kind==='bed'?bedCoreOffset(coreEntry.soilRoot,core.position):null;
    },
    get coreOutline(){
      if(!core?.visible)return null;
      core.updateWorldMatrix(true,false);
      for(let i=0;i<corners.length;i++)corners[i].copy(rim[i]).applyMatrix4(core.matrixWorld);
      return corners;
    },
    showCore(visible){if(core)core.visible=visible;},get pouring(){return !!activeEffect?.flow;},get soilBox(){return core?.visible?soilBox:null;},hit(raycaster){
    if(core&&!core.visible)return null;
    host.updateWorldMatrix(true,true);const hit=raycaster.intersectObjects(pickables,false)[0];
    if(!hit)return null;
    const info={...hit.object.userData.careHit,point:hit.point,distance:hit.distance};
    const mark=hit.object.userData.careLeafMarks?.[hit.instanceId];
    if(mark){info.mark=mark;if(mark.organ)info.organ=mark.organ;}
    if(core&&info.part==='soil'){
      info.depth=soilCoreDepth(core.worldToLocal(hit.point.clone()).y);
      info.soilLayer=soilBand(info.depth,coreEntry.layers);
      if(coreEntry.layers?.length)info.depthCm=info.depth*coreEntry.layers.at(-1).depth[1];
    }
    return info;
  },dispose(){
    wipe(host);host.removeFromParent();assets.pourGardener?.actor.traverse(n=>{if(n.isSkinnedMesh)n.skeleton.dispose();});Object.values(assets.geo).forEach(g=>g.dispose());Object.values(assets.mat).forEach(m=>m.dispose());for(const m of assets.soils.values())m.dispose();
  }};
}
