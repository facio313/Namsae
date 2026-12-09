import * as THREE from 'three';
import {BEDS} from './navigation.js';
import {COVER_SPECIES} from './cover-crops.js';
import {coverGeometry} from './model-cover-crops.js';
import {Form,makeMaterial,point} from './model-form.js';

export const COVER_JOBS={
  'cover-sow':{time:1.42,tool:'plant',pose:'idle',label:'씨 뿌리기'},
  'cover-water':{time:1.56,tool:'water',pose:'water',label:'물 주기'},
  'cover-turn':{time:1.78,tool:false,pose:'plant',label:'흙에 갈아넣기'},
  'cover-clear':{time:1.52,tool:'harvest',pose:'plant',label:'포기 걷어내기'},
};
const palettes={
  clover:{seeds:['#d4a555','#c5a261','#e2c687'],leaves:['#548e4e','#81a763']},
  rye:{seeds:['#cfb17b','#b79963','#e1c38d'],leaves:['#739c84','#a2ad75']},
  buckwheat:{seeds:['#895540','#a37254','#b38460'],leaves:['#6f9856','#aa8174']},
};
const soil=['#906749','#70503b','#9c7550'];
const smooth=THREE.MathUtils.smoothstep;
const clamp=THREE.MathUtils.clamp;
const up=point(0,1,0);

function forkHead(material){
  const f=new Form();
  f.stem(point(0,-.095,0),point(0,.018,0),.027,.019,'#7e8a80',8);
  f.stem(point(-.103,.02,0),point(.103,.02,0),.016,.016,'#a4afa0',7);
  for(const side of [-1,0,1]){
    const x=side*.092;
    const heel=point(x,.018,0),bend=point(x*1.05,.103,.026),tip=point(x*1.01,.191-Math.abs(side)*.012,.057);
    f.stem(heel,bend,.015,.012,'#a3b0a4',6);f.stem(bend,tip,.012,.0025,'#cdd3bb',6);
  }
  return f.mesh(material,'세 갈래 손쇠스랑');
}

export function createCoverWorkProps(parent){
  const root=new THREE.Group();root.name='풋거름 밭일';root.visible=false;parent.add(root);
  const colored=makeMaterial(),wood=new THREE.MeshStandardMaterial({color:'#ac8050',roughness:.86});
  const shaft=new THREE.Mesh(new THREE.CylinderGeometry(.021,.029,1,8),wood),fork=forkHead(colored);
  shaft.name='풋거름 쇠스랑 자루';root.add(shaft,fork);
  const batch=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),new THREE.MeshStandardMaterial({roughness:.88}),24);
  batch.name='풋거름 씨앗과 흙 부스러기';batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);batch.frustumCulled=false;batch.count=0;root.add(batch);
  const bundle=new THREE.Group();bundle.name='걷어 올린 풋거름과 뿌리';root.add(bundle);
  const plug=new Form();
  plug.rock(point(.013,-.037,0),point(.115,.073,.091),'#74553c');
  for(let i=0;i<5;i++){
    const a=i*2.399,dx=Math.cos(a),dz=Math.sin(a);
    plug.stem(point(dx*.059,-.025,dz*.042),point(dx*.071,-.122-(i%2)*.026,dz*.065),.009,.0028,'#a18c61',5);
  }
  bundle.add(plug.mesh(colored,'포기의 뿌리흙'));
  const foliage=new THREE.Mesh(new THREE.BufferGeometry(),colored),placeholder=foliage.geometry,forms=new Map();
  foliage.name='갈아넣는 포기';bundle.add(foliage);
  const m=new THREE.Object3D(),color=new THREE.Color(),axis=point(0,0,0),side=point(0,0,0);
  const target=point(0,0,0),to=point(0,0,0),end=point(0,0,0),socket=point(0,0,0),dir=point(0,0,0),aimPoint=point(0,0,0),focus=point(0,0,0);
  let kind=null,species=null,bed=null;
  function clear(){root.visible=false;batch.count=0;kind=null;bundle.visible=false;}
  function start(action,id,at,player){
    if(!Object.hasOwn(COVER_JOBS,action)||!Object.hasOwn(COVER_SPECIES,id))return false;
    const inside=BEDS.find(([x,z])=>Math.abs(at.x-x)<=2.15&&Math.abs(at.z-z)<=1.10);
    if(!inside)return false;
    clear();kind=action;species=id;bed=inside;target.copy(at);
    axis.copy(player).sub(at);axis.y=0;axis.normalize();side.set(-axis.z,0,axis.x);
    root.visible=true;
    const cutting=kind==='cover-turn'||kind==='cover-clear';
    fork.visible=shaft.visible=bundle.visible=cutting;
    if(cutting){
      const stage=kind==='cover-turn'?'stand':'leaf',key=species+'/'+stage;
      if(!forms.has(key))forms.set(key,coverGeometry(species,stage));
      foliage.geometry=forms.get(key);bundle.rotation.set(0,0,0);bundle.scale.setScalar(1);
      bundle.position.copy(target);
    }
    const palette=palettes[species],seeding=kind==='cover-sow';
    for(let i=0;i<24;i++){
      const colors=seeding?palette.seeds:i%3===1?palette.leaves:soil;
      batch.setColorAt(i,color.set(colors[i%colors.length]));
    }
    batch.instanceColor.needsUpdate=true;return true;
  }
  function aim(t,out){
    out.copy(target);
    if(kind==='cover-sow'){
      const sweep=smooth(t,.10,.63);
      out.addScaledVector(side,-.38+.76*sweep);out.y+=.32+.13*Math.sin(sweep*Math.PI);
    }else if(kind==='cover-turn'||kind==='cover-clear'){
      out.addScaledVector(axis,.24*smooth(t,.39,.66));out.y+=.24*(1-smooth(t,.19,.39))+.24*Math.sin(Math.PI*smooth(t,.40,.87));
    }
  }
  function limit(at){
    at.x=clamp(at.x,bed[0]-1.89,bed[0]+1.89);at.z=clamp(at.z,bed[1]-.87,bed[1]+.87);
  }
  function particle(i,at,rx,ry,rz,turn){
    m.position.copy(at);m.scale.set(rx,ry,rz);m.rotation.set(turn,i*2.39,turn*.61);m.updateMatrix();batch.setMatrixAt(i,m.matrix);
  }
  function sow(t,hand){
    let n=0;
    for(let i=0;i<24;i++){
      const p=(t-.14-i*.015)/(.34+(i%4)*.013);if(p<0||p>1.20)continue;
      const angle=i*2.399,r=.115+(.56*(i*7%23)/22);
      end.copy(target);end.x+=Math.cos(angle)*r;end.z+=Math.sin(angle)*r*.74;limit(end);
      const f=Math.min(1,p);to.lerpVectors(hand,end,f);to.y+=(.18+.016*(i%4))*Math.sin(f*Math.PI)+.019;
      const sz=(species==='clover'?.020:species==='rye'?.023:.026)*(1-.8*smooth(p,1,1.2));
      particle(n++,to,sz*(species==='rye'?.60:.85),sz*(species==='rye'?1.65:1.02),sz*.74,2.4*p+i);
    }
    return n;
  }
  function tool(hand,tips,roll){
    dir.subVectors(tips,hand);const length=dir.length();if(length<.045){shaft.visible=fork.visible=false;return;}
    dir.divideScalar(length);socket.copy(tips).addScaledVector(dir,-Math.min(.171,length*.50));
    shaft.visible=fork.visible=true;shaft.position.copy(hand).lerp(socket,.5);
    shaft.scale.set(1,hand.distanceTo(socket),1);shaft.quaternion.setFromUnitVectors(up,dir);
    fork.position.copy(socket);fork.quaternion.copy(shaft.quaternion);fork.rotateY(.40+roll);
  }
  function till(t,hand,basket){
    const down=smooth(t,.16,.38),lift=smooth(t,.40,.68),settle=smooth(t,.69,.87);
    const clearing=kind==='cover-clear';
    aimPoint.copy(target).addScaledVector(axis,.20-.20*down+.22*lift);
    aimPoint.y+=.33*(1-down)-.095*down+.41*lift-(clearing?0:.29*settle);
    if(clearing)aimPoint.lerp(basket,smooth(t,.57,.85));
    // Slip the tines beside the stem and leave the crown visible above them.
    end.copy(aimPoint).addScaledVector(side,.095*(1-smooth(t,.64,.87)));
    to.lerpVectors(hand,end,smooth(t,.01,.16)*(1-smooth(t,.85,.998)));
    tool(hand,to,.83*lift-.72*settle);
    bundle.visible=t<(clearing?.89:.875);
    if(t>.40){
      bundle.position.copy(aimPoint);bundle.rotation.set(axis.z*(clearing?.46:2.5)*lift,.42*lift,-axis.x*(clearing?.46:2.5)*lift);
      bundle.scale.setScalar(1-.72*(clearing?smooth(t,.74,.90):settle));
    }
    let n=0;
    for(let i=0;i<21;i++){
      const p=(t-.42-i*.012)/(.25+(i%3)*.018);if(p<0||p>1)continue;
      const a=i*2.399,r=.083+(i%5)*.042;
      end.copy(target).addScaledVector(axis,.13);end.x+=Math.cos(a)*r*p;end.z+=Math.sin(a)*r*p;limit(end);
      end.y+=.019+.16*(1-p)+(.13+(i%4)*.024)*Math.sin(p*Math.PI);
      const sz=(i%3===1?.042:.034)*(1-.62*smooth(p,.77,1));
      const leaf=i%3===1;particle(n++,end,leaf?sz*1.6:sz,leaf?sz*.34:sz*.81,sz*.77,p*5+i);
    }
    return n;
  }
  function update(t,hand,basket){
    if(!kind)return;
    const n=kind==='cover-sow'?sow(t,hand):kind==='cover-water'?0:till(t,hand,basket);
    batch.count=n;if(n)batch.instanceMatrix.needsUpdate=true;
  }
  function frameCamera(camera,player){
    if(!kind)return false;
    const span=Math.hypot(player.x-target.x,player.z-target.z);
    focus.copy(player).lerp(target,.49);focus.y=(player.y+1.4+target.y)*.5;
    const tangent=Math.tan(camera.fov*Math.PI/360),d=Math.max(2.75,(span+1.12)*.62/(tangent*camera.aspect),1.17/tangent);
    camera.position.copy(focus).addScaledVector(side,d*.91).addScaledVector(axis,-d*.42);
    camera.position.y+=d*.51;camera.lookAt(focus);camera.updateMatrixWorld();return true;
  }
  function dispose(){
    clear();root.removeFromParent();
    const geoms=new Set([placeholder,...forms.values()]);root.traverse(o=>{if(o.geometry)geoms.add(o.geometry);});
    for(const g of geoms)g.dispose();batch.dispose();batch.material.dispose();wood.dispose();colored.dispose();
  }
  return {start,aim,update,frameCamera,clear,dispose};
}
