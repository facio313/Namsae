import * as THREE from 'three';
import {landscapeAtlas} from './landscape-atlas.js';
import {ForestFronds} from './forest-fronds.js';
import {VergePlants} from './wild-verge.js';
import {TAU,seeded} from './world-geometry.js';

const art=new URL('./art/woodland-floor.webp',import.meta.url);
const atlas=landscapeAtlas(art,'old oak leaves, oxalis, feathermoss and fallen wood',4);

export function woodlandFloor(group,trees,ground,usable,bank,seed) {
  const random=seeded(seed),pos=[],uv=[],normal=[],shade=[],habit=[],idx=[],low=[];
  const texture=atlas(),greens=new VergePlants(texture),ferns=new ForestFronds();let patches=0;
  // Attached to the local slope, these leaves cross the edge between soil and
  // grass in windrows. A curled edge catches light without hovering on a slope.
  function patch(x,z,len,w,angle,tile,tone,curl){
    const start=pos.length/3,ca=Math.cos(angle),sa=Math.sin(angle),tx=tile%2*.5,ty=tile<2?.5:0;
    const mirror=random()<.5,fallen=tile===0,keep=tile===2||patches++%2===0;
    for(let j=0;j<3;j++)for(let i=0;i<3;i++){
      const across=(i-1)*w,along=(j-1)*len;
      const px=x+ca*along-sa*across,pz=z+sa*along+ca*across;
      const y=ground(px,pz)+.017+curl*(.34+.66*Math.abs(j-1))*(.12+.60*Math.abs(i-1))+.003*Math.sin(x+z);
      pos.push(px,y,pz);uv.push(tx+.005+.49*(mirror?1.-i*.5:i*.5),ty+.005+.49*j*.5);
      const dx=(ground(px+.055,pz)-ground(px-.055,pz))/.11,dz=(ground(px,pz+.055)-ground(px,pz-.055))/.11;
      const n=Math.hypot(dx,1,dz);normal.push(-dx/n,1/n,-dz/n);
      const value=tone*(.93+.07*Math.abs(i-1));shade.push(value*(fallen?1.06:.93),value,value*(fallen?.88:.95));habit.push(tile);
      if(j<2&&i<2){
        const k=start+j*3+i,tri=[k,k+1,k+3,k+1,k+4,k+3];idx.push(...tri);if(keep)low.push(...tri);
      }
    }
  }
  function fern(x,z,h){
    const a=random()*TAU,n=4+Math.floor(random()*4);
    for(let j=0;j<n;j++){
      const reach=h*(.54+.42*random());
      ferns.add([x,ground(x,z)+.017,z],a+j*2.39996,reach,h*(.23+.18*random()),h*(.09+.22*random()),
        reach*(.19+.10*random()),h*(random()-.5)*.12,j%4===0?0:3,.63+.30*random(),3);
    }
  }
  for(const tree of trees){
    const {x,z,h,r}=tree;if(tree.pine||Math.hypot(x,z)>27||h<3.2)continue;
    const damp=bank(x,z)<5.8,fall=random()*TAU,near=Math.hypot(x,z)<17.5;
    // Most litter settles to one side of each trunk. Loose leaves and fern
    // runners break up its outer edge, with soil and moss visible between them.
    const core=r*.76+.24,reach=(near?2.32:1.99)*(damp?1.11:.95);
    const drifts=[];
    for(let j=0;j<(near?5:3);j++){
      const az=fall+(random()-.5)*TAU*.85,d=core+reach*(.12+.78*random());
      drifts.push([x+Math.cos(az)*d,z+Math.sin(az)*d,.20+.38*random()]);
    }
    for(let j=0;j<(near?35:16);j++){
      const [cx,cz,span]=drifts[j%drifts.length],az=random()*TAU,d=Math.sqrt(random())*span*(j%5===0?1.81:1);
      const xx=cx+Math.cos(az)*d,zz=cz+Math.sin(az)*d*.77;
      if(!usable(xx,zz))continue;
      const tile=j%8===0?3:j%5===0&&damp?2:0,len=(tile===3?.24+.27*random():tile===2?.13+.16*random():.11+.13*random())*(.84+.31*random());
      patch(xx,zz,len,len*(tile===3?.75:.69+.31*random()),fall+(random()-.5)*5,tile,.73+.34*random(),tile===2?.028:.014);
    }
    for(let j=0;j<(near?14:6);j++){
      const a=fall+(random()-.54)*TAU,rad=.27+reach*(.25+.93*random());
      const xx=x+Math.cos(a)*rad,zz=z+Math.sin(a)*rad;
      if(!usable(xx,zz))continue;
      if(j%4===0&&damp || j%7===0){fern(xx,zz,.32+.32*random());continue;}
      if(j%3===0){
        const radius=.14+random()*.14;
        patch(xx,zz,radius,radius*(.74+.24*random()),a,2,.60+.31*random(),.032);continue;
      }
      const scale=.115+.16*random();
      greens.tuft(xx,ground(xx,zz)-.008,zz,scale,scale*.48,a,1,.75+.32*random(),.10,[.89,.99,.77]);
    }
  }
  const g=new THREE.BufferGeometry();
  for(const [name,array,n] of [['position',pos,3],['uv',uv,2],['normal',normal,3],['color',shade,3],['floorHabit',habit,1]])g.setAttribute(name,new THREE.Float32BufferAttribute(array,n));
  g.setIndex(idx);g.computeBoundingSphere();
  const mat=new THREE.MeshLambertMaterial({map:texture,alphaTest:.30,side:THREE.DoubleSide,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const season={value:0},wet={value:0},snow={value:0};
  mat.userData.weather={weatherWet:wet,weatherSnow:snow,weatherRain:{value:0},weatherTime:{value:0},weatherSky:{value:new THREE.Color()}};
  mat.onBeforeCompile=s=>{
    Object.assign(s.uniforms,{litterSeason:season,litterWet:wet,litterSnow:snow});
    s.vertexShader='attribute float floorHabit;varying float forestMaterial;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nforestMaterial=floorHabit;');
    s.fragmentShader='varying float forestMaterial;uniform float litterSeason,litterWet,litterSnow;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        float humus=1.-step(.5,forestMaterial);
        diffuseColor.rgb*=1.-litterWet*(.12+.20*humus);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.16,1.02,.80),humus*litterSeason*.62);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.65,.64),litterSnow*(.55+.23*humus));`)
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
  };
  mat.customProgramCacheKey=()=>'woodland-litter-v1';
  const floor=new THREE.Mesh(g,mat),full=g.index,sparse=new THREE.BufferAttribute(new full.array.constructor(low),1);
  floor.name='woodland-litter';floor.receiveShadow=true;group.add(floor);
  floor.userData.setCanopySeason=id=>{season.value=id==='autumn'?1:0;};
  floor.userData.setSceneryLight=yes=>{const wanted=yes?sparse:full;if(g.index!==wanted){g.dispose();g.setIndex(wanted);}};
  const sprouts=greens.finish(group);
  if(ferns.sheets){
    const fronds=ferns.mesh();fronds.name='woodland-fern';fronds.receiveShadow=true;group.add(fronds);
    const fade={value:0},original=fronds.material.onBeforeCompile.bind(fronds.material);
    fronds.userData.setCanopySeason=id=>{fade.value=id==='winter'?1:id==='autumn'?.55:0;};
    fronds.material.onBeforeCompile=(shader,renderer)=>{
      original(shader,renderer);shader.uniforms.fernDormancy=fade;
      shader.fragmentShader='uniform float fernDormancy;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
        float lum=dot(diffuseColor.rgb,vec3(.27,.58,.15));diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.79,.93,.87),lum*vec3(1.10,.85,.54),fernDormancy*.85);`)
        .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
    };
    fronds.material.customProgramCacheKey=()=>'temperate-floor-fern-v1';
  }
  return sprouts;
}
