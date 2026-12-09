import * as THREE from 'three';

// The beds are compact, but a low camera can have a leaf 20 cm from the lens
// and another plant several metres behind it. Choose the organ mesh per plant.
export function plantedBatch(group,sites,near,far,material,{name,depth,range=3.3,farMaterial=material,farDepth=depth,farShadow=true}={}){
  const makeNear=typeof near==='function'?near:null;let ready=!makeNear;
  far.computeBoundingSphere();if(ready)near.computeBoundingSphere();
  const radius=ready?Math.max(near.boundingSphere.radius,far.boundingSphere.radius):far.boundingSphere.radius*1.15;
  const matrix=new THREE.Object3D(),plants=sites.map(p=>{
    matrix.position.set(p.x,p.y-.005,p.z);matrix.rotation.y=p.angle;matrix.scale.set(p.width??p.scale,p.scale,p.width??p.scale);matrix.updateMatrix();
    return {matrix:matrix.matrix.clone(),x:p.x,y:p.y,z:p.z,radius:Math.max(p.scale,p.width??0)*radius,near:false};
  });
  const meshes=[ready?near:far,far].map((geometry,index)=>{
    const m=new THREE.InstancedMesh(geometry,index?farMaterial:material,plants.length);m.name=name;m.count=0;
    m.castShadow=index?farShadow:true;m.receiveShadow=true;const shadow=index?farDepth:depth;if(shadow)m.customDepthMaterial=shadow;
    for(let i=0;i<plants.length;i++)m.setMatrixAt(i,plants[i].matrix);
    // Keep a bound for the whole bed. Individual slots migrate between the
    // two buffers, while ordinary frustum and shadow culling stay valid.
    m.count=plants.length;m.computeBoundingSphere();m.count=0;m.visible=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(m);return m;
  });
  let light=false,enabled=true,dirty=true;const eye=new THREE.Vector3(Infinity,0,0),worldCenter=new THREE.Vector3();
  const direction=new THREE.Vector3(),facing=new THREE.Vector3(),lens=new THREE.Matrix4();
  const frustum=new THREE.Frustum(),clip=new THREE.Matrix4(),sphere=new THREE.Sphere();
  function frame(camera){
    if(!enabled)return;
    camera.getWorldDirection(direction);
    if(!dirty&&eye.distanceToSquared(camera.position)<.13**2&&facing.dot(direction)>.9994&&lens.equals(camera.projectionMatrix))return;
    dirty=false;eye.copy(camera.position);facing.copy(direction);lens.copy(camera.projectionMatrix);
    frustum.setFromProjectionMatrix(clip.multiplyMatrices(lens,camera.matrixWorldInverse));group.getWorldPosition(worldCenter);
    const x=eye.x-worldCenter.x,z=eye.z-worldCenter.z;
    for(const m of meshes)m.count=0;
    for(const p of plants){
      sphere.center.set(p.x+worldCenter.x,p.y+worldCenter.y+p.radius*.31,p.z+worldCenter.z);
      // Include the short shadow from a neighbouring scape just beyond frame.
      sphere.radius=.36+p.radius*2.6;
      if(!frustum.intersectsSphere(sphere))continue;
      const vertical=Math.max(0,Math.abs(eye.y-worldCenter.y-p.y)-.78);
      const d=(p.x-x)**2+(p.z-z)**2+vertical**2,threshold=range*(light?.55:1)*(p.near?1.10:.95);
      p.near=d<threshold*threshold;const m=meshes[p.near?0:1];m.setMatrixAt(m.count++,p.matrix);
    }
    if(!ready&&meshes[0].count){meshes[0].geometry=makeNear();ready=true;}
    for(const m of meshes){m.visible=m.count>0;if(m.visible)m.instanceMatrix.needsUpdate=true;}
  }
  return {
    frame,
    light(on){if(light!==on){light=on;dirty=true;}},
    show(on){if(on===enabled)return;enabled=on;dirty=true;if(!on)for(const m of meshes)m.visible=false;},
  };
}
