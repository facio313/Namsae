import {surfaceMap} from './surface-maps.js';

// Project a photographed surface in physical metres. Mesh instances carry their
// own origin so an entire row of ashlar does not share one repeated scratch.
export function architecturalSurface(shader,kind,instanced){
  const atlas={rock:'stone',plaster:'plaster',timber:'wood'}[kind];
  if(!atlas)return;
  shader.uniforms.craftColor={value:surfaceMap(atlas)};
  shader.uniforms.craftShape={value:surfaceMap(atlas,'surface')};
  shader.vertexShader='varying vec3 craftScale;varying vec2 craftOffset;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    ${instanced?`craftScale=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
    craftOffset=fract(instanceMatrix[3].xz*vec2(.487,.358)+instanceMatrix[3].y*.296);`:'craftScale=vec3(1.,0.,0.);craftOffset=vec2(.17,.38);'}
  `);
  let projection='surfacePaper()*.91+craftOffset';
  if(kind==='plaster')projection='surfacePaper()*.53+craftOffset';
  if(kind==='timber')projection='timberUV(vPaintPoint,craftScale)*.64+craftOffset';
  shader.fragmentShader=`uniform sampler2D craftColor,craftShape;
    varying vec3 craftScale;varying vec2 craftOffset;`+shader.fragmentShader;
  // For boards and beams the fibres run along the longest dimension, including
  // the uprights and diagonal braces. Cross sections use the short axes.
  if(kind==='timber')shader.fragmentShader=shader.fragmentShader.replace('vec2 surfacePaper(){',`vec2 timberUV(vec3 p,vec3 scale){
    vec3 n=abs(vPaintNormal);
    if(scale.y>=max(scale.x,scale.z))return n.y>.7?p.xz:vec2(p.y,n.x>n.z?p.z:p.x);
    if(scale.z>scale.x)return n.z>.7?p.xy:vec2(p.z,n.y>n.x?p.x:p.y);
    return n.x>.7?p.zy:vec2(p.x,n.y>n.z?p.z:p.y);
  }
  vec2 surfacePaper(){`);
  const pigment=kind==='rock'?`float value=dot(grainSample,vec3(.24,.61,.15));
    diffuseColor.rgb*=clamp(value*3.35+.48,.50,1.66);
    diffuseColor.rgb=mix(diffuseColor.rgb,grainSample,.11);`:
    kind==='plaster'?`float value=dot(grainSample,vec3(.24,.61,.15));
    diffuseColor.rgb*=clamp(value*1.58+.74,.69,1.20);`:
    `vec3 grainBalance=grainSample/vec3(.30,.17,.08);
    diffuseColor.rgb*=clamp(mix(vec3(1.),grainBalance,.65),vec3(.37),vec3(1.74));`;
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>',`vec2 craftUV=${projection};
    vec3 grainSample=texture2D(craftColor,craftUV).rgb;
    ${pigment}
    #include <alphamap_fragment>`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec2 craftXY=(texture2D(craftShape,craftUV).rg*2.-1.)*${kind==='plaster'?'.29':kind==='rock'?'.67':'.46'};
    // Deriving tangents from the projection keeps a stone normal on its rotated face.
    vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);
    vec2 st0=dFdx(craftUV),st1=dFdy(craftUV);
    vec3 tangent=cross(q1,normal)*st0.x+cross(normal,q0)*st1.x;
    vec3 bitangent=cross(q1,normal)*st0.y+cross(normal,q0)*st1.y;
    float normFactor=inversesqrt(max(1.e-12,max(dot(tangent,tangent),dot(bitangent,bitangent))));
    normal=normalize(normal+(tangent*craftXY.x+bitangent*craftXY.y)*normFactor);`);
}
