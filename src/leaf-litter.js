import * as THREE from 'three';
import {landscapeAtlas} from './landscape-atlas.js';
import {canopyLeaffall,airborneCapacity} from './canopy-leaffall.js';
import {seeded} from './world-geometry.js';

const leafScan=landscapeAtlas(new URL('./art/woodland-leaf-scans.webp',import.meta.url),'photographed leaf blades',4);
const oakScan=landscapeAtlas(new URL('./art/fallen-oak-leaves.webp',import.meta.url),'참나무 마른 잎과 잎맥',4);
const tau=Math.PI*2;
const leaves={
  oak:{length:.137,width:.48,tiles:[0,1,2,3],tones:['#bfa587','#ccaa7a','#b1a291']},
  birch:{length:.076,width:.70,tiles:[0,1],tones:['#c7a65b','#b68748','#a17f55']},
  willow:{length:.104,width:.38,tiles:[4],tones:['#c8ad6b','#a58a51','#b69761']},
  laurel:{length:.102,width:.57,tiles:[6,7],tones:['#918052','#aa835b','#918964']},
  pine:{length:.086,width:.020,tones:['#a27d51','#a58e62','#94774b']},
  fir:{length:.027,width:.052,tones:['#927e54','#a08f68','#88775a']},
  larch:{length:.035,width:.036,tones:['#cfab58','#b7944b','#b9a167']}
};
const persistence={spring:.31,summer:.20,autumn:1,winter:.59};
for(const species of Object.values(leaves))species.tones=species.tones.map(hex=>new THREE.Color(hex));
const cellSize=4;
const cellId=(x,z)=>Math.floor(x/cellSize)*128+Math.floor(z/cellSize);
const v=()=>new THREE.Vector3();

function leafMesh(count,weather){
  const positions=[],uv=[],indices=[];
  for(const t of [0,.16,.38,.62,.83,1])for(const side of [-.5,0,.5]){
    positions.push(side,0,t-.5);uv.push(side+.5,t);
  }
  for(let t=0;t<5;t++)for(let k=0;k<2;k++){
    const a=t*3+k;indices.push(a,a+3,a+1,a+1,a+3,a+4);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
  const style=new THREE.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('litterSample',style);
  const material=new THREE.MeshStandardMaterial({map:leafScan(),alphaTest:.36,roughness:.91,side:THREE.DoubleSide});
  material.userData.weather=weather;
  const autumn={value:0};
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,weather,{dryOak:{value:oakScan()},litterAutumn:autumn});
    shader.vertexShader='attribute vec4 litterSample; varying vec4 leafChoice; uniform float weatherWet;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        float span=uv.x*2.-1.,t=uv.y,seed=litterSample.z;
        float dry=1.-weatherWet*.68,cup=(.055+.18*seed)*dry,roll=(seed-.48)*.18;
        objectNormal=normalize(vec3(-span*cup*2.3-roll,1.,-(.055+.081*seed)*cos(t*3.14159)*dry));`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        leafChoice=litterSample;
        float ripple=sin(t*3.14159),grain=sin(t*5.4+seed*9.3);
        if(litterSample.y>1.5)transformed.x*=.10+.90*sin(pow(t,.73)*3.14159);
        transformed.x+=.093*(seed-.4)*(t*t-.25);
        transformed.y=(ripple*(.006+.019*seed)+span*span*cup*(.18+.82*ripple)+.074*max(0.,t-.62)*grain)*dry;
        transformed.y+=span*roll*(.5+ripple)*.38;`);
    shader.fragmentShader='varying vec4 leafChoice; uniform sampler2D dryOak; uniform float weatherWet,weatherSnow,litterAutumn;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        float tile=leafChoice.x,kind=leafChoice.y,seed=leafChoice.z,rank=leafChoice.w;
        bool oak=kind<.5,needle=kind>1.5;
        float grid=oak?2.:4.;
        vec2 tileBase=vec2(mod(tile,grid),grid-1.-floor(tile/grid));
        vec2 leafUV=(tileBase+.006+.988*vMapUv)/grid;
        vec4 tissue=needle?vec4(1.):oak?texture2D(dryOak,leafUV):texture2D(map,leafUV);
        diffuseColor.a*=tissue.a;
        if(oak)diffuseColor.rgb*=tissue.rgb*1.42;
        else if(!needle){
          float lum=dot(tissue.rgb,vec3(.22,.66,.12));
          diffuseColor.rgb*=.36+1.87*sqrt(max(.0,lum));
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.23,1.03,.72),litterAutumn*rank*.7);
        }
        diffuseColor.rgb*=.84+.18*seed-weatherWet*(.17+.12*seed);
        float frost=smoothstep(seed*.38+.06,seed*.38+.61,weatherSnow);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.67,.73,.74),frost*.89);
      `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.91,.47,weatherWet);');
  };
  material.customProgramCacheKey=()=>'curled-woodland-litter';
  const mesh=new THREE.InstancedMesh(g,material,count);
  mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(THREE.DynamicDrawUsage);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.receiveShadow=true;mesh.frustumCulled=false;
  mesh.name='fallen-leaves';mesh.count=0;return {mesh,style,autumn};
}

export function woodlandLeafFall(group,trees,ground,usable,seed,shoots=[]){
  const random=seeded(seed),sites=[],tiles=new Map(),weather={weatherWet:{value:0},weatherSnow:{value:0},
    weatherTime:{value:0},weatherRain:{value:0},weatherSky:{value:new THREE.Color()}};
  const normal=v(),forward=v(),side=v(),base=v();
  function land(s){
    const {x,z,length,width,angle}=s,h=ground(x,z),r=length*.48;
    const sx=(ground(x+r,z)-ground(x-r,z))/(2*r),sz=(ground(x,z+r)-ground(x,z-r))/(2*r);
    normal.set(-sx,1,-sz).normalize();
    const sin=Math.sin(angle),cos=Math.cos(angle);
    forward.set(sin,sx*sin+sz*cos,cos).normalize();
    side.crossVectors(normal,forward).normalize();
    // Follow the actual ground triangle even at the seam with the next one.
    let y=h+.0016;
    for(const end of [-.44,.44]){
      const dz=forward.z*length*end,dx=forward.x*length*end;
      y=Math.max(y,ground(x+dx,z+dz)-forward.y*length*end+.0009);
    }
    s.pose.makeBasis(side.multiplyScalar(width),normal.multiplyScalar(length),forward.multiplyScalar(length))
      .setPosition(base.set(x,y,z));s.y=y;
  }
  function makeLeaf(x,z,species,angle,rank,scale){
    const p=leaves[species],oak=species==='oak',needle=!p.tiles;
    const length=p.length*scale,tile=p.tiles?.[Math.floor(random()*p.tiles.length)]??0;
    const width=length*(oak?[.429,.505,.449,.509][tile]:p.width)*(.94+.12*random());
    const s={x,z,angle,length,width,rank,tile,material:needle?2:oak?0:1,seed:random(),pose:new THREE.Matrix4(),
      color:p.tones[Math.floor(random()*p.tones.length)],lastStep:-Infinity};
    return s;
  }
  function place(x,z,species,angle,rank,scale){
    const s=makeLeaf(x,z,species,angle,rank,scale);
    land(s);sites.push(s);
    const key=cellId(x,z);let tileSites=tiles.get(key);
    if(!tileSites){tileSites={sites:[],sphere:new THREE.Sphere(),key};tiles.set(key,tileSites);}
    tileSites.sites.push(s);
  }
  for(const tree of trees){
    const p=leaves[tree.species];if(!p||tree.h<2.7||Math.hypot(tree.x,tree.z)>29)continue;
    const wind=random()*tau,drifts=[];
    for(let i=0;i<4;i++){
      const a=wind+(random()-.5)*4.6,r=tree.r+.27+random()*Math.min(2.7,tree.h*.37);
      drifts.push([tree.x+Math.cos(a)*r,tree.z+Math.sin(a)*r,.18+.56*random()]);
    }
    const evergreen=tree.species==='laurel'||tree.species==='pine'||tree.species==='fir';
    const count=tree.h>5.1?41:22;
    for(let i=0;i<count;i++){
      const [cx,cz,span]=drifts[i%4],angle=random()*tau,r=Math.sqrt(random())*span*(i%5===0?2.2:1);
      const x=cx+Math.sin(angle)*r,z=cz+Math.cos(angle)*r;
      if(!usable(x,z))continue;
      const rank=random()*(evergreen?.67:1),scale=.70+.62*random(),heading=wind+(random()-.5)*5.7;
      place(x,z,tree.species,heading,rank,scale);
      if(tree.species==='pine')place(x+.008,z+.006,tree.species,heading+.22+.37*random(),rank,scale*.96);
    }
  }
  if(!sites.length)return {frame(){},kick(){},tick(){}};
  const {mesh,style,autumn}=leafMesh(sites.length,weather);group.add(mesh);
  const flight=canopyLeaffall(shoots,ground,usable,makeLeaf,land,seed+407);
  const air=shoots.length?leafMesh(airborneCapacity,weather):null;
  if(air){air.mesh.name='떨어지는 낙엽';air.mesh.visible=false;group.add(air.mesh);}
  for(const tile of tiles.values()){
    const bounds=new THREE.Box3();
    for(const s of tile.sites)bounds.expandByPoint(base.set(s.x,s.y,s.z));
    bounds.getBoundingSphere(tile.sphere);tile.sphere.radius+=.45;
  }
  let season='spring',light=false,dirty=true,previousSet='',previousStep=null;
  mesh.userData.setSeason=value=>{season=value;autumn.value=Number(value==='autumn');if(air)air.autumn.value=autumn.value;flight.setSeason(value);dirty=true;};
  mesh.userData.setSceneryLight=value=>{light=value;flight.setLight(value);dirty=true;};
  const clip=new THREE.Matrix4(),frustum=new THREE.Frustum(),chosen=[],moving=new Map();
  const previous=v().set(Infinity,0,0),lastDir=v(),dir=v();const lens=new THREE.Matrix4();
  function kick(x,z){
    const now=weather.weatherTime.value,heading=previousStep?Math.atan2(x-previousStep.x,z-previousStep.z):0;
    previousStep={x,z};if(weather.weatherSnow.value>.53)return;
    function nudge(s,bounded){
    const gap=Math.hypot(x-s.x,z-s.z);
    if(s.rank>persistence[season]||gap>.20||now-s.lastStep<.45)return;
    const sweep=(1.-gap/.21)*(.045+.107*s.seed)*(1.-weather.weatherWet.value*.9);
    const a=heading+(s.seed-.5)*1.32,xx=s.x+Math.sin(a)*sweep,zz=s.z+Math.cos(a)*sweep;
    // A leaf stays in the patch where the foot left it.
    if((bounded&&cellId(xx,zz)!==cellId(s.x,s.z))||!usable(xx,zz))return;
    const before={x:s.x,y:s.y,z:s.z,angle:s.angle,when:now,hop:sweep*.24};
    s.x=xx;s.z=zz;s.angle+=(s.seed-.5)*sweep*7;s.lastStep=now;
    land(s);moving.set(s,before);dirty=true;
    }
    for(const s of flight.active)if(s.resting)nudge(s,false);
    for(let ix=Math.floor((x-.20)/cellSize);ix<=Math.floor((x+.20)/cellSize);ix++){
      for(let iz=Math.floor((z-.20)/cellSize);iz<=Math.floor((z+.20)/cellSize);iz++){
        for(const s of tiles.get(ix*128+iz)?.sites??[]){
          nudge(s,true);
        }
      }
    }
  }
  const pose=new THREE.Matrix4(),rotation=new THREE.Matrix4();
  function writeLeaf(mesh,style,count,s,now){
      const motion=moving.get(s);
      if(motion){
        const t=Math.min(1,Math.max(0,(now-motion.when)/.31)),settle=1-(1-t)**2;
        pose.copy(s.pose);rotation.makeRotationY((motion.angle-s.angle)*(1-settle));pose.premultiply(rotation);
        pose.setPosition(motion.x+(s.x-motion.x)*settle,motion.y+(s.y-motion.y)*settle+Math.sin(Math.PI*t)*motion.hop,motion.z+(s.z-motion.z)*settle);
      }else pose.copy(s.pose);
      mesh.setMatrixAt(count,pose);mesh.setColorAt(count,s.color);
      style.setXYZW(count,s.tile,s.material,s.seed,s.rank);
  }
  function updateLeafBuffers(mesh,style){
    // Every visible leaf has just been rewritten at the front of the batch.
    for(const attribute of [mesh.instanceMatrix,mesh.instanceColor,style]){
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0,mesh.count*attribute.itemSize);
      attribute.needsUpdate=true;
    }
  }
  let lastFlight=-1;
  function frameAir(now){
    if(!air)return;
    if(lastFlight===flight.revision&&!moving.size)return;
    lastFlight=flight.revision;const {mesh,style}=air;let n=0;
    for(const s of flight.active)writeLeaf(mesh,style,n++,s,now);
    mesh.count=n;mesh.visible=n>0;
    if(n){updateLeafBuffers(mesh,style);mesh.computeBoundingSphere();mesh.frustumCulled=true;}
  }
  function frame(camera){
    const now=weather.weatherTime.value;frameAir(now);
    if(moving.size){dirty=true;for(const [s,motion] of moving)if(now-motion.when>.31)moving.delete(s);}
    camera.getWorldDirection(dir);
    if(!dirty&&previous.distanceToSquared(camera.position)<.22**2&&lastDir.dot(dir)>.9991&&lens.equals(camera.projectionMatrix))return;
    previous.copy(camera.position);lastDir.copy(dir);lens.copy(camera.projectionMatrix);
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    chosen.length=0;
    const range=light?8.5:13.5;
    for(const tile of tiles.values()){
      if(tile.sphere.center.distanceTo(camera.position)<range+tile.sphere.radius&&frustum.intersectsSphere(tile.sphere))chosen.push(tile);
    }
    const set=chosen.map(tile=>tile.key).join('/');
    if(!dirty&&previousSet===set)return;
    dirty=false;previousSet=set;let count=0;
    for(const tile of chosen)for(const s of tile.sites){
      if(s.rank>persistence[season]||(light&&s.seed>.76))continue;
      writeLeaf(mesh,style,count++,s,now);
    }
    mesh.count=count;mesh.visible=count>0;
    if(count)updateLeafBuffers(mesh,style);
  }
  return {frame,kick,tick:flight.tick};
}
