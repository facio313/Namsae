import * as THREE from 'three';
import {sharedSeedling} from './shared-seedling-3d.js';
import { HABITATS, habitatWater, poolRadius } from './world-habitats.js';
import { terrainHeight } from './world-terrain.js';
import { pick, seeded, TAU, Triangles } from './world-geometry.js';
import { growNursery, nurseryBorders } from './world-nursery.js';
import { tideGarden, tidalShore } from './world-tidegarden.js';
import { alpineGarden } from './world-alpine.js';
import { nurseryMistEntrance } from './world-nursery-mist.js';

export function makeHabitat(group,scenery,region,seed){
  const site=HABITATS[region],random=seeded(seed);
  const local=new THREE.Group();local.name=site.id;local.position.set(site.cx,0,site.cz);group.add(local);
  const detail=new Triangles(),walls=[],timers=[],cameraViews=[];
  const height=(u,v)=>terrainHeight(region,site.cx+u,site.cz+v);
  function block(x,z,w,d,yaw=0){
    walls.push({x,z,w:w*.5+.15,d:d*.5+.15,c:Math.cos(yaw),s:Math.sin(yaw)});
  }
  const toolkit={site,region,s:scenery,local,detail,r:random,height,block,timers,cameraViews};
  scenery.frame(site.cx,0,site.cz,0,()=>{
    if(site.pool)gardenPool(toolkit);
    if(region==='meadow') {growNursery(toolkit);nurseryBorders(toolkit);nurseryMistEntrance(toolkit);}
    else if(region==='coast') {tideGarden(toolkit);tidalShore(toolkit);}
    else alpineGarden(toolkit);
  });
  const seedling=sharedSeedling(toolkit);
  detail.mesh(local,{name:site.id+'-details',cast:false,receive:true});
  return {
    landmark:{id:site.id,...site.pin},seedling,
    canWalk(x,z){
      if(habitatWater(region,x,z))return false;
      const u=x-site.cx,v=z-site.cz;
      if(Math.abs(u)>site.rx*1.25 || Math.abs(v)>site.rz*1.25)return true;
      for(const b of walls){
        const dx=u-b.x,dz=v-b.z;
        if(Math.abs(dx*b.c-dz*b.s)<b.w && Math.abs(dx*b.s+dz*b.c)<b.d)return false;
      }
      return true;
    },
    update(t,c,reduced){for(const timer of timers)timer(t,c,reduced);},
    frameCamera(camera){for(const frame of cameraViews)frame(camera);},
  };
}

function gardenPool({site,region,s,local,r,height,timers}){
  const p=site.pool,vertices=[],colors=[],cy=p.y,shore=region==='coast',n=46;
  const deep=new THREE.Color(shore?'#448d8d':'#6c9b82'),pale=new THREE.Color(shore?'#8fb7a3':'#9cb69b');
  for(let k=0;k<n;k++) {
    const ring=[];
    for(let step=0;step<2;step++){
      const a=(k+step)/n*TAU, ca=Math.cos(a),sa=Math.sin(a);
      const x=ca*p.rx,z=sa*p.rz;
      const rr=1.12/poolRadius(site,site.cx+p.x+x,site.cz+p.z+z);
      ring.push([p.x+rr*x,cy,p.z+rr*z]);
    }
    vertices.push(p.x,cy,p.z,...ring[1],...ring[0]);colors.push(deep.r,deep.g,deep.b,pale.r,pale.g,pale.b,pale.r,pale.g,pale.b);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();
  const water=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:shore?.73:.72,roughness:.42,side:THREE.DoubleSide,depthWrite:false}));
  water.name=site.id+'-pool';local.add(water);
  const uniform={value:0};
  water.material.onBeforeCompile=shader=>{
    shader.uniforms.poolClock=uniform;
    shader.vertexShader='varying vec2 poolXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npoolXZ=position.xz;');
    shader.fragmentShader='varying vec2 poolXZ;uniform float poolClock;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 uv=poolXZ-vec2(${p.x.toFixed(2)},${p.z.toFixed(2)});
      float ripple=sin(length(uv-vec2(-.46,-.29))*19.-poolClock*1.75)+.42*sin(uv.y*21.+uv.x*6.+poolClock*.67);
      float glint=smoothstep(.96,1.38,ripple)*(.4+.6*smoothstep(.17,.94,dot(uv,uv)));
      diffuseColor.rgb+=vec3(.075,.095,.076)*glint;`);
  };
  water.material.customProgramCacheKey=()=>site.id+'-ripples';
  timers.push(t=>{uniform.value=t;water.position.y=shore?.021*Math.sin(t*.23):0;});
  const stones=shore?['#657875','#788882','#8b9690','#9ca59a']:['#7c8672','#8e9980','#9b9d84','#a8ac92'];
  for(let i=0;i<31;i++){
    const a=i/31*TAU+(r()-.5)*.068,q=.91+r()*.12;
    const x=p.x+Math.cos(a)*p.rx*q,z=p.z+Math.sin(a)*p.rz*q;
    const size=(shore?.25:.18)+r()*(shore?.30:.23),y=height(x,z);
    s.part('rock',x,y+size*.18,z,size,size*(.46+r()*.25),size*(.70+r()*.38),pick(stones,r),r()*.27,a,r()*.23);
    if(i%3===0 && !shore)s.part('rock',x+.012,y+size*.39,z+.016,size*.84,size*.33,size*.76,'#879361',.03,a);
  }
  for(let i=0;i<41;i++){
    const a=r()*TAU,q=Math.sqrt(r())*.76,x=p.x+Math.cos(a)*p.rx*q,z=p.z+Math.sin(a)*p.rz*q;
    const size=.04+r()*.11;
    s.part('rock',x,height(x,z)+size*.38,z,size,size*.44,size*.81,pick(stones,r),0,a);
  }
}
