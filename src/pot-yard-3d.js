import {cropVisualAge} from './crop-growth-stage.js';
import {fillPot,finishPotSurface} from './pot-soil.js';
import * as THREE from 'three';
import {Form,makeMaterial,point,polar} from './model-form.js';
import {setPlantBreeze} from './botanical-breeze.js';
import {createPlant,getPlantWilt,setPlantMoisture,updatePlantMoisture} from './models.js';

const TAU=Math.PI*2;
// Each profile runs along the foot, up the outside, over the lip and down
// inside the vessel. The dark wall remains visible above the potting soil.
const designs=[
  {name:'두 줄 띠 토분',soil:.455,mouth:.314,clay:['#a96645','#cb9165','#9e6145','#7c513d'],
   rings:[[.201,-.035],[.222,.012],[.227,.046],[.215,.057],[.273,.247],[.308,.348],[.329,.369],
     [.331,.383],[.315,.393],[.326,.408],[.355,.414],[.370,.421],[.375,.455],[.370,.474],[.353,.485],[.329,.484],[.315,.473],[.310,.423]]},
  {name:'세로 골 토분',soil:.470,mouth:.310,clay:['#b0794c','#d2a071','#ac774e','#855e45'],
   rings:[[.185,-.035],[.217,.016],[.225,.047],[.215,.060],[.265,.134],[.318,.261],[.337,.344],[.338,.381],
     [.322,.408],[.331,.434],[.363,.442],[.372,.464],[.362,.489],[.345,.499],[.326,.497],[.315,.480],[.308,.425]]},
  {name:'마름모 무늬 토분',soil:.440,mouth:.297,clay:['#96654e','#b78665','#885941','#684c40'],
   rings:[[.185,-.035],[.218,.013],[.226,.043],[.219,.058],[.278,.099],[.338,.191],[.363,.271],[.365,.306],
     [.346,.365],[.319,.403],[.315,.415],[.343,.424],[.354,.446],[.343,.465],[.326,.475],[.310,.471],[.297,.458],[.293,.407]]},
];

function vessel(form,design,id,segments=id===1?54:36){
  const {rings,clay}=design,start=form.positions.length/3,color=new THREE.Color(),uv=[];
  for(let j=0;j<rings.length;j++){
    const [r,y]=rings[j],previous=rings[Math.max(0,j-1)],next=rings[Math.min(rings.length-1,j+1)];
    const dy=next[1]-previous[1],dr=next[0]-previous[0],outer=j<rings.length-5;
    const ribs=id===1&&outer?.019*Math.sin(THREE.MathUtils.clamp((y-.055)/.37,0,1)*Math.PI):0;
    for(let i=0;i<=segments;i++){
      const a=i*TAU/segments,cs=Math.cos(a),sn=Math.sin(a);
      const turn=.0011*Math.sin(3*a+y*1.3),radius=r+turn+ribs*Math.cos(9*a);
      form.positions.push(cs*radius,y+.0010*Math.sin(3*a-.25)*Math.min(1,Math.max(0,y*7)),sn*radius);
      const side=9*ribs*Math.sin(9*a)/r,n=point(dy*(cs-sn*side),-dr,dy*(sn+cs*side)).normalize();
      form.normals.push(n.x,n.y,n.z);
      const tint=!outer&&j>rings.length-4?clay[3]:y<.048?clay[2]:outer&&y<.407?clay[0]:clay[1];
      color.set(tint).multiplyScalar(.98+.026*Math.sin(a*3+.7*j)+.010*Math.sin(a*7-j*.55));
      form.colors.push(color.r,color.g,color.b);
      uv.push(7*i/segments,y*3.5);
      if(j&&i<segments){
        const stride=segments+1,k=start+(j-1)*stride+i,l=k+1;
        form.indices.push(k,k+stride,l,l,k+stride,l+stride);
      }
    }
  }
  return uv;
}

function lozenges(f,design){
  // Stamped clay follows the curved shoulder, including its change of radius.
  const pos=(a,y,push)=>{
    const i=design.rings.findIndex(([r,h])=>h>=y),[r0,h0]=design.rings[i-1],[r1,h1]=design.rings[i];
    return polar(a,THREE.MathUtils.lerp(r0,r1,(y-h0)/(h1-h0))+push,y);
  };
  for(let j=0;j<13;j++){
    const a=j*TAU/13+.15;
    for(const [w,h,offset,tint] of [[.132,.036,.004,'#624535'],[.072,.021,.006,'#c39875']]){
      const top=pos(a,.305+h,offset),bottom=pos(a,.305-h,offset),left=pos(a-w,.305,offset),right=pos(a+w,.305,offset);
      const middle=pos(a,.305,offset+.001);
      for(const [p,q] of [[top,left],[left,bottom],[bottom,right],[right,top]])f.triangle(p,q,middle,tint);
    }
  }
}

export function potBody(id,segments){
  const d=designs[id],f=new Form(),mat=makeMaterial(),uv=vessel(f,d,id,segments);
  if(id===2)lozenges(f,d);
  const soil=fillPot(f,d,id,segments),mesh=f.mesh(mat,d.name);
  return {mesh,soil:soil.seat,height:soil.height,mouth:d.mouth,wetness:finishPotSurface(mesh,soil.start,uv,id)};
}

function guideGeometry(valid){
  const f=new Form(),edge=valid?'#4e6451':'#73554b',ink=valid?'#f5e3ab':'#ffd3a7';
  function strip(a,b,inside,outside,tint){
    const p=polar(a,inside,0),q=polar(b,inside,0),s=polar(a,outside,0),t=polar(b,outside,0);
    f.triangle(p,q,s,tint);f.triangle(s,q,t,tint);
  }
  for(let i=0;i<48;i++){
    if(!valid&&i%4===3)continue;
    const a=i*TAU/48,b=(i+1)*TAU/48;
    strip(a,b,.357,.424,edge);strip(a,b,.372,.405,ink);
  }
  if(valid){
    for(let i=0;i<4;i++)strip(i*TAU/4-.033,i*TAU/4+.033,.317,.358,ink);
  }else{
    for(const a of [.25*Math.PI,.75*Math.PI]){
      const start=polar(a,-.18,0),end=polar(a,.18,0),w=polar(a+Math.PI/2,.019,0);
      f.triangle(start.clone().sub(w),start.clone().add(w),end.clone().sub(w),ink);
      f.triangle(start.clone().add(w),end.clone().add(w),end.clone().sub(w),ink);
    }
  }
  return f.mesh(null).geometry;
}

function placementGuide(root,heightFn){
  const good=guideGeometry(true),bad=guideGeometry(false),mat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,opacity:.90,depthTest:false,depthWrite:false});
  const mesh=new THREE.Mesh(good,mat);mesh.visible=false;mesh.name='화분 자리 윤곽';mesh.renderOrder=8;root.add(mesh);
  const normal=new THREE.Vector3(),up=new THREE.Vector3(0,1,0);
  function show(x,z,valid,visible){
    if(!visible||!Number.isFinite(x)||!Number.isFinite(z)){mesh.visible=false;return;}
    mesh.geometry=valid?good:bad;
    if(!mesh.visible||mesh.position.x!==x||mesh.position.z!==z){
      const r=.30,dx=(heightFn(x+r,z)-heightFn(x-r,z))/(2*r),dz=(heightFn(x,z+r)-heightFn(x,z-r))/(2*r);
      normal.set(-dx,1,-dz).normalize();mesh.quaternion.setFromUnitVectors(up,normal);
      mesh.position.set(x,heightFn(x,z)+.026,z);
    }
    mesh.visible=true;
  }
  return {mesh,show,dispose(){good.dispose();bad.dispose();mat.dispose();}};
}

export function createPotYard(parent,region,heightFn){
  const root=new THREE.Group();root.name=region+' 화분 마당';parent.add(root);
  const pots=new Map(),moving=new Set(),guide=placementGuide(root,heightFn);
  const salt={meadow:307,coast:407,highland:509}[region]??307;
  let disposed=false;
  function removePlant(p){
    if(!p.plant)return;moving.delete(p.plant);p.plant.removeFromParent();p.plant.userData.dispose();p.plant=null;
  }
  function remove(p){removePlant(p);p.mesh.removeFromParent();p.mesh.geometry.dispose();p.mesh.material.dispose();}
  function sync(rows,windAt){
    if(disposed)return;
    const seen=new Set();
    for(const row of rows??[]){
      if(!row||!Number.isInteger(row.id)||!designs[row.id]||!Number.isFinite(row.x)||!Number.isFinite(row.z))continue;
      const id=row.id;seen.add(id);let p=pots.get(id);
      const relocated=!p||p.mesh.position.x!==row.x||p.mesh.position.z!==row.z;
      if(!p){p={...potBody(id),plant:null,identity:'',stage:-1};pots.set(id,p);root.add(p.mesh);p.mesh.userData.potId=id;}
      if(relocated){
        p.mesh.position.set(row.x,heightFn(row.x,row.z),row.z);p.mesh.rotation.y=(salt+id*37)*.109;
        if(guide.mesh.visible&&Math.hypot(guide.mesh.position.x-row.x,guide.mesh.position.z-row.z)<.10)guide.mesh.visible=false;
      }
      p.wetness.value=THREE.MathUtils.clamp(row.moisture??0,0,1);
      const identity=row.cropId?row.cropId+'/'+row.varietyId:'',stage=row.cropId?cropVisualAge(row.growth,salt+id*11):-1;
      const changedPlant=identity!==p.identity||stage!==p.stage;
      if(changedPlant){
        const hydration=p.plant&&p.identity===identity?{moisture:row.moisture,initialWilt:getPlantWilt(p.plant)}:row.moisture;
        removePlant(p);p.identity=identity;p.stage=stage;
        if(row.cropId){
          const soilOffset=(row.cropId==='pumpkin'||row.cropId==='corn')?(dx,dz)=>(p.height(dx*.83,dz*.83)-p.soil)/.83:null;
          p.plant=createPlant(row.cropId,stage,salt+id*11,row.varietyId,hydration,{outdoorDetail:true,soilOffset});
          p.plant.scale.multiplyScalar(.83);p.plant.position.y=p.soil;p.mesh.add(p.plant);
        }
      }
      // A second tap can arrive between placement and the next rendered frame.
      if(relocated||changedPlant)p.mesh.updateWorldMatrix(true,true);
      if(p.plant)setPlantBreeze(p.plant,windAt?.(id)??1,1,false);
      if(p.plant&&setPlantMoisture(p.plant,row.moisture))moving.add(p.plant);
    }
    for(const [id,p] of pots)if(!seen.has(id)){remove(p);pots.delete(id);}
  }
  const groundContact=new THREE.Vector3();
  return {sync,soilHeight(id,x,z){
    const p=pots.get(id);if(!p)return null;
    p.mesh.worldToLocal(groundContact.set(x,p.mesh.position.y,z));
    const u=groundContact.x,v=groundContact.z;
    if(Math.hypot(u,v)>designs[id].mouth*.987)return null;
    return p.mesh.localToWorld(groundContact.set(u,p.height(u,v),v)).y;
  },soilFor(id){const p=pots.get(id);return p?p.mesh.localToWorld(new THREE.Vector3(0,p.soil,0)):null;},plantFor(id){return pots.get(id)?.plant??null;},meshFor(id){return pots.get(id)?.mesh??null;},
    preview(x,z,valid,visible){if(!disposed)guide.show(x,z,valid,visible);},
    update(dt){for(const plant of moving)if(!updatePlantMoisture(plant,dt))moving.delete(plant);},
    dispose(){if(disposed)return;disposed=true;for(const p of pots.values())remove(p);pots.clear();guide.dispose();root.clear();root.removeFromParent();}};
}
