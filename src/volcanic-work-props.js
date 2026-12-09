import * as THREE from 'three';
import {botanicalMaterial} from './botanical-surface.js';
import {Form,makeMaterial,point} from './model-form.js';
import {islandHandSample} from './volcanic-fruit-3d.js';

const up=point(0,1,0);

function toolHead(kind,material){
  const f=new Form();
  f.stem(point(0,-.055,0),point(0,.026,0),.024,.019,'#716e5a',7);
  if(kind==='plant'){
    const left=point(-.067,.038,0),right=point(.067,.038,0),pointed=point(0,.20,.027),keel=point(0,.099,-.029);
    f.triangle(left,right,keel,'#8e9381');f.triangle(left,keel,pointed,'#828774');f.triangle(keel,right,pointed,'#a0a08a');
  }else{
    // The two lips cradle a fruit while the hooked tip draws its stem free.
    for(const sign of [-1,1]){
      const curve=[point(0,0,0),point(sign*.043,.035,.003),point(sign*.067,.066,.017),point(sign*.053,.119,.028),point(sign*.032,.134,.007)];
      for(let j=1;j<curve.length;j++)f.stem(curve[j-1],curve[j],.009,.007,'#a7855c',5);
    }
  }
  return f.mesh(material,kind==='plant'?'Island planting trowel':'Island fruit picker');
}

export function createIslandWorkProps(parent){
  const root=new THREE.Group();root.name='Island gardening in progress';root.visible=false;parent.add(root);
  const m=makeMaterial(),wood=new THREE.MeshStandardMaterial({color:'#99774e',roughness:.85});
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.014,.020,1,7),wood),blade=toolHead('plant',m),fork=toolHead('harvest',m);
  shaft.name='Long garden tool handle';root.add(shaft,blade,fork);
  const dropletMaterial=new THREE.MeshBasicMaterial({color:'#a6d6d6',transparent:true,opacity:.82,depthWrite:false});
  const water=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),dropletMaterial,26);
  water.name='Water from the gardener’s can';water.frustumCulled=false;water.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(water);
  const items=new Map(),direction=new THREE.Vector3(),offset=new THREE.Object3D();
  let item=null,metal=null,plantMaterial=null;
  function hide(){
    if(item)item.visible=false;
    item=null;metal=null;root.visible=false;water.count=0;
  }
  function begin(kind,id,variety){
    hide();root.visible=true;shaft.visible=kind!=='water';blade.visible=kind==='plant';fork.visible=kind==='harvest';water.visible=kind==='water';
    metal=kind==='plant'?blade:kind==='harvest'?fork:null;
    if(kind==='water')return null;
    const key=[kind,id,variety].join('/');
    item=items.get(key);
    if(!item){item=islandHandSample(kind,id,variety,plantMaterial??=botanicalMaterial());root.add(item);items.set(key,item);}
    item.visible=true;item.scale.setScalar(1);item.rotation.set(0,0,0);
    return item;
  }
  function reach(from,to){
    direction.subVectors(to,from);const length=direction.length();shaft.visible=Boolean(metal)&&length>.045;
    if(!metal)return;
    if(shaft.visible){
      shaft.position.copy(from).lerp(to,.5);shaft.scale.y=length;
      shaft.quaternion.setFromUnitVectors(up,direction.multiplyScalar(1/length));
      metal.quaternion.copy(shaft.quaternion);
    }
    metal.position.copy(to);
  }
  function drop(i,at,radius,stretch){
    offset.position.copy(at);offset.scale.set(radius,radius*stretch,radius);offset.updateMatrix();water.setMatrixAt(i,offset.matrix);
  }
  function count(n){water.count=n;water.instanceMatrix.needsUpdate=true;}
  function dispose(){
    root.removeFromParent();root.traverse(node=>node.geometry?.dispose());water.dispose();plantMaterial?.dispose();m.dispose();wood.dispose();dropletMaterial.dispose();items.clear();
  }
  return {begin,reach,drop,count,hide,dispose};
}
