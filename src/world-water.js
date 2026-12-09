import * as THREE from 'three';
import {createWaterSurfaces,flowingWaterMaterial} from './stream-material.js';
import {riverReflections} from './river-reflections.js';
import {washedStoneGeometry,washedStoneFinish} from './river-stones.js';
import {stoneWaterline} from './stone-waterline.js';
import {addBrookweed} from './river-margin.js';
import { TAU, clamp, pick } from './world-geometry.js';

const bedTones=['#a09885','#beb59e','#94978d','#b59b7c','#7c8789','#c4c1b1','#9d8c83'];

function streambed(group,r,channel) {
  const {height,centre,width,level}=channel,stones=[];
  const pose=new THREE.Object3D();
  for(let i=0;i<850;i++){
    const x=-36+72*r(),across=r()*2-1,z=centre(x)+across*(width(x)+.58),bed=height(x,z);
    if(bed>level-.038)continue;
    // Flow sorts the larger loose stones into bars. Fine gravel between them
    // belongs to the measured photographic surface of the streambed.
    const bar=.5+.30*Math.sin(.41*x+across*2.63)+.20*Math.cos(.79*x-across*1.11);
    if(r()>.19+.47*bar)continue;
    const radius=.043+.132*r()**1.41*(.52+.62*bar),depth=radius*(.48+.45*r());
    const tall=radius*(.43+.40*r()),riseX=(height(x+radius,z)-height(x-radius,z))/(2*radius);
    const riseZ=(height(x,z+radius)-height(x,z-radius))/(2*radius);
    if(Math.hypot(riseX,riseZ)>1.17)continue;
    pose.position.set(x,bed+tall*.10,z);
    pose.rotation.set(-Math.atan(riseZ)*.68+(r()-.5)*.24,r()*TAU,Math.atan(riseX)*.68+(r()-.5)*.20,'YXZ');
    pose.scale.set(radius,tall,depth);pose.updateMatrix();
    stones.push([pose.matrix.clone(),pick(bedTones,r)]);
  }
  if(!stones.length)return;
  const mat=washedStoneFinish(new THREE.MeshStandardMaterial({roughness:.82}));
  const mesh=new THREE.InstancedMesh(washedStoneGeometry(7,true),mat,stones.length);
  const tint=new THREE.Color();
  stones.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,tint.set(c));});
  mesh.name='streambed-gravel';mesh.receiveShadow=true;mesh.computeBoundingSphere();
  mesh.userData.setSceneryLight=on=>{mesh.count=on?Math.ceil(stones.length*.55):stones.length;};group.add(mesh);
}

function shorelineFoam(group,r,channel,rocks) {
  const pos=[],side=[],age=[],indices=[];
  const {level,width,centre,shore}=channel;
  function ribbon(line,thickness,phase,drift=.15) {
    const offset=pos.length/3;
    for(let i=0;i<line.length;i++){
      const [x,z]=line[i],prev=line[Math.max(0,i-1)],next=line[Math.min(line.length-1,i+1)];
      const dx=next[0]-prev[0],dz=next[1]-prev[1],len=Math.hypot(dx,dz)||1,t=i/(line.length-1);
      const taper=.18+.82*Math.sin(t*Math.PI)**.45;
      for(const s of [-1,1]){
        pos.push(x+s*dz/len*thickness*taper,level+.018,z-s*dx/len*thickness*taper);
        side.push(s);age.push(t,phase,drift);
      }
      if(i<line.length-1){
        const k=offset+i*2;indices.push(k,k+1,k+2,k+1,k+2,k+3);
      }
    }
  }
  const cobble=washedStoneGeometry();
  for(const stone of rocks){
    if(Math.abs(stone.z-centre(stone.x))>width(stone.x)+.23)continue;
    const section=stoneWaterline(cobble,stone,level+.014);
    if(!section||section.width<.20)continue;
    const line=[];
    // Water compresses on the incoming side. It peels away into finer
    // filaments downstream, with an open gap between the two wakes.
    for(let i=0;i<=16;i++){
      const a=Math.PI*(.60+.85*i/16);
      line.push(section.point(a,.013+.006*Math.sin(2*a+stone.x)));
    }
    ribbon(line,.018+.014*r(),r()*TAU,.055);
    if(section.width>.63)for(const flank of [-1,1]){
      const wake=[],origin=section.point(flank*1.47,.016),reach=section.width*.5,phase=r()*TAU;
      for(let j=0;j<=11;j++){
        const t=j/11;
        wake.push([origin[0]+reach*t*2.56,origin[1]+flank*reach*(.29*t-.40*t*t)+.038*Math.sin(t*7.4+phase)*t]);
      }
      ribbon(wake,.016+.017*r(),phase,.33);
    }
  }
  cobble.dispose();
  // Short standing waves form in shallower reaches instead of arbitrary
  // flashes scattered uniformly over the water.
  for(let i=0;i<83;i++){
    const x=(r()-.5)*72,z=centre(x)+(r()-.5)*width(x)*1.48;
    const depth=level-channel.height(x,z);
    if(depth<.06||depth>.39||Math.sin(x*.70-z*.38)<.12)continue;
    const span=.08+.21*r(),line=[];
    for(let j=0;j<=6;j++){
      const u=(j/6-.5)*2;
      line.push([x+u*.18-span*.24*Math.cos(u*1.25),z+u*span]);
    }
    ribbon(line,.007+.008*r(),r()*TAU);
  }
  if(shore)for(let x=-37;x<37;x+=.74+r()*.73){
    const len=.42+.92*r(),line=[];
    for(let j=0;j<8;j++){
      const px=x+len*j/7;line.push([px,shore(px)+.39+.17*Math.sin(px*1.57)+.08*Math.sin(j*.71)]);
    }
    ribbon(line,.029+.041*r(),r()*TAU);
  }
  if(!pos.length)return ()=>{};
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('ribbonSide',new THREE.Float32BufferAttribute(side,1));g.setAttribute('pulse',new THREE.Float32BufferAttribute(age,3));g.setIndex(indices);
  const time={value:0},day={value:1};
  const mat=new THREE.ShaderMaterial({side:THREE.DoubleSide,transparent:true,depthWrite:false,fog:true,
    uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),waterTime:time,waterDay:day},
    vertexShader:`#include <fog_pars_vertex>
      attribute float ribbonSide;attribute vec3 pulse;varying float across;varying vec3 along;varying vec2 eddyAt;uniform float waterTime;
      void main(){across=ribbonSide;along=pulse;eddyAt=position.xz;vec3 p=position;p.z+=.012*sin(waterTime*1.35+p.x*3.2+pulse.y);
        vec4 mvPosition=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader:`#include <fog_pars_fragment>
      varying float across;varying vec3 along;varying vec2 eddyAt;uniform float waterTime;uniform float waterDay;
      float hashFoam(vec2 p){vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));h+=dot(h,h.yzx+19.19);return fract((h.x+h.y)*h.z);}
      float foamNoise(vec2 p){
        vec2 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hashFoam(cell),hashFoam(cell+vec2(1,0)),f.x),mix(hashFoam(cell+vec2(0,1)),hashFoam(cell+1.),f.x),f.y);
      }
      void main(){
        vec2 stream=eddyAt-vec2(waterTime*along.z,.017*sin(waterTime*.72+along.y));
        float pocket=foamNoise(stream*vec2(8.5,15.)+along.y);
        float fragment=foamNoise(stream*vec2(28.,31.)+vec2(2.17,4.81));
        float cover=smoothstep(.34,.83,pocket*.76+fragment*.42);
        vec2 grains=stream*75.,cell=floor(grains);
        vec2 centre=vec2(hashFoam(cell),hashFoam(cell+.37))*.46+.27;
        float bubble=length(fract(grains)-centre),radius=.17+.19*hashFoam(cell+3.1);
        float foot=length(fwidth(grains)),edge=clamp(.37*foot,.06,.27);
        float beads=1.-smoothstep(radius-edge,radius+edge,bubble);
        beads=mix(beads,.31,smoothstep(.7,1.55,foot));
        float bank=.14*sin(along.x*11.+along.y)+.28*(fragment-.5);
        float fringe=1.-smoothstep(.07,1.,abs(across-bank));
        float dissolve=smoothstep(0.,.07,along.x)*(1.-smoothstep(.62,1.,along.x));
        float opacity=fringe*dissolve*cover*(.17+.32*beads);
        gl_FragColor=vec4(vec3(.68,.77,.73)*waterDay,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`});
  const mesh=new THREE.Mesh(g,mat);mesh.name='stream-eddies';mesh.renderOrder=4;group.add(mesh);
  return (clock,light)=>{time.value=clock;day.value=light;};
}

export function createGardenWater(group,region,p,r,channel,rocks,trees=[]) {
  const pos=[],uv=[],normal=[],idx=[],colors=[],currents=[],{level,centre,width,height,shore}=channel;
  const obstructions=rocks.filter(s=>s.y+s.h>level-.16&&s.y-s.h<level);
  const deep=new THREE.Color(region==='highland'?'#385e5b':region==='coast'?'#3c706c':'#477c6e');
  const shallow=new THREE.Color(region==='highland'?'#8ba99b':region==='coast'?'#8ab4a1':'#89a580');
  const seaDeep=new THREE.Color('#37647d'),seaFoam=new THREE.Color('#7cafa3'),tone=new THREE.Color();
  function point(x,z,u,sea,coastFactor){
    const depth=clamp((level-height(x,z))/.86);
    tone.copy(sea?seaDeep:deep).lerp(sea?seaFoam:shallow,sea?coastFactor:(1-depth**.58)*.8);
    const variation=.97+.024*Math.sin(x*.96+z*1.91)+.018*Math.cos(z*.59-x*1.11);
    colors.push(tone.r*variation,tone.g*variation,tone.b*variation);
    normal.push(0,1,0);pos.push(x,level-(sea?.018:0),z);uv.push(sea?2+coastFactor:u,depth);
    let speed=0,turn=0;
    if(!sea)for(const s of obstructions){
      const dx=x-s.x,dz=z-s.z,size=s.r;
      if(dx< -1.8*size||dx>4.9*size||Math.abs(dz)>2.4*size)continue;
      const wing=Math.abs(dz)/(s.rz??size),trail=(dx-.85*size)/(2.10*size);
      const wash=Math.exp(-trail*trail-3.4*(wing-.98)**2);
      if(wash>speed){speed=wash;turn=Math.sign(dz)*wash*((dx<0?.65:.33)-.32*trail);}
    }
    currents.push(speed,turn);
  }
  function strip(samples,cols,draw){
    const start=pos.length/3;
    for(let j=0;j<samples;j++)for(let k=0;k<cols;k++){
      draw(j,k);
      if(j<samples-1&&k<cols-1){
        const a=start+j*cols+k,b=a+cols;idx.push(a,a+1,b,a+1,b+1,b);
      }
    }
  }
  strip(152,9,(j,k)=>{
    const x=-40+80*j/151,u=k/4-1,z=centre(x)+u*(width(x)+.90);
    point(x,z,u,false,0);
  });
  const riverIndices=idx.length;
  if(shore)strip(124,9,(j,k)=>{
    const x=-146+292*j/123,near=shore(x)+3.8,t=(8-k)/8;
    point(x,near-t*t*148,0,true,Math.exp(-t*t*12));
  });
  const geom=new THREE.BufferGeometry();
  for(const [key,data,n] of [['position',pos,3],['normal',normal,3],['color',colors,3],['uv',uv,2],['waterCurrent',currents,2]])geom.setAttribute(key,new THREE.Float32BufferAttribute(data,n));
  geom.setIndex(idx);geom.computeBoundingSphere();
  const {material,update,shading,skyLight,prepare}=flowingWaterMaterial(channel);
  const surfaces=createWaterSurfaces(group,geom,riverIndices,material,'water');
  let reflection;
  for(const surface of surfaces)surface.onBeforeRender=(renderer,scene)=>{
    if(!reflection){
      reflection=riverReflections(group,channel,trees,p);prepare(reflection);
      material.addEventListener('dispose',()=>reflection.dispose());
    }
    if(scene.fog)shading.value.copy(scene.fog.color);
    skyLight(scene);
  };
  streambed(group,r,channel);const foam=shorelineFoam(group,r,channel,rocks),weed=addBrookweed(group,channel,rocks,p.seed+481);
  const flow=(t,c,reduced)=>{foam(t,update(t,c));weed.update(t,reduced);};
  flow.frame=weed.frame;return flow;
}
