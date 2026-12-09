import {BufferAttribute} from 'three';
import {surfaceMap} from './surface-maps.js';

import plates from './crop-study-layout.json' with {type:'json'};

const materials=new WeakMap();
const cols=4,rows=1+Math.max(...Object.values(plates).map(([,row])=>row));

export function installCropStudies(geometry,material,patches){
  if(!patches.length)return;
  const uv=new Uint16Array(geometry.attributes.position.count*2);
  const cell=320,padding=8,span=303;
  for(const {start,kind,coordinates,heading} of patches){
    const tile=plates[kind];
    if(!tile)continue;
    const [col,row,breadth]=tile;
    const x=col*cell+padding+.5,y=row*cell+padding+.5;
    const wide=cell*breadth-2*padding-1;
    // Leaves on opposite sides of a shoot have opposite handedness. Slight
    // stretching between the base and margin varies each photographed blade
    // while keeping its principal vein and petiole insertion registered.
    const phase=Number.isFinite(heading)?heading+(col+cols*row)*.71:null;
    const width=phase===null?1:(Math.cos(phase)<0?-1:1)*(.945+.050*Math.sin(phase*2.21));
    const shift=phase===null?0:.057*Math.sin(phase*3.53);
    const insertion=kind==='taro'?.55/1.56:kind==='squash'?.25/1.26:kind==='grape'?.218/1.23:0;
    for(let i=0;i<coordinates.length;i+=2){
      const u=.5+(coordinates[i]-.5)*width,v=coordinates[i+1];
      const t=v+shift*v*(1-v)*(v-insertion)*4;
      uv[start*2+i]=Math.round(65535*(x+u*wide)/(cols*cell));
      // TextureLoader flips the photographed sheet into WebGL coordinates.
      uv[start*2+i+1]=Math.round(65535*(1-(y+t*span)/(rows*cell)));
    }
  }
  geometry.setAttribute('cropStudyUv',new BufferAttribute(uv,2,true));
  if(material)useCropStudyTexture(material);
}

export function useCropStudyTexture(material){
  if(materials.has(material))return;
  const sheet=surfaceMap('cultivated-tissues','surface');
  if(sheet){
    materials.set(material,sheet);
    material.defaultAttributeValues={...material.defaultAttributeValues,cropStudyUv:[0,0]};
    material.needsUpdate=true;
  }
}

export function cropStudyTexture(material){return materials.get(material);}

export function prepareCropStudyShader(shader,atlas){
  shader.uniforms.cropTissueSheet={value:atlas};
  // The analytic tissue stays visible while the sheet decodes or if a native
  // image cannot be loaded. Unauthored stems and flowers use the same material.
  shader.uniforms.cropTissueReady={get value(){return atlas.image?.width>0?1:0;}};
  shader.vertexShader='attribute vec2 cropStudyUv;\nvarying vec2 vCropStudyUv;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvCropStudyUv=cropStudyUv;');
  shader.fragmentShader='uniform sampler2D cropTissueSheet;\nuniform float cropTissueReady;\nvarying vec2 vCropStudyUv;\n'+shader.fragmentShader;
}

// The red channel is diffuse tone after removal of the source photograph's
// broad exposure gradient. Green stores local surface relief. Blue records
// the shift between red and green pigments within the same leaf.
export const sampleCropStudy=`
  vec3 cropStudy=vec3(0.);
  if(vCropStudyUv.x>0.0001 && cropTissueReady>.5)
    cropStudy=texture2D(cropTissueSheet,vCropStudyUv).rgb-vec3(.5);
  diffuseColor.rgb*=exp2(cropStudy.r*2.4)*vec3(1.+cropStudy.b*.41,1.-cropStudy.b*.16,1.-cropStudy.b*.18);
`;
