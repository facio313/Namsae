import * as THREE from 'three';
import {cropSelection} from './crop-pigments.js';
import { randomSource, withDispose } from './model-form.js';
import {CropForm,managePlantMoisture} from './model-wilt.js';
import {botanicalMaterial} from './botanical-surface.js';
import {installPlantDetail} from './botanical-detail.js';
import {gardenRain} from './botanical-rain.js';
import {tomato} from './botanical-tomato.js';
import {pea,pumpkin} from './botanical-fruiting-vines.js';
import {seedling,carrot,strawberry} from './botanical-rosettes.js';

import {lavender,lettuce} from './botanical-herbs.js';
import {corn,eggplant} from './botanical-field-plants.js';

const TAU=Math.PI*2;
// Keep the established full-size planting pose for existing saves. A separate
// random stream prevents a newly emerging leaf from turning the entire crop.
const maturePoseOffset={carrot:28,tomato:22,pea:9,strawberry:29,pumpkin:10,lavender:19,lettuce:49,eggplant:9,corn:1};
// The finest rows resolve 3–5 mm folds and teeth. Use them once a metre
// of this crop covers enough screen pixels to separate those features.
const closeDensity={carrot:455,tomato:435,pea:450,strawberry:405,pumpkin:399,lavender:385,lettuce:396,eggplant:395,corn:368};
const crops = { carrot, tomato, pea, strawberry, pumpkin, lavender, lettuce, eggplant, corn };

export function createPlant(cropId, growth01, seed = 1, varietyId = 'standard', hydration, site) {
  if (!Object.hasOwn(crops, cropId)) throw new RangeError('Unknown crop ' + cropId);
  const g = THREE.MathUtils.clamp(Number(growth01) || 0, 0, 1);
  const material = botanicalMaterial(site?.outdoorDetail&&!site.sheltered?gardenRain:null);
  const selection = cropSelection(cropId,varietyId);
  const managed=hydration!==undefined&&hydration!==null;
  const form = new CropForm(selection?.colors,cropId,managed);
  if(site?.outdoorDetail)form.detailPatches=[];
  form.cultivar=varietyId;
  form.trackFlowers=['tomato','pea','pumpkin'].includes(cropId)&&g>=.23&&g<=.90;
  const object = new THREE.Group();
  object.name = cropId;
  const orientation=randomSource(seed);
  for(let i=0;i<maturePoseOffset[cropId];i++)orientation();
  object.rotation.y=orientation()*TAU;
  object.scale.setScalar(THREE.MathUtils.lerp(.94,1.055,orientation()));
  if (selection) object.scale.multiply(new THREE.Vector3(...selection.habit));
  if(site?.soilOffset&&(cropId==='pumpkin'||cropId==='corn')){
    const co=Math.cos(object.rotation.y),si=Math.sin(object.rotation.y),scale=object.scale;
    form.soilAt=(x,z)=>site.soilOffset(co*x*scale.x+si*z*scale.z,-si*x*scale.x+co*z*scale.z)/scale.y;
  }
  form.trained=site?.trained===true;
  form.ceiling=Number.isFinite(site?.heightLimit)?site.heightLimit/object.scale.y:Infinity;
  const collar=new THREE.Vector3();
  function resizeShoot(first,firstBend,ratio,offset){
    if(ratio===1&&!offset)return;
    const dx=offset?.x??0,dy=offset?.y??0,dz=offset?.z??0;
    for(let i=first;i<form.positions.length;i+=3){
      form.positions[i]=dx+form.positions[i]*ratio;
      form.positions[i+1]=dy+form.positions[i+1]*ratio;
      form.positions[i+2]=dz+form.positions[i+2]*ratio;
    }
    // Levers stay on the same petiole through watering and drought while
    // the plant's early organs still occupy only part of their grown size.
    for(let i=firstBend;i<(form.ranges?.length??0);i++){
      const bend=form.ranges[i];bend.pivot=bend.pivot.clone().multiplyScalar(ratio);if(offset)bend.pivot.add(offset);bend.reach*=ratio;
    }
  }
  if(g<.295){
    const apex=seedling(form,Math.min(g,.17),randomSource(seed));
    const retention=1-THREE.MathUtils.smootherstep(g,.165,.295);
    const scale=.025+.975*retention;resizeShoot(0,0,scale);collar.copy(apex).multiplyScalar(scale);
  }
  if(g>.105){
    const first=form.positions.length,firstBend=form.ranges?.length??0;
    const anchor=crops[cropId](form,g,randomSource(seed));
    const expansion=THREE.MathUtils.smootherstep(g,.105,.28);
    // The first true leaves rise out of the existing seedling's collar.
    // Its hypocotyl stays between the new shoot and the soil through handoff.
    resizeShoot(first,firstBend,expansion,g<.295?collar:null);
    if(anchor)object.userData.trellisAnchor=anchor.clone().multiplyScalar(expansion).add(collar);
    if(form.trackFlowers&&form.workFlower)object.userData.pollenAnchor=form.workFlower.clone().multiplyScalar(expansion).add(collar);
    if(form.nectarPoint)object.userData.nectarAnchor=form.nectarPoint.clone().multiplyScalar(expansion).add(collar);
  }
  if(g>=1&&form.harvestPoint)object.userData.harvestAnchor=form.harvestPoint;
  const mesh=form.mesh(material,cropId+' foliage');object.add(mesh);withDispose(object,material);
  if(form.calyces)mesh.geometry.userData.calyces=form.calyces;
  installPlantDetail(mesh,form.detailPatches,closeDensity[cropId]);
  if(managed){form.addWiltTarget(mesh);managePlantMoisture(object,mesh,hydration);}
  return object;
}

export {makeHarvestSpecimen} from './botanical-harvest.js';
