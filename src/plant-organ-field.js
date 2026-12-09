import {Box3, Vector3} from 'three';
import {DAY_SECONDS} from './garden-weather.js';
import {careAddress, careSiteKey} from './care-address.js';
import {specimenFor} from './plant-organ-state.js';
import {carePlantSource, measurePlantingBounds, presentCareSites} from './care-lens-specimen.js';
import {readPlantOrgans} from './plant-organs.js';
import {createNativeOrganMasks} from './plant-organ-masks.js';
import {buildPlantOrganMesh} from './plant-organ-mesh.js';

function signature(model) {
  const quantize=n=>Math.round(n*32);
  return [model.seed,model.development?.stage,quantize(model.fruitProgress??0),model.fruitCount,
    ...model.organs.map(o=>[o.id,quantize(o.maturity),quantize(o.rot),quantize(o.yellow),o.retained,
      o.cut?Math.min(12,Math.floor((model.elapsed-o.cut.time)*3/DAY_SECONDS)):0].join('.'))].join('/');
}

// A planted specimen keeps its original ground contact and scale when organs
// are cut. Fitting the remaining canopy would stretch a stump back to full size.
function plantingScale(reference,native){
  const bounds=new Box3().setFromObject(reference),size=bounds.getSize(new Vector3());
  const target=native.bounds.getSize(new Vector3());
  const width=Math.max(target.x,target.z)/Math.max(.001,size.x,size.z);
  const aboveGround=native.bounds.max.y-native.root.y;
  const height=aboveGround>.001&&bounds.max.y>.001?aboveGround/bounds.max.y:target.y/Math.max(.001,size.y);
  return new Vector3(width,height,width);
}

// A retained field specimen can contain many compound leaves. Limit both the
// number of detached plants and the actual geometry buffers held for a revisit.
const parkedLimit=4,parkedBytesLimit=24*1024*1024;
function geometryBytes(parts){
  const arrays=new Set();
  for(const {mesh} of parts){
    const {attributes,index}=mesh.geometry;
    for(const a of Object.values(attributes))arrays.add(a.array);
    if(index)arrays.add(index.array);
  }
  let bytes=0;
  for(const array of arrays)bytes+=array.byteLength;
  return bytes;
}

function* buildFieldPlant(job,model,uncut,scale){
  let mesh,reference;
  try{
    if(!scale){
      const native=yield* measurePlantingBounds(job.native);
      if(!native)return null;
      if(uncut){
        reference=yield* buildPlantOrganMesh(uncut,{world:true});
        scale=plantingScale(reference,native);
        reference.userData.dispose();reference=null;
      }else{
        mesh=yield* buildPlantOrganMesh(model,{world:true});
        scale=plantingScale(mesh,native);
      }
    }
    mesh??=yield* buildPlantOrganMesh(model,{world:true});
    mesh.scale.copy(scale);
    const parts=[];
    for(const obj of mesh.children){
      const organ=obj.userData.organ;
      obj.traverse(child=>{
        if(child.isMesh)parts.push({mesh:child,kind:organ?.kind==='leaf'?'leaf':organ?'stem':'fruit'});
      });
    }
    const entry={mesh,parts,bytes:geometryBytes(parts),stamp:job.stamp,cutStamp:job.cutStamp,fitKey:job.fitKey,seed:model.seed,nativeId:job.nativeId};
    mesh=null;return entry;
  }finally{mesh?.userData.dispose();reference?.userData.dispose();}
}

export function createFieldOrganPlants(){
  const plants=new Map(),jobs=new Map(),parked=new Map(),masks=createNativeOrganMasks();
  const replacedMaterials=new Map();
  let host,parkedBytes=0,focused=new Set();
  function renewMasks(){masks.collect(Array.from(plants.values(),entry=>entry.native));}
  function cancel(key){
    jobs.get(key)?.build.return();
    jobs.delete(key);
  }
  function releaseReplacedMaterials(){
    for(const materials of replacedMaterials.values())for(const material of materials)material.dispose();
    replacedMaterials.clear();
  }
  function discardDetached(){
    releaseReplacedMaterials();
    for(const job of jobs.values())job.build.return();
    for(const entry of parked.values())entry.mesh.userData.dispose();
    jobs.clear();parked.clear();parkedBytes=0;
  }
  function clear(){
    discardDetached();
    for(const entry of plants.values())entry.mesh.userData.dispose();
    plants.clear();masks.collect([]);
  }
  function focus(addresses){focused=new Set(addresses.map(careSiteKey));}
  function unpark(key){
    const entry=parked.get(key);
    if(entry){parked.delete(key);parkedBytes-=entry.bytes;}
    return entry;
  }
  function park(key,entry){
    entry.mesh.removeFromParent();entry.source=null;entry.native=null;
    parked.set(key,entry);parkedBytes+=entry.bytes;
    while(parked.size>parkedLimit||parkedBytes>parkedBytesLimit){
      unpark(parked.keys().next().value).mesh.userData.dispose();
    }
  }
  function position(entry,native){
    entry.native=native;
    entry.mesh.position.copy(host.worldToLocal(native.root.clone()));
    entry.mesh.updateWorldMatrix(true,true);
    entry.source={...native,parts:entry.parts,organRoot:entry.mesh};
  }
  function advance(key,job){
    const part=job.build.next();
    if(!part.done)return false;
    jobs.delete(key);
    if(part.value){
      const previous=plants.get(key);
      if(previous){
        // Keep the last drawn materials until the new organs have acquired
        // their programs. Geometry and intervening undrawn models can go now.
        if(replacedMaterials.has(key))previous.mesh.userData.dispose();
        else previous.mesh.userData.dispose(materials=>replacedMaterials.set(key,materials));
      }
      host.add(part.value.mesh);plants.set(key,part.value);
      position(part.value,job.native);
    }
    return true;
  }
  function step(budget=3){
    if(!jobs.size)return;
    const until=performance.now()+budget;
    let changed=false;
    for(const [key,job] of jobs){
      do{
        if(advance(key,job)){changed=true;break;}
      }while(performance.now()<until);
      if(performance.now()>=until)break;
    }
    if(changed)renewMasks();
  }
  function sync(context,parent,observer){
    if(host!==parent){clear();host=parent;}
    const {farm}=context,live=new Set(),nearby=new Set();
    for(const site of presentCareSites(context)){
      const {x,z}=site.position;
      const approach=site.address.kind==='island'?3.25:2.15;
      const reach=approach+(plants.has(site.key)||jobs.has(site.key) ? .75 : 0);
      if(focused.has(site.key)||Math.hypot(x-observer.x,z-observer.z)<=reach){
        specimenFor(farm,site);nearby.add(site.key);
      }
    }
    for(const [key,record] of Object.entries(farm?.specimens??{})){
      if(!nearby.has(key)&&!record.cuts)continue;
      const address=careAddress(key);
      if(!address||context.trip)continue;
      const native=carePlantSource(context,address,address.kind==='rice',true);
      if(!native)continue;
      const model=readPlantOrgans(context,address);
      if(!model||model.seed!==record.seed)continue;
      live.add(key);
      const stamp=signature(model),nativeId=native.parts.map(p=>p.mesh.geometry?.id??p.mesh.id).join('/');
      let entry=plants.get(key);
      if(!entry){
        entry=unpark(key);
        if(entry&&(entry.stamp!==stamp||entry.nativeId!==nativeId)){entry.mesh.userData.dispose();entry=null;}
        if(entry){parent.add(entry.mesh);plants.set(key,entry);}
      }
      if(entry&&entry.seed!==model.seed){
        entry.mesh.userData.dispose();plants.delete(key);entry=null;
      }
      if(entry)position(entry,native);
      if(entry?.stamp===stamp&&entry.nativeId===nativeId){cancel(key);continue;}
      let job=jobs.get(key);
      const cutStamp=record.cuts?Object.entries(record.cuts).map(([id,cut])=>id+':'+cut.at+':'+cut.time).join('/'):'';
      const previous=entry??job;
      const immediate=focused.has(key)||Boolean(previous&&previous.cutStamp!==cutStamp);
      // Continuous growth updates cannot starve a nearby plant on a slow
      // display. Its current native stage and occupant must still match.
      if(!job||job.seed!==model.seed||job.nativeId!==nativeId||immediate&&job.stamp!==stamp){
        cancel(key);
        const fitKey=[model.seed,nativeId,Math.round(model.growth*64),model.development?.stage].join('/');
        const scale=entry?.fitKey===fitKey?entry.mesh.scale.clone():null;
        const uncut=record.cuts&&!scale?readPlantOrgans(context,address,undefined,{uncut:true}):null;
        job={stamp,cutStamp,nativeId,fitKey,native,seed:model.seed};
        job.build=buildFieldPlant(job,model,uncut,scale);
        jobs.set(key,job);
      }else job.native=native;
      job.distance=Math.hypot(native.root.x-observer.x,native.root.z-observer.z);
      // Lens measurements and actual cuts must see the new surface immediately.
      if(immediate){while(!advance(key,job)){}}
    }
    for(const key of jobs.keys())if(!live.has(key))cancel(key);
    // A newly loaded garden can contain many saved cuts. Restore the closest
    // plants first, committing a whole specimen only when its mesh is ready.
    if(jobs.size>1){
      const nearest=[...jobs].sort((a,b)=>a[1].distance-b[1].distance);
      jobs.clear();for(const [key,job] of nearest)jobs.set(key,job);
    }
    for(const [key,entry] of plants)if(!live.has(key)){
      plants.delete(key);
      if(farm.specimens?.[key]?.seed===entry.seed)park(key,entry);
      else entry.mesh.userData.dispose();
    }
    for(const [key,entry] of parked)if(farm.specimens?.[key]?.seed!==entry.seed)unpark(key).mesh.userData.dispose();
    renewMasks();
  }
  function workPoint(key,kind,near){
    const plant=plants.get(key)?.mesh;
    if(!plant)return null;
    // Harvested/flowering tissue is seated on the retained section of the
    // shoot. Choose the nearest actual fruit, or a blade for leafy greens.
    const shoots=[...plant.userData.organMeshes.values()];
    let candidates=plant.children.filter(child=>child.userData.supportId).map(child=>
      new Box3().setFromObject(child).getCenter(new Vector3()));
    if(kind==='prune'||kind==='graft-cut'){
      candidates=shoots.filter(s=>s.userData.organ.kind==='branch'&&s.userData.organ.parentId)
        .map(s=>plant.localToWorld(s.userData.endPoint.clone()));
    }else if(!candidates.length){
      candidates=shoots.filter(s=>s.userData.organ.kind==='leaf'&&s.userData.organ.retained>0)
        .map(s=>plant.localToWorld(s.userData.pointAt(.55*s.userData.organ.retained)));
    }
    return candidates.sort((a,b)=>a.distanceToSquared(near)-b.distanceToSquared(near))[0]??null;
  }
  function take(key){
    cancel(key);
    const entry=plants.get(key);plants.delete(key);
    if(entry)renewMasks();
    return entry?.mesh;
  }
  return {sync,step,clear,discardDetached,focus,workPoint,take,mesh:key=>plants.get(key)?.mesh,source:address=>plants.get(careSiteKey(address))?.source,
    draw(callback){
      try{return masks.during(callback);}finally{if(replacedMaterials.size)releaseReplacedMaterials();}
    },dispose(){clear();masks.dispose();}};
}
