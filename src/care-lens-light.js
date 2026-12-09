import {Color,HemisphereLight} from 'three';

const sky=0xe8f4e8,ground=0x988368,intensity=.21;
const skyLight=new Color(sky).multiplyScalar(intensity),groundLight=new Color(ground).multiplyScalar(intensity);
export const mergedCareLight={value:false};

// Leaves transmit light from the original sky. Their separate backlighting
// term deliberately excludes the inspector fill, even when both are combined.
export const careBacklightGLSL=`
  HemisphereLight backLight=hemisphereLights[0];
  if(mergedCareLight){
    backLight.skyColor-=vec3(${skyLight.toArray().join(',')});
    backLight.groundColor-=vec3(${groundLight.toArray().join(',')});
  }
`;

export function createCareFill(scene,host){
  const fill=new HemisphereLight(sky,ground,intensity);
  let first;
  scene.traverseVisible(light=>{if(!first&&light.isHemisphereLight)first=light;});
  const ambient=first?.parent===scene&&first.position.equals(fill.position)&&first.layers.mask===fill.layers.mask?first:null;
  const originalSky=new Color(),originalGround=new Color();
  host.add(fill);fill.visible=!ambient;let drawing=false;
  return draw=>{
    if(drawing)return draw();
    if(!ambient||ambient.parent!==scene||!ambient.visible||!ambient.position.equals(fill.position)||
      ambient.layers.mask!==fill.layers.mask){fill.visible=true;return draw();}
    // Equal directions make the two hemispheres additive for every surface
    // normal. Preserve the light count and the current weather's uniforms.
    fill.visible=false;
    const power=ambient.intensity,previous=mergedCareLight.value;
    originalSky.copy(ambient.color);originalGround.copy(ambient.groundColor);
    ambient.color.multiplyScalar(power).add(skyLight);
    ambient.groundColor.multiplyScalar(power).add(groundLight);
    ambient.intensity=1;mergedCareLight.value=true;drawing=true;
    try{return draw();}
    finally{
      ambient.color.copy(originalSky);ambient.groundColor.copy(originalGround);
      ambient.intensity=power;mergedCareLight.value=previous;drawing=false;
    }
  };
}
