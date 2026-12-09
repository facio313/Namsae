import * as THREE from 'three';
import {BEDS} from './navigation.js';
import {BORDER_CROWNS,BORDER_CROWN_WIDTH,BORDER_TROUGH_OFFSET} from './border-layout.js';
import {makeMaterial} from './model-form.js';
import {makeBorderPlant,makeFlowerTrough} from './model-border-flowers.js';

const species=new Set(['daisy','pink','gentian']);
const stages=new Set(['sprout','leaf','bud','bloom','dormant']);
const heightOf=(stage,g)=>stage==='dormant'?1:stage==='bloom'?.97+.03*g:.86+.14*g;
function grow(plant,row,currentStages){
  const average=heightOf(row.stage,THREE.MathUtils.clamp(row.growth??0,0,1));
  plant.mesh.scale.set(BORDER_CROWN_WIDTH,average,1);
  if(!row.crowns&&!plant.basePositions)return;
  const geo=plant.mesh.geometry,pos=geo.attributes.position,normal=geo.attributes.normal;
  const factors=currentStages.map((stage,i)=>heightOf(stage,row.crowns?.[i]??row.growth??0)/average);
  if(!plant.factors&&factors.every(f=>Math.abs(f-1)<1e-6))return;
  if(plant.factors&&factors.every((f,i)=>Math.abs(f-plant.factors[i])<1e-6))return;
  plant.basePositions??=pos.array.slice();plant.baseNormals??=normal.array.slice();
  for(let i=0;i<BORDER_CROWNS;i++){
    const f=factors[i],[lo,hi]=plant.crowns[i].range;
    if(plant.factors&&Math.abs(f-plant.factors[i])<1e-6)continue;
    for(let j=lo;j<hi;j++){
      const k=j*3,n=plant.baseNormals,x=n[k],y=n[k+1]/f,z=n[k+2],s=1/Math.hypot(x,y,z);
      pos.setY(j,plant.basePositions[k+1]*f);normal.setXYZ(j,x*s,y*s,z*s);
    }
  }
  plant.factors=factors;pos.needsUpdate=true;normal.needsUpdate=true;geo.computeBoundingBox();geo.computeBoundingSphere();
}

/** Four optional flower strips live along the inside of the east bed rails. */
export function createBorderFlowers(gardenLayer){
  const beds=Array(BEDS.length).fill(null),at=new THREE.Vector3();
  let material=null,trough=null,disposed=false;

  function removeBed(index){
    const bed=beds[index];if(!bed)return;
    bed.plant?.mesh.geometry.dispose();bed.group.removeFromParent();beds[index]=null;
  }
  function clearShared(){
    if(trough){trough.geometry.dispose();material.dispose();}
    trough=null;material=null;
  }
  function openBed(index){
    if(!trough){material=makeMaterial();trough=makeFlowerTrough(material);}
    const [x,z]=BEDS[index],group=new THREE.Group();group.name='Flower border '+(index+1);
    group.position.set(x+BORDER_TROUGH_OFFSET,.355,z);
    const edging=trough.clone();edging.scale.x=.88;
    group.add(edging);gardenLayer.add(group);
    return {group,plant:null,flowerId:null,stage:null};
  }

  return {
    sync(states){
      if(disposed)return;
      for(let index=0;index<beds.length;index++){
        const state=states?.[index];
        if(!state || !species.has(state.flowerId) || !stages.has(state.stage)){removeBed(index);continue;}
        const bed=beds[index]??(beds[index]=openBed(index));
        const currentStages=Array.from({length:BORDER_CROWNS},(_,i)=>stages.has(state.crownStages?.[i])?state.crownStages[i]:state.stage),signature=currentStages.join('/');
        if(bed.flowerId!==state.flowerId||bed.stage!==signature){
          if(bed.plant){bed.plant.mesh.removeFromParent();bed.plant.mesh.geometry.dispose();}
          bed.flowerId=state.flowerId;bed.stage=signature;
          bed.plant=makeBorderPlant(state.flowerId,currentStages,index,material);
          bed.plant.mesh.position.y=.054;bed.group.add(bed.plant.mesh);
        }
        grow(bed.plant,state,currentStages);
      }
      if(!beds.some(Boolean))clearShared();
    },
    careSpecimen(site){
      const bed=beds[site.bed],plant=bed?.plant,crown=plant?.crowns[site.crown];if(!crown)return null;
      const root=plant.mesh.localToWorld(crown.root.clone());
      const [bx,bz]=BEDS[site.bed],y=bed.group.position.y+.055;
      return {root,soilRoot:new THREE.Vector3(root.x,y,root.z),
        soilHeight:(x,z)=>Math.abs(x-bx-BORDER_TROUGH_OFFSET)<.088*.88&&Math.abs(z-bz)<.846?y:null,
        parts:[{mesh:plant.mesh,range:crown.range,organs:crown,kindAt(i){
        if(crown.flowers.some(([lo,hi])=>i>=lo&&i<hi))return 'flower';
        if(crown.leaves.some(([lo,hi])=>i>=lo&&i<hi))return 'leaf';
        return 'stem';
      }}]};
    },
    flowers(){
      const targets=[];
      if(!gardenLayer.visible || disposed)return targets;
      for(const bed of beds){
        if(!bed?.plant||!bed.group.visible)continue;
        const {mesh,centers}=bed.plant;mesh.updateWorldMatrix(true,false);
        for(const [i,center] of centers.entries()){
          at.copy(center);at.y*=bed.plant.factors?.[bed.plant.centerCrowns[i]]??1;at.applyMatrix4(mesh.matrixWorld);
          targets.push({x:at.x,y:at.y,z:at.z,flowerId:bed.flowerId});
        }
      }
      return targets;
    },
    dispose(){
      if(disposed)return;
      disposed=true;
      for(let i=0;i<beds.length;i++)removeBed(i);
      clearShared();
    }
  };
}
