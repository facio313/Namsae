import * as THREE from 'three';
import {loadSurfaceScan} from './surface-scan-image.js';
import {preparingArt} from './garden-art-readiness.js';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';

// The portable edition embeds the same photographs used by the web build.
// One GPU texture per map is shared by all gardens and their individual meshes.
const library=new Map();
const resource=(key,ext)=>typeof __NAMSAE_SURFACES__==='undefined'?'/surfaces/'+key+'.'+ext:__NAMSAE_SURFACES__[key];

const probes=new Map();
const environments={meadow:'woodland-light',coast:'coastal-light',highland:'alpine-light'};
// The moving sun supplies the direct light. Filtered photographs of the
// regional landscape supply the broad sky reflection on rough metal and glass.
export function regionalLight(region){
  const key=environments[region]??environments.meadow;
  if(!probes.has(key)){
    const loading=new HDRLoader().loadAsync(resource(key,'hdr')).then(map=>{
      map.mapping=THREE.EquirectangularReflectionMapping;map.name=key;return map;
    });
    probes.set(key,preparingArt(loading));
  }
  return probes.get(key);
}

export function surfaceMap(name,channel='color',decodeInWorker=false){
  if(typeof Image==='undefined')return null;
  const key=name+'-'+channel;
  if(library.has(key))return library.get(key);
  const url=resource(key,'webp');
  let ready,failed;
  preparingArt(new Promise((resolve,reject)=>{ready=resolve;failed=reject;}));
  const loaded=()=>{ready();window.dispatchEvent(new Event('garden-surface-ready'));};
  const fail=error=>{failed(error);console.warn(key+' 표면을 읽지 못했습니다.',error);};
  const decode=decodeInWorker&&typeof Worker==='function'&&typeof createImageBitmap==='function';
  const texture=decode?loadSurfaceScan(url,loaded,fail):new THREE.TextureLoader().load(url,loaded,undefined,fail);
  texture.name=key;texture.colorSpace=channel==='color'?THREE.SRGBColorSpace:THREE.NoColorSpace;
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;
  library.set(key,texture);return texture;
}

export function scannedMaterial(name,{relief=1,roughness=1,vertexColors=false,color=0xffffff}={}){
  const packed=surfaceMap(name,'surface');
  const material=new THREE.MeshStandardMaterial({name,vertexColors,color,roughness,metalness:0,map:surfaceMap(name),normalMap:packed,roughnessMap:packed});
  material.normalScale.setScalar(relief);
  // Red/green store the tangent normal. The remaining channel stores measured roughness.
  material.defines={USE_PACKED_NORMALMAP:''};
  material.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',
    THREE.ShaderChunk.roughnessmap_fragment.replace('texelRoughness.g','mix(.48, 1.0, texelRoughness.b)'));};
  material.customProgramCacheKey=()=>'scanned-rg-normal-b-roughness';
  return material;
}
