import * as THREE from 'three';
import {createMarineSky,seaWaveField,reefOptics,marineSky} from './ocean-waves.js';
import {coastalReefProfiles} from './coastal-reefs.js';

function localReflection(trail){return `
  vec3 reflectedRay=reflect(-viewdir,surfaceNormal);
  float side=reflectedRay.z<0.?-1.:1.,denom=side*max(.06,abs(reflectedRay.z));
  // Follow the actual meander instead of reflecting a screen-fixed stripe.
  ${trail?'vec3 section=trailBanksAt(p.x);':''}
  float hit=(${trail?'(side<0.?section.x:section.y)':'riverEdge(p.x,side)'}-p.y)/denom;
  float rayX=p.x+reflectedRay.x*clamp(hit,0.,48.);
  ${trail?'section=trailBanksAt(rayX);':''}
  hit=(${trail?'(side<0.?section.x:section.y)':'riverEdge(rayX,side)'}-p.y)/denom;
  rayX=p.x+reflectedRay.x*clamp(hit,0.,48.);
  float bankV=clamp((hit*reflectedRay.y${trail?'+waterPoint.y-section.z':''})/14.,0.,1.);
  vec2 bankUV=vec2(rayX/78.+.5,(side<0.?0.:.5)+clamp(bankV,.007,.993)*.5);
  vec4 treeLine=texture2D(riverBanks,bankUV,1.65);
  float bankVisible=treeLine.a*(1.-smoothstep(34.,51.,hit))*smoothstep(0.,.12,hit)
    *(1.-smoothstep(.92,1.,bankV))*(1.-smoothstep(36.,39.,abs(rayX)));
  vec3 canopyLight=mix(vec3(.57,.63,.56),vec3(.90,.95,.88),waterDay);
  vec3 bankColor=treeLine.rgb*canopyLight*(.24+.99*waterDay);
  if(waterSeason>.5)bankColor=mix(bankColor,vec3(dot(bankColor,vec3(.28,.55,.17)))*vec3(1.20,1.01,.73),waterSeason>1.5?.60:.40);
  reflected=mix(reflected,bankColor,bankVisible*(1.-sea)*.91);
  // Project against the bridge facade in world metres. The texture was
  // rasterised from its real arches, parapets or wooden rails after batching.
  float acrossBridge=sign(p.x-bridgeCenter.x);
  float dx=acrossBridge*bridgeFrame.w+bridgeCenter.x-p.x;
  float rayToBridge=dx/(sign(reflectedRay.x)*max(.001,abs(reflectedRay.x))+.00001);
  vec2 bridgeUV=vec2((p.y+rayToBridge*reflectedRay.z-bridgeCenter.y)/bridgeFrame.x+.5,
    (waterPoint.y+rayToBridge*reflectedRay.y-bridgeFrame.y)/bridgeFrame.z);
  if(sea<.5&&rayToBridge>0.&&rayToBridge<29.&&abs(dx)>.08&&
      bridgeUV.x>0.&&bridgeUV.x<1.&&bridgeUV.y>0.&&bridgeUV.y<1.){
    vec4 masonry=texture2D(riverBridge,vec2(bridgeUV.x,clamp(bridgeUV.y,.009,.991)*.5+(acrossBridge<0.?0.:.5)));
    vec3 stoneLight=mix(vec3(.091,.128,.142),vec3(.42,.43,.36),waterDay);
    reflected=mix(reflected,masonry.rgb*stoneLight,masonry.a*(1.-smoothstep(18.,29.,rayToBridge))*.88);
  }
`;}

// Beyond the submerged ground mesh the sea still supplies its own visible
// depth to the exposure pass. Keep a separate sheet for the shallow channel.
// Each GPU buffer covers only the vertices and indices of its own sheet.
export function createWaterSurfaces(group,geometry,riverIndices,material,name){
  function attach(g,m,label){
    const mesh=new THREE.Mesh(g,m);mesh.name=label;mesh.receiveShadow=true;mesh.renderOrder=3;
    group.add(mesh);return mesh;
  }
  const index=geometry.index;
  if(riverIndices===index.count)return [attach(geometry,material,name)];
  const seaMesh=new THREE.BufferGeometry(),firstSea=index.getX(riverIndices);
  for(const [key,value] of Object.entries(geometry.attributes)){
    const cut=firstSea*value.itemSize;
    seaMesh.setAttribute(key,new THREE.BufferAttribute(value.array.subarray(cut),value.itemSize));
    geometry.setAttribute(key,new THREE.BufferAttribute(value.array.subarray(0,cut),value.itemSize));
  }
  seaMesh.setIndex(new THREE.BufferAttribute(index.array.subarray(riverIndices).map(i=>i-firstSea),1));
  geometry.setIndex(new THREE.BufferAttribute(index.array.subarray(0,riverIndices),1));
  geometry.computeBoundingSphere();seaMesh.computeBoundingSphere();
  const offshore=material.clone();offshore.depthWrite=true;
  offshore.onBeforeCompile=material.onBeforeCompile;offshore.customProgramCacheKey=material.customProgramCacheKey;
  return [attach(geometry,material,name),attach(seaMesh,offshore,name+'-offshore')];
}

// UV.x is cross-stream (-1..1) or 2 + near-shore fraction offshore.
// UV.y is the local depth in units of .86m, measured against the real ground.
export function flowingWaterMaterial(channel){
  const material=new THREE.MeshPhongMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,shininess:79,specular:'#728c87'});
  // Each sheet is a plane. One two-sided pass covers both viewing directions.
  material.forceSinglePass=true;
  const time={value:0},rain={value:0},day={value:1},season={value:0},shading={value:new THREE.Color('#b4cbd1')};
  const bank={value:null},bridge={value:null},bridgeAt={value:channel?new THREE.Vector2(channel.bridgeX,channel.centre(channel.bridgeX)):new THREE.Vector2()};
  const frame=channel?.bridgeFrame;
  const frameUniform={value:frame?new THREE.Vector4(frame.width,frame.bottom,frame.height,frame.halfThickness):new THREE.Vector4(8,-.78,2.8,1.24)};
  const section={value:null};
  const sky=createMarineSky();
  const hasReefs=Boolean(channel?.shore),reefProfiles=hasReefs?{value:coastalReefProfiles()}:null;
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,sky.uniforms);
    if(hasReefs)shader.uniforms.coastReefs=reefProfiles;
    Object.assign(shader.uniforms,{waterClock:time,waterRain:rain,waterDay:day,waterHorizon:shading,waterSeason:season});
    if(channel)Object.assign(shader.uniforms,{riverBanks:bank,riverBridge:bridge,bridgeCenter:bridgeAt,bridgeFrame:frameUniform});
    if(channel?.trail)shader.uniforms.trailSection=section;
    shader.vertexShader=(channel?'attribute vec2 waterCurrent;varying vec2 currentAt;\n':'')+'varying vec3 waterPoint;varying vec2 waterBand;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwaterPoint=position;waterBand=uv;'+(channel?'currentAt=waterCurrent;':''));
    const inputs=channel?`varying vec2 currentAt;uniform sampler2D riverBanks,riverBridge;uniform vec2 bridgeCenter;uniform vec4 bridgeFrame;
      ${channel.trail?`uniform sampler2D trailSection;
      vec3 trailBanksAt(float x){return texture2D(trailSection,vec2(x/78.+.5,.5)).rgb*vec3(40.,40.,14.)-vec3(20.,20.,5.);}`:''}
      float riverEdge(float x,float side){return -10.+1.55*sin(x*.145+.4)+.45*sin(x*.35)+side*(4.28+.28*sin(x*.26+1.1));}
    `:'';
    shader.fragmentShader=seaWaveField+(hasReefs?'uniform vec4 coastReefs[5];\n':'')+inputs+'varying vec3 waterPoint;varying vec2 waterBand;uniform float waterClock,waterRain,waterDay,waterSeason;uniform vec3 waterHorizon;\n'+marineSky+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 p=waterPoint.xz;float sea=step(1.5,waterBand.x),t=waterClock;
      vec2 flow=${channel?'currentAt':'vec2(.21,.09)'};
      vec3 viewdir=normalize(cameraPosition-waterPoint),reflected,surfaceNormal;
      float rangeToWater=length(cameraPosition-waterPoint),glints=0.,contact=0.,spume=0.;
      if(sea>.5){
        vec4 ocean=seaSlope(p,t,rangeToWater,waterRain);
        surfaceNormal=normalize(vec3(ocean.x,1.,ocean.y));
        reflected=waterHorizon*mix(vec3(.68,.83,.91),vec3(.98,1.,1.),1.-smoothstep(.025,.54,viewdir.y));
        if(skyAvailable>.5){
          vec3 skyImage=openSky(reflect(-viewdir,surfaceNormal),rangeToWater,ocean.z);
          // Unresolved microfacets scatter some skylight. Distant cloud bands
          // lose their sharp image even when the whole swell is still visible.
          float distinct=(.32+.46*skyDay)*(1.-.52*smoothstep(13.,42.,rangeToWater));
          reflected=mix(reflected,skyImage,distinct);
        }
        ${hasReefs?reefOptics:''}
        glints=smoothstep(.56,.91,ocean.w)*(.19+.42*ocean.z)*(1.-smoothstep(6.,17.,rangeToWater));
      }else{
      float reach=.50+.32*sin(p.x*.50-p.y*.86)+.18*cos(p.y*1.37+p.x*.38);
      p.y+=flow.y*.56;
      float rippleWarp=.67*sin(p.x*.84+p.y*1.39)+.51*cos(p.y*2.64-p.x*.67)+flow.y*2.8;
      float large=sin(p.y*2.21+p.x*.67-t*1.23+sin(p.x*.57+p.y*.41)*.88);
      float crosswave=cos(p.x*3.13-p.y*2.29-t*.96+large*.84);
      float wavePhase=p.x*13.6+p.y*3.07+rippleWarp*2.9+large*1.73+crosswave*.92-t*(1.97+.38*flow.x);
      float fine=sin(wavePhase),filterSmall=1.-smoothstep(.54,2.3,fwidth(wavePhase));
      vec2 advected=vec2(p.x-t*.21,p.y);
      float packet=seaNoise(advected*vec2(.78,1.43));
      float amplitude=(.46+.45*reach+waterRain*.28+flow.x*.46)*(.57+.73*packet);
      float oblique=p.x*8.9-p.y*7.2+2.31*crosswave+1.13*rippleWarp-t*2.32;
      float transverse=cos(oblique)*(1.-smoothstep(.54,2.3,fwidth(oblique)))*(.88-packet);
      float chop=sin(p.y*13.4+p.x*4.1+1.73*crosswave+t*.89)*flow.x;
      float breaking=smoothstep(.24,.81,flow.x);
      float finerPhase=p.x*30.7-p.y*4.81+rippleWarp*3.65+fine*1.45-t*3.15;
      float tiny=cos(finerPhase)*(1.-smoothstep(.55,2.7,fwidth(finerPhase)));
      surfaceNormal=normalize(vec3((large*.056+crosswave*.042+fine*.058*filterSmall+.018*tiny+.067*transverse)*amplitude,1.,
        (.038*large+.044*crosswave+.020*tiny-.076*transverse+flow.y*.049+.044*chop*breaking)*amplitude));
      reflected=mix(waterHorizon,waterHorizon*vec3(.75,.87,.95),clamp(viewdir.y,0.,1.)*.64);
      if(skyAvailable>.5){
        vec3 skyRay=reflect(-viewdir,surfaceNormal);
        reflected=mix(reflected,openSky(skyRay,rangeToWater,.60),.67);
      }
      ${channel?localReflection(channel.trail):''}
      glints=smoothstep(.71,.986,fine)*smoothstep(.27,.91,tiny)*(.22+.79*flow.x)*filterSmall;
      }
      float rim=pow(1.-clamp(dot(viewdir,surfaceNormal),0.,1.),sea>.5?2.86:3.76);
      // Light bends toward the normal below water. Even at the horizon the
      // path through a shallow stream stays finite.
      float cosine=clamp(dot(viewdir,surfaceNormal),.001,1.);
      float underwater=sqrt(1.-.5628*(1.-cosine*cosine));
      float rs=(cosine-1.333*underwater)/(cosine+1.333*underwater);
      float rp=(1.333*cosine-underwater)/(1.333*cosine+underwater);
      float fresnel=.5*(rs*rs+rp*rp);
      float opticalDepth=(.018+.86*waterBand.y)/underwater;
      float absorption=1.-exp(-(.54+.59*waterRain)*opticalDepth);
      float waterOpacity=fresnel+(1.-fresnel)*absorption;
      diffuseColor.a*=sea>.5?mix(.53+.27*waterBand.y,1.,max(rim,smoothstep(3.,13.,rangeToWater))):
        clamp(waterOpacity,.028,.998);
    `).replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(mat3(viewMatrix)*surfaceNormal);')
      .replace('#include <opaque_fragment>',`float skyRatio=clamp(fresnel/max(.028,waterOpacity),0.,1.);
        if(sea>.5){
          float shallow=clamp(waterBand.x-2.,0.,1.)*(1.-smoothstep(6.,23.,rangeToWater));
          skyRatio=clamp(.073+.84*rim-.16*shallow*clamp(viewdir.y,0.,1.),.035,.94);
        }
        outgoingLight=mix(outgoingLight,reflected*vec3(.84,.96,.93),skyRatio);
        if(sea>.5){
          outgoingLight*=1.-contact;
          outgoingLight=mix(outgoingLight,vec3(.64,.73,.66)*(.21+.79*waterDay),spume*.59);
          float seaMist=smoothstep(19.,72.,rangeToWater)*(.29+.21*waterRain);
          outgoingLight=mix(outgoingLight,waterHorizon,seaMist);
        }
        outgoingLight+=vec3(.087,.107,.075)*glints*waterDay;
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey=()=>'stream-fresnel-v9-'+(hasReefs?'coast':channel?.trail?'walking':channel?'inland':'trail');
  const skyLight=scene=>{sky.bind(scene,shading.value);day.value=.18+.82*(scene.userData.gardenSky?.sunlight.value??1);};
  return {material,shading,skyLight,prepare(maps){bank.value=maps.bank;bridge.value=maps.bridge;section.value=maps.section;},update(t,c){
    time.value=t;rain.value=c?.weatherId==='rain'?1:0;season.value=c?.seasonId==='autumn'?1:c?.seasonId==='winter'?2:0;
    if(!channel)shading.value.setRGB(.43,.55,.57).multiplyScalar(day.value);
    return day.value;
  }};
}
