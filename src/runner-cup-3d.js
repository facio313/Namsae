import * as THREE from 'three';
import {point,polar} from './model-form.js';
import {runnerCupSite,cellPosition} from './navigation.js';
import {CROPS} from './farm.js';
import {botanicalMaterial} from './botanical-surface.js';
import {stalk} from './botanical-stalk.js';
import {strawberryLeaflets} from './botanical-rosettes.js';
import {cropSelection} from './crop-pigments.js';
import {CropForm,wiltForMoisture} from './model-wilt.js';
import {installPlantDetail} from './botanical-detail.js';
import {gardenRain} from './botanical-rain.js';
import {potBody} from './pot-yard-3d.js';

const potScale=new THREE.Vector3(.38,.328,.38),rim=.485*potScale.y+.035*potScale.y;
const flatBed=()=>.355;
export function runnerCupPosition(b,c,bedHeight=flatBed){
  const {x,z}=runnerCupSite(b,c);
  return point(x,bedHeight(b,x,z),z);
}
function stolon(f,parent,node,aboveSoil,strand){
  const side=point(node.z-parent.z,0,parent.x-node.x).normalize();
  const path=[parent],radii=[.0046],ink=[strand];
  // The runner follows the soil, then rests on the clay lip on its way to
  // the daughter node. Each intermediate joint samples the actual bed.
  for(let j=1;j<=12;j++){
    const t=j/12,p=parent.clone().lerp(node,t).addScaledVector(side,.025*Math.sin(Math.PI*t));
    const r=Math.hypot(p.x,p.z),over=1-THREE.MathUtils.smoothstep(r,.145,.255);
    const soil=aboveSoil(p.x,p.z)+.006+.012*Math.sin(Math.PI*2*t)**2;
    const inside=1-THREE.MathUtils.smoothstep(r,.029,.118);
    p.y=THREE.MathUtils.lerp(soil,THREE.MathUtils.lerp(rim+.008,node.y,inside),over);
    if(j===12)p.copy(node);
    path.push(p);radii.push(.0045-.0015*t);ink.push(t>.7?'#9b8471':strand);
  }
  stalk(f,path,radii,ink,{sides:6,groove:.10,pattern:'stalk'});
  for(const j of [3,8]){
    const joint=path[j],dir=Math.atan2(side.z,side.x);
    f.leaf(joint,dir+.31,.026,.0066,.009,'#a1946e',{narrow:true,arch:.22});
    f.leaf(joint,dir-2.62,.019,.0057,.012,'#ac9674',{narrow:true,arch:.18});
  }
}
function daughter(b,cup,pos,body,material,bedHeight){
  const {anchorCell:c,varietyId}=cup,f=new CropForm(cropSelection('strawberry',varietyId)?.colors,'strawberry',true);
  f.cultivar=varietyId;f.detailPatches=[];
  const node=point(.017,.035*potScale.y+body.soil*potScale.y,-.007);
  const stem=cellPosition(b,c),aboveSoil=(x,z)=>bedHeight(b,pos.x+x,pos.z+z)-pos.y;
  const parent=point(stem.x-pos.x,bedHeight(b,stem.x,stem.z)-pos.y+.018,stem.z-pos.z);
  const strand=varietyId==='early'?'#aa796b':'#997058';
  if(cup.attached)stolon(f,parent,node,aboveSoil,strand);
  const direction=parent.clone().sub(node);direction.y=0;direction.normalize();
  const side=point(-direction.z,0,direction.x),pin=node.clone().addScaledVector(direction,.023);
  const staple=[[-.031,-.003],[-.029,.013],[-.021,.018],[.021,.018],[.029,.013],[.031,-.003]].map(([w,h])=>pin.clone().addScaledVector(side,w).add(point(0,h,0)));
  stalk(f,staple,staple.map(()=>.0028),staple.map(()=> '#928b73'),{sides:5});
  // The rooted daughter, the staple and the runner back to the mother share
  // one draw call. Only the daughter is the specimen in precision care.
  const crownStart=f.positions.length/3;
  const wilted=cup.stage==='wilted',stage=cup.stage==='rooted'?3:cup.roots>=.65?2:cup.roots>=.28?1:0;
  const branches=wilted?3:2+stage;
  const crown=node.clone().add(point(.001,.012,0));
  stalk(f,[node.clone().add(point(0,-.007,0)),node,crown],[.008,.012,.006],['#a68f68','#947f5f','#98a475'],{sides:7,groove:.19});
  for(let k=0;k<branches;k++){
    const growth=.17+stage*.12,inner=k/(branches-1),a=.53+k*2.399+.11*Math.sin(k*2.05);
    const reach=wilted?.087:(.047+stage*.019)*(1.06-.37*inner);
    const lift=wilted?.034+.012*inner:(.032+stage*.024)*(.63+.64*inner);
    const root=crown.clone().add(polar(a,.0045,-.005+.003*inner));
    const range=f.positions.length;
    const knee=root.clone().add(polar(a+.11,reach*.41,lift*.81+.005));
    const tip=root.clone().add(polar(a,reach,lift));
    const axis=new THREE.QuadraticBezierCurve3(root,knee,tip).getPoints(4);
    stalk(f,axis,axis.map((_,j)=>.0033-j*.00027),axis.map((_,j)=>wilted?'#978568':j<2?'#9b8b70':'#7b955f'),{sides:5});
    strawberryLeaflets(f,tip,a,(wilted?.080:.060+stage*.018)*(1.03-.17*inner),inner,k,growth,wilted);
    f.petiole(range,root,a);
  }
  const crownEnd=f.positions.length/3;
  if(stage>0)for(let i=0;i<stage+1;i++){
    const a=1.3+i*2.3,tip=node.clone().add(polar(a,.014+.004*i,-.005));
    const knee=node.clone().add(polar(a-.14,.009,.0015));
    stalk(f,[node,knee,tip],[.0018,.0014,.0006],['#c6ac85','#c3b298','#ac9878'],{sides:4});
  }
  const mesh=f.mesh(material,'딸기 번식 화분 '+(b+1));
  mesh.userData.careCrownRange=[crownStart,crownEnd];
  mesh.position.copy(pos);f.addWiltTarget(mesh);installPlantDetail(mesh,f.detailPatches,290);
  return mesh;
}

export function createRunnerCups(group,bedHeight=flatBed){
  const material=botanicalMaterial(gardenRain),slots=new Map();let disposed=false;
  function release(slot){
    slot.mesh.removeFromParent();slot.mesh.geometry.dispose();
    slot.body.mesh.geometry.dispose();slot.body.mesh.material.dispose();
  }
  function sync(b,cup){
    if(disposed)return;
    let slot=slots.get(b);
    if(!cup||cup.stage==='empty'){
      if(slot){release(slot);slots.delete(b);}return;
    }
    const key=[cup.anchorCell,cup.stage,cup.varietyId,cup.attached,cup.roots>=.28,cup.roots>=.65].join('/');
    if(slot?.key!==key){
      const body=slot?.body??potBody(0,20);
      if(slot){slot.mesh.removeFromParent();slot.mesh.geometry.dispose();}
      else{body.mesh.scale.copy(potScale);body.mesh.position.y=.035*potScale.y;}
      const mesh=daughter(b,cup,runnerCupPosition(b,cup.anchorCell,bedHeight),body,material,bedHeight);
      mesh.add(body.mesh);group.add(mesh);slot={key,body,mesh,c:cup.anchorCell,attached:cup.attached,varietyId:cup.varietyId};slots.set(b,slot);
    }
    slot.body.wetness.value=cup.moisture;
    slot.mesh.morphTargetInfluences[0]=cup.stage==='wilted'?0:wiltForMoisture(cup.moisture)*.72;
  }
  function dispose(){
    if(disposed)return;disposed=true;for(const slot of slots.values())release(slot);slots.clear();material.dispose();
  }
  const groundContact=point(0,0,0);
  function photoAt(b,c){
    const slot=slots.get(b);
    if(!slot||slot.c!==c)return null;
    return {mesh:slot.mesh,crownRange:slot.mesh.userData.careCrownRange,soilHeight(x,z){
      const pot=slot.body.mesh;pot.worldToLocal(groundContact.set(x,pot.getWorldPosition(groundContact).y,z));
      const u=groundContact.x,v=groundContact.z;if(Math.hypot(u,v)>slot.body.mouth*.987)return null;
      groundContact.y=slot.body.height(u,v);return pot.localToWorld(groundContact).y;
    },root:slot.mesh.localToWorld(point(.017,(.035+slot.body.soil)*potScale.y,-.007)),attached:slot.attached,varietyId:slot.varietyId,name:CROPS.strawberry.varieties[slot.varietyId].name+' · 번식 화분'};
  }
  return {has:b=>slots.has(b),photoAt,sync,dispose};
}
