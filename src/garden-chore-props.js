import * as THREE from 'three';
import { Form, makeMaterial, point } from './model-form.js';
import { pickedFruitGeometry } from './orchard-models.js';

const toolKinds = ['orchard-prune', 'orchard-harvest', 'pollinate'];

export function createChoreProps(layer) {
  const root = new THREE.Group(); root.name = 'Garden work implements'; root.visible = false;
  const material = makeMaterial();
  const tint = new THREE.Color(), dummy = new THREE.Object3D(), delta = new THREE.Vector3(), up = point(0,1,0);
  const solid = color => new THREE.MeshStandardMaterial({color, roughness:.83});
  const wood = solid('#a47d49'), hemp = solid('#d4ac6b');
  const line = new THREE.Mesh(new THREE.CylinderGeometry(1,1,1,7),wood); line.frustumCulled = false;
  const head = new THREE.Group(), models = new Map(), fruits = new Map(), heads = [];
  const shape = (name,draw,parent=root) => { const f=new Form(); draw(f); const m=f.mesh(material,name); parent.add(m); m.visible=false; return m; };
  const shears = new THREE.Group();
  for (const side of [-1,1]) {
    const blade = shape('Secateur blade', f => {
      f.stem(point(0,-.136,0),point(0,-.026,0),.027,.015,'#925b41',7);
      f.stem(point(0,-.03,0),point(0,.01,0),.017,.014,'#666e63',7);
      f.triangle(point(-.012,0,0),point(side*.016,.16,0),point(side*.058,.086,0),'#dadcc0');
      f.triangle(point(-.012,0,.01),point(side*.058,.086,.01),point(side*.016,.16,.01),'#adb9b2');
      f.rock(point(0,.006,.013),point(.018,.018,.011),'#c19f61');
    },shears); blade.visible=true; heads.push(blade);
  }
  const picker=shape('Bent wire fruit catcher',f=>{
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4,b=a+Math.PI/4;
      const ring=(j,y,r)=>point(Math.cos(j)*r,y,Math.sin(j)*r);
      f.stem(ring(a,-.065,.025),ring(a,.054,.103),.009,.008,'#b89a67',5);
      f.stem(ring(a,.054,.103),ring(b,.054,.103),.012,.012,'#cda66b',6);
      if(i%2===0)f.stem(ring(a,.054,.103),ring(a,.145,.08),.009,.005,'#798b79',5);
    }
  },head);
  const brush=shape('Soft pollen brush',f=>{
    f.stem(point(0,-.08,0),point(0,.007,0),.021,.022,'#b7975b',8);
    f.stem(point(0,.008,0),point(0,.075,0),.021,.034,'#efe0ac',8);
    f.oval(point(0,.072,0),point(.035,.022,.034),'#e9bd59');
    for(let j=0;j<7;j++){
      const a=j*.898;
      f.stem(point(Math.cos(a)*.018,.03,Math.sin(a)*.018),point(Math.cos(a)*.029,.092,Math.sin(a)*.029),.005,.002,'#ecd08c',4);
    }
  },head);
  head.add(shears); root.add(line,head); models.set('orchard-prune',shears); models.set('orchard-harvest',picker); models.set('pollinate',brush);
  const spool=shape('Turned spindle with hemp',f=>{
    f.stem(point(0,-.066,0),point(0,.066,0),.029,.029,'#97724f',7);
    for(const y of [-.057,.057])f.stem(point(0,y-.009,0),point(0,y+.009,0),.065,.065,'#be9058',10);
    for(let j=0;j<7;j++){const y=-.043+j*.014;f.stem(point(0,y,0),point(0,y+.014,0),.054,.055,'#d8ad6c',10);}
  });
  const sprig=shape('Clipped leafy tip',f=>{
    f.stem(point(-.062,-.018,0),point(.088,.07,.012),.012,.005,'#816641');
    for(let i=0;i<4;i++)f.leaf(point(-.01+i*.021,.011+i*.012,0),i*2.24,.107,.038,.039,i%2?'#92ab60':'#638947');
  });
  const fruit=new THREE.Mesh(new THREE.BufferGeometry(),material);root.add(fruit);fruit.visible=false;
  const placeholder=fruit.geometry;
  const grains=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({roughness:.55}),36);
  grains.instanceMatrix.setUsage(THREE.DynamicDrawUsage); grains.frustumCulled=false; grains.count=0; root.add(grains);
  const sampleFruit=(id,variety)=>{
    const key=id+'-'+variety;
    if(!fruits.has(key))fruits.set(key,pickedFruitGeometry(id,variety,material));
    fruit.geometry=fruits.get(key);
  };
  function clear(){
    root.visible=false; line.visible=false; head.visible=false; spool.visible=false; sprig.visible=false; fruit.visible=false; grains.count=0;
    for(const m of models.values())m.visible=false;
  }
  function start(kind,tree){
    clear();root.visible=true;line.material=kind==='tie'?hemp:wood;
    if(toolKinds.includes(kind)){head.visible=true;models.get(kind).visible=true;}
    spool.visible=kind==='tie';
    if(kind==='orchard-harvest')sampleFruit(tree.fruitId,tree.variety);
    for(let i=0;i<36;i++)grains.setColorAt(i,tint.set((kind==='pollinate'?['#ffdf81','#edb848','#f6e3ab']:kind==='orchard-water'?['#80d5d7','#b3e6db','#73babc']:['#98754f','#ba9663','#806443'])[i%3]));
    grains.instanceColor.needsUpdate=true;
  }
  function segment(from,to,r){
    delta.subVectors(to,from);const length=delta.length();
    head.position.copy(to);
    line.visible=length>.016;if(!line.visible)return;
    line.position.copy(from).lerp(to,.5);line.quaternion.setFromUnitVectors(up,delta.divideScalar(length));line.scale.set(r,length,r);
    head.quaternion.copy(line.quaternion);
  }
  function particle(i,p,size,stretch=1){
    dummy.position.copy(p);dummy.rotation.set(0,i*.8,i*.93);
    dummy.scale.set(size,size*stretch,size);dummy.updateMatrix();grains.setMatrixAt(i,dummy.matrix);
  }
  function count(n){grains.count=n;grains.instanceMatrix.needsUpdate=true;}
  function cut(amount){heads.forEach((m,i)=>{m.rotation.z=(i?1:-1)*amount;});}
  function dispose(){
    const geometry=new Set([placeholder,...fruits.values()]);root.traverse(o=>{if(o.geometry)geometry.add(o.geometry);});
    for(const g of geometry)g.dispose();material.dispose();wood.dispose();hemp.dispose();grains.material.dispose();grains.dispose();root.removeFromParent();
  }
  layer.add(root);clear();
  return {root,spool,sprig,fruit,start,segment,particle,count,cut,clear,dispose};
}
