import * as THREE from 'three';

// World props share instance batches. Index their bounds once per region, then
// test only the geometry along the line from the character to the desired camera.
export function indexCameraObstacles(root) {
  const cells=new Map(),step=4,matrix=new THREE.Matrix4(),bounds=new THREE.Box3(),size=new THREE.Vector3();
  const picker=new THREE.Raycaster(),direction=new THREE.Vector3(),end=new THREE.Vector3();
  const hits=[],candidates=new Set(),cellKey=(x,z)=>x+256*z;
  root.updateWorldMatrix(true,true);
  root.traverse(batch=>{
    const instanced=batch.isInstancedMesh&&batch.name.startsWith('scenery-');
    if(!instanced&&!batch.userData.cameraObstacle)return;
    const geometry=batch.geometry;geometry.computeBoundingBox();
    const probe=new THREE.Mesh(geometry,batch.material);
    for(let i=0;i<(instanced?batch.count:1);i++){
      if(instanced){batch.getMatrixAt(i,matrix);matrix.premultiply(batch.matrixWorld);}
      else matrix.copy(batch.matrixWorld);
      bounds.copy(geometry.boundingBox).applyMatrix4(matrix);bounds.getSize(size);
      if(bounds.max.y<.7||Math.max(size.x,size.y,size.z)<.58 || bounds.min.x>42||bounds.max.x< -42||bounds.min.z>42||bounds.max.z< -42)continue;
      const item={matrix:matrix.clone(),probe,box:bounds.clone().expandByScalar(.05)};
      for(let x=Math.floor(bounds.min.x/step);x<=Math.floor(bounds.max.x/step);x++)
        for(let z=Math.floor(bounds.min.z/step);z<=Math.floor(bounds.max.z/step);z++){
          const key=cellKey(x,z);
          if(!cells.has(key))cells.set(key,[]);
          cells.get(key).push(item);
        }
    }
  });
  const right=new THREE.Vector3(),origin=new THREE.Vector3();
  function cast(origin,length,near){
    picker.set(origin,direction);picker.near=near;picker.far=length+.21;
    candidates.clear();
    const samples=Math.max(1,Math.ceil(length/(step*.45)));
    for(let i=0;i<=samples;i++){
      end.copy(origin).addScaledVector(direction,length*i/samples);
      const x=Math.floor(end.x/step),z=Math.floor(end.z/step);
      for(const candidate of cells.get(cellKey(x,z))??[])candidates.add(candidate);
    }
    let limit=length;
    for(const item of candidates){
      if(!picker.ray.intersectsBox(item.box))continue;
      item.probe.matrixWorld.copy(item.matrix);hits.length=0;
      item.probe.raycast(picker,hits);
      for(const hit of hits)limit=Math.min(limit,hit.distance-.36);
    }
    return limit;
  }
  return function availableDistance(from,to){
    direction.subVectors(to,from);
    const length=direction.length();if(length<.001)return length;
    direction.divideScalar(length);
    let available=cast(from,length,.18);
    // A trunk beside the lens can cover a quarter of the frame while the centre
    // ray is clear. Probe the left and right edges only near the camera.
    if(available>1.4){
      const start=Math.max(.65,available-1.65),span=available-start;
      right.set(-direction.z,0,direction.x).normalize();
      for(const offset of [-.58,.58]){
        origin.copy(from).addScaledVector(direction,start).addScaledVector(right,offset);
        available=Math.min(available,start+cast(origin,span,.01));
      }
    }
    return Math.max(.66,available);
  };
}

// A shoulder camera can be trapped between the gardener and a post. Try first
// to lift the lens, then slide it around the nearer side of the obstruction.
export function createShoulderAvoidance(){
  const arm=new THREE.Vector3(),candidate=new THREE.Vector3();
  let angle=0,lift=0;
  function place(from,desired,yaw,raise,out){
    arm.subVectors(desired,from);
    const x=arm.x*Math.cos(yaw)+arm.z*Math.sin(yaw),z=arm.z*Math.cos(yaw)-arm.x*Math.sin(yaw);
    return out.set(from.x+x,desired.y+raise,from.z+z);
  }
  return {
    reset(){angle=0;lift=0;},
    apply(from,desired,original,probe,dt,instant){
      const limit=Math.min(2.15,from.distanceTo(desired)*.81);
      let turn=0,rise=0,best=original;
      if(original<limit){
        const side=angle<0?-1:1;
        for(const [a,h] of [[0,.9],[.55*side,.45],[-.55*side,.45],[.98*side,.65],[-.98*side,.65]]){
          place(from,desired,a,h,candidate);
          const free=probe(from,candidate);
          if(free>best+.12){turn=a;rise=h;best=free;}
          if(best>=limit+.15)break;
        }
      }
      if(!turn&&!rise&&Math.abs(angle)<.002&&lift<.004){angle=0;lift=0;return original;}
      const weight=instant?1:1-Math.exp(-dt*(original<limit?16:6));
      angle+=(turn-angle)*weight;lift+=(rise-lift)*weight;
      place(from,desired,angle,lift,candidate);desired.copy(candidate);
      return probe(from,desired);
    }
  };
}
