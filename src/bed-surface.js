import {surfaceMap} from './surface-maps.js';
const noise=`
float clodHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+31.32);return fract((q.x+q.y)*q.z);}
float clodNoise(vec2 p){
  vec2 i=floor(p),t=fract(p);t=t*t*(3.-2.*t);
  return mix(mix(clodHash(i),clodHash(i+vec2(1.,0.)),t.x),mix(clodHash(i+vec2(0.,1.)),clodHash(i+1.),t.x),t.y);
}
`;
export function bedSurface(material,weather,soil){
  const base=material.onBeforeCompile;
  material.onBeforeCompile=(shader,renderer)=>{
    base(shader,renderer);
    if(!soil){
      shader.uniforms.cutColor={value:surfaceMap('wood-end')};shader.uniforms.cutRelief={value:surfaceMap('wood-end','surface')};
      shader.vertexShader='attribute vec3 cutFace;varying vec3 crossCut;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncrossCut=cutFace;');
      shader.fragmentShader='uniform sampler2D cutColor,cutRelief;varying vec3 crossCut;\n'+shader.fragmentShader;
    }
    shader.uniforms.bedSnow=weather.snow;shader.uniforms.bedRain=weather.wet;
    shader.vertexShader=(soil?'attribute float hydration;varying float bedHydration;\n':'')+'varying vec3 bedPoint;varying float bedUp;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      bedPoint=position;bedUp=normal.y;${soil?'bedHydration=hydration;':''}`);
    shader.fragmentShader=(soil?'varying float bedHydration;\n':'')+`uniform float bedSnow,bedRain;varying float bedUp;varying vec3 bedPoint;\n`+noise+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>',`
      float mottling=clodNoise(bedPoint.xz*4.8)*.67+.33*clodNoise(bedPoint.xz*18.4+vec2(2.,.6));
      ${soil?'':`float cut=smoothstep(.77,.96,crossCut.z);
        if(cut>.004){
          vec3 rings=texture2D(cutColor,crossCut.xy).rgb;
          diffuseColor.rgb=mix(diffuseColor.rgb,rings*vec3(.93,.82,.69)*vColor.rgb,cut);
        }
        float splash=clodNoise(vec2(bedPoint.x+bedPoint.z,bedPoint.y)*vec2(5.2,16.));
        float dampFoot=1.-smoothstep(.012,.088+splash*.062,bedPoint.y);
        float topDamp=bedRain*(.26+.58*smoothstep(.08,.9,bedUp));
        diffuseColor.rgb*=1.-dampFoot*(.13+.105*splash)-topDamp*.25;`}
      float frost=bedSnow*smoothstep(.75-bedSnow*.64,.92-bedSnow*.58,mottling)*smoothstep(.45,.90,bedUp);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.81,.84)*(.86+.14*mottling),frost);
      #include <alphamap_fragment>`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
      float moisture=${soil?'smoothstep(.48,.97,bedHydration)*(.65+.35*mottling)':'bedRain*(.25+.75*smoothstep(.18,.88,bedUp))'};
      roughnessFactor=mix(roughnessFactor,${soil?'.34':'.45'},moisture*(1.-frost));
      #include <metalnessmap_fragment>`);
    if(!soil)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(cut>.02){
        vec2 r=(texture2D(cutRelief,crossCut.xy).rg*2.-1.)*.25;
        vec3 a=dFdx(-vViewPosition),b=dFdy(-vViewPosition);vec2 u=dFdx(crossCut.xy),v=dFdy(crossCut.xy);
        vec3 t=cross(b,normal)*u.x+cross(normal,a)*v.x,s=cross(b,normal)*u.y+cross(normal,a)*v.y;
        float inv=inversesqrt(max(1.e-12,max(dot(t,t),dot(s,s))));
        normal=normalize(normal+(r.x*t+r.y*s)*inv*cut);
      }`);
  };
  material.customProgramCacheKey=()=>soil?'cultivated-earth-water-snow':'raised-timber-wet-snow';
  return material;
}
