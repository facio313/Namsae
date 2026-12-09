import * as THREE from 'three';
import {washedStoneGeometry} from './river-stones.js';
import {stoneWaterline} from './stone-waterline.js';
import {seeded,TAU} from './world-geometry.js';
import {surfaceMap} from './surface-maps.js';

const riverMinerals={
  estuary:['#a9a48a','#c0b49a','#807e6d','#a2a392','#b9ada0'],
  pass:['#b7b2a2','#89948c','#a7a999','#8c8d86','#b9b9a8'],
  headland:['#a59c8c','#81837c','#989990','#aaa392','#84918a']
};

// Ground triangles near a cut bank differ noticeably from the continuous
// height function. Bin the handful of triangles under the stream so the stones
// actually rest on the visible bed, including where the steep shelves meet it.
function riverFloor(group,field){
  const geometry=group.getObjectByName('valley-ground')?.geometry;
  if(!geometry)return field.land;
  const position=geometry.attributes.position,index=geometry.index,bins=new Map();
  const bucket=(x,z)=>Math.floor(x*.5)+Math.floor(z*.5)*128;
  for(let face=0;face<index.count;face+=3){
    const a=index.getX(face),ax=position.getX(a),az=position.getZ(a);
    if(Math.abs(ax)>34||Math.abs(az-field.creekZ(ax))>field.creekWidth(ax)+2.2)continue;
    const b=index.getX(face+1),c=index.getX(face+2),bx=position.getX(b),bz=position.getZ(b),cx=position.getX(c),cz=position.getZ(c);
    const triangle=[ax,az,position.getY(a),bx-ax,bz-az,position.getY(b)-position.getY(a),cx-ax,cz-az,position.getY(c)-position.getY(a)];
    for(let i=Math.floor(Math.min(ax,bx,cx)*.5);i<=Math.floor(Math.max(ax,bx,cx)*.5);i++){
      for(let j=Math.floor(Math.min(az,bz,cz)*.5);j<=Math.floor(Math.max(az,bz,cz)*.5);j++){
        const key=i+j*128,bin=bins.get(key);if(bin)bin.push(triangle);else bins.set(key,[triangle]);
      }
    }
  }
  return(x,z)=>{
    const bin=bins.get(bucket(x,z));
    if(bin)for(const [ax,az,ay,bx,bz,by,cx,cz,cy] of bin){
      const dx=x-ax,dz=z-az,det=bx*cz-bz*cx;
      const u=(dx*cz-dz*cx)/det,v=(bx*dz-bz*dx)/det;
      if(u>=-.00001&&v>=-.00001&&u+v<=1.00001)return ay+u*by+v*cy;
    }
    return field.land(x,z);
  };
}

export function addTrailRiverbed(group,field){
  const random=seeded(field.spec.seed+9381),colors=riverMinerals[field.spec.id];
  const boulders=[],pebbles=[],eddies=[],shape=washedStoneGeometry(7,true);
  const matrix=new THREE.Matrix4(),pos=new THREE.Vector3(),rot=new THREE.Quaternion(),scale=new THREE.Vector3(),euler=new THREE.Euler();
  const span=field.creekWidth,centre=field.creekZ,floor=riverFloor(group,field);
  function settle(x,z,size,large){
    const surface=field.water(x),land=floor(x,z);
    if(land>surface-.045||field.coastal&&field.seaDistance(x,z)>.18)return;
    if(Math.abs(x-field.bridge.x)<field.bridge.width*.5+.26&&large)return;
    const a=random()*TAU,stretch=.62+.36*random(),h=size*(large?.70+.37*random():.31+.43*random());
    const slope=(floor(x+size*.60,z)-floor(x-size*.60,z))/(1.2*size);
    const cross=(floor(x,z+size*.60)-floor(x,z-size*.60))/(1.2*size);
    if(Math.hypot(slope,cross)>.91)return;
    const y=land+h*(large?.17:.15),pitch=-cross*.74+(random()-.5)*.24,roll=slope*.71+(random()-.5)*.23;
    pos.set(x,y,z);rot.setFromEuler(euler.set(pitch,a,roll));scale.set(size,h,size*stretch);
    const row={matrix:matrix.compose(pos,rot,scale).clone(),level:surface,color:colors[Math.floor(random()*colors.length)]};
    (large?boulders:pebbles).push(row);
    if(large&&y+h*.94>surface){
      const line=stoneWaterline(shape,{x,y,z,pitch,yaw:a,roll,r:size,h:h*.79,rz:size*stretch},surface,'XYZ');
      // A narrow exposed tip can span the channel-facing axis without
      // presenting a face to the current. Only a real obstacle leaves a wake.
      if(line&&line.width>.12&&line.point(0)[0]-line.point(Math.PI)[0]>.06)eddies.push({x,z,waterline:line});
    }
  }
  // A few blocks stranded in the faster reaches divide the flow. Small gravel
  // collects in uneven shoals along their quieter flanks and in inside bends.
  for(let reach=0;reach<26;reach++){
    const x=-30+(reach+.4+random()*.52)*60/26,side=random()<.5?-1:1;
    const z=centre(x)+side*span(x)*(.24+.40*random()),fast=field.spec.id!=='estuary';
    if(fast?reach%2===0:reach%4===1){
      const size=(fast?.58:.34)+random()*(fast?.59:.38);settle(x,z,size,true);
      if(random()<.61)settle(x+size*.78,z-side*size*.42,size*.55,true);
    }
    const n=10+Math.floor(random()*14),spread=.61+random()*.78;
    for(let j=0;j<n;j++){
      const a=random()*TAU,d=Math.sqrt(random());
      const xx=x+Math.cos(a)*d*spread*1.67,zz=z+Math.sin(a)*d*spread*.84;
      settle(xx,zz,(.072+.20*random()**1.8)*(fast?1:.86),false);
    }
  }
  for(let i=pebbles.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pebbles[i],pebbles[j]]=[pebbles[j],pebbles[i]];}
  const rows=boulders.concat(pebbles);
  if(!rows.length){shape.dispose();return eddies;}
  const water=new Float32Array(rows.length);
  for(let i=0;i<rows.length;i++)water[i]=rows[i].level;
  shape.setAttribute('waterHeight',new THREE.InstancedBufferAttribute(water,1));
  const stone=surfaceMap('stone'),mat=new THREE.MeshStandardMaterial({roughness:.79});
  mat.onBeforeCompile=shader=>{
    if(stone)shader.uniforms.trailMineral={value:stone};
    shader.vertexShader='attribute float waterHeight;varying vec3 cobblePoint;varying float cobbleDepth;\n'+shader.vertexShader
      .replace('#include <project_vertex>','#include <project_vertex>\n cobblePoint=(instanceMatrix*vec4(position,1.)).xyz; cobbleDepth=waterHeight-cobblePoint.y;');
    shader.fragmentShader=(stone?'uniform sampler2D trailMineral;\n':'')+'varying vec3 cobblePoint;varying float cobbleDepth;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec3 p=cobblePoint;
        float vein=p.x*6.1+p.y*19.2-p.z*4.5+1.6*sin(p.x*3.37+p.z*2.86);
        float quartz=smoothstep(.86,.984,sin(vein))*(1.-smoothstep(.36,1.45,fwidth(vein)));
        ${stone?`vec2 rockUV=vec2(p.x+.34*p.z,p.z*.78+p.y*.61);
        vec3 mineral=texture2D(trailMineral,rockUV*.93).rgb;
        diffuseColor.rgb*=clamp(.52+2.15*dot(mineral,vec3(.23,.66,.11)),.59,1.48);`:''}
        diffuseColor.rgb+=vec3(.048,.043,.034)*quartz;
        float wet=smoothstep(-.12,.025,cobbleDepth+.013*sin(p.x*3.2+p.z*4.1));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.65,.72,.74),wet);`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.86,.49,wet);');
  };
  mat.customProgramCacheKey=()=>'walking-river-gravel-v1';
  const mesh=new THREE.InstancedMesh(shape,mat,rows.length),ink=new THREE.Color();
  rows.forEach((row,i)=>{mesh.setMatrixAt(i,row.matrix);mesh.setColorAt(i,ink.set(row.color));});
  mesh.computeBoundingSphere();mesh.name='streambed-gravel';mesh.receiveShadow=true;
  mesh.userData.setSceneryLight=small=>{mesh.count=small?boulders.length+Math.ceil(pebbles.length*.56):rows.length;};
  group.add(mesh);return eddies;
}
