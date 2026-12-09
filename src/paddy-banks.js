import * as THREE from 'three';
import {surfaceMap} from './surface-maps.js';
import {PADDY_PLOTS} from './rice-paddy-layout.js';
import {makeMaterial} from './model-form.js';

// Colours identify finishes while the banks, gate and reinforcing stones are
// assembled. One material keeps both terraces in a single static draw call.
const finish=new Map();
for(const [id,list] of [
  [1,'685544 665341 6c5844 715a43 766247 635440 7e6b50 544934 665b45'],
  [2,'87826b 797965 817e66 9a9b81'],
  [3,'89905c 89915c 869059 8b925b'],
  [4,'84644a c8b995'],
  [5,'967857 9e805b 987456 b2966d 725e48'],
  [6,'6b705b bcad84 70705a 80775a b09a69 878274 5f6558']
])for(const hex of list.split(' '))finish.set(parseInt(hex,16),id);

export function markBank(mesh){
  const g=mesh.geometry,col=g.attributes.color,kind=new Float32Array(col.count),c=new THREE.Color();
  for(let i=0;i<col.count;i++)kind[i]=finish.get(c.fromBufferAttribute(col,i).getHex(THREE.SRGBColorSpace))??0;
  g.setAttribute('dikeFinish',new THREE.Float32BufferAttribute(kind,1));return mesh;
}
export function paddyBankMaterial(){
  const mat=makeMaterial(),level={value:new THREE.Vector3(...PADDY_PLOTS.map(p=>p.bedY))};
  mat.defaultAttributeValues={dikeFinish:[0]};mat.userData.level=level;
  mat.onBeforeCompile=s=>{
    s.uniforms.paddyLevel=level;
    for(const [name,map] of Object.entries({dikeMud:'soil',dikeSod:'grass',dikeRock:'stone',sluiceWood:'wood'}))s.uniforms[name]={value:surfaceMap(map)};
    s.uniforms.clayRelief={value:surfaceMap('soil','surface')};s.uniforms.grainRelief={value:surfaceMap('wood','surface')};
    s.vertexShader='attribute float dikeFinish;varying float finishId;varying vec3 groundPt,faceDir;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n finishId=dikeFinish;groundPt=(modelMatrix*vec4(position,1.)).xyz;faceDir=normal;');
    s.fragmentShader='varying float finishId;varying vec3 groundPt,faceDir;uniform vec3 paddyLevel;uniform sampler2D dikeMud,dikeSod,dikeRock,sluiceWood,clayRelief,grainRelief;\n'+s.fragmentShader
      .replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
        float finish=floor(finishId+.5);
        vec2 groundUv=abs(faceDir.y)>.55?groundPt.xz:abs(faceDir.z)>abs(faceDir.x)?groundPt.xy:groundPt.zy;
        groundUv*=.80;
        float wline=groundPt.z< -18.33?paddyLevel.y:(groundPt.x>15.81?paddyLevel.z:paddyLevel.x);
        float soaking=1.-smoothstep(wline-.01,wline+.147,groundPt.y);
        vec2 timberUv=finish==4.?vec2(groundPt.y*.77,(groundPt.x+groundPt.z)*.87):vec2(groundPt.z*.95+groundPt.x*.20,groundPt.y*.81);
        if(finish==1.){
          vec3 mud=texture2D(dikeMud,groundUv).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,mud*vec3(1.49,1.42,1.16),.81)*mix(1.,.63,soaking);
        }else if(finish==2.){
          diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(dikeRock,groundUv*.78+.22).rgb*vec3(.92,.99,.92),.79)*(1.-.23*soaking);
        }else if(finish==3.)diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(dikeSod,groundPt.xz*1.08).rgb,.79);
        else if(finish==4.||finish==5.){
          vec3 wood=texture2D(sluiceWood,timberUv).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,wood*(.77+vColor.rgb*.88),.90)*(1.-soaking*.31);
        }
      `)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        if(finish>0.)roughnessFactor=finish==6.?.52:mix(.90,.37,soaking);
      `)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
        if(finish==6.)metalnessFactor=.58;`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        if(finish==1.||finish==4.||finish==5.){
          vec2 uvv=finish==1.?groundUv:timberUv;
          vec2 bump=(finish==1.?texture2D(clayRelief,uvv):texture2D(grainRelief,uvv)).rg*2.-1.;
          vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec2 u=dFdx(uvv),v=dFdy(uvv);
          vec3 p=cross(dy,normal),q=cross(normal,dx),t=p*u.x+q*v.x,b=p*u.y+q*v.y;
          float inv=inversesqrt(max(1e-10,max(dot(t,t),dot(b,b))));
          normal=normalize(normal+(t*bump.x+b*bump.y)*inv*(finish==1.?.48:.36));
        }`);
  };
  mat.customProgramCacheKey=()=>'puddled-soil-timber-sluices';return mat;
}
