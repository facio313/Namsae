import * as THREE from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {createPlant} from './model-crops.js';

function hangingPot(material) {
  const f=new Form(),sides=16;
  const ring=(angle,r,y)=>point(Math.cos(angle)*r,y,Math.sin(angle)*r);
  const rings=[[.078,0],[.093,.009],[.121,.135],[.133,.140],[.134,.164],[.126,.170],[.115,.164],[.110,.140]];
  const colors=['#8e5d43','#b77751','#935b42','#c88961','#d19d72','#aa7556','#825637'];
  for(let j=0;j<rings.length-1;j++)for(let i=0;i<sides;i++){
    const a=2*Math.PI*i/sides,b=2*Math.PI*(i+1)/sides;
    const left=ring(a,...rings[j]),right=ring(b,...rings[j]);
    const topLeft=ring(a,...rings[j+1]),topRight=ring(b,...rings[j+1]);
    f.triangle(left,topLeft,right,colors[j]);f.triangle(right,topLeft,topRight,colors[j]);
  }
  f.stem(point(0,.001,0),point(0,.005,0),.078,.080,'#895d46',16);
  f.stem(point(0,.134,0),point(0,.147,0),.114,.114,'#594431',16);
  for(let i=0;i<12;i++){
    const p=ring(i*2.399,.024+((i*17)%73)*.001,.147);
    f.rock(p,point(.011+(i%3)*.002,.0035,.010),['#725842','#493c2e','#82664b'][i%3]);
  }
  // The two hooks meet the lower edge of the keeper's actual seed case.
  for(const x of [-.072,.072]){
    const lug=point(x,.119,.085),top=point(x,.216,.143),hook=point(x,.217,.207);
    f.stem(lug,top,.012,.010,'#876442',6);f.stem(top,hook,.010,.010,'#b99458',6);
    f.oval(lug,point(.016,.014,.010),'#c6a268');
  }
  // A linen diamond on a moss-green band faces the camera behind the keeper.
  for(let i=0;i<sides;i++){
    const a=2*Math.PI*i/sides,b=2*Math.PI*(i+1)/sides;
    const l=ring(a,.114,.096),r=ring(b,.114,.096),lt=ring(a,.1175,.113),rt=ring(b,.1175,.113);
    f.triangle(l,lt,r,'#738a68');f.triangle(r,lt,rt,'#738a68');
  }
  f.triangle(point(-.009,.104,-.115),point(0,.112,-.119),point(.009,.104,-.115),'#e8d9b0');
  f.triangle(point(-.009,.104,-.115),point(.009,.104,-.115),point(0,.098,-.115),'#e8d9b0');
  return f.mesh(material,'Terracotta travel pot');
}

function handTrowel(material) {
  const f=new Form();
  f.stem(point(0,.004,-.033),point(0,-.027,.094),.017,.015,'#96734e',8);
  f.oval(point(0,.004,-.037),point(.019,.018,.021),'#b38d5b');
  f.stem(point(0,-.025,.086),point(0,-.034,.111),.016,.013,'#ba9b65',8);
  const base=point(0,-.032,.109),spine=point(0,-.067,.178),end=point(0,-.080,.244);
  const left=point(-.041,-.041,.163),right=point(.041,-.041,.163);
  f.triangle(base,left,spine,'#67776e');f.triangle(base,spine,right,'#98a698');
  f.triangle(left,end,spine,'#a7b3a2');f.triangle(spine,end,right,'#819288');
  return f.mesh(material,'Hand transplanting trowel');
}

/** The pot rides below the existing backpack so either hand can still use its
 * selected tool. The digging trowel occupies the free hand only during work. */
export function createTransplantCarrier(avatarObject) {
  const anchor=avatarObject.getObjectByName('Apron and shell');
  const elbows=anchor.children.filter(o=>o.isGroup&&o.name==='Shoulder').map(o=>o.getObjectByName('Elbow'));
  const mount=new THREE.Group();mount.name='Seedling carrier';mount.position.set(0,.126,-.429);
  let material=null,pot=null,sample=null,trowel=null,remaining=0,key=null;
  const sharedMaterial=()=>material??=makeMaterial();
  function clearSample(){
    if(!sample)return;
    sample.removeFromParent();sample.userData.dispose();sample=null;
  }
  function sync(held){
    const next=held?held.cropId+'/'+held.varietyId+'/'+held.growth:null;
    if(next===key)return;
    clearSample();key=next;
    if(!held){mount.removeFromParent();return;}
    if(!pot){pot=hangingPot(sharedMaterial());mount.add(pot);}
    sample=createPlant(held.cropId,held.growth,97,held.varietyId);
    const size=new THREE.Box3().setFromObject(sample,true).getSize(new THREE.Vector3());
    sample.scale.multiplyScalar(Math.min(1,.29/Math.max(size.x,size.z),.30/size.y));
    sample.position.y=.146;sample.name='Carried '+held.cropId;
    mount.add(sample);anchor.add(mount);
  }
  function dig(){
    if(!trowel)trowel=handTrowel(sharedMaterial());
    // Each elbow's permanent forearm is its first child. An equipped tool
    // has a visible sibling group, while stored tools are hidden.
    const right=elbows[1],left=elbows[0];
    const occupied=right.children.some(o=>o.isGroup&&o.visible);
    (occupied?left:right).add(trowel);
    trowel.position.set(0,-.245,.047);remaining=.85;
  }
  function update(dt){
    if(remaining<=0)return;
    remaining=Math.max(0,remaining-dt);
    if(!remaining){trowel.removeFromParent();return;}
    if(trowel.parent.children.some(o=>o.isGroup&&o.visible))
      (trowel.parent===elbows[0]?elbows[1]:elbows[0]).add(trowel);
    trowel.rotation.x=.30+.35*Math.sin((1-remaining/.85)*Math.PI);
  }
  return {sync,dig,update,dispose(){
    clearSample();mount.removeFromParent();pot?.removeFromParent();pot?.geometry.dispose();trowel?.removeFromParent();
    trowel?.geometry.dispose();material?.dispose();pot=null;trowel=null;material=null;remaining=0;key=null;
  }};
}
