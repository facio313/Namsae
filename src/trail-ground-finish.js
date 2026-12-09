import * as THREE from 'three';
import {finishSurface} from './world-surface.js';
import {surfaceMap} from './surface-maps.js';

// The two ends of a walking route share its geology while gradual changes
// in the vegetation, worn tread, bank and shore get separate ground samples.
const sites={
  estuary:{low:'litter',high:'grass',tread:'wet-forest',bank:'stone',shore:'sand',treadRelief:'wet-forest',bankRelief:'stone'},
  pass:{low:'grass',high:'moor',tread:'trail',bank:'lichen',shore:'gravel',treadRelief:'gravel',bankRelief:'lichen'},
  headland:{low:'grass',high:'moor',tread:'trail',bank:'stone',shore:'sand',treadRelief:'gravel',bankRelief:'stone'},
  mist:{low:'litter',high:'grass',tread:'wet-forest',bank:'lichen',shore:'soil',treadRelief:'wet-forest',bankRelief:'lichen'},
  island:{low:'stone',high:'moor',tread:'trail',bank:'stone',shore:'dark-shore',treadRelief:'gravel',bankRelief:'stone'}
};
export function walkingGround(id){
  const site=sites[id],island=id==='island',mist=id==='mist';
  const m=finishSurface(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.94}),'ground',false);
  const original=m.onBeforeCompile;m.onBeforeCompile=s=>{
    original(s);
    for(const k of ['low','high','tread','bank','shore'])s.uniforms['walk_'+k]={value:surfaceMap(site[k])};
    for(const k of ['treadRelief','bankRelief'])s.uniforms['walk_'+k]={value:surfaceMap(site[k],'surface')};
    s.uniforms.walk_shoreRelief={value:surfaceMap(site.shore,'surface')};
    s.vertexShader='attribute vec4 groundMix;varying vec4 routeMix;\n'+s.vertexShader.replace('#include <color_vertex>','#include <color_vertex>\nrouteMix=groundMix;');
    s.fragmentShader=`varying vec4 routeMix;
      uniform sampler2D walk_low,walk_high,walk_tread,walk_bank,walk_shore,walk_treadRelief,walk_bankRelief,walk_shoreRelief;
    `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 xz=vPaintWorld.xz;
      float patches=paintNoise(xz*1.1)*.63+.37*paintNoise(xz*6.1);
      float worn=smoothstep(.12,.87,routeMix.x+(patches-.5)*.35);
      float sand=smoothstep(.11,.91,routeMix.y+(patches-.5)*.24);
      float stone=smoothstep(.11,.92,routeMix.z+(patches-.5)*.36);
      float altitude=smoothstep(.02,.94,routeMix.w+(patches-.5)*.30);
      vec2 turfUV=mat2(.89,.456,-.456,.89)*xz*.49;
      vec2 highUV=mat2(.75,-.661,.661,.75)*xz*.40+.25;
      vec2 treadUV=mat2(.956,.292,-.292,.956)*xz*${mist?'.67':island?'.42':'.51'};
      vec2 rockUV=abs(vPaintNormal.y)>.64?xz:abs(vPaintNormal.x)>abs(vPaintNormal.z)?vPaintWorld.zy:vPaintWorld.xy;
      rockUV=rockUV*.72+vec2(.32,.14);vec2 sandUV=xz*.62+.43;
      vec3 base=texture2D(walk_low,turfUV).rgb,upper=texture2D(walk_high,highUV).rgb;
      vec3 tread=texture2D(walk_tread,treadUV).rgb,rock=texture2D(walk_bank,rockUV).rgb,beach=texture2D(walk_shore,sandUV).rgb;
      ${island?`base=mix(vec3(dot(base,vec3(.25,.60,.15))),base,.23)*vec3(.30,.32,.35);
          upper*=vec3(.64,.71,.56);rock*=vec3(.30,.316,.338);tread*=vec3(.61,.60,.55);`:
        mist?`base*=vec3(.74,.90,.77);upper*=vec3(.73,.92,.76);tread*=vec3(1.19,1.15,.99);
          rock*=vec3(.69,.85,.74);beach*=vec3(.85,1.02,.97);`:
        `rock*=vec3(.85,.93,.91);tread*=vec3(1.06,1.015,.91);beach*=vec3(.94,.96,.87);`}
      vec3 land=mix(base,upper,altitude);land=mix(land,tread,worn);land=mix(land,rock,stone*(1.-.66*worn));
      land=mix(land,beach,sand*(1.-.40*worn));
      vec3 tint=clamp(.74+sqrt(max(vec3(0.),vColor.rgb))*.58,vec3(.78),vec3(1.15));
      diffuseColor.rgb=land*tint*(.91+.13*patches);
    `).replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec2 detailUV=treadUV;
      vec2 relief;
      if(sand>.43){detailUV=sandUV;relief=texture2D(walk_shoreRelief,detailUV).rg;}
      else if(stone>.42&&worn<.62){detailUV=rockUV;relief=texture2D(walk_bankRelief,detailUV).rg;}
      else relief=texture2D(walk_treadRelief,detailUV).rg;
      relief=(relief*2.-1.)*(.23+.34*max(sand,max(stone,worn)));
      vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition),c=cross(b,normal),d=cross(normal,a);
      vec2 u=dFdx(detailUV),v=dFdy(detailUV);vec3 t=c*u.x+d*v.x,q=c*u.y+d*v.y;
      float gain=inversesqrt(max(1.e-10,max(dot(t,t),dot(q,q))));normal=normalize(normal+(t*relief.x+q*relief.y)*gain);
    `);
  };m.customProgramCacheKey=()=>'walking-soil-'+id;return m;
}
