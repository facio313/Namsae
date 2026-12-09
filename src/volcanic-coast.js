import * as THREE from 'three';
import {Triangles,TAU,clamp,smooth,seeded,pick} from './world-geometry.js';
import {walkingGround} from './trail-ground-finish.js';
import {finishSurface} from './world-surface.js';
import {createMarineSky,marineSky,seaWaveField} from './ocean-waves.js';
import {lavaBenches,volcanicHorizon} from './volcanic-lava.js';

function ground(root,layout){
  const nx=113,nz=123,step=.50,rnd=seeded(9107),points=[],colors=[],groundMix=[],indices=[];
  const coal=new THREE.Color('#242c38'),ash=new THREE.Color('#575865'),shore=new THREE.Color('#222f3a'),
    sand=new THREE.Color('#bcad91'),track=new THREE.Color('#858171'),moss=new THREE.Color('#707951'),tint=new THREE.Color();
  for(let v=0;v<nz;v++)for(let u=0;u<nx;u++){
    const x=(u-(nx-1)/2+(rnd()-.5)*.19)*step,z=(v-(nz-1)/2+(rnd()-.5)*.19)*step;
    const y=layout.ground(x,z),radius=layout.radius(x,z),a=Math.atan2(z,x),d=layout.pathDistance(x,z);
    const lava=.42+.16*Math.sin(x*.34+z*.15)+.14*Math.cos(z*.53-x*.12)+.11*Math.sin(x*.21+z*.77)+.09*rnd();
    tint.copy(coal).lerp(ash,clamp(lava));
    const grass=clamp(.35+.25*Math.sin(x*.58-z*.49)+.23*Math.cos(z*.68+.45*x));
    tint.lerp(moss,grass*.49*(1-smooth(.70,.94,radius))*smooth(.65,2.1,d));
    const bank=smooth(.73,.89,radius)*(1-smooth(.93,1.05,radius));
    const pale=clamp(.30+.50*Math.sin(a*2+.75)+.24*Math.cos(a*5.0-.91));
    tint.lerp(sand,bank*pale*.86);tint.lerp(shore,.64*smooth(.89,1.03,radius));
    tint.lerp(track,(1-smooth(.52,1.38,d+.12*Math.sin(x*2.45-z*.81)))*(.72+.12*lava));
    const tread=1-smooth(.56,1.38,d+.12*Math.sin(2.45*x-z*.81));
    const darkBeach=smooth(.65,.94,radius),basalt=(1-smooth(.60,.87,radius))*(.31+.52*lava)*(1-.51*grass);
    groundMix.push(tread,darkBeach,basalt,grass*(1-smooth(.67,.95,radius))*.89);
    points.push(x,y,z);colors.push(tint.r,tint.g,tint.b);
    if(u<nx-1&&v<nz-1){
      const i=v*nx+u;
      if((u+v)%2)indices.push(i,i+nx,i+nx+1,i,i+nx+1,i+1);else indices.push(i,i+nx,i+1,i+1,i+nx,i+nx+1);
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();
  g.setAttribute('groundMix',new THREE.Float32BufferAttribute(groundMix,4));
  const material=walkingGround('island'),u=material.userData.weather;
  const mesh=new THREE.Mesh(g,material);mesh.name='검은 화산 모래와 닳은 산책길';mesh.receiveShadow=true;root.add(mesh);
  return (weather,time)=>{
    u.weatherWet.value=weather==='rain'?.92:weather==='mist'?.38:0;
    u.weatherRain.value=weather==='rain'?1:0;u.weatherTime.value=time;
  };
}

function coastRadius(layout,a){
  let lo=8,hi=36;const c=Math.cos(a),s=Math.sin(a);
  for(let n=0;n<15;n++){const mid=(lo+hi)*.5;if(layout.ground(mid*c,mid*s)>layout.seaY)lo=mid;else hi=mid;}
  return (lo+hi)*.5;
}

function ocean(root,layout){
  const positions=[],distances=[],colors=[],indices=[],count=146,radii=[];
  const bands=[-5,-2,-.6,-.12,.27,.63,1.13,1.8,3.2,5.8,10,17,29,48,74,108,146];
  const deep=new THREE.Color('#416a79'),tide=new THREE.Color('#779e98'),surf=new THREE.Color('#a0bbab'),c=new THREE.Color();
  for(let i=0;i<count;i++)radii.push(coastRadius(layout,i*TAU/count));
  for(let j=0;j<bands.length;j++)for(let i=0;i<count;i++){
    const a=i*TAU/count,d=bands[j],r=radii[i]+d;
    positions.push(r*Math.cos(a),layout.seaY,r*Math.sin(a));distances.push(d);
    c.copy(surf).lerp(tide,smooth(-1,2.7,d)).lerp(deep,smooth(1.8,15,d));
    c.multiplyScalar(.93+.075*Math.sin(a*4.0+d*.17));colors.push(c.r,c.g,c.b);
    if(j){const k=(j-1)*count+i,l=(j-1)*count+(i+1)%count;indices.push(k,l,k+count,k+count,l,l+count);}
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setAttribute('shoreMetres',new THREE.Float32BufferAttribute(distances,1));g.setIndex(indices);g.computeVertexNormals();
  const sky=createMarineSky(),u={...sky.uniforms,waterHorizon:{value:new THREE.Color('#94a9ae')},seaClock:{value:0},seaChop:{value:1},seaSun:{value:1}};
  const m=new THREE.MeshPhongMaterial({vertexColors:true,shininess:51,specular:'#314f52',side:THREE.DoubleSide});
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,u);
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float shoreMetres;varying float vBeach;varying vec3 vSea;uniform float seaClock,seaChop;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vSea=position;vBeach=shoreMetres;
        float shoal=1.-smoothstep(.0,12.,abs(vBeach));
        float curl=sin(vBeach*2.57-.87*seaClock+.30*sin(position.x*.93+position.z*.41));
        transformed.y+=seaChop*(1.-smoothstep(14.,66.,vBeach))*(.019*sin(position.z*.75+position.x*.35-seaClock*.89)
          +.014*cos(position.x*.58-position.z*.31-seaClock*.67)+shoal*.061*curl);
      `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying float vBeach;varying vec3 vSea;uniform float seaClock,seaChop,seaSun;
      uniform vec3 waterHorizon;
      ${seaWaveField}
      ${marineSky}
    `).replace('#include <color_fragment>',`#include <color_fragment>
        vec2 p=vSea.xz;float t=seaClock,along=p.x*.41+p.y*.33;
        float seaDistance=length(cameraPosition-vSea);
        vec4 waves=seaSlope(p,t,seaDistance,clamp((seaChop-.7)/1.1,0.,1.));
        float rough=waves.z,chop=waves.w;
        float crossWind=cos(p.x*.54-p.y*.32-.69*t+1.35*rough);
        float detail=1.-smoothstep(9.,29.,seaDistance);
        vec3 movingNormal=normalize(vec3(waves.x*seaChop,1.,waves.y*seaChop));
        vec3 toEye=normalize(cameraPosition-vSea);float fresnel=pow(1.-clamp(dot(toEye,movingNormal),0.,1.),2.64);
        float farSea=smoothstep(2.,16.,vBeach),shallow=1.-smoothstep(-.3,5.,vBeach);
        vec3 sky=waterHorizon;
        if(skyAvailable>.5){
          vec3 cloudImage=openSky(reflect(-toEye,movingNormal),seaDistance,rough);
          sky=mix(waterHorizon,cloudImage,(.44+.30*skyDay)*(1.-.54*smoothstep(14.,55.,seaDistance)));
        }
        vec3 surfTint=mix(vec3(.018,.073,.084),vec3(.055,.147,.14),1.-farSea);
        diffuseColor.rgb=mix(diffuseColor.rgb,surfTint,(.15+.36*farSea)*(.87+.13*rough));
        float glint=smoothstep(.56,.94,chop)*(.16+.35*rough)*detail;
        float curl=.24+.27*sin(.77*along-.87*t)+.22*(rough-.5);
        float fineFoam=seaNoise(p*vec2(3.6,5.0)+vec2(.1*chop,-.23*t));
        float width=.14+.10*seaChop+.045*rough+min(.14,fwidth(vBeach)*.42);
        float front=(1.-smoothstep(width*.24,width*1.44,abs(vBeach-curl+(fineFoam-.5)*.12)));
        float comb=(1.-smoothstep(.037,.16,abs(vBeach-curl-1.03-.31*crossWind)))*smoothstep(.40,.81,fineFoam+rough*.13);
        float wash=(1.-smoothstep(.05,.84,abs(vBeach-curl+.41)))*smoothstep(.51,.81,fineFoam)*.36;
        float whitecap=smoothstep(.78,.96,rough)*smoothstep(.85,.99,chop)*clamp(seaChop-.45,0.,1.)*farSea*detail;
        float foam=max(max(front*(.50+.50*fineFoam),comb*.67),max(wash,whitecap*.63));
        // Spent swells meet the offshore column bases as well as the beach.
        float shoreStack=min(min(length((p-vec2(-27.,-18.))*vec2(.91,1.08))-1.84,length((p-vec2(25.,-13.))*vec2(.95,1.04))-1.51),
          min(length((p-vec2(27.,-10.))*vec2(.94,1.11))-1.34,length((p-vec2(-19.,23.))*vec2(.91,1.07))-.99));
        float surge=.23+.38*(.5+.5*sin(t*.93+along*.91))+.13*(fineFoam-.5);
        float rim=1.-smoothstep(.08,.29+.09*rough,abs(shoreStack-surge));
        float eddy=(1.-smoothstep(.12,1.25,abs(shoreStack-.13)))*smoothstep(.32,.82,fineFoam)*.48;
        foam=max(foam,max(rim*(.51+.40*fineFoam),eddy));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.65,.75,.70),foam*.64);
      `).replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(mat3(viewMatrix)*movingNormal);')
      .replace('#include <opaque_fragment>',`
        float reflection=(.10+.70*fresnel)*mix(.60,.98,farSea)*(1.-.72*foam);
        outgoingLight=mix(outgoingLight,sky*vec3(.82,.92,.93),reflection);
        outgoingLight+=vec3(.078,.090,.071)*glint*seaSun;
        outgoingLight=mix(outgoingLight,waterHorizon,smoothstep(20.,83.,seaDistance)*.34);
        outgoingLight=mix(outgoingLight,vec3(.70,.78,.74)*(.18+.82*seaSun),foam*.48);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey=()=>'black-sand-surf-v4';
  const mesh=new THREE.Mesh(g,m);mesh.receiveShadow=true;mesh.name='대양과 검은 해변의 파도';mesh.onBeforeRender=(_renderer,scene)=>sky.bind(scene,u.waterHorizon.value);root.add(mesh);
  return (t,weather,light)=>{u.seaClock.value=t;u.seaSun.value=light;u.seaChop.value=weather==='rain'?1.72:weather==='mist'?.69:1;};
}

const BASALT=['#4d4b49','#545353','#575251','#494c50','#5b5654','#505655'];
function column(tri,x,z,r,bottom,top,angle,rnd){
  const rings=[],m=6,steps=[[bottom,.91],[bottom+(top-bottom)*.53,1.0],[top-.12*r,.985],[top,.87]];
  const tiltX=(rnd()-.5)*.13,tiltZ=(rnd()-.5)*.13,rough=Array.from({length:m},()=>.95+.09*rnd());
  for(const [y,scale] of steps){
    const u=(y-bottom)/(top-bottom);rings.push(rough.map((v,j)=>{
      const a=angle+j*TAU/m,rr=r*scale*v;
      return [x+Math.cos(a)*rr+u*tiltX,y+Math.sin(a+angle)*.041*r*u,z+Math.sin(a)*rr+u*tiltZ];
    }));
  }
  for(let j=0;j<m;j++){
    const n=(j+1)%m,face=pick(BASALT,rnd);
    for(let q=0;q<3;q++){
      const a=rings[q][j],b=rings[q][n],c=rings[q+1][n],d=rings[q+1][j];
      const tint=q===2?'#686968':face;tri.tri(a,d,b,tint);tri.tri(b,d,c,tint);
    }
    tri.tri(rings[3][j],[x+tiltX,top+.018,z+tiltZ],rings[3][n],rnd()<.18?'#7b7c67':'#6d706a');
  }
}
function cliffs(root,l){
  const rock=new Triangles(),rnd=seeded(5481),radius=.54;
  for(let i=-32;i<=32;i++)for(let j=-38;j<=38;j++){
    const x=i*.90+(j%2)*.449,z=j*.78,rad=l.radius(x,z),a=Math.atan2(z,x);
    if(rad<.985||rad>1.12||Math.abs(x-l.dock.x)<2.8&&z>17)continue;
    const reach=Math.max(Math.cos(a+2.44),Math.cos(a+.34)*.984,Math.cos(a-2.91)*.982);
    if(reach<.913+.032*Math.sin(1.2*x+.48*z))continue;
    const peak=(.44+3.50*(1-smooth(.984,1.12,rad)))*smooth(.89,1.00,reach)+.33*Math.cos(a*16);
    const top=l.seaY+.23+.26*Math.ceil(peak/.26)+rnd()*.09;
    if(top<=l.seaY+.12||l.canWalk(x,z))continue;
    column(rock,x,z,radius*(.91+.10*rnd()),l.seaY-1.2,top,.52,rnd);
  }
  // Small offshore basalt stacks have a common grain direction with the neighbouring cape.
  for(const [cx,cz,h,size] of [[-27,-18,5.7,1.0],[25,-13,4.7,.83],[27,-10,2.9,.76],[-19,23,2.2,.56]]){
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const d=Math.hypot(i+.37*j,j*.84);if(d>2.08)continue;
      column(rock,cx+(i+j*.5)*.89*size,cz+j*.79*size,.54*size,l.seaY-.88,l.seaY+h*(1-.30*d)+.25*rnd(),.52,rnd);
    }
  }
  lavaBenches(rock,l);
  const mesh=rock.mesh(root,{name:'해식 절벽의 현무암 주상절리',cast:true});finishSurface(mesh.material,'rock',false);
  const previous=mesh.material.onBeforeCompile;
  mesh.material.onBeforeCompile=function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      vec2 basaltCoord=surfacePaper();
      float waterline=1.-smoothstep(-.63,-.12,vPaintWorld.y);
      float localWidth=max(fwidth(basaltCoord.x),fwidth(basaltCoord.y));
      float readable=1.-smoothstep(.016,.055,localWidth);
      vec2 poreCell=basaltCoord*vec2(19.0,27.0);
      vec2 origin=floor(poreCell),jitter=vec2(paintHash(origin),paintHash(origin+vec2(11.3,2.6)))-.5;
      vec2 cavity=(fract(poreCell)-.5-.47*jitter)*vec2(1.,1.24);
      float pores=(1.-smoothstep(.069,.245,length(cavity)))*readable*step(.54,paintHash(origin+2.5));
      float crust=smoothstep(.59,.83,paintNoise(basaltCoord*3.25)+.08*paintNoise(basaltCoord*12.1));
      diffuseColor.rgb*=1.-pores*.36-.19*waterline;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.179,.144,.112),crust*.14*(1.-waterline));
      roughnessFactor=mix(roughnessFactor,.49,waterline*.73);
    `);
  };
  mesh.material.customProgramCacheKey=()=>'volcanic-salt-basalt-v2';
}
export function volcanicCoast(root,layout){
  const sand=ground(root,layout),water=ocean(root,layout);cliffs(root,layout);const profile=volcanicHorizon(root,layout.seaY);
  return (time,weather,light)=>{sand(weather,time);water(time,weather,light);profile(time,weather,light);};
}
