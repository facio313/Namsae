import * as THREE from 'three';
import {clamp,seeded,TAU} from './world-geometry.js';
import {addTrailRiverbed} from './trail-riverbed.js';
import {riverReflections} from './river-reflections.js';
import {createWaterSurfaces,flowingWaterMaterial} from './stream-material.js';

const tones={
  estuary:['#4a7a6f','#92a88a'],
  pass:['#376461','#88aaa2'],
  headland:['#3c6869','#89a89c']
};

function brokenWater(root,f,r,eddies){
  const pos=[],uv=[],phase=[],indices=[];
  function fan(line,width,glimmer){
    const start=pos.length/3;
    for(let j=0;j<line.length;j++){
      const v=j/(line.length-1),p=line[j],ahead=line[Math.min(j+1,line.length-1)],behind=line[Math.max(j-1,0)];
      const dx=ahead[0]-behind[0],dz=ahead[2]-behind[2],len=Math.hypot(dx,dz)||1;
      const taper=width*(.27+.73*Math.sin(v*Math.PI)**.58);
      for(const side of [-1,1]){
        pos.push(p[0]-side*dz/len*taper,p[1],p[2]+side*dx/len*taper);uv.push(side,v);phase.push(glimmer);
      }
      if(j<line.length-1){const a=start+2*j;indices.push(a,a+1,a+2,a+1,a+2,a+3);}
    }
  }
  const lift=(x,z)=>[x,f.water(x)+.017,z],lip=f.bridge.x+(f.spec.id==='pass'?6.3:8.9);
  const steep=f.spec.id!=='estuary';
  if(steep){
    // Along the actual height discontinuity, thin rivulets break across the
    // rock lip and fan downstream. Each ribbon follows the sampled water level.
    for(let i=0;i<43;i++){
      const u=(i+r()*.78)/43*1.83-.92,w=.018+.049*r(),length=.49+1.35*r();
      const line=[],drift=(r()-.5)*.21,x0=lip+.17+.25*r();
      for(let j=0;j<12;j++){
        const q=j/11,x=x0-q*length,z=f.creekZ(x)+u*f.creekWidth(x)+drift*q*q;
        line.push(lift(x,z));
      }
      fan(line,w,r()*TAU);
    }
  }
  const upstream=f.spec.id==='estuary'?-1:1;
  for(const stone of eddies){
    const line=stone.waterline,radius=line.width/2,angle=upstream>0?0:Math.PI;
    const lip=[];
    for(let j=0;j<13;j++){
      const a=angle+(j/12-.5)*2.21,q=line.point(a,.018+.013*Math.cos(a*4.3));
      lip.push(lift(q[0],q[1]));
    }
    fan(lip,.014+radius*.038,r()*TAU);
    for(const side of [-1,1]){
      const q=line.point(angle+side*1.34,.025),wake=[];
      for(let j=0;j<10;j++){
        const t=j/9,x=q[0]-upstream*t*(radius*2.1+.33);
        const bend=f.creekZ(x)-f.creekZ(q[0]),z=q[1]+bend+side*upstream*radius*(.19*Math.sin(t*4.7)-.36*t*t);
        wake.push(lift(x,z));
      }
      fan(wake,.011+.034*radius,r()*TAU);
    }
  }
  for(let i=0;i<62;i++){
    const x=(r()-.5)*61,u=(r()-.5)*1.88,z=f.creekZ(x)+u*f.creekWidth(x);
    if(Math.abs(u)<.41||f.water(x)-f.land(x,z)>.49||f.coastal&&f.seaDistance(x,z)>.18)continue;
    const rad=.08+.18*r(),line=[];
    for(let j=0;j<6;j++){const t=(j/5-.5)*2;line.push(lift(x-rad*.22*Math.cos(t*1.2)-t*.04,z+t*rad));}
    fan(line,.008+r()*.013,r()*TAU);
  }
  if(f.coastal){
    const orient=f.spec.id==='estuary'?1:-1;
    for(let z=-56;z<57;z+=.50+r()*.82){
      const run=.48+1.67*r(),line=[];
      for(let j=0;j<8;j++){
        const v=j/7,zz=z+v*run,x=f.shore(zz)+orient*(.31+.24*Math.cos(zz*.69)+Math.sin(v*3.0)*.12);
        line.push([x,f.seaY+.014,zz]);
      }
      fan(line,.020+.043*r(),r()*TAU);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('wavePhase',new THREE.Float32BufferAttribute(phase,1));
  g.setIndex(indices);g.computeBoundingSphere();
  const t={value:0},day={value:1};
  const m=new THREE.ShaderMaterial({fog:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),uTime:t,daylight:day},
    vertexShader:`#include <fog_pars_vertex>
      attribute float wavePhase;varying vec2 ribbon;varying float shift;void main(){
      ribbon=uv;shift=wavePhase;vec4 mvPosition=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader:`#include <fog_pars_fragment>
      uniform float uTime,daylight;varying vec2 ribbon;varying float shift;void main(){
      float edge=1.-smoothstep(.14,1.,abs(ribbon.x));
      float end=smoothstep(.0,.15,ribbon.y)*(1.-smoothstep(.74,1.,ribbon.y));
      float sparkle=.48+.29*sin(shift+7.*ribbon.y-uTime*2.1)+.18*cos(11.*ribbon.y+shift*.51-uTime*2.56);
      gl_FragColor=vec4(vec3(.61,.76,.70)*daylight,end*edge*sparkle);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
      }`});
  const mesh=new THREE.Mesh(g,m);mesh.name='trail-surface-reflections';mesh.renderOrder=4;root.add(mesh);
  return (clock,light)=>{t.value=clock;day.value=light;};
}

export function trailReflectingChannel(f){
  const {x,width,half}=f.bridge;
  const bottom=f.water(x)-.45,top=Math.max(f.deck(0),f.deck(half),f.deck(-half))+1.55;
  return {trail:true,centre:f.creekZ,width:f.creekWidth,height:f.land,level:f.water(x),waterAt:f.water,bridgeX:x,
    bridgeFrame:{width:half*2+.94,height:top-bottom,bottom,halfThickness:width*.50+.04}};
}

export function addTrailStream(root,f){
  const pos=[],uv=[],normal=[],indices=[],colors=[],current=[],spec=f.spec.id;
  const deep=new THREE.Color(tones[spec][0]),shallow=new THREE.Color(tones[spec][1]);
  const sea=new THREE.Color('#416f80'),tide=new THREE.Color('#87ac9f'),tone=new THREE.Color();
  function grid(rows,cols,sample){
    const start=pos.length/3;
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      sample(j,i);normal.push(0,1,0);colors.push(tone.r,tone.g,tone.b);
      if(j+1<rows&&i+1<cols){const a=start+j*cols+i,b=a+cols;indices.push(a,a+1,b,a+1,b+1,b);}
    }
  }
  grid(289,9,(j,i)=>{
    const x=-63+126*j/288,w=i/4-1,z=f.creekZ(x)+w*(f.creekWidth(x)+.85),water=f.water(x);
    const depth=clamp((water-f.land(x,z))/.77);
    const turn=(f.creekZ(x+.14)-f.creekZ(x-.14))/.28;
    const slope=Math.abs(f.water(x+.18)-f.water(x-.18))/.36;
    current.push(Math.min(.97,.17+1.26*slope+.19*(1.-w*w)),Math.max(-.8,Math.min(.8,turn))*.24);
    tone.copy(deep).lerp(shallow,.78*(1.-depth**.7));pos.push(x,water,z);uv.push(w,depth);
  });
  const riverIndices=indices.length;
  if(f.coastal){
    const dir=spec==='estuary'?1:-1;
    grid(119,10,(j,i)=>{
      const z=-104+j*208/118,off=(i/9)**2*136,near=Math.exp(-off*.095),x=f.shore(z)+(off-2.2)*dir;
      current.push(0,0);pos.push(x,f.seaY-.014,z);uv.push(2+near,1);tone.copy(sea).lerp(tide,.85*near);
    });
  }
  const g=new THREE.BufferGeometry();
  for(const [k,data,n] of [['position',pos,3],['normal',normal,3],['uv',uv,2],['color',colors,3],['waterCurrent',current,2]])g.setAttribute(k,new THREE.Float32BufferAttribute(data,n));
  g.setIndex(indices);g.computeBoundingSphere();
  const channel=trailReflectingChannel(f);
  const {material,update,skyLight,shading,prepare}=flowingWaterMaterial(channel);
  const surfaces=createWaterSurfaces(root,g,riverIndices,material,'trail-water');
  const eddies=addTrailRiverbed(root,f);
  const foam=brokenWater(root,f,seeded(f.spec.seed+491),eddies);
  const tick=(time,conditions)=>foam(time,update(time,conditions));
  tick.reflect=trees=>{
    let reflection;
    const colors=spec==='estuary'?['#546549','#7b8a55','#99a866']:
      spec==='pass'?['#4f6358','#667e69','#83977a']:['#465e59','#688672','#88a185'];
    for(const surface of surfaces)surface.onBeforeRender=(renderer,scene)=>{
      if(!reflection){reflection=riverReflections(root,channel,trees,{trees:colors});prepare(reflection);}
      if(scene.fog)shading.value.copy(scene.fog.color);
      skyLight(scene);
    };
    material.addEventListener('dispose',()=>reflection?.dispose());
  };
  return tick;
}
