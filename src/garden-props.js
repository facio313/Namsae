import * as THREE from 'three';
import {preparingArt} from './garden-art-readiness.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const loader=new GLTFLoader(),library=new Map();

function template(id){
  if(!library.has(id)){
    const url=typeof __NAMSAE_PROPS__==='undefined'?'/props/'+id+'.glb':__NAMSAE_PROPS__[id];
    const load=loader.loadAsync(url).then(({scene})=>{
      scene.updateMatrixWorld(true);
      const bounds=new THREE.Box3().setFromObject(scene,true),center=bounds.getCenter(new THREE.Vector3());
      const height=bounds.max.y-bounds.min.y;
      scene.position.set(-center.x,-bounds.min.y,-center.z);
      scene.traverse(mesh=>{
        if(!mesh.isMesh)return;
        mesh.castShadow=mesh.receiveShadow=true;mesh.userData.sharedScannedProp=true;
        for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
          for(const key of ['map','normalMap','roughnessMap','metalnessMap','aoMap'])if(mat[key])mat[key].anisotropy=4;
        }
      });
      return {scene,height};
    });
    library.set(id,preparingArt(load));
  }
  return library.get(id);
}

// The geometry, textures and UVs are shared by all regions. Each placement
// is specified by the height of the physical object above its supporting surface.
export function gardenProp(parent,id,x,y,z,height,yaw=0,firstWalkMaterial){
  const mount=new THREE.Group();mount.name=id;mount.position.set(x,y,z);mount.rotation.y=yaw;parent.add(mount);
  if(typeof document==='undefined')return mount;
  const mounted=template(id).then(({scene,height:original})=>{
    mount.add(scene.clone(true));mount.scale.setScalar(height/original);
    window.dispatchEvent(new Event('garden-surface-ready'));
  }).catch(error=>console.warn(id+' 정원 소품을 읽지 못했습니다.',error));
  if(firstWalkMaterial)mount.userData.firstWalkSurfaces=async()=>{
    await mounted;
    const meshes=[];
    mount.traverse(node=>{if(node.isMesh&&node.material.name===firstWalkMaterial)meshes.push(node);});
    return meshes;
  };
  return mount;
}
