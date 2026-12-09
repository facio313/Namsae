import * as THREE from 'three';
import {preparingArt} from './garden-art-readiness.js';
import {loadSurfaceScan} from './surface-scan-image.js';

const images=new Map(),woodland=new Set();
function imageEntry(url,name,anisotropy,opening,opaque){
  let entry=images.get(url.href);if(entry)return entry;
  let texture,ready;
  if(typeof Image==='undefined')texture=new THREE.Texture();
  else ready=preparingArt(new Promise((resolve,reject)=>{
    if(opening&&opaque&&typeof Worker==='function'&&typeof createImageBitmap==='function')texture=loadSurfaceScan(url.href,resolve,reject);
    else texture=new THREE.TextureLoader().load(url.href,loaded=>{
      // Preserve unassociated RGB under translucent needles and bark relief.
      if(opening&&loaded.image.decode)loaded.image.decode().then(resolve,resolve);
      else resolve();
    },undefined,reject);
  }));
  texture.name=name;texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=anisotropy;
  entry={texture,ready};images.set(url.href,entry);return entry;
}

export function landscapeAtlas(url,name,anisotropy=2){
  return ()=>imageEntry(url,name,anisotropy,false,false).texture;
}
// Register the forest plates without opening their URLs in other gardens.
export function woodlandAtlas(url,name,anisotropy,opaque=false){
  const load=opening=>imageEntry(url,name,anisotropy,opening,opaque);
  woodland.add(load);return ()=>load(false).texture;
}
export function prepareWoodlandPhotos(){
  const entries=[...woodland].map(load=>load(true));
  return (renderer,current)=>Promise.all(entries.map(async({texture,ready})=>{
    try{await ready;}catch{return;}
    if(current()&&texture.version)renderer.initTexture(texture);
  }));
}
