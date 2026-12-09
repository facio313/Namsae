import {Bone,BufferGeometry,Mesh,SkinnedMesh,Skeleton,Sphere,Uint16BufferAttribute,Uint8BufferAttribute,Vector3} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// The shell, pack and limbs each follow one rigid joint. Most parts can be
// submitted together while the boots and shutter eyes retain separate bounds.
export function bindGardenerShell(root,material){
  const pieces=[];
  root.traverse(part=>{
    if(part.isMesh&&part.material===material&&part.name!=='Work boot'&&part.name!=='Eyes')pieces.push(part);
  });
  root.updateMatrixWorld(true);
  const bones=[],sections=[],sources=[];
  let offset=0;
  for(const part of pieces){
    const parent=part.parent,bone=new Bone();
    bone.name=part.name+' joint';parent.add(bone);bone.updateWorldMatrix(true,false);
    const source=part.geometry;
    source.applyMatrix4(part.matrixWorld);source.computeBoundingSphere();
    const count=source.attributes.position.count,ids=new Uint16Array(count*4),weights=new Uint8Array(count*4);
    for(let i=0;i<count;i++){ids[i*4]=bones.length;weights[i*4]=255;}
    source.setAttribute('skinIndex',new Uint16BufferAttribute(ids,4));
    source.setAttribute('skinWeight',new Uint8BufferAttribute(weights,4,true));
    sections.push({start:offset,count:source.index.count,bounds:source.boundingSphere.clone()});
    offset+=source.index.count;bones.push(bone);sources.push(source);part.removeFromParent();
  }
  const geometry=mergeGeometries(sources,false);
  for(const g of sources)g.dispose();
  const skin=new SkinnedMesh(geometry,material);skin.name='정원사의 외장과 작업 배낭';
  skin.castShadow=true;skin.receiveShadow=true;root.add(skin);
  const skeleton=new Skeleton(bones);skin.bind(skeleton);
  skin.boundingSphere=new Sphere(new Vector3(0,.83,0),1.17);

  // Raycast each rigid section in its own current transform. All probes share
  // the same buffers and only visit triangles after their own bounds are hit.
  const probes=sections.map(({start,count,bounds})=>{
    const g=new BufferGeometry();g.setAttribute('position',geometry.attributes.position);
    g.setIndex(geometry.index);g.setDrawRange(start,count);g.boundingSphere=bounds;
    return new Mesh(g,material);
  });
  skin.raycast=function(raycaster,hits){
    const first=hits.length;
    for(let i=0;i<bones.length;i++){
      probes[i].matrixWorld.multiplyMatrices(bones[i].matrixWorld,skeleton.boneInverses[i]);
      probes[i].raycast(raycaster,hits);
    }
    for(let i=first;i<hits.length;i++)hits[i].object=skin;
  };
  return {dispose(){skeleton.dispose();for(const p of probes)p.geometry.dispose();}};
}
