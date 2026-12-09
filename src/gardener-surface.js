import * as THREE from 'three';
import {Form,point,randomSource} from './model-form.js';

// The five enamel and scarf pigments also appear in the player's saved coat palette.
export const finish={
  glaze:'#dfdfbe',ivory:'#eff0d5',olive:'#889b75',sage:'#687d68',scarf:'#bb704b',
  iron:'#38433c',ironLight:'#637065',gasket:'#27342e',visor:'#1e302c',glass:'#354740',
  brass:'#aa8247',brassEdge:'#dfbb70',bronze:'#776144',lamp:'#ffc671',
  canvas:'#89896a',leather:'#835d41',hide:'#a17a52',crease:'#545945',
  moss:'#687d4b',mossLight:'#97a46b',mossDark:'#4f6846'
};
const enamel=new Set([finish.glaze,finish.ivory,finish.olive,finish.sage]);
const metals=new Set([finish.brass,finish.brassEdge,finish.bronze,finish.iron,finish.ironLight,finish.lamp]);
const optics=new Set(['#d7dfaf','#fff0a4']);
const polished=new Set([finish.visor,finish.glass,'#d4e4cd','#bcceab']);
const fabric=new Set([finish.canvas,finish.scarf,finish.crease,'#778164','#999e80','#757e64',
  '#b4b594','#c4c3a0','#90987e','#9ba18a','#7e8870','#a4a890','#d0c3a1']);
const leather=new Set([finish.leather,finish.hide,'#655f48','#945f47','#8f6b4b']);
const shade=new THREE.Color();
const pigmentKey=(r,g,b)=>(Math.round(r*255)<<16)|(Math.round(g*255)<<8)|Math.round(b*255);
const finishes=new Map();
for(const [type,colors] of [[1,enamel],[2,metals],[3,polished],[4,fabric],[5,optics],[7,leather]]){
  for(const color of colors){shade.set(color);finishes.set(pigmentKey(shade.r,shade.g,shade.b),type);}
}

export class GardenerForm extends Form{
  mesh(material,name){
    const mesh=super.mesh(material,name),colors=mesh.geometry.attributes.color;
    const surface=new Float32Array(colors.count);
    for(let i=0;i<surface.length;i++)surface[i]=finishes.get(pigmentKey(colors.getX(i),colors.getY(i),colors.getZ(i)))??0;
    mesh.geometry.setAttribute('surfaceFinish',new THREE.BufferAttribute(surface,1));
    return mesh;
  }
}

// Shared pigmented grain, oxidised specks and waxed-canvas weave. Each texel
// tiles. Sampling happens on the gardener only, once per visible fragment.
let grain=null,owners=0;
function grainTexture(){
  if(grain)return grain;
  const size=128,bytes=new Uint8Array(size*size*4),random=randomSource(14573);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4,g=random();
    bytes[i]=Math.round(157+Math.sin(x*Math.PI/16)*Math.cos(y*Math.PI/32)*23+g*52);
    bytes[i+1]=Math.round(90+.32*bytes[i]+(x%4===0?32:0)+(y%4===0?20:0)+g*30);
    bytes[i+2]=g>.986?28:g>.960?122:245;
    bytes[i+3]=255;
  }
  // Dried iron marks break up the glaze in small, discontinuous islands.
  for(let i=0;i<88;i++){
    const cx=random()*size,cy=random()*size,r=.43+random()**2*2.1;
    const strength=.42+random()*.46;
    for(let y=Math.floor(cy-r);y<=Math.ceil(cy+r);y++)for(let x=Math.floor(cx-r);x<=Math.ceil(cx+r);x++){
      const length=Math.hypot((x-cx)*1.16,y-cy);
      if(length>r)continue;
      const index=(((y+size)%size)*size+(x+size)%size)*4+2;
      bytes[index]=Math.min(bytes[index],255*(1-strength*(1-length/r)));
    }
  }
  grain=new THREE.DataTexture(bytes,size,size);grain.name='정원사 유약과 밀랍천 결';
  grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.magFilter=THREE.LinearFilter;
  grain.minFilter=THREE.LinearMipmapLinearFilter;grain.generateMipmaps=true;grain.needsUpdate=true;
  return grain;
}
export function wardrobeClimate(){
  const value=new THREE.Vector2();
  let initialized=false;
  function set(conditions,{inside=false,dt=1/60}={}){
    const water=inside?0:conditions?.weatherId==='rain'?1:conditions?.weatherId==='mist'?.32:conditions?.weatherId==='snow'?.09:0;
    const cold=conditions?.seasonId==='winter'&&conditions?.temperature<1&&(conditions?.hour<7||conditions?.hour>20);
    const frost=inside?0:conditions?.weatherId==='snow'?.95:cold?.18:0;
    if(!initialized||inside){value.set(water,frost);initialized=true;return;}
    const t=Math.max(0,Math.min(.5,Number(dt)||0));
    value.set(THREE.MathUtils.damp(value.x,water,water>value.x?1.6:.58,t),
      THREE.MathUtils.damp(value.y,frost,frost>value.y?.95:.70,t));
    if(Math.abs(value.x-water)<.001)value.x=water;
    if(Math.abs(value.y-frost)<.001)value.y=frost;
  }
  return {value,set};
}

export function gardenerMaterial(exposure=new THREE.Vector2()){
  const material=new THREE.MeshStandardMaterial({name:'정원사의 도기 외장과 황동',vertexColors:true,roughness:.74,metalness:.07,side:THREE.DoubleSide});
  let surfaceTexture=null;
  function acquire(){
    if(!surfaceTexture){surfaceTexture=grainTexture();owners++;}
    return surfaceTexture;
  }
  material.onBeforeCompile=shader=>{
    shader.uniforms.keeperGrain={value:acquire()};
    shader.uniforms.keeperWeather={value:exposure};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      attribute float surfaceFinish;
      varying vec2 vKeeperGrain; varying float vKeeperFinish; varying float vKeeperTop;`)
      .replace('#include <skinbase_vertex>',`#ifdef USE_SKINNING
        mat4 rigidTransform=bindMatrixInverse*getBoneMatrix(skinIndex.x)*bindMatrix;
        #endif`)
      .replace('#include <skinnormal_vertex>',`#ifdef USE_SKINNING
        objectNormal=mat3(rigidTransform)*objectNormal;
        #endif`)
      .replace('#include <skinning_vertex>',`#ifdef USE_SKINNING
        transformed=(rigidTransform*vec4(transformed,1.0)).xyz;
        #endif`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 kn=abs(normal);vec2 uvG=kn.z>=max(kn.x,kn.y)?position.xy:kn.x>=kn.y?position.zy:position.xz;
      vKeeperGrain=uvG*2.35;vKeeperFinish=surfaceFinish;vKeeperTop=normal.y;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D keeperGrain; uniform vec2 keeperWeather; varying vec2 vKeeperGrain; varying float vKeeperFinish; varying float vKeeperTop;`)
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 glazeGrain=texture2D(keeperGrain,vKeeperGrain).rgb;
      float enamel=1.0-step(.4,abs(vKeeperFinish-1.0)), metal=1.0-step(.4,abs(vKeeperFinish-2.0));
      float glass=1.0-step(.4,abs(vKeeperFinish-3.0)),cloth=1.0-step(.4,abs(vKeeperFinish-4.0));
      diffuseColor.rgb*=1.0+(glazeGrain.r-.70)*(.23*enamel+.15*metal)+(glazeGrain.g-.63)*.31*cloth;
      float reed=1.0-step(.4,abs(vKeeperFinish-6.0)), eye=1.0-step(.4,abs(vKeeperFinish-5.0));
      float hide=1.0-step(.4,abs(vKeeperFinish-7.0));
      diffuseColor.rgb*=1.0+(glazeGrain.g-.61)*.54*reed+(glazeGrain.r-.70)*.23*hide;
      float wet=keeperWeather.x*(1.0-eye);
      float frost=keeperWeather.y*smoothstep(.37,.88,vKeeperTop)*(.62+.38*smoothstep(.53,.82,glazeGrain.r))*(1.0-glass)*(1.0-eye);
      float ox=1.0-glazeGrain.b;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.145,.108,.065),(.63*enamel+.22*metal)*ox);
      diffuseColor.rgb*=1.0-wet*(.080+.19*cloth+.13*reed+.09*hide);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.77,.74)*(.89+.11*glazeGrain.r),frost*.70);`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*.31*(1.0-step(.4,abs(vKeeperFinish-5.0)));`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(.82-.34*enamel-.37*metal-.46*glass-.17*hide+.08*cloth+(glazeGrain.r-.70)*.11
        -wet*(.14+.13*enamel+.08*metal),.16,.94);
      roughnessFactor=mix(roughnessFactor,.87,frost*.75);`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=.035+.34*metal+.12*glass;`);
  };
  material.addEventListener('dispose',()=>{
    if(!surfaceTexture)return;
    if(--owners===0){surfaceTexture.dispose();grain=null;}
    // Context restoration can compile this same material again. It acquires
    // the new renderer generation's grain along with any newly visited keeper.
    surfaceTexture=null;
  });
  return material;
}

const footprint=[[-.43,1],[.43,1],[.82,.83],[1,.43],[1,-.40],[.80,-.83],
  [.41,-1],[-.41,-1],[-.80,-.83],[-1,-.40],[-1,.43],[-.82,.83]];

// Horizontal sections are [height, half-width, front radius, back radius,
// optional x, optional z]. Trapezoids and short bevels give the shell its
// changing profile in all three views.
export function hull(f,sections,tints,outline=footprint){
  const rings=sections.map(([y,rx,front,back,x=0,z=0])=>outline.map(([u,v])=>point(x+u*rx,y,z+v*(v>=0?front:back))));
  for(let j=1;j<rings.length;j++)for(let i=0;i<outline.length;i++){
    const n=(i+1)%outline.length,a=rings[j-1][i],b=rings[j-1][n],c=rings[j][n],d=rings[j][i];
    const tint=typeof tints==='string'?tints:tints[j-1];
    const face=(k)=>{
      const n=(k+1)%outline.length,edge=rings[j-1][n].clone().sub(rings[j-1][k]);
      return edge.cross(rings[j][k].clone().sub(rings[j-1][k])).normalize();
    };
    const normal=face(i),previous=face((i-1+outline.length)%outline.length),next=face(n);
    const left=normal.clone().lerp(previous,.27).normalize(),right=normal.clone().lerp(next,.27).normalize();
    f.triangle(a,b,c,tint,[left,right,right]);f.triangle(a,c,d,tint,[left,right,left]);
  }
  for(const j of [0,rings.length-1]){
    const ring=rings[j],mid=ring.reduce((v,p)=>v.add(p),point(0,0,0)).multiplyScalar(1/ring.length);
    const tint=typeof tints==='string'?tints:tints[j===0?0:j-1];
    for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];f.triangle(mid,j===0?b:a,j===0?a:b,tint);}
  }
  return rings;
}

// Barycentric projection attaches seams, moss and thin fabric to their actual
// shaped shell. The view axis chooses a crown height or a front-facing depth.
function shellSurface(rings,u,v,across,normal,fallback){
  let outer=-Infinity;
  function test(a,b,c){
    const det=(b[across]-c[across])*(a.x-c.x)+(c.x-b.x)*(a[across]-c[across]);
    if(Math.abs(det)<1e-11)return;
    const x=((b[across]-c[across])*(u-c.x)+(c.x-b.x)*(v-c[across]))/det;
    const y=((c[across]-a[across])*(u-c.x)+(a.x-c.x)*(v-c[across]))/det;
    const z=1-x-y;
    if(x>=-1e-6&&y>=-1e-6&&z>=-1e-6)outer=Math.max(outer,x*a[normal]+y*b[normal]+z*c[normal]);
  }
  for(const cap of [rings[0],rings[rings.length-1]])for(let j=2;j<cap.length;j++)test(cap[0],cap[j-1],cap[j]);
  for(let j=1;j<rings.length;j++)for(let i=0;i<rings[j].length;i++){
    const n=(i+1)%rings[j].length;
    test(rings[j-1][i],rings[j-1][n],rings[j][n]);test(rings[j-1][i],rings[j][n],rings[j][i]);
  }
  return Number.isFinite(outer)?outer:fallback;
}
export function upperSurface(rings,x,z,fallback){return shellSurface(rings,x,z,'z','y',fallback);}
export function frontSurface(rings,x,y,fallback=null){return shellSurface(rings,x,y,'y','z',fallback);}

// A pressed panel has a flange, a rolled or chamfered edge and a front skin.
// Points may include a local Z offset for a curved panel or a raised central ridge.
export function plate(f,points,back,front,face,{rim=face,wall=rim,bevel=.09}={}){
  let outline=points;
  const area=points.reduce((s,[x,y],i)=>{const [nx,ny]=points[(i+1)%points.length];return s+x*ny-y*nx;},0);
  if(area<0)outline=[...points].reverse();
  const mid=outline.reduce((v,[x,y,z=0])=>v.add(point(x,y,z)),point(0,0,0)).multiplyScalar(1/outline.length);
  const ring=(z,scale)=>outline.map(([x,y,d=0])=>point(mid.x+(x-mid.x)*scale,mid.y+(y-mid.y)*scale,z+d));
  const rings=[ring(back,.975),ring(THREE.MathUtils.lerp(back,front,.67),1),ring(front,1-bevel)];
  for(let j=0;j<2;j++)for(let i=0;i<outline.length;i++){const n=(i+1)%outline.length,a=rings[j][i],b=rings[j][n],c=rings[j+1][n],d=rings[j+1][i];
    const color=j?rim:wall;f.triangle(a,b,c,color);f.triangle(a,c,d,color);}
  const triangles=THREE.ShapeUtils.triangulateShape(outline.map(([x,y])=>new THREE.Vector2(x,y)),[]);
  for(const [a,b,c] of triangles){
    f.triangle(rings[2][a],rings[2][b],rings[2][c],face);
    f.triangle(rings[0][c],rings[0][b],rings[0][a],wall);
  }
  return rings;
}

export function pipe(f,points,r,tint,sides=7){
  for(let i=1;i<points.length;i++)f.stem(points[i-1],points[i],r,r,tint,sides);
}

export function washer(f,center,axis,radius,length,{base=finish.gasket,rim=finish.brass,core=finish.ironLight}={}){
  const unit=axis.clone().normalize(),p=center.clone(),a=p.clone().addScaledVector(unit,length*.34),b=p.clone().addScaledVector(unit,length*.79),c=p.clone().addScaledVector(unit,length);
  f.stem(p,a,radius,radius,base,12);f.stem(a,b,radius*.86,radius*.81,rim,12);
  f.stem(b,c,radius*.58,radius*.54,core,10);
}

// Small losses of glaze are painted onto the rim in two tones. Keeping them
// irregular and local leaves most of the broad ceramic face quiet.
export function chip(f,x,y,z,width,angle=0,dark='#858770'){
  const c=Math.cos(angle),s=Math.sin(angle),p=(u,v,d)=>point(x+(u*c-v*s)*width,y+(u*s+v*c)*width,z+d);
  f.triangle(p(-.52,0,0),p(.17,-.23,0),p(.51,.05,0),dark);
  f.triangle(p(-.52,0,0),p(.51,.05,0),p(-.13,.19,0),dark);
  f.triangle(p(-.49,-.026,.00015),p(.17,-.23,.00015),p(-.095,-.26,.00015),'#c3bda0');
}
