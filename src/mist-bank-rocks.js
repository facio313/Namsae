import * as THREE from 'three';
import {landscapeAtlas} from './landscape-atlas.js';
import {mistBankDistance,mistWaterY} from './mist-layout.js';
import {surfaceMap} from './surface-maps.js';

const carpet=landscapeAtlas(new URL('./art/woodland-floor.webp',import.meta.url),'물안개를 머금은 바위이끼',4);

// Stream-worn schist still breaks on low, tilted planes. The uneven bevel
// rounds the exposed edges while the upper lamination stays nearly planar.
function schistBlock(simple){
  const profile=[[-.86,-.42],[-.42,-.86],[.36,-.91],[.87,-.58],[.99,-.04],[.64,.64],[.21,.89],[-.57,.73],[-.98,.19]];
  const sections=simple?[[-.59,.78],[.22,1.0],[.56,.69]]:[[-.66,.59],[-.40,.91],[.09,1.0],[.39,.88],[.57,.70]];
  const pos=[],index=[],n=profile.length;
  for(let j=0;j<sections.length;j++)for(let i=0;i<n;i++){
    const [y,scale]=sections[j],[x,z]=profile[i],wander=.047*Math.sin(i*2.7+j*.84);
    pos.push((x+wander)*scale+y*.17,y+.115*x-.076*z+.045*Math.cos(i*2.1+j*.43),z*scale-wander+y*.075);
    if(j>0){const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;index.push(a,a+n,b,b,a+n,b+n);}
  }
  const k=pos.length/3,last=(sections.length-1)*n;pos.push(.06,.59,.07,-.07,-.68,.01);
  for(let i=0;i<n;i++)index.push(k,last+(i+1)%n,last+i,k+1,i,(i+1)%n);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals();return g;
}

export function mistCliffFinish(mat){
  const scan=surfaceMap('stone'),weather={weatherWet:{value:.45},weatherRain:{value:0},weatherTime:{value:0},weatherSnow:{value:0},weatherSky:{value:new THREE.Color()}};
  mat.userData.weather=weather;mat.roughness=.85;
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,weather);if(scan)shader.uniforms.gorgeMineral={value:scan};
    shader.vertexShader='varying vec3 slatePoint,slateNormal;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n slatePoint=position;slateNormal=normal;');
    shader.fragmentShader='varying vec3 slatePoint,slateNormal;uniform float weatherWet;\n'+(scan?'uniform sampler2D gorgeMineral;\n':'')+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
      vec3 p=slatePoint;float cap=smoothstep(.30,.85,slateNormal.y);
      float joint=p.y*9.7+p.x*1.3+p.z*.71+.68*sin(p.x*2.3+p.z*.75);
      float plane=sin(joint)*.5+.5;float feather=(1.-smoothstep(.31,2.15,fwidth(joint)));
      float grain=0.;
      ${scan?`vec3 mineral=mix(texture2D(gorgeMineral,vec2(p.x*.78+p.z*.32,p.y*.83+p.z*.16)).rgb,texture2D(gorgeMineral,p.xz*.71).rgb,cap);
      float lum=dot(mineral,vec3(.23,.64,.13));grain=clamp((lum-.32)*2.3,-.40,.54);
      diffuseColor.rgb=diffuseColor.rgb*(1.+grain)+.17*(mineral-vec3(lum));`:''}
      float wet=max(weatherWet*.44,(1.-smoothstep(.45,3.6,abs(p.x+2.)))*(.52+.32*plane));
      float pale=smoothstep(.80,.99,plane)*feather;
      diffuseColor.rgb*=1.-wet*.28;diffuseColor.rgb+=vec3(.046,.051,.045)*pale*(.61+grain);
      float spores=cap*smoothstep(.35,.86,plane*.47+grain*.56+.39);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.112,.158,.071)*(.85+grain*.52),spores*.60);`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(.91,.46,wet);');
  };mat.customProgramCacheKey=()=>'mist-cleaved-slate-v1';
}

export class MistBankRocks {
  constructor(){this.stones=[];}

  add(x,y,z,sx,sy,sz,color,ax,ay,az,moss){
    this.stones.push({x,y,z,sx,sy,sz,color,ax,ay,az,moss});
  }

  finish(root){
    const high=schistBlock(false),low=schistBlock(true),count=this.stones.length;
    const station=new THREE.InstancedBufferAttribute(new Float32Array(count*3),3);
    high.setAttribute('stoneSite',station);low.setAttribute('stoneSite',station);
    const moss=carpet(),grain=surfaceMap('stone'),m=new THREE.MeshStandardMaterial({roughness:.88});
    const weather={weatherWet:{value:.45},weatherSnow:{value:0},weatherRain:{value:0},weatherTime:{value:0},weatherSky:{value:new THREE.Color()}};
    m.userData.weather=weather;
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,weather,{fernMoss:{value:moss}});if(grain)shader.uniforms.gorgeStone={value:grain};
      shader.vertexShader='attribute vec3 stoneSite;varying vec3 brookRock,localRock,mistStoneSite;varying float top;\n'+shader.vertexShader
        .replace('#include <begin_vertex>',`#include <begin_vertex>
          localRock=position;brookRock=(instanceMatrix*vec4(position,1.)).xyz;mistStoneSite=stoneSite;
          vec3 sq=vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz));
          top=normalize(mat3(instanceMatrix)*(normal/max(sq,vec3(.00001)))).y;`);
      shader.fragmentShader='uniform sampler2D fernMoss;uniform float weatherWet;varying vec3 brookRock,localRock,mistStoneSite;varying float top;\n'+
        (grain?'uniform sampler2D gorgeStone;\n':'')+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec3 p=brookRock;float cap=smoothstep(.19,.83,top);
        float under=mistStoneSite.y*(1.-smoothstep(-.04,.44,p.y-mistStoneSite.x));
        float fold=.53+.26*sin(p.x*4.65+p.z*1.36-p.y*2.12)+.17*cos(p.z*4.1+p.y*3.9);
        float crystal=fold;
        ${grain?`vec3 pebble=texture2D(gorgeStone,vec2(p.x*.84+p.z*.42,p.y+.16*p.z)*1.05).rgb;
          vec3 face=mix(pebble,texture2D(gorgeStone,p.xz*.94).rgb,cap);
          crystal=dot(face,vec3(.23,.66,.11));diffuseColor.rgb*=clamp(.42+1.85*crystal,.57,1.55);
          diffuseColor.rgb+=.12*(face-vec3(crystal));`:''}
        vec2 mossUV=clamp(.50+localRock.xz*.43,vec2(.018),vec2(.982));
        vec4 tuft=texture2D(fernMoss,.5*mossUV);
        float growth=mistStoneSite.z*cap*(.32+.68*tuft.a)*smoothstep(.18,.76,fold+crystal*.45);
        vec3 mossColour=mix(vec3(.088,.126,.044),tuft.rgb*vec3(.78,.99,.81),.79);
        diffuseColor.rgb=mix(diffuseColor.rgb,mossColour,clamp(growth,0.,.93));
        float ash=smoothstep(.71,.94,sin(12.*p.y+1.9*p.x+.54*sin(p.z*4.4)))*smoothstep(.61,.93,fold);
        diffuseColor.rgb+=vec3(.055,.05,.035)*ash*(1.-growth);
        float damp=max(under*.95,weatherWet*(.20+.33*fold));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.49,.61,.65),damp);
        `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(.89,.42,damp)*(1.-.06*crystal);');
    };
    m.customProgramCacheKey=()=>'mist-stream-stone-v1';
    const mesh=new THREE.InstancedMesh(high,m,count),at=new THREE.Object3D(),ink=new THREE.Color();
    for(let i=0;i<count;i++){
      const s=this.stones[i];at.position.set(s.x,s.y,s.z);at.rotation.set(s.ax,s.ay,s.az);at.scale.set(s.sx,s.sy,s.sz);at.updateMatrix();
      mesh.setMatrixAt(i,at.matrix);mesh.setColorAt(i,ink.set(s.color));
      const d=mistBankDistance(s.x,s.z);
      station.setXYZ(i,mistWaterY(s.z),1-THREE.MathUtils.smoothstep(d,.32,2.86),s.moss);
    }
    mesh.userData.setSceneryLight=on=>{const next=on?low:high;if(mesh.geometry!==next){mesh.geometry.dispose();mesh.geometry=next;}};
    mesh.name='물가에 드러난 이끼 낀 편암';mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();
    root.add(mesh);this.stones.length=0;return mesh;
  }
}
