import * as THREE from 'three';
import {boundSheaf,strawMaterial} from './bound-straw.js';
import {PADDY_PLOTS} from './rice-paddy-layout.js';

// The tied stalks lie along the bank within the gardener's reach from the sluice.
export function strawPosition(plot){
  return {x:plot.x-plot.width/2-.35,y:plot.bankY+.08,z:plot.z+.89};
}
export function paddyStraw(root){
  const dummy=new THREE.Object3D();
  let mesh=null,previous='';
  function sync(rows){
    const amounts=rows.map(r=>Math.min(3,r.strawBundles??0)),key=amounts.join('/');
    if(key===previous)return;previous=key;
    if(!mesh&&amounts.some(Boolean)){
      mesh=new THREE.InstancedMesh(boundSheaf(9671),strawMaterial(),3*PADDY_PLOTS.length);
      mesh.name='논둑에 묶어 둔 볏짚';mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
    }
    if(!mesh)return;
    let n=0;
    for(const [i,count] of amounts.entries()){
      const at=strawPosition(PADDY_PLOTS[i]);
      for(let j=0;j<count;j++){
        dummy.position.set(at.x+(j===1?.18:j===2?.09:0),at.y+(j===2?.12:0),at.z+(j===1?.10:j===2?.04:0));
        dummy.rotation.set(.08*j,-1.16+.15*j,.035);dummy.updateMatrix();mesh.setMatrixAt(n++,dummy.matrix);
      }
    }
    mesh.count=n;mesh.visible=n>0;mesh.instanceMatrix.needsUpdate=true;
    if(n)mesh.computeBoundingSphere();
  }
  function dispose(){if(mesh){mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();mesh.removeFromParent();mesh=null;}}
  return {sync,dispose};
}
