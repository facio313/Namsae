import {BufferAttribute,MathUtils} from 'three';

// Newly set fruit expands away from the fixed pedicel or pad. The skin,
// dry blossom and areoles all move as one fruit while the wood stands still.
export function installFruitSet(mesh,parts){
  if(!parts.length)return;
  const g=mesh.geometry,p=g.attributes.position,delta=new Float32Array(p.count*3);
  for(const {start,end,organEnd=end,seat} of parts){
    for(let k=start;k<organEnd;k+=3){
      delta[k]=(seat.x-p.array[k])*.72;
      delta[k+1]=(seat.y-p.array[k+1])*.72;
      delta[k+2]=(seat.z-p.array[k+2])*.72;
    }
  }
  const small=new BufferAttribute(delta,3);small.name='fruit-set';
  g.morphTargetsRelative=true;
  (g.morphAttributes.position??=[]).push(small);
  // Uniform scaling preserves the normal. Three packs every target's
  // normals in the same layered texture when the vine also has a wilt pose.
  if(g.morphAttributes.normal)g.morphAttributes.normal.push(new BufferAttribute(new Float32Array(delta.length),3));
  mesh.updateMorphTargets();g.computeBoundingSphere();
}

export function fruitSetWeight(ripeness){
  return 1-MathUtils.smoothstep(ripeness,.21,.78);
}
