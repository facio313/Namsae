import {orchardPhotoPart} from './orchard-photo.js';
import {orchardOrganSurface} from './orchard-organ-surface.js';
import * as THREE from 'three';
import {botanicalMaterial} from './botanical-surface.js';
import {installPlantDetail} from './botanical-detail.js';
import {gardenRain} from './botanical-rain.js';
import {orchardBreeze} from './botanical-breeze.js';
import { Form, makeMaterial, point, randomSource } from './model-form.js';
import {plantingWells} from './orchard-planting-well.js';
import { keepGardenerVisible } from './foliage-visibility.js';
import { ORCHARDS } from './orchard-models-layout.js';
import { fruitAtSpurs, treeForms } from './orchard-models.js';
import {treeScale,boleWidth,growingGeometry,growingCut,openingBlossoms} from './orchard-growth.js';
import {orchardBark} from './orchard-wood-surface.js';
import {orchardSkin} from './orchard-leaf-studies.js';
import { chooseGraftSite,createGraftBranch } from './orchard-graft-3d.js';
import {FRUIT_TREES} from './orchard.js';
import {varietyLabel} from './seed-selection.js';

export { ORCHARDS };
const fruitIds=new Set(['plum','satsuma','apple']);
const stages=new Set(['rootstock','sapling','leaf','bloom','fruit','ripe','dormant']);
const TAU=Math.PI*2;
const clamp01=n=>Number.isFinite(n)?Math.max(0,Math.min(1,n)):0;

function basket(f,x,y,z,s,rnd){
  const ring=(dx,dy,dz)=>point(x+dx*s,y+dy*s,z+dz*s);
  for(let j=0;j<17;j++){
    const a=j*TAU/17,b=(j+1)*TAU/17,rad=t=>.18+t*.045;
    for(let k=0;k<5;k++){
      const t=k/4,r=rad(t);
      f.stem(ring(Math.cos(a)*r,t*.19,Math.sin(a)*r*.76),
        ring(Math.cos(b)*r,t*.19,Math.sin(b)*r*.76),k===4?.016:.011,k===4?.016:.011,
        k%2?'#98784f':'#b89768',5);
    }
    const c=3.6*Math.PI/180;
    f.stem(ring(Math.cos(a)*.175,-.006,Math.sin(a)*.133),
      ring(Math.cos(a+c)*.22,.20,Math.sin(a+c)*.17),.011,.009,'#c5a773',5);
  }
  f.rock(ring(0,.011,0),point(.16*s,.018*s,.125*s),'#877152',true,[0,rnd(),0]);
  for(let i=0;i<11;i++){
    const at=t=>ring(Math.cos(t)*.207,.177+Math.sin(t)*.271,0);
    f.stem(at(i*Math.PI/11),at((i+1)*Math.PI/11),.013,.013,'#ad8558',6);
  }
}

function nurseryBench(layout,world,material){
  const [x,z,yaw]=layout.bench,y=world.groundHeight(x,z),f=new Form(),rnd=randomSource(Math.round((x+25)*72));
  const co=Math.cos(yaw),si=Math.sin(yaw);
  const footing=(u,v)=>world.groundHeight(x+co*u+si*v,z-si*u+co*v)-y;
  const wood=['#89745b','#a48a69','#987f60','#ad946e'],surface=.87;
  for(const u of [-.67,.67])for(const v of [-.24,.24]){
    const foot=footing(u,v)-.075;
    f.stem(point(u,foot,v),point(u*.97,surface-.053,v*.88),.052,.047,'#827460',5);
  }
  for(const v of [-.23,.23])f.box(point(0,surface-.099,v),point(1.59,.116,.066),wood[0]);
  for(const u of [-.63,.63])f.box(point(u,.29,0),point(.073,.087,.57),wood[0]);
  for(let j=0;j<4;j++){
    const v=(j-1.5)*.17;
    f.box(point(0,surface-.033,v),point(1.7+(j%2)*.018,.064,.161),wood[j]);
    for(const side of [-1,1])f.rock(point(side*.67,surface+.001,v+.02),point(.012,.003,.012),'#616058');
    f.box(point(.02,.31,v*.73),point(1.4,.038,.103),wood[(j+2)%4]);
    for(let k=0;k<3;k++){
      const u=(rnd()-.5)*1.25,n=(rnd()-.5)*.10;
      f.triangle(point(u,surface+.001,v+n),point(u+.065+rnd()*.17,surface+.001,v+n+.005),
        point(u+.049,surface+.001,v+n+.008),j%2?'#8c765f':'#b29a76');
    }
  }
  basket(f,.36,surface,.014,.98,rnd);
  // Secateurs with two wooden handles, overlapping blades and a pivot.
  for(const side of [-1,1]){
    const pivot=point(-.42,surface+.027,.035),hinge=point(-.48,surface+.026,.035+side*.033);
    f.stem(hinge,point(-.64,surface+.025,.035+side*.089),.019,.028,'#8a664e',7);
    f.stem(hinge,pivot,.019,.015,'#626e65');
    f.triangle(pivot,point(-.295,surface+.031,.035+side*.02),point(-.33,surface+.029,.035+side*.052),'#b4b6a3');
  }
  f.rock(point(-.42,surface+.031,.035),point(.018,.009,.018),'#ceaf73');
  for(let i=0;i<5;i++){
    const u=-.43+i*.066;
    f.stem(point(u,.37,-.15),point(u+.05,.39,.19),.018,.009,'#b29a68',5);
  }
  const mesh=f.mesh(material,'orchard-nursery-bench');mesh.position.set(x,y,z);mesh.rotation.y=yaw;
  return mesh;
}

export function createOrchard(scene,regionId,world){
  const layout=ORCHARDS[regionId]??ORCHARDS.meadow;
  const object=new THREE.Group();object.name='orchard-'+regionId;
  const woodMaterial=makeMaterial(),treeMaterial=botanicalMaterial(gardenRain),canopyMaterial=botanicalMaterial(gardenRain);
  // Both trunks and both scions share their original draw materials. Each
  // geometry identifies its planting site once, including new graft growth.
  const wind=new THREE.Vector4(1,1,1,1);
  const shadow=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});
  shadow.name='과수 잎의 움직이는 그림자';orchardBreeze(shadow,wind);
  function identifyWindSite(mesh,index){
    const g=mesh.geometry;
    if(g.attributes.position&&!g.hasAttribute('orchardWindSite')){
      mesh.customDepthMaterial=shadow;
      g.setAttribute('orchardWindSite',new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(index),1));
    }
  }
  for(const m of [treeMaterial,canopyMaterial]){orchardBreeze(m,wind);orchardSkin(m);}
  orchardBark(treeMaterial);orchardOrganSurface(treeMaterial);
  // Only foliage clears the gardener's sightline. The fruit being picked and
  // its graft union must remain visible when the camera looks through a tree.
  const spots=layout.spots.map(([x,z],index)=>({index,x,z}));
  const [px,pz]=layout.pin,landmark={id:'orchard',x:px,z:pz};
  const wells=plantingWells(spots,world.groundHeight);object.add(wells.group);
  const bench=nurseryBench(layout,world,woodMaterial);object.add(bench);
  const slots=spots.map(s=>{
    const group=new THREE.Group();group.position.set(s.x,world.groundHeight(s.x,s.z)+.028,s.z);
    const meshes={};
    for(const part of ['wood','leaf','flowers','fruit']){
      const mesh=new THREE.Mesh(new THREE.BufferGeometry(),part==='leaf'?canopyMaterial:treeMaterial);
      mesh.name=part==='leaf'?'outer-canopy-leaves':'orchard-'+part;
      mesh.visible=false;mesh.castShadow=true;mesh.receiveShadow=true;
      meshes[part]=mesh;group.add(mesh);
    }
    object.add(group);
    return {index:s.index,group,meshes,releaseDetail:{},key:'',fruitKey:'',radius:0,cuts:[],fruit:[],fruitSpurs:[],state:null,
      graftSite:null,graftView:null,graft:createGraftBranch(group,s.index,treeMaterial)};
  });
  const updateCamera=keepGardenerVisible(object);
  scene.add(object);
  const [bx,bz,yaw]=layout.bench,cos=Math.cos(yaw),sin=Math.sin(yaw);
  const pickRay=new THREE.Raycaster(),rayDir=point(0,0,0),hits=[];
  let disposed=false;
  function replacePart(slot,part,form){
    const mesh=slot.meshes[part];
    slot.releaseDetail[part]?.();delete slot.releaseDetail[part];
    if(!form?.positions.length && !mesh.visible)return;
    mesh.geometry.dispose();
    mesh.visible=!!form?.positions.length;
    mesh.geometry=mesh.visible?form.mesh(mesh.material,mesh.name).geometry:new THREE.BufferGeometry();
    if(mesh.visible){
      identifyWindSite(mesh,slot.index);
      mesh.geometry.computeBoundingBox();
      slot.releaseDetail[part]=installPlantDetail(mesh,form.detailPatches);
    }
  }
  function sync(states,graftViews=[],windAt){
    if(disposed)return;
    wells.sync(states);
    for(const s of spots){
      const slot=slots[s.index],state=states?.[s.index];
      const valid=fruitIds.has(state?.fruitId) && stages.has(state.stage);
      slot.state=valid?state:null;
      // Growth changes the group transform continuously. Geometry only changes on a
      // visible stage / fruit-colour change, so irrigation never rebuilds a tree.
      const maturity=clamp01(state?.maturity),ripeness=Math.round(clamp01(state?.ripeness)*96)/96;
      const bearing=valid&&(state.stage==='fruit'||state.stage==='ripe');
      const growing=valid&&maturity<1,vegetative=valid&&['rootstock','sapling','leaf'].includes(state.stage);
      const key=valid?[state.fruitId,state.varietyId,state.pruned,bearing||vegetative?'leaf':state.stage].join('-'):'';
      const fruitKey=bearing?[state.fruitCount,state.stage==='ripe'?1:ripeness].join('/'):'';

      const width=valid?boleWidth(maturity):1,height=valid?treeScale(state.stage,maturity,state.fruitId):1;
      slot.group.scale.set(width,height,width);slot.group.visible=valid;
      slot.radius=valid?.32*width:0;
      if(key!==slot.key){
        slot.key=key;
        const forms=valid?treeForms({...state,maturity,ripeness},s.index,true):null;
        slot.cuts=forms?.cutSites??[];slot.fruit=forms?.fruitSites??[];
        slot.fruitOrgans=forms?.fruitOrgans??[];slot.blossoms=forms?.blooms??[];
        slot.graftSite=chooseGraftSite(forms?.graftSites??[],px-s.x,pz-s.z);
        slot.fruitSpurs=forms?.fruitSpurs??[];
        slot.poses=[];slot.cutGrowth=forms?.growth?.cuts??[];
        for(const part of Object.keys(slot.meshes)){
          replacePart(slot,part,forms?.[part]);
          const pose=growingGeometry(slot.meshes[part],part,forms);
          if(pose)slot.poses.push(pose);
        }
        slot.flowerPose=openingBlossoms(slot.meshes.flowers,forms?.blooms);
      }else if(slot.fruitKey!==fruitKey){
        const forms=fruitAtSpurs({...state,ripeness},slot.fruitSpurs);
        slot.fruit=forms.fruitSites;slot.fruitOrgans=forms.fruitOrgans;replacePart(slot,'fruit',forms.fruit);
      }
      slot.flowerPose?.(state.ripeness);
      for(const pose of slot.poses??[])pose(maturity);
      if(!growing)slot.poses=[];
      slot.fruitKey=fruitKey;
      slot.graftView=graftViews?.[s.index]??null;
      slot.graft.sync(slot.state,slot.graftView?.branch,slot.graftSite);
      const rootKey='tree/'+regionId+'/'+s.index,scion=slot.graft.photoParts();
      wind.setComponent(s.index,valid&&windAt?windAt(rootKey,false):1);
      if(scion){
        const index=spots.length+s.index;identifyWindSite(scion.mesh,index);
        wind.setComponent(index,windAt?windAt('graft/'+regionId+'/'+s.index,false,rootKey):1);
      }
    }
    object.updateWorldMatrix(true,true);
  }
  function canWalk(x,z){
    const dx=x-bx,dz=z-bz;
    if(Math.abs(dx*cos-dz*sin)<1.03 && Math.abs(dx*sin+dz*cos)<.51)return false;
    return spots.every(s=>!slots[s.index].radius || (s.x-x)**2+(s.z-z)**2>=slots[s.index].radius**2);
  }
  function nearest(x,z,reach=1.9){
    let found=null;
    for(const s of spots){
      const distance=Math.hypot(x-s.x,z-s.z);
      if(distance<=reach && (!found||distance<found.distance))found={...s,distance};
    }
    return found;
  }
  function inspectCultivar(index){
    const slot=slots[index],row=slot?.state;
    if(!row)return null;
    const name=FRUIT_TREES[row.fruitId].varieties[row.varietyId].name;
    let height=0;
    for(const mesh of Object.values(slot.meshes)){
      if(mesh.geometry.boundingBox)height=Math.max(height,mesh.geometry.boundingBox.max.y);
    }
    const anchor=slot.group.localToWorld(point(0,height,0));anchor.y+=.06;
    const photoPart=(player,eye)=>{
      const scion=slot.graft.photoParts(),graftLabel=scion?'접붙인 '+FRUIT_TREES[row.fruitId].varieties[scion.variety].name:null;
      return orchardPhotoPart(slot,scion,name,graftLabel,point(eye?.x??player?.x??px,anchor.y-.30,eye?.z??player?.z??pz));
    };
    return {cropId:row.fruitId,varietyId:row.varietyId,name,type:varietyLabel(row.varietyId),state:row.stageName,anchor,photoPart};
  }
  function workTarget(index,kind,from){
    const slot=slots[index]; if(!slot)return null;
    const base=slot.group.getWorldPosition(point(0,0,0)),root=base.clone(),near=point(from.x,base.y,from.z).sub(base);
    if(near.lengthSq()>0)root.addScaledVector(near.normalize(),.22);
    const shoulder=point(from.x,(from.y??base.y)+1,from.z);
    if(kind==='graft-harvest'){
      const fruit=slot.graft.harvestSite(shoulder);return fruit?{...fruit,root}:null;
    }
    if(kind==='graft-attach'){
      if(!slot.graftSite)return null;
      const scion=slot.graftView?.branch??slot.graftView?.held??slot.state;
      return {target:slot.group.localToWorld(slot.graftSite.at.clone()),root,fruitId:scion.fruitId,variety:scion.varietyId};
    }
    const sites=kind==='orchard-harvest'?slot.fruit:['orchard-prune','graft-cut'].includes(kind)?slot.cuts:[];
    if(kind==='graft-cut'&&!sites.length)return null;
    let target=root,best=Infinity;
    for(const [i,site] of sites.entries()){
      const local=site.clone();
      if(kind==='orchard-prune')growingCut(local,slot.cutGrowth?.[i],slot.state.maturity);
      const v=slot.group.localToWorld(local), d=v.distanceToSquared(shoulder);
      if(d<best){best=d;target=v;}
    }
    return {target,root,fruitId:slot.state?.fruitId,variety:slot.state?.varietyId};
  }
  function cameraDistance(from,to){
    rayDir.subVectors(to,from);
    const length=rayDir.length();if(length<.01)return length;
    // All orchard solids fit inside this broad-phase disk.
    if(Math.hypot(from.x-px,from.z-pz)>length+4.9)return length;
    pickRay.set(from,rayDir.divideScalar(length));pickRay.near=.18;pickRay.far=length+.18;
    let available=length;hits.length=0;
    bench.raycast(pickRay,hits);
    for(const slot of slots)if(slot.radius)slot.meshes.wood.raycast(pickRay,hits);
    for(const hit of hits)available=Math.min(available,Math.max(.66,hit.distance-.33));
    return available;
  }
  object.updateWorldMatrix(true,true);
  function careSpecimen(site){
    const slot=slots[site.slot];if(!slot?.state)return null;
    const root=slot.group.getWorldPosition(point(0,0,0)),soilRoot=root.clone();soilRoot.y-=.027;
    if(site.kind==='graft'){
      const graft=slot.graft.photoParts();
      return graft?{parts:[{mesh:graft.mesh}],root:slot.group.localToWorld(slot.graftSite.at.clone()),soilRoot}:null;
    }
    const parts=Object.entries(slot.meshes).filter(([,mesh])=>mesh.visible).map(([kind,mesh])=>({kind:kind==='wood'?'stem':kind,mesh}));
    return parts.length?{parts,root,soilRoot}:null;
  }
  return {object,spots,landmark,sync,nearest,inspectCultivar,careSpecimen,workTarget,canWalk,cameraDistance,updateCamera,dispose(){
    if(disposed)return;disposed=true;
    for(const slot of slots){slot.graft.clear();for(const release of Object.values(slot.releaseDetail))release?.();}
    object.removeFromParent();object.traverse(o=>o.geometry?.dispose());
    wells.dispose();woodMaterial.dispose();treeMaterial.dispose();canopyMaterial.dispose();shadow.dispose();
  }};
}
