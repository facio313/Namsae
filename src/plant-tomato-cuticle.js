import {Float32BufferAttribute} from 'three';
import {surfaceMap} from './surface-maps.js';

// Only the pericarp samples the photographed fruit flank. The calyx, blossom
// scar and pedicel keep their own tissues in the same reproductive draw call.
export function applyTomatoCuticle(mesh,form,organ) {
  const patch=form.cropStudies.find(study=>study.kind==='tomato-skin');
  const colorPlate=surfaceMap('macro-leaves','color',true);
  if(!patch||!colorPlate)return;
  const attr=new Float32Array(mesh.geometry.attributes.position.count*3);
  for(let i=0;i<patch.coordinates.length;i+=2){
    const j=(patch.start+i/2)*3;
    attr[j]=patch.coordinates[i];attr[j+1]=patch.coordinates[i+1];attr[j+2]=1;
  }
  mesh.geometry.setAttribute('tomatoUv',new Float32BufferAttribute(attr,3));
  const material=mesh.material,compile=material.onBeforeCompile,key=material.customProgramCacheKey();
  material.onBeforeCompile=function(shader,renderer){
    compile.call(this,shader,renderer);
    shader.uniforms.fruitPhoto={value:colorPlate};
    shader.uniforms.fruitPhase={value:(organ.seed>>>0)%65519/65519};
    shader.vertexShader='attribute vec3 tomatoUv; varying vec3 vTomatoUv;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvTomatoUv=tomatoUv;');
    shader.fragmentShader=`
      uniform sampler2D fruitPhoto; uniform float fruitPhase;
      varying vec3 vTomatoUv;
      float peelHash(vec2 p){
        vec3 z=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));z+=dot(z,z.yxz+31.32);
        return fract((z.x+z.y)*z.z);
      }
      float cuticleNoise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(peelHash(i),peelHash(i+vec2(1,0)),f.x),
                   mix(peelHash(i+vec2(0,1)),peelHash(i+vec2(1,1)),f.x),f.y);
      }
    `+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float peelRelief=0.,peelRoughness=.42;
      if(vTomatoUv.z>.5){
        // The authentic colour plate occupies cell 14 of the garden's macro
        // atlas. Offset the periodic longitude per fruit, preserving the poles.
        vec2 st=vec2(fract(vTomatoUv.x+fruitPhase),vTomatoUv.y);
        vec2 rect=vec2(1544.5,760.-vTomatoUv.y*751.);
        vec3 photo=texture2D(fruitPhoto,(rect+vec2(st.x*751.,0.))/3072.).rgb;
        float grain=dot(photo,vec3(.34,.56,.10)),latitude=vTomatoUv.y,angle=6.28318*st.x;
        vec2 body=vec2(cos(angle)*2.31+sin(angle)*.69,latitude*6.1+sin(angle)*.46);
        float blush=cuticleNoise(body+fruitPhase*16.)*.74+cuticleNoise(body*3.9)*.26;
        vec2 cells=vec2(st.x*196.,latitude*99.);
        vec2 cell=floor(cells),sub=fract(cells)-.5;
        vec2 offset=vec2(peelHash(cell),peelHash(cell+42.1))*.66-.33;
        float gland=1.-smoothstep(.025,.105,length(sub-offset));
        float pore=gland*smoothstep(.56,.91,peelHash(cell+10.13));
        float shoulder=smoothstep(.59,.94,latitude);
        float tone=clamp(.60+grain*2.75,.67,1.36);
        diffuseColor.rgb*=tone*(.83+.30*blush)*vec3(1.04,.89+.33*blush,.92+.14*blush);
        // Faint chlorophyll persists at the calyx. Outer shoulders and
        // individual lenticels catch light quite differently to the ripe cheek.
        float rib=.5+.5*cos(5.*angle+1.5*fruitPhase+.41*sin(angle+latitude*8.));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.66,1.23,.63)+vec3(.013,.019,.001),
          shoulder*(.28+.45*rib));
        diffuseColor.rgb+=vec3(.065,.040,.016)*pore*(.35+.65*shoulder);
        peelRoughness=clamp(.135+.16*blush+.13*shoulder+.13*pore,.16,.48);
        peelRelief=.00013*grain+.000034*cuticleNoise(cells*1.59)-.000078*pore;
      }
    `).replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      if(vTomatoUv.z>.5)roughnessFactor=peelRoughness;
    `).replace('#include <clearcoat_normal_fragment_begin>',`
      if(vTomatoUv.z>.5){
        vec3 du=dFdx(-vViewPosition),dv=dFdy(-vViewPosition);
        vec3 a=cross(dv,normal),b=cross(normal,du);float det=dot(du,a);
        if(abs(det)>1.e-16)normal=normalize(abs(det)*normal-sign(det)*(dFdx(peelRelief)*a+dFdy(peelRelief)*b));
      }
      #include <clearcoat_normal_fragment_begin>
    `);
  };
  material.customProgramCacheKey=()=>key+'-macro-tomato-cuticle-v1';
}
