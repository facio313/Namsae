import * as THREE from 'three';
import {TissueForm,indexGrid} from './tissue-form.js';
import {point,randomSource} from './model-form.js';
import {gridNormals} from './botanical-detail.js';
import {plantedBatch} from './habitat-plant-batch.js';
import {landscapeAtlas} from './landscape-atlas.js';

const plate=landscapeAtlas(new URL('./art/coastal-plant-tissues.webp',import.meta.url),'갯배추의 잎맥과 꽃잎, 퉁퉁마디류의 마디 표피',4);
const tau=2*Math.PI,ink=new THREE.Color(),up=point(0,1,0);
const widthAt=[.032,.10,.23,.39,.63,.66,.81,.74,.91,.79,.99,.91,.84,.87,.70,.69,.59,.42,.40,.19,.015];
function kaleBlade(f,root,a,len,width,rise,seed,detailed,young){
  const r=randomSource(seed),phase=r()*tau,roll=(r()-.5)*.61,sidePush=(r()-.5)*.18;
  const first=f.positions.length/3,rows=detailed?28:12,sides=detailed?[-1,-.82,-.55,-.27,0,.27,.55,.82,1]:[-1,-.48,0,.48,1],uv=[];
  const dx=Math.cos(a),dz=Math.sin(a),tone=ink.set(young?'#98adaa':r()>.54?'#78938c':'#839f94').clone();
  for(let j=0;j<=rows;j++){
    const t=j/rows,i=t*(widthAt.length-1),k=Math.floor(i),w=widthAt[k]+(widthAt[Math.min(k+1,widthAt.length-1)]-widthAt[k])*(i-k);
    const belly=Math.sin(Math.PI*t);
    for(const s of sides){
      const rib=Math.abs(s),wave=Math.sin(t*31.2+(s<0?.61:2.2)+phase),wave2=Math.sin(t*56.2+phase+s*.65);
      const spread=s*width*w*(1.+.155*wave*rib+.047*wave2*rib);
      const fold=spread*(.21*roll+.69*Math.sin(t*4.87+phase)*rib);
      const along=len*t-.14*len*rib**2*w+.022*len*wave*rib*belly;
      const drift=sidePush*len*t*t+.026*len*Math.sin(t*5+phase)*belly;
      const y=rise*t+len*.24*belly+fold+width*w*(rib**2*(.18+.26*wave)-.19*rib)+len*.040*wave2*rib**3*belly;
      f.positions.push(root.x+dx*along-dz*(spread+drift),root.y+y,root.z+dz*along+dx*(spread+drift));
      const pale=.065*Math.exp(-26*rib)*belly+.032*Math.max(0,wave)*rib;
      f.colors.push(tone.r*(1.+pale)+pale*.39,tone.g+pale*.36,tone.b+pale*.23);
      uv.push(.5+.485*s,t);
    }
  }
  gridNormals(f,first,rows,sides.length);indexGrid(f,first,rows,sides.length);f.tissue(first,r()>.84?1:0,uv);
}
function kale(seed,detailed){
  const r=randomSource(seed),f=new TissueForm(),n=10,angle=r()*tau;
  // Outer petioles lie along the shingle. Short, folded new leaves emerge
  // from the same fleshy crown, with a pale rib continuous into each blade.
  for(let i=0;i<n;i++){
    const young=i>6,t=i/(n-1),a=angle+i*2.39996+.17*r(),len=(.29+.10*r())*(1-.48*t);
    const section=len*(.35+.17*r()),root=point(.013*Math.cos(a),.017+.027*t,.013*Math.sin(a));
    const petiole=root.clone().add(point(section*Math.cos(a),section*(.43+.75*t),section*Math.sin(a)));
    f.stem(root,petiole,len*.046,len*.024,young?'#aebc9b':'#93a182',detailed?7:5);
    kaleBlade(f,petiole,a,len,len*(.32+.12*r()),len*(-.09+.65*t),seed+i*983+17,detailed,young);
  }
  return f.geometry();
}
function jointedSpike(f,from,axis,rad,count,az,tone,seed,detailed){
  const r=randomSource(seed),side=point(Math.cos(az),0,Math.sin(az));side.addScaledVector(axis,-side.dot(axis)/axis.lengthSq()).normalize();
  const cross=axis.clone().normalize().cross(side).normalize(),rings=detailed?[[0,.58],[.13,.74],[.63,.95],[.91,1],[1,.76]]:[[0,.56],[.80,.98],[1,.76]];
  const sides=detailed?7:5,curve=(r()-.5)*.13,tip=from.clone().add(axis).addScaledVector(side,curve*axis.length());
  for(let j=0;j<count;j++){
    const first=f.positions.length/3,uv=[],phase=az+j*Math.PI*.5,green=ink.set(tone).clone();
    for(const [s,swelling] of rings){
      const t=(j+s)/count,center=from.clone().addScaledVector(axis,t).addScaledVector(side,curve*axis.length()*t*t);
      const envelope=(1.-.54*t)*(.93+.07*Math.sin(j*2.7+az))*(j===count-1?1-.76*s*s:1.);
      for(let k=0;k<=sides;k++){
        const a=k/sides*tau,norm=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(cross,Math.sin(a));
        const rr=rad*swelling*envelope*(1.+.045*Math.cos(2*a+phase));
        const p=center.clone().addScaledVector(norm,rr).addScaledVector(up,s>.78?rad*.22*Math.cos(2*a+phase):0);
        f.positions.push(...p.toArray());f.normals.push(...norm.toArray());
        const toneScale=.87+.12*s+.035*Math.cos(2*a+.2)*s,edge=s>.86?.042:0;
        f.colors.push(green.r*toneScale+edge*.51,green.g*toneScale+edge*.47,green.b*toneScale+edge*.33);
        uv.push(k/sides,(s+.02)/1.04);
      }
    }
    indexGrid(f,first,rings.length-1,sides+1);f.tissue(first,2,uv);
  }
  return tip;
}
function glasswort(seed,detailed){
  const r=randomSource(seed),f=new TissueForm(),baseAngle=r()*tau;
  for(let j=0;j<4;j++){
    const a=baseAngle+j*2.4,h=.19+.12*r(),lean=j===0?.024:.06+.054*r(),base=point(.010*Math.cos(a),0,.010*Math.sin(a));
    const ax=point(Math.cos(a)*lean,h,Math.sin(a)*lean);
    jointedSpike(f,base,ax,.009+.003*r(),7,a,'#76985d',seed+j*70,detailed);
    for(let k=0;k<3;k++)for(const hand of [-1,1]){
      const t=.23+.21*k,az=a+(k%2?.13:1.54)+(hand<0?Math.PI:0),w=(.028+.046*r())*(1.-.14*k);
      const at=base.clone().addScaledVector(ax,t),b=point(w*Math.cos(az),h*(.22+.21*r()),w*Math.sin(az));
      jointedSpike(f,at,b,.006+.003*r(),k===2?3:4,az,'#87a865',seed+j*93+k*17+hand,detailed);
    }
  }
  return f.geometry();
}
function raceme(seed,detailed){
  const r=randomSource(seed),f=new TissueForm();
  for(let j=0;j<3;j++){
    const a=j*2.4+r()*.77,top=point(.11*Math.cos(a),.35+.15*r(),.11*Math.sin(a)),base=point(0,.019,0);
    f.stem(base,top,.007,.0028,'#8c9d71',6);
    for(let i=0;i<6;i++){
      const t=.53+i*.090,b=a+i*2.4,node=base.clone().lerp(top,t),spread=(1.-t)*.19+.024;
      const branch=node.clone().add(point(Math.cos(b)*spread,.031+.045*r(),Math.sin(b)*spread));
      f.stem(node,branch,.0025,.0012,'#94a56e',5);
      for(let k=0;k<(detailed?4:2);k++){
        const spin=k*2.4+b,anchor=branch.clone().add(point(.015*Math.cos(spin),r()*.023,.015*Math.sin(spin)));
        f.stem(branch,anchor,.0014,.0008,'#a2ad73',4);
        if(k===3){f.rock(anchor,point(.004,.006,.004),'#c4c79a',false);continue;}
        for(let hand=0;hand<4;hand++){
          const az=spin+hand*Math.PI*.5,front=point(Math.cos(az),.45,Math.sin(az)),side=point(-front.z,0,front.x);
          const first=f.positions.length/3,uv=[],widths=detailed?[.06,.72,1.,.79,.13]:[.06,1.,.23];
          for(let i=0;i<widths.length;i++){
            const t=i/(widths.length-1),mid=anchor.clone().addScaledVector(front,.0117*t);
            for(const w of [-1,0,1]){
              const v=mid.clone().addScaledVector(side,w*.0045*widths[i]).addScaledVector(up,.0016*Math.sin(t*Math.PI)-.0009*w*w*t);
              f.positions.push(...v.toArray());ink.set(w===0?'#faf6e6':'#f1ecda');f.colors.push(ink.r,ink.g,ink.b);
              uv.push(.5+.48*w*widths[i],t);
            }
          }
          gridNormals(f,first,widths.length-1,3);indexGrid(f,first,widths.length-1,3);f.tissue(first,3,uv);
        }
        f.rock(anchor.clone().addScaledVector(up,.002),point(.0028,.0027,.0028),'#c6a04a',false);
      }
    }
  }
  return f.geometry();
}
function plantMaterial(growth){
  const map=plate();map.colorSpace=THREE.NoColorSpace;
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.76}),season={value:0},wet={value:.14};
  const breeze={value:new THREE.Vector2()},depth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  const deformation=`#include <begin_vertex>
    float dormant=max(0.,saltSeason-2.);
    transformed*=1.-dormant*${growth==='kale'?'.78':growth==='glass'?'.20':'0.'};
    transformed.y*=1.-dormant*.18;
    vec2 at=instanceMatrix[3].xz;
    float sway=sin(saltBreeze.x*1.63+dot(at,vec2(.85,.39)))+.37*sin(saltBreeze.x*2.48+at.y+position.x*4.);
    float bend=(max(transformed.y,0.)*max(transformed.y,0.)+dot(transformed.xz,transformed.xz)*.35)*saltBreeze.y;
    transformed.xz+=vec2(.063,.041)*sway*bend;`;
  function warp(shader){
    Object.assign(shader.uniforms,{saltSeason:season,saltBreeze:breeze});
    shader.vertexShader='uniform float saltSeason;uniform vec2 saltBreeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',deformation);
  }
  depth.onBeforeCompile=warp;depth.customProgramCacheKey=()=>'littoral-shadow-'+growth;
  mat.addEventListener('dispose',()=>depth.dispose());
  mat.onBeforeCompile=shader=>{
    warp(shader);Object.assign(shader.uniforms,{saltPhoto:{value:map},saltRain:wet});
    shader.vertexShader='attribute vec3 organTissue;varying vec3 saltOrgan;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsaltOrgan=organTissue;');
    shader.fragmentShader='uniform sampler2D saltPhoto;uniform float saltSeason,saltRain;varying vec3 saltOrgan;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float slot=floor(saltOrgan.z-.5);vec3 bio=vec3(0.);
        if(slot>=0.){
          vec2 tile=vec2(mod(slot,2.),1.-floor(slot/2.));
          vec2 uv=(tile+(.021+.958*vec2(saltOrgan.x,1.-saltOrgan.y)))*.5;
          bio=texture2D(saltPhoto,uv).rgb-.5;
          diffuseColor.rgb*=exp2(bio.r*1.47)*vec3(1.+bio.b*.42,1.-bio.b*.10,1.-bio.b*.16);
        }
        ${growth==='glass'?`float fall=clamp(saltSeason-1.,0.,1.);float lum=dot(diffuseColor.rgb,vec3(.28,.60,.12));
        diffuseColor.rgb=mix(diffuseColor.rgb,lum*vec3(2.08,.47,.38),fall*.88);
        diffuseColor.rgb=mix(diffuseColor.rgb,lum*vec3(1.31,1.03,.69),max(0.,saltSeason-2.)*.90);`:
        growth==='kale'?`diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.33,1.05,.74),max(0.,saltSeason-1.)*.34);`:''}
        diffuseColor.rgb*=1.-saltRain*.095;`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+.17*bio.g-saltRain*.16,.46,.95);')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(slot>=0.){
          vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition),t=cross(b,normal),v=cross(normal,a);float det=dot(a,t);
          float h=bio.g*(slot>1.5?.00045:.00097);
          if(abs(det)>.00000000001)normal=normalize(abs(det)*normal-sign(det)*(dFdx(h)*t+dFdy(h)*v));
        }`);
  };
  mat.customProgramCacheKey=()=>'littoral-botany-'+growth;return {mat,depth,season,wet,breeze};
}
export function saltGardenPlants({local,timers,cameraViews},rows){
  const root=new THREE.Group();root.name='조간대 두둑 식생';local.add(root);
  const sections=[],materials=[];
  for(const [kind,geometry,plants,name] of [['kale',kale,rows[0],'갯배추 잎'],['glass',glasswort,rows[1],'퉁퉁마디'],['flower',raceme,rows[0].filter((_,i)=>i%2===0),'갯배추 흰 꽃차례']]){
    const surface=plantMaterial(kind);materials.push(surface);
    for(let v=0;v<2;v++){
      const sites=plants.filter((_,i)=>i%2===v),seed=730+v*411+(kind==='kale'?0:81);
      const batch=plantedBatch(root,sites,()=>geometry(seed,true),geometry(seed,false),surface.mat,{name,depth:surface.depth,range:kind==='glass'?1.75:2.65});
      if(kind==='flower')batch.show(false);
      sections.push({batch,flower:kind==='flower'});
    }
  }
  root.userData.setSceneryLight=on=>{for(const {batch} of sections)batch.light(on);};
  root.userData.setSeason=id=>{
    const season=['spring','summer','autumn','winter'].indexOf(id);
    for(const surface of materials)surface.season.value=season;
    for(const {batch,flower} of sections)if(flower)batch.show(id==='summer');
  };
  timers.push((time,c,reduced)=>{
    for(const surface of materials){
      surface.wet.value=c?.wetness??0;
      surface.breeze.value.set(time,reduced?0:c?.weatherId==='rain'?1.12:c?.weatherId==='wind'?1.62:.54);
    }
  });
  cameraViews.push(camera=>{for(const {batch} of sections)batch.frame(camera);});
}
