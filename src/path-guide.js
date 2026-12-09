import * as THREE from 'three';

// A few prints ahead of the gardener show the chosen side of fences and beds.
export function createPathGuide(scene){
  const holder=new THREE.Group();holder.name='walking-destination';
  const printGeometry=new THREE.CircleGeometry(1,9);
  printGeometry.rotateX(-Math.PI/2);
  const ink=new THREE.MeshBasicMaterial({color:0xf4e0a1,transparent:true,opacity:.66,depthWrite:false});
  const prints=new THREE.InstancedMesh(printGeometry,ink,12);
  prints.frustumCulled=false;prints.count=0;
  const ring=new THREE.Mesh(new THREE.RingGeometry(.22,.253,38),ink);
  ring.rotation.x=-Math.PI/2;
  const pose=new THREE.Object3D();
  holder.add(prints,ring);holder.visible=false;scene.add(holder);
  let refresh=0,last=null;
  function update(dt,origin,path,groundHeight,time) {
    holder.visible=path.length>0;
    if(!holder.visible){refresh=0;last=null;return;}
    refresh-=dt;
    // Waypoint removal retains the path array. Rebuild immediately for a new request.
    if(refresh>0&&last===path)return;
    refresh=.11;last=path;
    let x=origin.x,z=origin.z,step=.42,count=0;
    for(const point of path) {
      const dx=point.x-x,dz=point.z-z,distance=Math.hypot(dx,dz);
      if(distance<.001)continue;
      const ux=dx/distance,uz=dz/distance;
      for(;step<distance&&count<12;step+=.52){
        const side=(count%2?.075:-.075);
        const px=x+ux*step+uz*side,pz=z+uz*step-ux*side;
        pose.position.set(px,groundHeight(px,pz)+.052,pz);
        pose.rotation.set(0,Math.atan2(ux,uz),0);
        pose.scale.set(.040,1,.072);pose.updateMatrix();
        prints.setMatrixAt(count++,pose.matrix);
      }
      if(count===12)break;
      step-=distance;x=point.x;z=point.z;
    }
    prints.count=count;prints.instanceMatrix.needsUpdate=true;
    const end=path.at(-1);ring.position.set(end.x,groundHeight(end.x,end.z)+.065,end.z);
    ring.scale.setScalar(1+.09*Math.sin(time*4));
  }
  return {update};
}
