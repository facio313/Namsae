import {BufferAttribute,DoubleSide,MathUtils,MeshDepthMaterial,RGBADepthPacking,Vector2} from 'three';
import {careWindBearing,windFlowVector} from './garden-wind.js';
import {nativeAir} from './plant-care-state.js';
import {gardenRain,foliageWetness} from './botanical-rain.js';
import {setBotanicalExposure} from './botanical-surface.js';

const breeze={value:new Vector2(0,0)};
const exposure=new WeakMap();
const orchardExposures=new WeakMap();
const openFlow={value:new Vector2(.89,.45)},glassFlow={value:new Vector2(.89,.45)};
let flowHabitat=null,flowDay=null,flowMinute=null;
const bareSoil={settings:{screen:0,shade:0,vent:0},mist:0};

let ambient=null;

function referenceWind(region,c){
  if(!region||!Number.isFinite(c?.day)||!Number.isFinite(c.hour)||!Number.isFinite(c.minute))return null;
  const minute=c.hour*60+c.minute;
  if(ambient?.region===region&&ambient.day===c.day&&ambient.minute===minute&&ambient.weather===c.weatherId)return ambient.wind;
  const site={key:'bed/'+region+'/0/0',kind:'bed',habitat:region,covered:false};
  const wind=nativeAir(site,c,bareSoil).wind;
  ambient={region,day:c.day,minute,weather:c.weatherId,wind};return wind;
}

export function plantWindExposure(region,key,covered,soil,conditions){
  const reference=referenceWind(region,conditions);
  if(reference===null)return covered?.12:1;
  const site={key,kind:key.slice(0,key.indexOf('/')),habitat:region,covered};
  return nativeAir(site,conditions,soil??bareSoil).wind/reference;
}

function updateFlow(region,conditions){
  if(!region||!Number.isFinite(conditions?.day)||!Number.isFinite(conditions.hour)||!Number.isFinite(conditions.minute))return;
  const minute=conditions.hour*60+conditions.minute;
  if(region===flowHabitat&&conditions.day===flowDay&&minute===flowMinute)return;
  flowHabitat=region;flowDay=conditions.day;flowMinute=minute;
  for(const [flow,covered] of [[openFlow,false],[glassFlow,true]]){
    const {x,z}=windFlowVector(careWindBearing({habitat:region,covered},conditions));
    flow.value.set(x,z);
  }
}
const strength={clear:.48,cloudy:.58,mist:.25,fog:.25,rain:.74,snow:.39,wind:.91,storm:.95};
let lastTime=null;

// One clock for the outdoor field and its containers. Return to shelter or a
// calm day smoothly; pausing the game also stops its wind.
export function setGardenBreeze(time,conditions,reducedMotion=false,region=null){
  if(!Number.isFinite(time))return;
  updateFlow(region,conditions);
  const wind=referenceWind(region,conditions);
  const next=reducedMotion?0:wind===null?strength[conditions?.weatherId]??.50:MathUtils.clamp(wind/3.6,.04,1.65);
  const dt=lastTime===null?0:time-lastTime;
  const wet=foliageWetness(conditions);
  gardenRain.value=lastTime===null||dt<0||dt>4?wet:
    MathUtils.lerp(gardenRain.value,wet,1-Math.exp(-Math.max(0,dt)*.55));
  const pressure=lastTime===null||reducedMotion||dt<0||dt>4?next:
    MathUtils.lerp(breeze.value.y,next,1-Math.exp(-Math.max(0,dt)*.81));
  breeze.value.set(time,pressure);lastTime=time;
}

// The leaf UV runs from the petiole to the tip. Only the three orchard
// leaf tissues are flexible. A graft can therefore share the same material
// for its leaf, splint and attached fruit without moving the harvest site.
export function orchardBreeze(material,localWind){
  orchardExposures.set(material,localWind);
  const compile=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
  material.onBeforeCompile=(shader,renderer)=>{
    compile(shader,renderer);
    shader.uniforms.orchardBreeze=breeze;shader.uniforms.orchardFlow=openFlow;shader.uniforms.orchardExposure={value:localWind};
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      uniform vec2 orchardBreeze; uniform vec2 orchardFlow;
      attribute float orchardWindSite; uniform vec4 orchardExposure;`)
      .replace('#include <uv_vertex>',`#include <uv_vertex>
        #ifdef USE_MAP
          vec2 tissueUv=vMapUv*vec2(4.,7.);
          float tissue=floor(tissueUv.x)+4.*floor(tissueUv.y);
          bool blade=tissue==1.||tissue==4.||tissue==6.;
          vec3 orchardLeafOffset=vec3(0.),orchardFold=vec3(0.);
          float pressure=orchardBreeze.y*orchardExposure[int(orchardWindSite)];
          if(blade && pressure>.0001){
            float tip=smoothstep(.10,.95,fract(tissueUv.y));
            vec2 foot=modelMatrix[3].xz;
            float gust=sin(orchardBreeze.x*1.35+dot(foot,vec2(.42,.29))+dot(position,vec3(.77,.43,.84)));
            float flutter=sin(orchardBreeze.x*2.54+dot(position,vec3(4.27,2.19,-3.09)));
            float turn=(.052*gust+.031*flutter)*pressure*tip;
            vec2 crossing=vec2(-orchardFlow.y,orchardFlow.x);
            vec3 faceX=normalize(modelMatrix[0].xyz),faceY=normalize(modelMatrix[1].xyz),faceZ=normalize(modelMatrix[2].xyz);
            orchardFold=turn*vec3(dot(crossing,faceX.xz),dot(crossing,faceY.xz),dot(crossing,faceZ.xz));
            vec2 along=orchardFlow*(.0106*(.54+.77*gust))+crossing*.005*flutter;
            orchardLeafOffset=tip*pressure*vec3(dot(along,faceX.xz),dot(along,faceY.xz)+.0016*gust+.0023*flutter,dot(along,faceZ.xz));
          }
        #endif`)
      .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
        #ifdef USE_MAP
          objectNormal=normalize(objectNormal+cross(orchardFold,objectNormal));
        #endif`)
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        #ifdef USE_MAP
          transformed+=orchardLeafOffset;
        #endif`);
  };
  material.customProgramCacheKey=()=>key+'-orchard-leaf-breeze-4';
}

// The wilt morph already separates flexing tissue from the rigid root, fruit,
// supports and central stalk. Encode its leverage once, in one byte per vertex.
export function setPlantBreeze(plant,amount=1,rainAmount=amount,covered=amount===.12){
  const old=exposure.get(plant),value=MathUtils.clamp(amount,0,2);
  setBotanicalExposure(plant?.children?.[0]?.material,rainAmount<=.12?0:Math.min(1,rainAmount));
  const direction=covered?glassFlow:openFlow;
  if(old){old.value=value;old.flow.value=direction.value;return;}
  const mesh=plant?.children?.[0],geometry=mesh?.geometry;
  const wilt=geometry?.morphAttributes.position?.[0];
  if(!wilt||value===0)return;
  const flex=new Uint8Array(wilt.count);
  for(let i=0;i<flex.length;i++){
    const distance=Math.hypot(wilt.getX(i),wilt.getY(i),wilt.getZ(i));
    flex[i]=Math.round(255*Math.min(1,distance*10.8));
  }
  geometry.setAttribute('plantFlex',new BufferAttribute(flex,1,true));
  const mat=mesh.material,local={value,flow:{value:direction.value}};
  const depth=new MeshDepthMaterial({depthPacking:RGBADepthPacking,side:DoubleSide});
  depth.name='재배 잎의 움직이는 그림자';mesh.customDepthMaterial=depth;
  exposure.set(plant,local);
  function attach(material){
    const base=material.onBeforeCompile.bind(material),key=material.customProgramCacheKey();
    material.onBeforeCompile=(shader,renderer)=>{
      base(shader,renderer);shader.uniforms.gardenBreeze=breeze;shader.uniforms.gardenWindExposure=local;shader.uniforms.gardenFlow=local.flow;
      shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
        uniform vec2 gardenBreeze;
        uniform float gardenWindExposure; uniform vec2 gardenFlow;
        attribute float plantFlex;
        vec3 windAtLeaf(vec3 p,float leverage){
          float strength=gardenBreeze.y*gardenWindExposure;
          if(strength<.0001||leverage<.001)return vec3(0.);
          vec2 foot=modelMatrix[3].xz;
          float gust=sin(gardenBreeze.x*1.37+dot(foot,vec2(.63,.38))+dot(p,vec3(.47,.63,.31)));
          float eddy=sin(gardenBreeze.x*2.16+dot(foot,vec2(-.21,.62))+dot(p,vec3(3.47,2.31,-1.66)));
          float flutter=sin(gardenBreeze.x*3.56+dot(p,vec3(7.24,4.97,-5.46))+.54*eddy);
          float spring=(.0037+.0093*leverage)*leverage*strength;
          vec2 drift=(gardenFlow*(.54+.77*gust+.20*eddy)+vec2(-gardenFlow.y,gardenFlow.x)*.19*eddy)*spring;
          vec2 localDrift=vec2(dot(drift,normalize(modelMatrix[0].xz)),dot(drift,normalize(modelMatrix[2].xz)));
          // A moving wave flexes the same real blade and petiole hinges as
          // loss of turgor. The flower support, cane and root have no leverage.
          return vec3(localDrift,(.136*gust+.065*eddy+.053*flutter)*strength);
        }`)
        .replace('void main() {','void main() {\nvec3 gardenLeafWind=windAtLeaf(position,plantFlex);')
        .replace('#include <morphnormal_vertex>',`#include <morphnormal_vertex>
          #ifdef USE_MORPHNORMALS
            if(gardenLeafWind.z!=0.)objectNormal+=getMorph(gl_VertexID,0,1).xyz*gardenLeafWind.z;
          #endif`)
        .replace('#include <morphtarget_vertex>',`#include <morphtarget_vertex>
          #ifdef USE_MORPHTARGETS
            if(gardenLeafWind.z!=0.)transformed+=getMorph(gl_VertexID,0,0).xyz*gardenLeafWind.z;
          #endif
          transformed.xz+=gardenLeafWind.xy;`);
    };
    material.customProgramCacheKey=()=>key+'-living-leaf-breeze-v3';material.needsUpdate=true;
  }
  attach(mat);attach(depth);
  const release=plant.userData.dispose;
  plant.userData.dispose=()=>{if(exposure.delete(plant)){depth.dispose();release();}};
}

export function cropBreezePose(plant,mesh){
  const local=exposure.get(plant),g=mesh.geometry,flex=g.attributes.plantFlex,wilt=g.morphAttributes.position?.[0];
  if(!local||!flex||!wilt)return null;
  const pos=g.attributes.position;
  return (i,v)=>{
    const strength=breeze.value.y*local.value,lever=flex.getX(i);if(strength<.0001||lever<.001)return;
    const t=breeze.value.x,m=mesh.matrixWorld.elements,x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const gust=Math.sin(t*1.37+m[12]*.63+m[14]*.38+x*.47+y*.63+z*.31);
    const eddy=Math.sin(t*2.16-m[12]*.21+m[14]*.62+x*3.47+y*2.31-z*1.66);
    const flutter=Math.sin(t*3.56+x*7.24+y*4.97-z*5.46+.54*eddy);
    const spring=(.0037+.0093*lever)*lever*strength;
    const flow=local.flow.value,along=.54+.77*gust+.20*eddy,side=.19*eddy;
    const dx=(flow.x*along-flow.y*side)*spring,dz=(flow.y*along+flow.x*side)*spring;
    const weight=(.136*gust+.065*eddy+.053*flutter)*strength;
    v.x+=wilt.getX(i)*weight+(dx*m[0]+dz*m[2])/Math.hypot(m[0],m[2]);v.y+=wilt.getY(i)*weight;
    v.z+=wilt.getZ(i)*weight+(dx*m[8]+dz*m[10])/Math.hypot(m[8],m[10]);
  };
}
export function orchardBreezePose(mesh){
  if(!mesh.material?.map||!mesh.geometry.attributes.uv)return null;
  const {position,uv}=mesh.geometry.attributes;
  const slot=mesh.geometry.attributes.orchardWindSite?.getX(0)??0,local=orchardExposures.get(mesh.material);
  return (i,v)=>{
    const strength=breeze.value.y*(local?.getComponent(slot)??1);if(strength<.0001)return;
    const u=uv.getX(i)*4,w=uv.getY(i)*7,tile=Math.floor(u)+4*Math.floor(w);
    if(tile!==1&&tile!==4&&tile!==6)return;
    const tip=MathUtils.smoothstep(w-Math.floor(w),.10,.95),m=mesh.matrixWorld.elements;
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i),t=breeze.value.x;
    const gust=Math.sin(t*1.35+m[12]*.42+m[14]*.29+x*.77+y*.43+z*.84);
    const flutter=Math.sin(t*2.54+x*4.27+y*2.19-z*3.09),gain=tip*strength;
    const dir=openFlow.value,along=.0106*(.54+.77*gust),cross=.005*flutter;
    const dx=dir.x*along-dir.y*cross,dz=dir.y*along+dir.x*cross;
    const projected=i=>(dx*m[i]+dz*m[i+2])/Math.hypot(m[i],m[i+1],m[i+2]);
    v.x+=gain*projected(0);v.y+=gain*(projected(4)+.0016*gust+.0023*flutter);v.z+=gain*projected(8);
  };
}
