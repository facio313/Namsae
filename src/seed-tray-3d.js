import {COTTAGE_TRAY} from './cottage-layout.js';
import {cropVisualAge} from './crop-growth-stage.js';
import * as THREE from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {createPlant} from './models.js';

export function createSeedTrayDisplay(scene,region,state,{x,y,z,width}){
  const root=new THREE.Group(),frame=new Form(),material=makeMaterial();
  root.name='Window seed tray';root.position.set(x,y,z);root.scale.setScalar(width/1.72);
  frame.box(point(0,.043,0),point(1.72,.086,.41),'#8a6243');
  for(const side of [-1,1]){
    frame.box(point(0,.116,side*.193),point(1.72,.146,.024),'#ad8056');
    frame.box(point(side*.846,.116,0),point(.028,.146,.40),'#936746');
  }
  for(const i of [-1,0,1]){
    frame.box(point(i*COTTAGE_TRAY.spacing,.122,0),point(.54,.061,.34),'#54412f');
    if(i<1)frame.box(point((i+.5)*COTTAGE_TRAY.spacing,.139,0),point(.018,.096,.37),'#b58d64');
  }
  const box=frame.mesh(material,'Cedar tray, three cells');root.add(box);scene.add(root);
  const pots=[null,null,null],keys=['','',''];
  function remove(i){
    const old=pots[i];if(!old)return;
    old.removeFromParent();old.userData.dispose?.();pots[i]=null;
  }
  function sync(){
    state.gardens[region].cells.forEach((cell,i)=>{
      const stage=cell?cropVisualAge(Math.min(.4,cell.growth),150+i):0,key=cell?cell.cropId+'/'+cell.varietyId+'/'+stage:'';
      if(keys[i]===key)return;
      keys[i]=key;remove(i);if(!cell)return;
      const plant=createPlant(cell.cropId,stage,150+i,cell.varietyId);
      plant.position.set((i-1)*COTTAGE_TRAY.spacing,.155,0);plant.scale.multiplyScalar(.52);
      root.add(plant);pots[i]=plant;
    });
  }
  sync();
  const contact=point(0,0,0);
  return {sync,soilHeight(i,x,z){
    root.worldToLocal(contact.set(x,root.position.y,z));
    if(Math.abs(contact.x-(i-1)*COTTAGE_TRAY.spacing)>.27||Math.abs(contact.z)>.17)return null;
    contact.y=.1525;return root.localToWorld(contact).y;
  },soilAt:i=>root.localToWorld(point((i-1)*COTTAGE_TRAY.spacing,.153,0)),plantAt(slot){return pots[slot]??null;},dispose(roomMaterials){
    for(let i=0;i<3;i++)remove(i);
    root.removeFromParent();box.geometry.dispose();
    if(roomMaterials)roomMaterials.add(material);else material.dispose();
  }};
}
