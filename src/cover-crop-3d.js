import {canopyWind,canopyLocalBend,canopyWindGLSL} from './canopy-wind.js';
import * as THREE from 'three';
import {BEDS} from './navigation.js';
import {randomSource} from './model-form.js';
import {coverPlantCount,coverPlantPose} from './cover-layout.js';
import {botanicalMaterial} from './botanical-surface.js';
import {gardenRain} from './botanical-rain.js';
import {coverGeometry} from './model-cover-crops.js';

const names={clover:'토끼풀',rye:'호밀',buckwheat:'메밀',mixed:'풋거름'};
const stages=new Set(['sprout','leaf','stand','ripe','stubble']);
const validSpecies=s=>s==='clover'||s==='rye'||s==='buckwheat';
const clamp=THREE.MathUtils.clamp;
function coverMaterial(bed,flow){
  const mat=botanicalMaterial(gardenRain),surface=mat.onBeforeCompile.bind(mat),u={canopyFlow:flow,coverShelter:{value:new Float32Array(28).fill(1)},coverClock:{value:0},coverBreeze:{value:0},coverDry:{value:0},coverPhase:{value:bed*1.73},coverHeight:{value:1}};
  function bend(shader){
    Object.assign(shader.uniforms,u);
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+canopyWindGLSL+'\nuniform vec4 coverShelter[7]; uniform float coverClock,coverBreeze,coverDry,coverPhase,coverHeight;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
float tip=max(0.,position.y),h=tip*tip;
vec3 foot=instanceMatrix[3].xyz;
float phase=foot.x*1.87+foot.z*.94+coverPhase;
vec2 wave=vec2(.43+.69*sin(coverClock*1.42+phase)+.21*sin(coverClock*2.91+phase*.86),.23*sin(coverClock*.96+phase*.69));
transformed.xz+=canopyBend(wave*coverBreeze*h*coverShelter[gl_InstanceID/4][gl_InstanceID%4]);
transformed.x+=coverDry*tip*.017;
transformed.y=(transformed.y-coverDry*tip*.061)*coverHeight;`);
  }
  mat.onBeforeCompile=(shader,renderer)=>{if(shader.fragmentShader)surface(shader,renderer);bend(shader);};
  const depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:mat.side});
  depth.onBeforeCompile=bend;
  depth.customProgramCacheKey=()=> 'rooted-green-manure-shadow';mat.customProgramCacheKey=()=> 'rooted-green-manure-tissue';
  return {mat,depth,u};
}
function poses(index,species,cut,soilHeight){
  const seed=607+index*139+({clover:11,rye:29,buckwheat:41,mixed:53}[species]);
  const random=randomSource(seed),out=[],obj=new THREE.Object3D();
  function add(x,z,s){
    obj.position.set(x,soilHeight(index,BEDS[index][0]+x,BEDS[index][1]+z)-.36,z);obj.rotation.y=random()*Math.PI*2;
    obj.scale.set(s,s*(.90+random()*.17),s);obj.updateMatrix();out.push(obj.matrix.clone());
  }
  if(cut){
    // The full six transplant centres stay clear even when the soil treatment
    // persists after the next sowing. The remaining stems line the old drill.
    for(let i=0;i<12;i++)add(-1.72+i*.302,(random()-.5)*.087,.74+random()*.20);
    for(const x of [-.65,.65])for(const z of [-.73,-.46,.44,.75])add(x+(random()-.5)*.04,z,.67+random()*.20);
  }else{
    for(let tuft=0;tuft<coverPlantCount(species);tuft++){
      const p=coverPlantPose(index,species,tuft);
      obj.position.set(p.x,soilHeight(index,BEDS[index][0]+p.x,BEDS[index][1]+p.z)-.36,p.z);
      obj.rotation.y=p.yaw;obj.scale.set(p.scale,p.heightScale,p.scale);obj.updateMatrix();out.push(obj.matrix.clone());
    }
  }
  return out;
}
function height(stage,growth){
  if(stage==='sprout')return .72+.23*clamp(growth/.25,0,1);
  if(stage==='leaf')return .85+.18*clamp((growth-.16)/.35,0,1);
  if(stage==='stand')return .83+.18*clamp((growth-.39)/.45,0,1);
  return 1;
}

export function createCoverCrops(parent,regionId,soilHeight=()=>.36,farm){
  const root=new THREE.Group();root.name='재배상자의 풋거름';parent.add(root);
  const beds=Array(BEDS.length).fill(null),geometries=new Map();
  const reduce=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  const exposure=regionId==='highland'?1.20:regionId==='coast'?1.09:.88;
  const flow=canopyWind('cover',regionId,farm);
  let disposed=false;const focused=BEDS.map(()=>new Set());
  function dropBand(band){
    band.mesh.removeFromParent();band.mesh.dispose();band.mat.dispose();band.mesh.customDepthMaterial.dispose();
    const shared=geometries.get(band.key);
    if(--shared.count===0){shared.geom.dispose();geometries.delete(band.key);}
  }
  function remove(index){
    const bed=beds[index];if(!bed)return;
    for(const band of bed.bands.values())dropBand(band);beds[index]=null;
  }
  function createBand(index,species,stage,total,close){
    const key=species+'/'+stage+(close?'/close':'');
    let shared=geometries.get(key);
    if(!shared){shared={geom:coverGeometry(species,stage,close),count:0};geometries.set(key,shared);}
    shared.count++;
    const {mat,depth,u}=coverMaterial(index,flow.uniform),mesh=new THREE.InstancedMesh(shared.geom,mat,total);
    mesh.name=(index+1)+'번 밭 '+names[species]+(stage==='stubble'?' 그루터기':close?' 자세한 포기':'');
    mesh.position.set(BEDS[index][0],.36,BEDS[index][1]);
    mesh.customDepthMaterial=depth;mesh.castShadow=stage==='stand'||stage==='ripe';mesh.receiveShadow=true;root.add(mesh);
    return {key,mesh,mat,u,members:[],airEpoch:-1};
  }
  function syncBed(index,row){
    const stage=row?.stage,species=validSpecies(row?.species)?row.species:stage==='stubble'?'mixed':null;
    if(!species||!stages.has(stage)){remove(index);return;}
    const cut=stage==='stubble';let bed=beds[index];
    if(!bed||bed.species!==species||bed.cut!==cut){
      remove(index);const base=poses(index,species,cut,soilHeight);
      bed={base,poses:base.map(m=>m.clone()),bands:new Map(),cut,species,dry:0,where:[]};beds[index]=bed;
    }
    bed.row=row;const groups=new Map();
    for(let i=0;i<bed.base.length;i++){
      const part=!cut&&stages.has(row.tuftStages?.[i])?row.tuftStages[i]:stage;
      const key=!cut&&focused[index].has(i)?part+'/close':part;
      if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);bed.where[i]=key;
    }
    for(const [part,band] of bed.bands)if(!groups.has(part)){dropBand(band);bed.bands.delete(part);}
    for(const [key,members] of groups){
      const [part,close]=key.split('/');let band=bed.bands.get(key);
      if(!band){band=createBand(index,species,part,close?Math.min(6,bed.base.length):bed.base.length,!!close);bed.bands.set(key,band);}
      const average=height(part,row.growth??0);band.u.coverHeight.value=average;
      const changed=members.length!==band.members.length||members.some((id,k)=>id!==band.members[k]);
      let resized=false;
      for(const [k,id] of members.entries()){
        const factor=height(part,row.tufts?.[id]??row.growth??0)/average,ym=bed.base[id].elements[5]*factor,m=bed.poses[id];
        if(changed||Math.abs(m.elements[5]-ym)>1e-7){m.elements[5]=ym;band.mesh.setMatrixAt(k,m);resized=true;}
      }
      if(changed||resized){
        band.members=members;band.airEpoch=-1;band.mesh.count=members.length;band.mesh.instanceMatrix.needsUpdate=true;
        band.mesh.computeBoundingSphere();band.mesh.boundingSphere.radius+=.16;
      }
    }
    bed.dry=Number.isFinite(row.moisture)?1-THREE.MathUtils.smoothstep(row.moisture,.045,.27):0;
  }
  function careSpecimen(site){
    const bed=beds[site.bed],id=site.tuft,band=bed?.bands.get(bed.where[id]);
    if(!band||bed.cut)return null;
    const {mesh,u}=band,instance=bed.poses[id],m=instance.elements,geometry=mesh.geometry;
    const root=mesh.localToWorld(new THREE.Vector3().setFromMatrixPosition(instance)),organs=geometry.userData.coverOrgans;
    const bandIndex=band.members.indexOf(id),phase=m[12]*1.87+m[14]*.94+u.coverPhase.value,bend=canopyLocalBend(mesh,instance,flow.uniform);
    function pose(i,v){
      const tip=Math.max(0,geometry.attributes.position.getY(i)),wind=u.coverBreeze.value*u.coverShelter.value[bandIndex]*tip*tip,t=u.coverClock.value,dry=u.coverDry.value;
      bend(v,wind*(.43+.69*Math.sin(t*1.42+phase)+.21*Math.sin(t*2.91+phase*.86)),wind*.23*Math.sin(t*.96+phase*.69));
      v.x+=dry*tip*.017;v.y=(v.y-dry*tip*.061)*u.coverHeight.value;
    }
    return {root,soilHeight:(x,z)=>soilHeight(site.bed,x,z),parts:[{mesh,instance,pose,poseMargin:.001,poseKey:Math.round(u.coverHeight.value*m[5]*80),
      floor:root.y-.012,kindAt:i=>organs[i]===2?'flower':organs[i]===1?'leaf':'stem'}]};
  }
  return {careSpecimen,focus(sites){
    const chosen=BEDS.map(()=>new Set());
    for(const site of sites.slice(0,6))if(site.kind==='cover'&&site.regionId===regionId&&beds[site.bed]?.where[site.tuft])chosen[site.bed].add(site.tuft);
    for(const [index,set] of chosen.entries()){
      const previous=focused[index];
      if(set.size===previous.size&&[...set].every(i=>previous.has(i)))continue;
      focused[index]=set;if(beds[index])syncBed(index,beds[index].row);
    }
  },sync(rows=[]){
    if(disposed)return;for(let i=0;i<beds.length;i++)syncBed(i,rows.find(r=>r?.bed===i));
  },update(dt,time,conditions={}){
    if(disposed)return;
    flow.update(conditions);const wind=conditions.weatherId==='rain'?.147:conditions.weatherId==='mist'?.048:.088;
    const alpha=reduce?1:1-Math.exp(-Math.max(0,dt||0)*4.2);
    for(const [index,bed] of beds.entries()){
      if(!bed||bed.cut)continue;
      for(const band of bed.bands.values()){
        const {u}=band;
        if(band.airEpoch!==flow.epoch){
          band.airEpoch=flow.epoch;
          band.members.forEach((tuft,i)=>{u.coverShelter.value[i]=flow.exposure({kind:'cover',regionId,bed:index,tuft});});
        }
        u.coverClock.value=reduce?0:time;u.coverBreeze.value=reduce?0:wind*exposure;
        u.coverDry.value+=(bed.dry-u.coverDry.value)*alpha;
      }
    }
  },dispose(){
    if(disposed)return;
    for(let i=0;i<beds.length;i++)remove(i);root.removeFromParent();disposed=true;
  }};
}
