import {Vector3} from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {BEDS,SPAWN,approachSpot,cellPosition} from './navigation.js';

const names={harvest:'수확 당근',plant:'파종 씨앗',water:'관수 물방울'};

// A hand-painted clay ornament with a solid profile and a lighter glazed shoulder.
// The narrow relief sits above the peg so its outline is readable against the soil.
function enamel(form,profile,x,y,angle,edge,glaze){
  const turn=(px,py,z)=>point(x+px*Math.cos(angle)-py*Math.sin(angle),y+px*Math.sin(angle)+py*Math.cos(angle),z);
  const ring=profile.map(([px,py])=>turn(px,py,.015));
  const lip=profile.map(([px,py])=>turn(px*.89,py*.89,.044));
  const back=profile.map(([px,py])=>turn(px*.94,py*.94,-.023));
  const face=turn(0,0,.057),reverse=turn(0,0,-.035);
  for(let i=0;i<ring.length;i++){
    const j=(i+1)%ring.length;
    form.triangle(face,lip[i],lip[j],glaze);
    form.triangle(lip[i],ring[i],ring[j],edge);
    form.triangle(lip[i],ring[j],lip[j],edge);
    form.triangle(ring[i],back[i],back[j],edge);
    form.triangle(ring[i],back[j],ring[j],edge);
    form.triangle(reverse,back[j],back[i],glaze);
  }
}

function makeStake(phase,material){
  const f=new Form();
  f.stem(point(0,-.015,0),point(0,.62,0),.026,.033,'#956b43',7);
  f.stem(point(0,.43,0),point(0,.47,0),.036,.036,'#d1aa73',7);
  f.stem(point(0,.48,0),point(0,.497,0),.034,.035,'#805234',7);
  if(phase==='harvest'){
    const carrot=[[-.012,-.16],[.041,-.086],[.082,.034],[.076,.089],[.046,.11],[-.048,.11],[-.079,.072],[-.065,-.01]];
    enamel(f,carrot,-.005,.65,-.30,'#c76a29','#ff9d49');
    for(const [x,y,tilt] of [[-.018,.795,.52],[.028,.815,.12],[.064,.802,-.52]]){
      f.rock(point(x,y,0),point(.029,.066,.025),'#85ab57',false,[0,0,tilt]);
    }
    f.stem(point(.006,.68,.056),point(.045,.672,.054),.006,.005,'#ab622f',5);
  }else if(phase==='plant'){
    const seed=[[-.006,-.105],[.05,-.054],[.065,.010],[.052,.065],[.008,.109],[-.043,.061],[-.063,.004],[-.048,-.066]];
    enamel(f,seed,-.049,.65,.65,'#bc873f','#f8cd73');
    enamel(f,seed,.058,.735,-.36,'#ad7042','#f6b363');
    f.stem(point(-.088,.705,.053),point(-.023,.624,.053),.006,.004,'#b68642',5);
    f.stem(point(.074,.782,.054),point(.041,.69,.055),.007,.004,'#a86d3c',5);
  }else{
    const drop=[[0,-.126],[.063,-.11],[.103,-.063],[.109,-.008],[.087,.052],[.045,.113],[.002,.183],[-.043,.113],[-.088,.047],[-.11,-.014],[-.098,-.073],[-.060,-.112]];
    enamel(f,drop,0,.69,-.04,'#368c9f','#87dcdf');
    f.stem(point(-.060,.676,.048),point(-.043,.726,.053),.012,.006,'#def8ed',6);
  }
  const mesh=f.mesh(material,'첫 텃밭 위치표 · '+names[phase]);
  mesh.castShadow=false;
  // These guides do not take ground, crop or bed clicks from the player.
  mesh.raycast=()=>{};
  return mesh;
}

export function createFirstWalkMarker(parent,gardenerPosition=SPAWN,soilHeight=()=>.355){
  const cached=new Map(),cameraPosition=new Vector3();
  const anchor=new Vector3();
  let cell=-1,material=null,marker=null,disposed=false,aligned=false;
  function hide(){
    if(marker)parent.remove(marker);
    marker=null;aligned=false;
  }
  function set(step){
    if(disposed)return;
    if(!Object.hasOwn(names,step?.phase)||!Number.isInteger(step.b)||step.b<0||step.b>=BEDS.length||
       !Number.isInteger(step.c)||step.c<0||step.c>=6){hide();return;}
    const {phase,b,c}=step;
    let next=cached.get(phase);
    if(!next){
      material??=makeMaterial();
      next=makeStake(phase,material);cached.set(phase,next);
    }
    if(marker!==next){hide();marker=next;parent.add(marker);}
    if(cell!==b*6+c){
      // Beside the gardener's right shoulder when they approach the crop. The
      // peg stays planted at this corner while the gardener orbits or changes tools.
      const at=cellPosition(b,c),stand=approachSpot(b,c,gardenerPosition);
      const dx=Math.sign(at.x-stand.x),dz=Math.sign(at.z-stand.z);
      anchor.set(at.x-dz*.43-dx*.32,.355,at.z+dx*.43-dz*.32);
      anchor.y=soilHeight(b,anchor.x,anchor.z)-.003;
      cell=b*6+c;
    }
    marker.position.copy(anchor);
  }
  function update(dt,camera,reduceMotion=false){
    if(!marker||!camera)return;
    camera.getWorldPosition(cameraPosition);
    parent.worldToLocal(cameraPosition);
    const dx=cameraPosition.x-marker.position.x,dz=cameraPosition.z-marker.position.z;
    if(dx*dx+dz*dz<.0001)return;
    const yaw=Math.atan2(dx,dz),delta=yaw-marker.rotation.y;
    const blend=!aligned||reduceMotion?1:1-Math.exp(-10*Math.max(0,dt));
    marker.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*blend;
    aligned=true;
  }
  function dispose(){
    if(disposed)return;
    disposed=true;hide();
    for(const mesh of cached.values())mesh.geometry.dispose();
    cached.clear();material?.dispose();
  }
  return {set,update,dispose};
}
