import {Color} from 'three';
import {architecturalSurface} from './architectural-surface.js';
import {addWeatherFinish} from './weather-finish.js';
// Pigment variation in local metres follows the model as beams and tiles turn.
const brushFunctions = `
varying vec3 vPaintPoint;
varying vec3 vPaintNormal;
varying vec3 vPaintWorld;
float paintHash(vec2 xy) {
  vec3 v=fract(vec3(xy.xyx)*vec3(.1031,.1030,.0973));
  v+=dot(v,v.yzx+33.33);
  return fract((v.x+v.y)*v.z);
}
float paintNoise(vec2 xy) {
  vec2 p=floor(xy), f=fract(xy);
  f=f*f*(3.-2.*f);
  return mix(mix(paintHash(p),paintHash(p+vec2(1.,0.)),f.x),mix(paintHash(p+vec2(0.,1.)),paintHash(p+vec2(1.)),f.x),f.y);
}
vec2 surfacePaper(){
  vec3 n=abs(vPaintNormal);
  if(n.x>n.y && n.x>n.z) return vPaintPoint.zy;
  if(n.y>n.z) return vPaintPoint.xz;
  return vPaintPoint.xy;
}
`;
const finishes = {
  crown: `
    vec2 p=vec2(vPaintWorld.x*.86+vPaintWorld.z*.48, vPaintWorld.y-vPaintWorld.x*.22+vPaintWorld.z*.38);
    float cloud=paintNoise(p*3.1), marks=paintNoise(p*vec2(14.,22.)+cloud*.9);
    float dim=smoothstep(.43,.77,marks);
    float fleck=smoothstep(.59,.86,paintNoise(p*vec2(7.,19.)+vec2(cloud*2.,0.)));
    diffuseColor.rgb*=.84+.24*cloud+.13*dim;
    diffuseColor.rgb+=vec3(.037,.046,.012)*fleck;
  `,
  bark: `
    vec2 p=surfacePaper();
    float knot=paintNoise(p*vec2(6.2,2.1));
    float furrow=paintNoise(p*vec2(35.,4.)+knot*.82);
    diffuseColor.rgb*=.83+.20*furrow+.12*knot;
  `,
  rock: `
    vec2 p=surfacePaper()+vPaintWorld.xz*.31;
    float d=paintNoise(p*12.);
    float lichen=smoothstep(.60,.81,paintNoise(p*6.+d*.65));
    diffuseColor.rgb*=.87+.18*d+.07*paintNoise(p*42.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.36,.19),lichen*.16);
  `,
  plaster: `
    vec2 p=surfacePaper();
    float broad=paintNoise(p*1.8+vPaintWorld.xz*.31), chalk=paintNoise(p*18.);
    float weathered=smoothstep(.45,.77,paintNoise(p*6.)*.56+broad*.44);
    diffuseColor.rgb*=.85+.13*chalk+.11*broad-.13*weathered;
    diffuseColor.rgb+=vec3(.039,.032,.015)*(1.-weathered);
  `,
  shingle: `
    vec2 p=surfacePaper();
    float mottled=paintNoise(p*16.+vPaintWorld.xz*1.7);
    float moss=smoothstep(.52,.81,paintNoise(vPaintWorld.xz*2.2+mottled*.54));
    diffuseColor.rgb*=.86+.19*mottled+.06*paintNoise(p*55.);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.19,.235,.103),.21*moss);
  `,
  plank: `
    vec3 n=abs(vPaintNormal);
    vec2 p=surfacePaper();
    float rough=paintNoise(p*8.);
    float grain=paintNoise(p*vec2(3.,43.)+rough*.47);
    diffuseColor.rgb*=.88+.19*grain+.055*rough;
  `,
  ground: `
    vec2 p=vPaintWorld.xz;
    float broad=paintNoise(p*1.6), clod=paintNoise(p*8.+broad*.7);
    float grit=paintNoise(p*vec2(41.,50.));
    float straw=smoothstep(.57,.84,paintNoise(p*vec2(8.,34.)+clod*1.55));
    diffuseColor.rgb*=.81+.145*broad+.13*clod+.09*grit;
    diffuseColor.rgb+=vec3(.023,.019,.008)*straw;
  `,
};
export function finishSurface(material,kind,instanced=true,addPigment=true) {
  const exposed=kind==='ground'||kind==='shingle'||kind==='rock'||kind==='plank'||kind==='timber';
  if(exposed)material.userData.weather={
    weatherWet:{value:0},weatherSnow:{value:0},weatherRain:{value:0},weatherTime:{value:0},weatherSky:{value:new Color(0xadc4c3)}
  };
  material.onBeforeCompile=shader=>{
    shader.vertexShader=`varying vec3 vPaintPoint;
varying vec3 vPaintNormal;
varying vec3 vPaintWorld;
`+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
    vPaintNormal=normal;
    ${instanced?`vPaintPoint=position * vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vPaintWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`:`vPaintPoint=position; vPaintWorld=(modelMatrix*vec4(transformed,1.)).xyz;`}`);
    shader.fragmentShader=brushFunctions+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>\n${addPigment?(finishes[kind]??''):''}`);
    architecturalSurface(shader,kind,instanced);
    if(exposed)addWeatherFinish(shader,material,kind==='timber'?'plank':kind);
  };
  material.customProgramCacheKey=()=>'painted-'+kind;
  return material;
}
