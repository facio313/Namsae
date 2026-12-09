import * as THREE from 'three';
import {daylightAtHeight,gardenOrbit,skyDiscs} from './sky-orbit.js';
import {HALL_OUTLOOK_YAW,conservatoryOutlook} from './conservatory-outlook.js';
import {getConditions} from './farm.js';
import {fieldCultivar} from './crop-inspection-tag.js';
import {cropVisualAge} from './crop-growth-stage.js';
import {createPlant,getPlantWilt,setPlantMoisture,updatePlantMoisture} from './models.js';
import {cottageMaterial} from './cottage-material.js';
import {randomSource} from './model-form.js';
import {roomPart} from './cottage-shell.js';
import {HALL_SPAWN,HALL_STATIONS,WINGS,hallCanWalk,nearestHallStation} from './conservatory-layout.js';
import {HALF_X,HALF_Z,hallArchitecture,hallFloor,hallLandscape,hillsideHeight} from './conservatory-house.js';
import {PLOT_X,PLOT_Z,buildWing,paperLabel} from './conservatory-wings.js';

const title='세 바람 식물원';
const fittings={mineral:'stone',wood:'#976c4b',dark:'#6d503b',lower:'#b88a58',finishes:{
  '#916f50':1,'#8c9180':2,'#928a72':2,'#968d77':2,'#8b948e':2,'#a2a69a':2,'#9b9f91':2,'#8f998f':2,
  '#9a9b86':2,'#b2ad97':2,'#9b9f8c':2,'#b4945a':5,'#bb995c':5,'#bca574':5,'#7d7e65':5,
  '#796b49':5,'#675d43':5,'#437162':6,'#43695c':6,'#507269':6,'#5a6b60':6,'#748776':6
}};
const originColor={meadow:'#859d72',coast:'#78a19c',highland:'#9590a4'};
const seasons={
  spring:['#fcf6e8','#b8ceaf'],summer:['#e4edd8','#a0bd9d'],
  autumn:['#e5c38d','#bdad89'],winter:['#c7d4d8','#c2d0cb']
};
function skyDome(){
  const uniforms={daylight:{value:1},horizon:{value:new THREE.Color('#c0d3c4')},zenith:{value:new THREE.Color('#8cbcca')},
    sun:{value:new THREE.Vector3(-.5,.75,-.4).normalize()},moon:{value:new THREE.Vector3()}};
  const material=new THREE.ShaderMaterial({uniforms,side:THREE.BackSide,depthWrite:false,
    vertexShader:'varying vec3 vSky;void main(){vSky=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform float daylight;uniform vec3 horizon,zenith,sun,moon;varying vec3 vSky;
      ${skyDiscs}
      void main(){
      vec3 p=normalize(vSky);float h=smoothstep(-.10,.90,p.y);
      vec3 night=mix(vec3(.092,.142,.196),vec3(.023,.044,.092),h);
      vec3 sky=mix(night,mix(horizon,zenith,h),daylight);
      float disc=angularDisc(p,sun,.00466);
      float moonDisc=lunarDisc(p,moon,sun);
      gl_FragColor=vec4(sky+vec3(2.8,2.3,1.7)*disc*daylight+vec3(.67,.78,.90)*moonDisc*mix(1.2,.23,daylight),1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const dome=new THREE.Mesh(new THREE.SphereGeometry(85,28,16),material);dome.name='Highland sky beyond the glass';
  dome.renderOrder=-10;return {dome,uniforms};
}
function snow(mat){
  const rnd=randomSource(183),mesh=roomPart(mat,'Winter patches outside the glass',m=>{
    for(let i=0;i<85;i++){
      const a=rnd()*Math.PI*2,r=9+rnd()*24,x=Math.cos(a)*r,z=Math.sin(a)*r;
      m.stone(x,hillsideHeight(x,z)+.025,z,.54+rnd()*2.0,.028+rnd()*.028,.42+rnd()*1.5,
        i%2?'#dce1d5':'#e6e7dc',[0,a,0]);
    }
  });mesh.castShadow=false;mesh.visible=false;return mesh;
}
function lighting(material,wall){
  const panel=roomPart(material,'Museum name board and bracket lamps',m=>{
    m.box(0,2.91,.17,2.65,.56,.11,'#507269');
    for(const side of [-1,1]){
      m.box(0,2.91+side*.25,.234,2.56,.028,.021,'#bca574');
      m.box(side*1.28,2.91,.234,.025,.51,.021,'#bca574');
      m.stem([side*.87,3.77,.08],[side*.87,3.19,.16],.019,.019,'#7d7e65');
    }
    for(const x of [-4.37,4.36]){
      m.stem([x,3.54,.08],[x,3.32,.46],.031,.028,'#796b49');
      m.stem([x,3.32,.46],[x,3.01,.46],.015,.015,'#675d43');
      m.stem([x,3.045,.46],[x,2.975,.46],.069,.158,'#6a7057',10);
      m.stem([x,2.765,.46],[x,2.720,.46],.116,.072,'#69735d',10);
    }
  });wall.add(panel);
  const label=paperLabel(title,'BOTANICAL CONSERVATORY',2.31,.43);
  if(label){label.position.set(0,2.91,.24);wall.add(label);}
  const lanternMaterial=new THREE.MeshStandardMaterial({color:'#e8ca8e',emissive:'#ffd186',emissiveIntensity:.2,roughness:.61});
  const lamps=roomPart(lanternMaterial,'Two greenhouse lamps',m=>{
    for(const x of [-4.37,4.36])m.stem([x,2.762,.46],[x,2.98,.46],.105,.137,'#f4d69a',10);
  });lamps.castShadow=false;wall.add(lamps);return lanternMaterial;
}
function exitModel(material,wall){
  const threshold=roomPart(material,'Door sill and direction marker',m=>{
    m.box(0,.025,5.16,1.82,.042,.60,'#7d8b75');
    m.box(0,.053,5.16,1.72,.020,.50,'#a9a88d');
    m.tri([0,.069,5.36],[-.18,.069,5.11],[.18,.069,5.11],'#657867');
    m.box(0,.065,5.02,.086,.009,.19,'#657867');
  });
  const frames=roomPart(material,'Open bronze-framed glasshouse door',m=>{
    // Both leaves stand against the outside of the southern wall.
    for(const s of [-1,1]){
      const x=s*1.15;
      m.box(x,1.10,-.17,.49,2.16,.063,'#748776',[0,s*.10,0]);
      m.box(x,1.40,-.124,.346,1.20,.017,'#a0b6a6');
      m.box(x,.49,-.111,.31,.38,.019,'#697d70');
      m.box(x,1.38,-.100,.347,.035,.026,'#727e66');
      m.ball(x-s*.15,1.01,-.080,.037,.037,.033,'#bf9d67');
    }
  });wall.add(frames);
  return {threshold,frames};
}
function springRipples(wing){
  const mat=new THREE.MeshBasicMaterial({color:'#d1e4d1',transparent:true,opacity:.65,side:THREE.DoubleSide,depthWrite:false});
  const geo=new THREE.RingGeometry(.128,.143,24),rings=[];
  for(let i=0;i<2;i++){
    const ring=new THREE.Mesh(geo,mat);ring.name='Spring ripple';ring.rotation.x=-Math.PI/2;
    ring.position.set(-.28,WINGS.meadow.soil-.073+i*.0008,-.64);wing.add(ring);rings.push(ring);
  }
  return rings;
}
function visible(n){
  for(let part=n;part;part=part.parent)if(!part.visible)return false;
  return true;
}

/** Independent interior sharing the game's camera, renderer and walking avatar.
 * Plant data remains exclusively in conservatory.wings[id].plots. */
export function createConservatory(regionId,{conservatory,farm}={}){
  const scene=new THREE.Scene(),object=new THREE.Group(),mat=cottageMaterial(fittings);
  scene.name=title;object.name='Three Winds Conservatory';scene.add(object);
  scene.background=new THREE.Color('#b5ccc1');scene.fog=new THREE.Fog('#b5ccc1',21,69);
  const ambient=new THREE.HemisphereLight('#f6efdc','#a2a58b',1.58);
  const sun=new THREE.DirectionalLight('#fff0d1',2.25);sun.position.set(-7,13,5);sun.castShadow=true;
  sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-10,right:10,top:9,bottom:-9,near:.25,far:36});
  sun.shadow.bias=-.00065;sun.shadow.normalBias=.019;
  const bounce=new THREE.DirectionalLight('#c2dad5',.53);bounce.position.set(4,4,-6);
  const evening=new THREE.PointLight('#ffd18c',0,13,2);evening.position.set(0,3.20,-.72);
  scene.add(ambient,sun,sun.target,bounce,evening);
  const {dome,uniforms}=skyDome(),landscape=hallLandscape(),floor=hallFloor(mat),architecture=hallArchitecture(mat),frost=snow(mat);
  object.add(dome,landscape.object,floor,architecture.object,frost);
  const outlook=conservatoryOutlook(scene,dome);
  const north=architecture.walls.find(w=>w.side==='north').group,south=architecture.walls.find(w=>w.side==='south').group;
  const lamp=lighting(mat,north),door=exitModel(mat,south);
  const entry=HALL_STATIONS[0];
  const wingStations=HALL_STATIONS.slice(1);
  door.threshold.userData.station=entry;door.frames.userData.station=entry;object.add(door.threshold);
  const wings={},pots=[],changingLeaves=new Set(),hits=[],grounds=[floor,door.threshold,door.frames];
  for(const station of wingStations){
    const id=station.wing,w=WINGS[id],wing=buildWing(w,mat);wings[id]=wing;
    wing.object.userData.station=station;object.add(wing.object);grounds.push(wing.object);
    for(let i=0;i<2;i++)pots.push({id,i,w,parent:wing.object,key:'',crop:null,seed:121+i+HALL_STATIONS.indexOf(station)*11});
  }
  const rings=springRipples(wings.meadow.object),focus=new THREE.Vector3();
  const warm=new THREE.Color('#e6d6aa'),cool=new THREE.Color('#899aa6'),dayHaze=new THREE.Color(),nightHaze=new THREE.Color('#566d80');
  const upAxis=new THREE.Vector3(0,1,0);
  let oldSeason='',lastOrbit='',disposed=false;
  function removeCrop(p){
    const crop=p.crop;if(!crop)return;changingLeaves.delete(crop);crop.removeFromParent();crop.userData.dispose();p.crop=null;
  }
  const drySoil=new THREE.Color('#fff3d5'),wetSoil=new THREE.Color('#c9c7c0');
  function sync(){
    for(const [id,wing] of Object.entries(wings)){
      const moisture=conservatory?.wings?.[id]?.moisture;
      const water=Number.isFinite(moisture)?moisture:.60;
      wing.soilMaterial.color.lerpColors(drySoil,wetSoil,water);wing.soilMaterial.roughness=1-water*.36;
    }
    for(const p of pots){
      const wing=conservatory?.wings?.[p.id],value=wing?.plots?.[p.i],moisture=wing?.moisture,stage=value?cropVisualAge(value.growth,p.seed):0;
      const key=value?[value.cropId,value.varietyId,stage,value.originRegion].join('/'):'';
      if(key===p.key){
        if(p.crop&&setPlantMoisture(p.crop,moisture))changingLeaves.add(p.crop);
        continue;
      }
      const identity=value?[value.cropId,value.varietyId,value.originRegion].join('/'):'';
      const hydration=p.crop&&p.identity===identity?{moisture,initialWilt:getPlantWilt(p.crop)}:moisture;
      p.key=key;p.identity=identity;removeCrop(p);if(!value)continue;
      const crop=createPlant(value.cropId,stage,p.seed,value.varietyId,hydration,{outdoorDetail:true,sheltered:true});
      if(setPlantMoisture(crop,moisture))changingLeaves.add(crop);
      crop.name=p.id+' plot '+(p.i+1)+' – '+value.cropId;crop.userData.plotIndex=p.i;
      crop.position.set(PLOT_X[p.i],p.w.soil,PLOT_Z);
      const provenance=roomPart(mat,'Origin enamel',m=>{
        m.box(.50,.169,-.270,.089,.024,.012,originColor[value.originRegion]??'#b2aa8d');
      });
      // The enamel uses room material and is disposed by the crop geometry cleanup.
      crop.add(provenance);p.parent.add(crop);p.crop=crop;
    }
  }
  function inspectCultivar(stationId,visitor){
    const station=wingStations.find(s=>s.id===stationId);
    if(!station)return null;
    let picked=null,best=Infinity;
    const worldPoint=new THREE.Vector3();
    // A wing has two independently planted specimens. The nearer root stays
    // the photo subject even when its neighbour has a larger canopy.
    for(const plot of pots){
      if(plot.id!==station.wing||!plot.crop)continue;
      plot.crop.getWorldPosition(worldPoint);
      const d=visitor?(worldPoint.x-visitor.x)**2+(worldPoint.z-visitor.z)**2:plot.i;
      if(d<best){best=d;picked=plot;}
    }
    if(!picked)return null;
    const wing=conservatory.wings[picked.id],value=wing.plots[picked.i],mesh=picked.crop.children[0];
    const tag=fieldCultivar({...value,moisture:wing.moisture});
    const soil=picked.crop.getWorldPosition(worldPoint).y;
    const box=new THREE.Box3().setFromObject(mesh);
    return {...tag,cropId:value.cropId,varietyId:value.varietyId,
      state:value.recordedDay?'도감 기록 완료':value.growth>=1?'도감 기록 가능':tag.state,
      anchor:{x:worldPoint.x,y:box.max.y+.065,z:worldPoint.z},
      photoPart:()=>({mesh,floor:soil-.003})};
  }
  function camera(cam,avatar,yaw,pitch,distance,_cameraMode,photographing=false){
    const lift=THREE.MathUtils.clamp(pitch,.28,1.06);
    focus.set(avatar.x*.87,1.12,avatar.z*.79-.52);
    let near=0;
    for(const s of wingStations){
      const dx=avatar.x-s.x,dz=avatar.z-s.z;
      const weight=1-THREE.MathUtils.smoothstep(dx*dx+dz*dz,.18,4.84);
      if(weight<=0)continue;
      const w=WINGS[s.wing];
      focus.x+=(w.x-focus.x)*weight*.33;focus.z+=(w.z-focus.z)*weight*.33;
      near=Math.max(near,weight);
    }
    const radius=THREE.MathUtils.clamp(distance*(1-.25*near),4.9,18)*(!photographing&&cam.aspect<.8?1.045:1);
    const sin=Math.sin(yaw),cos=Math.cos(yaw),horizontal=Math.cos(lift)*radius;
    cam.position.set(focus.x+sin*horizontal,focus.y+Math.sin(lift)*radius,focus.z+cos*horizontal);
    cam.lookAt(focus);cam.updateMatrixWorld(true);
    hallSight(cam,avatar,sin,cos);
  }
  let savedCareSight=null;
  function careSight(cam,sites,center){
    if(!cam){if(savedCareSight)for(const [o,visible] of savedCareSight)o.visible=visible;savedCareSight=null;return;}
    if(!savedCareSight)savedCareSight=[...architecture.walls,...architecture.roof].map(p=>[p.group,p.group.visible]);
    const yaw=Math.atan2(cam.position.x-center.x,cam.position.z-center.z);
    hallSight(cam,center,Math.sin(yaw),Math.cos(yaw));
  }
  function hallSight(cam,avatar,sin,cos){
    for(const {side,group} of architecture.walls){
      group.visible=side==='north'?cam.position.z>-HALF_Z+.18:side==='south'?cam.position.z<HALF_Z-.18:
        side==='west'?cam.position.x>-HALF_X+.18:cam.position.x<HALF_X-.18;
    }
    for(const bay of architecture.roof){
      const behind=(bay.side*HALF_X*.57-avatar.x)*sin+(bay.z-avatar.z)*cos;
      bay.group.visible=behind< -1.8;
    }
  }
  function pick(raycaster){
    hits.length=0;raycaster.intersectObjects(grounds,true,hits);
    for(const hit of hits){
      if(!visible(hit.object))continue;
      for(let part=hit.object;part;part=part.parent)if(part.userData.station)return {station:part.userData.station};
      if((hit.object===floor||hit.object.userData.floorSurface)&&hallCanWalk(hit.point.x,hit.point.z))return {land:{x:hit.point.x,z:hit.point.z}};
      break;
    }
    // The doorway aperture has no physical glass in its centre.
    if(south.visible&&raycaster.ray.direction.z>.01){
      const t=(HALF_Z-raycaster.ray.origin.z)/raycaster.ray.direction.z;
      if(t>0){
        const x=raycaster.ray.origin.x+raycaster.ray.direction.x*t,y=raycaster.ray.origin.y+raycaster.ray.direction.y*t;
        if(Math.abs(x)<.83&&y>=0&&y<2.35)return {station:entry};
      }
    }
    return null;
  }
  function update(dt,t,conditions={}){
    wings.coast.water?.(t);wings.meadow.water?.(t);
    landscape.move(t,conditions.weatherId);architecture.climate(conditions,t);
    for(const crop of changingLeaves)if(!updatePlantMoisture(crop,dt))changingLeaves.delete(crop);
    const season=Object.hasOwn(seasons,conditions.seasonId)?conditions.seasonId:'spring';
    if(oldSeason!==season){
      oldSeason=season;landscape.green.color.set(seasons[season][0]);dayHaze.set(seasons[season][1]);
      frost.visible=season==='winter';
      for(const [id,wing] of Object.entries(wings))
        wing.blooms.visible=season==='summer'||(id==='highland'?season==='autumn':season==='spring');
    }
    const key=[season,conditions.day,conditions.seasonDay,conditions.hour,conditions.minute,conditions.weatherId].join('/');
    if(key!==lastOrbit){
      lastOrbit=key;
      const solar=uniforms.sun.value,lunar=uniforms.moon.value;
      const phase=gardenOrbit(regionId,conditions,solar,lunar);
      solar.applyAxisAngle(upAxis,-HALL_OUTLOOK_YAW);lunar.applyAxisAngle(upAxis,-HALL_OUTLOOK_YAW);
      const day=daylightAtHeight(solar.y);
      uniforms.daylight.value=day;uniforms.horizon.value.copy(dayHaze);
      sun.position.copy(solar.y>0?solar:lunar).multiplyScalar(13);
      const throughCloud={rain:.37,snow:.48,mist:.58,cloudy:.62}[conditions.weatherId]??.9;
      ambient.intensity=1.02+.65*day;
      sun.intensity=throughCloud*(solar.y>0?(2.46*day*THREE.MathUtils.smoothstep(solar.y,0,.06)):.28*phase*THREE.MathUtils.smoothstep(lunar.y,0,.19));
      sun.color.copy(cool).lerp(warm,day);
      evening.intensity=(1-day)*4.8;lamp.emissiveIntensity=.18+(1-day)*1.25;
      scene.fog.color.copy(nightHaze).lerp(dayHaze,day);
    }
    for(const [i,ring] of rings.entries()){
      const phase=(t*.63+i*.5)%1,s=.25+phase*1.23;ring.scale.set(s,s*.56,1);ring.visible=phase<.89;
    }
  }
  sync();update(0,0,farm?getConditions(farm,regionId):{});object.updateMatrixWorld(true);
  function careSpecimen(site){
    const plant=site.kind==='hall'&&pots.find(p=>p.id===site.wing&&p.i===site.slot)?.crop;
    if(!plant)return null;
    const root=plant.getWorldPosition(new THREE.Vector3());
    return {parts:[{mesh:plant.children[0],floor:root.y-.003}],root};
  }
  return {kind:'conservatory',careSpecimen,careSight,careSoilPoint(site){
    const target=site.kind==='hall'&&pots.find(p=>p.id===site.wing&&p.i===site.slot);
    return target?target.parent.localToWorld(new THREE.Vector3(PLOT_X[site.slot],target.w.soil,PLOT_Z)):null;
  },careOccluders(){return [floor,...Object.values(wings).map(w=>w.object),...architecture.walls.filter(w=>w.group.visible).map(w=>w.group)];},regionId,name:title,scene,object,renderOutlook:outlook.render,spawn:{...HALL_SPAWN},stations:HALL_STATIONS,
    canWalk:hallCanWalk,groundHeight:()=>0,nearest:nearestHallStation,inspectCultivar,pick,camera,sync,update,
    dispose(){
      if(disposed)return;disposed=true;
      outlook.dispose();for(const p of pots)removeCrop(p);
      const geometry=new Set(),materials=new Set(),textures=new Set();
      object.traverse(n=>{if(n.geometry)geometry.add(n.geometry);if(n.material){materials.add(n.material);if(n.material.map?.userData.conservatoryLabel)textures.add(n.material.map);}});
      for(const g of geometry)g.dispose();for(const tex of textures)tex.dispose();for(const m of materials)m.dispose();
      sun.shadow.dispose();object.clear();scene.remove(object,ambient,sun,sun.target,bounce,evening);
    }
  };
}
