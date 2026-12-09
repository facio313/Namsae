import * as THREE from 'three';
import {landscapeAtlas} from './landscape-atlas.js';
import {surfaceMap} from './surface-maps.js';
import {clamp,seeded,smooth,TAU} from './world-geometry.js';

const slices=6,perSlice=28,spokes=slices*perSlice,rows=44,start=26,spacing=1.8;
export const valleyFoliage=landscapeAtlas(new URL('./art/valley-treeline.webp',import.meta.url),'골짜기의 참나무·자작나무·버들·서어나무');
export const valleyWinterLimbs=landscapeAtlas(new URL('./art/bare-treeline.webp',import.meta.url),'잎이 진 골짜기의 겨울 가지');
const cache=new Map();
const slopeGradients=new Map();
const pasture=new THREE.Color('#a0a16f'),gorse=new THREE.Color('#b0a475'),coppice=new THREE.Color('#546d4e');
const streamwood=new THREE.Color('#5d7865'),stone=new THREE.Color('#8e9486'),tone=new THREE.Color();
const coastalEdge=(x,z)=>z+19.8+4.5*Math.sin(x*.092)-1.86*Math.cos(x*.18)+2.4*Math.sin(x*.039);

function hills(region,x,z){
  const coast=region==='coast',r=Math.hypot(x,z),a=Math.atan2(z,x),delta=coast?1.34:0;
  const interior=smooth(28.5,36,r);
  const creek=z+10+3.2*Math.sin(x*.074)+3.5*Math.sin(x*.118+.63);
  const tributary=z-.48*x-7.2-3.7*Math.sin(x*.12+.82);
  const wetCourse=Math.max(Math.exp(-creek*creek/46),.78*Math.exp(-tributary*tributary/41));
  let hill=-2.0+1.7*interior;
  for(let k=0;k<3;k++){
    const u=a+delta+k*1.48;
    const crest=[43,60,82][k]+[4.9,6.4,8.7][k]*(.80*Math.sin(3*u+.45)+.52*Math.cos(5*u))+
      2.05*Math.cos(8*u+.84*Math.sin(2*u)),side=r-crest;
    const breadth=(side<0?[12.8,15.9,22.1]:[11.1,15.0,20.6])[k];
    const arc=side/breadth,shape=Math.exp(-1.8*arc*arc);
    const prom=.85+.27*Math.sin(2*u-.58)+.23*Math.cos(5*u+.39)+.155*Math.cos(9*u+1.22);
    // Small folding ridges empty into winding tributary valleys on each side.
    const fold=Math.abs(Math.sin(9*u+.148*side+.67*Math.sin(3*u)+.27*Math.cos(16*u)));
    const erosion=(1-fold)**2*(.27+.12*smooth(0,12,Math.abs(side)));
    hill+=[5.05,8.6,13.9][k]*shape*prom*(1.-erosion)*(1.-wetCourse*(k===0?.65:k===1?.43:.24));
  }
  hill+=interior*(.36*Math.sin(x*.29+.81*Math.sin(z*.16))+.38*Math.cos(z*.23-.18*x));
  return coast?-2.25+(hill+2.25)*smooth(-5.2,12,coastalEdge(x,z)):hill;
}
function habitat(x,z,dx,dz,region){
  const coast=region==='coast',creek=z+10+3.2*Math.sin(x*.074)+3.5*Math.sin(x*.118+.63);
  const damp=1-smooth(1.,11.,Math.abs(creek));
  const patch=.49+.22*Math.sin(.18*x+.92*Math.sin(.13*z))+.16*Math.sin(.23*z-.081*x)+.11*Math.cos(.39*x+.13*z);
  const slope=Math.hypot(dx,dz);
  return {grove:smooth(.23,.77,patch+damp*.19+dz*.15-dx*.04),damp,slope,
    scarp:clamp(smooth(coast?.31:.52,1.34,slope)*(.47+.47*patch)+(coast?.52*(1-smooth(2,11,coastalEdge(x,z))):0)),patch};
}

function profile(region){
  let grid=cache.get(region);if(grid)return grid;
  grid=new Float32Array((rows+1)*spokes);
  for(let j=0;j<=rows;j++)for(let i=0;i<spokes;i++){
    const r=start+spacing*j,a=i*TAU/spokes;
    grid[j*spokes+i]=hills(region,r*Math.cos(a),r*Math.sin(a));
  }
  cache.set(region,grid);return grid;
}

// Sample the drawn triangular surface, including its chords. Trees and water
// silhouettes share this height in either scenery setting.
export function valleyGroundAt(region,x,z,light=false){
  if(region!=='meadow'&&region!=='coast')return null;
  const r=Math.hypot(x,z);if(r<start||r>start+rows*spacing)return null;
  const grid=profile(region),step=light?2:1,da=step*TAU/spokes,a=(Math.atan2(z,x)+TAU)%TAU;
  const i=Math.min(spokes-step,Math.floor(a/da)*step),next=(i+step)%spokes,offset=a-i*TAU/spokes;
  const along=r*Math.sin(offset)/Math.sin(da),rad=along+r*Math.sin(da-offset)/Math.sin(da);
  const j=clamp(Math.floor((rad-start)/(spacing*step))*step,0,rows-step);
  const inner=start+spacing*j,outer=inner+spacing*step,v=clamp((rad-inner)/(spacing*step));
  const A=grid[j*spokes+i],B=grid[j*spokes+next],C=grid[(j+step)*spokes+i],D=grid[(j+step)*spokes+next];
  const u=along/inner;if(u+v<=1)return A+(B-A)*u+(C-A)*v;
  const d=(along-(1-v)*inner)/outer;return B*(1-v)+C*(v-d)+D*d;
}

function mesh(root,name,material,pos,norm,col,idx,low,uv,coarse){
  if(!idx.length)return;
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  if(uv)geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeBoundingSphere();geo.computeBoundingBox();
  const full=geo.index,lite=new THREE.Uint16BufferAttribute(low,1),hi=geo.attributes.position,lo=coarse?new THREE.Float32BufferAttribute(coarse,3):hi;
  const item=new THREE.Mesh(geo,material);item.name=name;root.add(item);
  item.userData.setSceneryLight=on=>{
    const next=on?lite:full;if(next===geo.index)return;
    geo.dispose();geo.setIndex(next);if(hi!==lo)geo.setAttribute('position',on?lo:hi);
  };
  return item;
}
function slope(root,region,sector,material){
  const pos=[],norm=[],col=[],hab=[],grid=profile(region),coast=region==='coast';
  // Both coastal paths reuse the same ridge as the garden. Preserve its exact
  // derivatives between visits, so the normal, habitat and dry stone colours
  // still use the same analytical surface.
  let gradients=slopeGradients.get(region);
  if(!gradients){gradients=new Array(slices);slopeGradients.set(region,gradients);}
  const cached=gradients[sector];const samples=cached??new Float64Array((rows+1)*(perSlice+1)*2);
  let sample=0;
  for(let j=0;j<=rows;j++)for(let i=0;i<=perSlice;i++){
    const n=sector*perSlice+i,a=n*TAU/spokes,r=start+spacing*j;
    const x=r*Math.cos(a),z=r*Math.sin(a),y=grid[j*spokes+n%spokes];
    if(!cached){
      samples[sample]=(hills(region,x+.47,z)-hills(region,x-.47,z))/.94;
      samples[sample+1]=(hills(region,x,z+.47)-hills(region,x,z-.47))/.94;
    }
    const dx=samples[sample++],dz=samples[sample++],m=habitat(x,z,dx,dz,region),len=Math.hypot(dx,1,dz);
    pos.push(x,y,z);norm.push(-dx/len,1/len,-dz/len);
    tone.copy(coast?gorse:pasture).lerp(coppice,.79*m.grove).lerp(streamwood,.45*m.damp).lerp(stone,.81*m.scarp);
    tone.multiplyScalar(.84+.18*m.patch+.105*Math.sin(x*.46+z*.12+y*.91)*m.scarp);
    col.push(tone.r,tone.g,tone.b);hab.push(m.grove,m.scarp,clamp(.63+dz*.17+dx*.1-.19*m.slope));
  }
  gradients[sector]=samples;
  const index=step=>{
    const out=[];for(let j=0;j<rows;j+=step)for(let i=0;i<perSlice;i+=step){
      const a=j*(perSlice+1)+i,b=a+step,c=a+step*(perSlice+1),d=c+step;
      if(coast&&Math.max(pos[a*3+1],pos[b*3+1],pos[c*3+1],pos[d*3+1])< -1.41)continue;
      out.push(a,b,c,b,d,c);
    }return out;
  };
  const item=mesh(root,'valley-range',material,pos,norm,col,index(1),index(2));
  if(item)item.geometry.setAttribute('slopeHabitat',new THREE.Float32BufferAttribute(hab,3));
}
function groves(root,region,sector,material){
  const coast=region==='coast',rand=seeded((coast?8239:27957)+sector*941),pos=[],coarse=[],norm=[],col=[],uv=[],idx=[],light=[];
  for(let stand=0;stand<110;stand++){
    const a=(sector+rand())*TAU/slices,r=33+47*rand(),cx=r*Math.cos(a),cz=r*Math.sin(a);
    const slopeX=(hills(region,cx+.74,cz)-hills(region,cx-.74,cz))/1.48;
    const slopeZ=(hills(region,cx,cz+.74)-hills(region,cx,cz-.74))/1.48;
    const land=habitat(cx,cz,slopeX,slopeZ,region);
    if(coast&&coastalEdge(cx,cz)<4||land.scarp>.66||rand()>.24+.76*land.grove)continue;
    const count=3+Math.floor(rand()*13),width=1.25+rand()*3.4,aspect=.40+.40*rand(),theta=rand()*TAU;
    const primary=land.damp>.66?2:coast&&coastalEdge(cx,cz)<21?3:rand()<.32?1:0;
    for(let t=0;t<count;t++){
      const dist=Math.sqrt(rand())*width,phi=rand()*TAU;
      const x=cx+dist*(Math.cos(phi)*Math.cos(theta)-aspect*Math.sin(phi)*Math.sin(theta));
      const z=cz+dist*(Math.cos(phi)*Math.sin(theta)+aspect*Math.sin(phi)*Math.cos(theta));
      const y=valleyGroundAt(region,x,z);if(y==null||y<.58||coast&&coastalEdge(x,z)<3.8)continue;
      const kind=rand()<.80?primary:land.damp>.47?2:rand()<.65?0:1;
      const height=(1.55+2.05*rand())*(.80+.46*land.grove)*(1-.17*dist/width);
      const half=height*[.61,.40,.57,.68][kind]*(.85+.25*rand());
      const view=Math.atan2(z,x)+Math.PI/2+(rand()-.5)*.50,ex=Math.cos(view)*half,ez=Math.sin(view)*half;
      const highY=y-.083,lowY=valleyGroundAt(region,x,z,true)-.083;
      for(const [target,base] of [[pos,highY],[coarse,lowY]])target.push(x-ex,base,z-ez,x+ex,base,z+ez,x+ex,base+height,z+ez,x-ex,base+height,z-ez);
      const k=pos.length/3-4,shade=.86+.26*rand(),factor=kind===1?1.04:.91;
      for(let corner=0;corner<4;corner++){
        norm.push(-Math.cos(a)*.32,.946,-Math.sin(a)*.32);const s=shade*(corner<2?.88:1.15);
        col.push(s*factor,s*(kind===2?1.02:1.),s*(kind===2?1.02:.89));
      }
      const u=(kind%2)*.5,v=kind<2?.5:0,mirror=rand()<.5;
      const left=u+(mirror?.496:.004),right=u+(mirror?.004:.496);
      uv.push(left,v+.008,right,v+.008,right,v+.499,left,v+.499);
      idx.push(k,k+1,k+2,k,k+2,k+3);if(t%2===0)light.push(k,k+1,k+2,k,k+2,k+3);
    }
  }
  mesh(root,'valley-copse',material,pos,norm,col,idx,light,uv,coarse);
}

export function addValleyRanges(parent,region){
  const season={value:0},wet={weatherWet:{value:0},weatherSnow:{value:0},weatherRain:{value:0},weatherTime:{value:0},weatherSky:{value:new THREE.Color()}};
  const land=new THREE.MeshLambertMaterial({vertexColors:true});land.userData.weather=wet;
  const turf=surfaceMap('moor'),rock=surfaceMap('stone');
  land.onBeforeCompile=s=>{
    Object.assign(s.uniforms,wet,{valleySeason:season});if(turf&&rock)Object.assign(s.uniforms,{farTurf:{value:turf},farStone:{value:rock}});
    s.vertexShader='attribute vec3 slopeHabitat;varying vec3 slopeCover,slopePoint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nslopeCover=slopeHabitat;slopePoint=position;');
    s.fragmentShader='varying vec3 slopeCover,slopePoint;uniform float valleySeason,weatherSnow,weatherWet;\n'+(turf&&rock?'uniform sampler2D farTurf,farStone;\n':'')+s.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 p=slopePoint;float grain=0.;
      ${turf&&rock?`vec3 meadowTone=texture2D(farTurf,p.xz*.21).rgb,stoneTone=texture2D(farStone,vec2(p.x*.19-p.z*.12,p.y*.19+p.z*.1)).rgb;
        grain=mix(clamp((dot(meadowTone,vec3(.23,.64,.13))-.14)*3.75,-.27,.46),clamp((dot(stoneTone,vec3(.23,.64,.13))-.34)*1.96,-.27,.41),slopeCover.y);
        diffuseColor.rgb*=1.+grain;`:''}
      float autumn=float(valleySeason==2.);diffuseColor.rgb*=vec3(1.+autumn*(.25+.32*slopeCover.x),1.-.037*autumn,1.-.22*autumn);
      diffuseColor.rgb*=1.-weatherWet*(.13+.12*slopeCover.x);
      float cover=max(weatherSnow,float(valleySeason>2.5)*.31);
      float ice=smoothstep(.39,.91,cover*(.51+slopeCover.z*.57)+grain*.27);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.57,.65,.65)*(.95+grain*.42),ice*.88);`);
  };
  land.customProgramCacheKey=()=>'valley-slope-v1';
  const leaf=valleyFoliage(),wood=new THREE.MeshLambertMaterial({vertexColors:true,map:leaf,alphaTest:.23,side:THREE.DoubleSide});
  wood.onBeforeCompile=s=>{
    s.uniforms.valleySeason=season;
    s.fragmentShader='uniform float valleySeason;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
       float leaves=clamp((diffuseColor.g-diffuseColor.b)*5.2,0.,1.);
       float red=dot(diffuseColor.rgb,vec3(.27,.63,.10));float gold=fract(floor(vMapUv.x*2.)*.49+floor(vMapUv.y*2.)*.32);
       if(valleySeason==2.)diffuseColor.rgb=mix(diffuseColor.rgb,red*mix(vec3(1.54,.88,.31),vec3(1.39,1.17,.38),gold),leaves*.89);
       if(valleySeason==1.)diffuseColor.rgb*=vec3(.94,1.08,.98);`);
  };wood.customProgramCacheKey=()=>'valley-deciduous-v1';
  const group=new THREE.Group();group.name=region==='coast'?'파도곶 해풍림과 언덕':'이슬골 여울과 참나무 골짜기';
  group.userData.setCanopySeason=id=>{season.value=id==='winter'?3:id==='autumn'?2:id==='summer'?1:0;wood.map=id==='winter'?valleyWinterLimbs():leaf;};
  parent.add(group);for(let i=0;i<slices;i++){slope(group,region,i,land);groves(group,region,i,wood);}
}
