import * as THREE from 'three';
import {createWorkView} from './garden-chore-view.js';
import {waterFlight} from './ground-watering.js';
import {createIslandWorkProps} from './volcanic-work-props.js';
import {VOLCANIC_FRUITS} from './volcanic-garden.js';

const actions={
  plant:{duration:1.40,tool:false,pose:'plant',caption:'orchard-plant'},
  water:{duration:1.55,tool:'water',pose:'water',caption:'orchard-water'},
  harvest:{duration:1.68,tool:'harvest',pose:'idle',caption:'orchard-harvest'},
};
const progress=THREE.MathUtils.smoothstep;
const v=()=>new THREE.Vector3();

export function createVolcanicWork(parent,avatar,layout){
  const hand=v(),left=v(),foot=v(),head=v(),origin=v(),tip=v(),drop=v(),basket=v(),reach=v(),source=v(),waterAxis=v(),landing=v();
  const focus=v(),offset=v();
  const points=[head,foot,tip,hand,origin];
  const view=typeof document==='undefined'?null:createWorkView();
  let props=null,job=null,disposed=false;
  function reveal(){
    if(job?.hidden){job.hidden.visible=job.wasVisible;job.hidden=null;}
  }
  function clear(){
    if(!job)return;
    reveal();job=null;props.hide();view?.close();
    avatar.overrideTool(null);avatar.update(0,false,'idle',0);
  }
  function start(kind,index,row){
    const action=actions[kind],pit=layout.pits[index];
    if(disposed||!Object.hasOwn(actions,kind)||!Number.isInteger(index)||!pit)return false;
    const player=avatar.object.position;
    if(Math.hypot(player.x-pit.pin.x,player.z-pit.pin.z)>=1.84)return false;
    const id=row?.fruitId,variety=row?.varietyId;
    if(kind!=='water'&&(!Object.hasOwn(VOLCANIC_FRUITS,id)||!Object.hasOwn(VOLCANIC_FRUITS[id].varieties,variety)))return false;
    const root=parent.getObjectByName('Volcanic island garden plants');
    const plant=root?.children.find(n=>n.userData.islandPit===index&&n.userData.fruitId===id&&n.userData.varietyId===variety);
    const target=v();
    if(kind==='harvest'){
      if(row.ripeness!==1||!plant?.userData.harvestTargets?.length)return false;
      let closest=Infinity;
      for(const at of plant.userData.harvestTargets){
        plant.localToWorld(reach.copy(at));const d=reach.distanceToSquared(player);
        if(d<closest){closest=d;target.copy(reach);}
      }
    }else if(kind==='plant'){
      if(!plant)return false;
      target.set(pit.x,layout.ground(pit.x,pit.z)+.035,pit.z);
    }else{
      const dx=player.x-pit.x,dz=player.z-pit.z,n=Math.hypot(dx,dz);
      target.set(pit.x+dx*.99/n,0,pit.z+dz*.99/n);target.y=layout.ground(target.x,target.z)+.036;
    }
    clear();props??=createIslandWorkProps(parent);
    const item=props.begin(kind,id,variety);
    const dialog=typeof document==='undefined'?null:document.querySelector('#panel[open]');
    const title=dialog?.querySelector('h2');
    job={kind,action,target,item,age:0,hidden:kind==='plant'?plant:null,wasVisible:plant?.visible,dialog,title,heading:title?.textContent};
    if(job.hidden)job.hidden.visible=false;
    avatar.object.rotation.y=Math.atan2(target.x-player.x,target.z-player.z);avatar.overrideTool(action.tool);
    const label=kind==='water'?'돌담밭에 물 주기':VOLCANIC_FRUITS[id].varieties[variety].name+(kind==='plant'?' 모종 심기':' 수확하기');
    view?.open(action.caption,label);update(0);return true;
  }
  function update(dt){
    if(!job)return;
    if(job.dialog&&(!job.dialog.open||!job.dialog.isConnected||job.title?.textContent!==job.heading)){clear();return;}
    job.age+=Math.max(0,Number.isFinite(dt)?dt:0);
    const {kind,action,target,item}=job,t=job.age/action.duration;
    if(t>=1){clear();return;}
    avatar.update(Math.max(0,dt||0),false,t>.85?'idle':action.pose,0);
    foot.copy(avatar.object.position);head.copy(foot);head.y+=1.62;
    avatar.workGrip(0,left);basket.copy(left);basket.y-=.13;
    reach.copy(target);
    if(kind==='harvest')reach.lerp(basket,progress(t,.48,.90));
    if(kind!=='water')avatar.workReach(reach,progress(t,.025,.23)*(1-progress(t,.79,.98)));
    avatar.workGrip(1,hand);
    origin.copy(target);
    if(kind==='water'){
      avatar.aimGroundWater(target,progress(t,.02,.14)*(1-progress(t,.85,1)));
      if(!avatar.waterSpout(source,waterAxis))return;
      tip.copy(source);const t0=t-.15;let n=0;
      for(let j=0;j<26;j++){
        const p=(t0-j*.017)/.38;if(p<0||p>=1)continue;
        const angle=j*2.40;
        landing.set(target.x+Math.cos(angle)*.075,target.y,target.z+Math.sin(angle)*.075);
        waterFlight(drop,source,landing,waterAxis,p);
        props.drop(n++,drop,.018-(j%3)*.002,1+.8*p);
      }
      props.count(n);return;
    }
    if(kind==='plant'){
      tip.copy(hand).lerp(target,progress(t,.08,.65));tip.y+=.20*Math.sin(progress(t,.08,.65)*Math.PI);
      item.position.copy(tip);item.rotation.z=-.23*(1-progress(t,.14,.64));
      if(t>.65){item.visible=false;reveal();tip.lerp(hand,progress(t,.73,.96));}
      props.reach(hand,tip);return;
    }
    tip.copy(hand).lerp(target,progress(t,.035,.35));
    if(t>.48)tip.lerp(basket,progress(t,.48,.88));
    item.position.copy(target);
    if(t>.48){item.position.copy(tip);item.position.y+=.075*Math.sin(Math.PI*progress(t,.48,.88));}
    item.rotation.z=.29*progress(t,.43,.82);item.visible=t<.91;
    props.reach(hand,tip);
  }
  function paint(canvas,camera){if(job)view?.paint(canvas,camera,points);}
  function frameCamera(camera){
    if(!job)return false;
    const player=avatar.object.position,target=job.target;
    offset.subVectors(player,target);offset.y=0;
    const span=offset.length();
    if(span<.01)return false;
    offset.divideScalar(span);
    focus.copy(player).lerp(target,.47);focus.y=(player.y+1.20+target.y)*.5+.10;
    // Keep the right hand in front of the body and both pit and boots in
    // frame, even when the player's own camera was directly behind the robot.
    const halfTangent=Math.tan(camera.fov*Math.PI/360);
    const horizontal=(span+.98)*.61/(halfTangent*camera.aspect);
    const distance=Math.max(2.85,horizontal,1.2/halfTangent);
    const dx=-offset.z*.975-offset.x*.22,dz=offset.x*.975-offset.z*.22;
    camera.position.set(focus.x+dx*distance,focus.y+distance*.44,focus.z+dz*distance);
    camera.position.y=Math.max(camera.position.y,layout.ground(camera.position.x,camera.position.z)+1.20);
    camera.lookAt(focus);return true;
  }
  function dispose(){if(disposed)return;clear();props?.dispose();disposed=true;}
  return {start,update,paint,frameCamera,clear,dispose,get active(){return !!job;}};
}
