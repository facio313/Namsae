import * as THREE from 'three';
import {MIST_BEDS,MIST_STATIONS,mistGround} from './mist-layout.js';
import {MIST_CROPS} from './mist-garden.js';
import {createMistWorkProps} from './mist-work-props.js';
import {createWorkView} from './garden-chore-view.js';

const durations={plant:1.48,harvest:1.82,shade:1.30,drain:1.38};
const ease=THREE.MathUtils.smoothstep;
const vec=()=>new THREE.Vector3();

// Follow the free edge of the genuine morphing mat. Its rolled-up and
// extended positions share the same vertex, including intermediate poses.
function structureContact(scene,kind,b){
  if(kind==='drain'){
    const gate=scene.getObjectByName('돌물꼬의 미닫이 수문');
    return gate?out=>gate.localToWorld(out.set(0,1.14,-.05)):null;
  }
  const mat=scene.getObjectByName('갈대발 · '+b.name);
  const positions=mat?.geometry.morphAttributes.position?.[0];
  if(!positions)return null;
  let best=0,bestScore=-Infinity;
  for(let i=0;i<positions.count;i++){
    const score=positions.getZ(i)-Math.abs(positions.getX(i)-.49)*.2;
    if(score>bestScore){bestScore=score;best=i;}
  }
  return out=>mat.localToWorld(mat.getVertexPosition(best,out));
}

export function createMistWork(scene,avatar,plants){
  const view=typeof document==='undefined'?null:createWorkView();
  const hand=vec(),basket=vec(),foot=vec(),head=vec(),target=vec(),tip=vec(),reach=vec(),cameraFocus=vec(),offset=vec();
  const points=[hand,head,foot,target,tip];
  let job=null,disposed=false;
  function land(){
    if(job?.release){job.release();job.release=null;}
  }
  function clear(){
    if(!job)return;
    land();job.props.dispose();
    avatar.overrideTool(null);avatar.update(0,false,'idle',0);job=null;view?.close();
  }
  function start(kind,i,row){
    const b=MIST_BEDS[i],station=kind==='drain'?MIST_STATIONS.find(s=>s.id==='mist-drain'):b?.pin;
    if(disposed||!Object.hasOwn(durations,kind)||!station)return false;
    const player=avatar.object.position;
    if(Math.hypot(player.x-station.x,player.z-station.z)>1.83)return false;
    const rootJob=kind==='plant'||kind==='harvest';
    const crop=MIST_CROPS[row?.cropId]?.varieties[row?.varietyId];
    if((rootJob&&!crop)||(kind==='harvest'&&row.stage!=='ripe'))return false;
    const contact=rootJob?null:structureContact(scene,kind,b);
    const at=rootJob?plants.workTarget(i):null;
    if(rootJob?!at:!contact)return false;
    clear();
    if(rootJob)target.copy(kind==='plant'?at.root:at.target);else contact(target);
    const dialog=typeof document==='undefined'?null:document.querySelector('#panel[open]');
    job={kind,age:0,dialog,heading:dialog?.querySelector('h2')?.textContent,contact,
      release:rootJob?plants.hold(i):null,props:createMistWorkProps(scene,kind,row)};
    avatar.object.rotation.y=Math.atan2(target.x-player.x,target.z-player.z);avatar.overrideTool(false);
    const label=kind==='shade'?'갈대발 고정하기':kind==='drain'?'돌물꼬 조절하기':crop.name+(kind==='plant'?' 씨뿌리 심기':' 뿌리 캐기');
    view?.open('field-pick',label,true);update(0);return true;
  }
  function update(dt){
    if(!job)return;
    if(job.dialog&&(!job.dialog.open||!job.dialog.isConnected||job.dialog.querySelector('h2')?.textContent!==job.heading)){clear();return;}
    const step=Number.isFinite(dt)?Math.max(0,dt):0;
    job.age+=step;const {kind,props}=job,t=job.age/durations[kind];
    if(t>=1){clear();return;}
    job.contact?.(target);
    const lift=ease(t,.46,.87),low=kind==='plant'||kind==='harvest';
    avatar.update(step,false,low&&t<.82?'plant':'idle',0);
    foot.copy(avatar.object.position);head.copy(foot);head.y+=1.62;
    avatar.workGrip(0,basket);basket.y-=.06;
    reach.copy(target);
    if(kind==='harvest')reach.lerp(basket,lift);
    avatar.workReach(reach,ease(t,.015,.30)*(1-ease(t,.83,.98)));avatar.workGrip(1,hand);
    const item=props.item;
    if(kind==='plant'){
      const lower=ease(t,.07,.69);
      tip.copy(hand).lerp(target,.28+.72*lower);tip.y+=.17*Math.sin(Math.PI*lower);
      item.position.copy(tip);item.position.y+=.045*(1-lower);
      item.visible=t<.69;if(!item.visible){land();tip.lerp(hand,ease(t,.72,.99)*.67);}
    }else if(kind==='harvest'){
      const dig=ease(t,.05,.45);
      tip.copy(hand).lerp(target,.28+.72*dig);tip.y+=.15*Math.sin(Math.PI*dig)-.075*dig;
      if(t>=.46){land();tip.lerp(basket,lift);tip.y+=.17*Math.sin(Math.PI*lift);}
      item.visible=t>=.46&&t<.92;item.position.copy(tip);item.position.y+=.048+.035*lift;
    }else{
      const touch=ease(t,0,.22)*(1-ease(t,.76,.99));
      tip.copy(hand).lerp(target,.22+.78*touch);
    }
    if(item)item.rotation.z=.18*Math.sin(t*Math.PI);
    props.aim(hand,tip);
  }
  function frameCamera(camera){
    if(!job)return false;
    const player=avatar.object.position;offset.subVectors(player,target);offset.y=0;
    const span=offset.length();if(!span)return false;offset.divideScalar(span);
    cameraFocus.copy(player).lerp(target,.51);cameraFocus.y=(player.y+1.18+target.y)/2+.10;
    const tan=Math.tan(camera.fov*Math.PI/360),distance=Math.max(2.65,(span+.91)*.60/(tan*camera.aspect),1.1/tan);
    camera.position.set(cameraFocus.x+(-.82*offset.z+.57*offset.x)*distance,cameraFocus.y+.29*distance,cameraFocus.z+(.82*offset.x+.57*offset.z)*distance);
    camera.position.y=Math.max(camera.position.y,mistGround(camera.position.x,camera.position.z)+.75);
    camera.lookAt(cameraFocus);return true;
  }
  return {start,update,frameCamera,clear,paint(canvas,camera){if(job)view?.paint(canvas,camera,points);},
    get active(){return !!job;},dispose(){if(disposed)return;clear();disposed=true;}};
}
