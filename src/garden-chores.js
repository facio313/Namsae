import * as THREE from 'three';
import { cellPosition } from './navigation.js';
import { createChoreProps } from './garden-chore-props.js';
import {waterFlight} from './ground-watering.js';
import { createGraftCamera,createWorkView } from './garden-chore-view.js';
import {COVER_SPECIES} from './cover-crops.js';
import {COVER_JOBS,createCoverWorkProps} from './cover-work-props.js';
import './garden-chores.css';

const range=(t,a,b)=>THREE.MathUtils.smoothstep(t,a,b);
const v=()=>new THREE.Vector3();
const actions={
  ...COVER_JOBS,
  'orchard-water':{time:1.64,tool:'water',pose:'water'},
  'orchard-prune':{time:1.50,tool:false,pose:'idle'},
  'orchard-harvest':{time:1.83,tool:'harvest',pose:'idle'},
  'orchard-plant':{time:1.26,tool:false,pose:'plant'},
  'field-pick':{time:1.16,tool:'harvest',pose:'harvest'},
  'field-sow':{time:1.18,tool:'plant',pose:'plant'},
  'sluice-lever':{time:.92,tool:false,pose:'idle'},
  tie:{time:1.48,tool:false,pose:'plant'},pollinate:{time:1.72,tool:false,pose:'idle'},
};

function plantPoint(layer,b,c,property){
  if(!Number.isInteger(b)||b<0||b>3||!Number.isInteger(c)||c<0||c>5)return null;
  const at=cellPosition(b,c);
  const mesh=layer.children.find(node=>node.position.x===at.x&&node.position.z===at.z&&node.userData[property]);
  return mesh?mesh.localToWorld(mesh.userData[property].clone()):null;
}

export function createGardenChores(layer,avatar){
  const view=createWorkView(), hand=v(),left=v(),tip=v(),point=v(),aim=v(),head=v(),foot=v(),base=v(),basket=v(),source=v(),waterAxis=v();
  const screenPoints=[head,foot,null,null,hand],waist=v(),graftPoints=[head,waist,null,basket,hand];
  let visual=null, cover=null, job=null, age=0;
  function clear(){
    if(!job)return;
    job=null;visual?.clear();cover?.clear();view.close();avatar.overrideTool(null);avatar.update(0,false,'idle',0);
  }
  function start(kind,{tree,b,c,donor,species,label,graft=false,picked=null}={}){
    if(!Object.hasOwn(actions,kind))return false;
    const covering=Object.hasOwn(COVER_JOBS,kind);
    if(covering&&(!tree?.target||!Object.hasOwn(COVER_SPECIES,species)))return false;
    const target=tree?.target??plantPoint(layer,b,c,kind==='tie'?'trellisAnchor':'pollenAnchor');
    const other=kind==='pollinate'?plantPoint(layer,b,donor,'pollenAnchor'):null;
    if(!target || (kind==='pollinate'&&!other) || (kind==='orchard-harvest'&&!tree?.fruitId))return false;
    const pos=avatar.object.position, site=tree?.root??target;
    if(Math.hypot(site.x-pos.x,site.z-pos.z)>2.75)return false;
    clear();
    if(covering){
      cover??=createCoverWorkProps(layer);
      if(!cover.start(kind,species,target,pos))return false;
    }
    if(!covering||kind==='cover-water'){
      visual??=createChoreProps(layer);visual.start(kind==='cover-water'?'orchard-water':kind,tree);
    }
    const dialog=(covering||graft)&&typeof document!=='undefined'?document.querySelector('#panel[open]'):null;
    job={kind,target:target.clone(),tree,other,covering,dialog,picked,stowed:false,heading:dialog?.querySelector('h2')?.textContent};age=0;
    if(graft&&tree?.root&&dialog)job.frameGraft=createGraftCamera(layer,pos,target,tree.root);
    avatar.object.rotation.y=Math.atan2(target.x-pos.x,target.z-pos.z);
    avatar.overrideTool(actions[kind].tool);
    if(kind==='field-pick'&&picked){
      avatar.harvested?.(picked.cropId,picked.varietyId);
      avatar.setWorkTarget?.('harvest',target.x,target.y,target.z,true);
    }
    view.open(kind,label??(covering?COVER_SPECIES[species].name+' '+COVER_JOBS[kind].label:undefined),!!job.frameGraft);
    screenPoints[2]=job.target;screenPoints[3]=other;
    graftPoints[2]=job.target;
    update(0);return true;
  }
  function update(dt){
    if(!job)return;
    if(job.dialog&&(!job.dialog.open||!job.dialog.isConnected||job.dialog.querySelector('h2')?.textContent!==job.heading)){clear();return;}
    const {kind,target,other}=job,action=actions[kind];age+=Math.min(.25,Math.max(0,dt));
    if(age>=action.time){clear();return;}
    const t=age/action.time,reach=range(t,.03,.29)*(1-range(t,.81,.99));
    const pos=avatar.object.position;foot.copy(pos);head.copy(pos);head.y+=1.65;
    waist.copy(pos);waist.y+=.48;
    avatar.update(dt,false,t>.84?'idle':action.pose,0);
    avatar.workGrip(0,left);basket.copy(left);basket.y-=.16;
    aim.copy(target);
    if(job.covering)cover.aim(t,aim);
    if(kind==='pollinate')aim.copy(other).lerp(target,range(t,.32,.68));
    if(kind==='orchard-harvest')aim.lerp(basket,range(t,.54,.88));
    const usesHand=kind==='field-pick'?!job.picked:['orchard-prune','orchard-harvest','pollinate','tie','sluice-lever'].includes(kind);
    if(job.covering&&kind!=='cover-water'||usesHand)avatar.workReach(aim,reach);
    avatar.workGrip(1,hand);
    if(job.covering&&kind!=='cover-water'){cover.update(t,hand,basket);return;}
    let count=0;
    if(kind==='orchard-water'||kind==='cover-water'){
      avatar.aimGroundWater(target,range(t,.02,.16)*(1-range(t,.86,1)));
      const start=avatar.waterSpout(source,waterAxis);
      if(!start)return;
      for(let i=0;i<33;i++){
        const p=(t-.18-i*.016)/.29;
        if(p<0||p>1.21)continue;
        const a=i*2.399,r=.035+(i%5)*.028;
        base.copy(target);base.x+=Math.cos(a)*r;base.z+=Math.sin(a)*r;
        if(p<=1){
          waterFlight(point,start,base,waterAxis,p);
        }else{
          point.copy(base);const s=(p-1)/.21;point.y+=.07*Math.sin(s*Math.PI);
          point.x+=Math.cos(a)*s*.077;point.z+=Math.sin(a)*s*.077;
        }
        visual.particle(count++,point,p<=1?.021:.015,p<=1?1.55:1);
      }
    }else if(kind==='orchard-harvest'){
      tip.copy(hand).lerp(target,range(t,.04,.34));
      if(t>.54){tip.lerp(basket,range(t,.54,.88));}
      tip.y-=.058;visual.segment(hand,tip,.015);
      visual.fruit.visible=t<.93;visual.fruit.position.copy(target);
      if(t>.54){visual.fruit.position.lerp(basket,range(t,.54,.9));visual.fruit.position.y+=.083*Math.sin(range(t,.54,.9)*Math.PI);}
      visual.fruit.rotation.z=.46*range(t,.52,.89);
      visual.fruit.scale.setScalar(1-range(t,.86,.94)*.4);
      if(t>=.93&&!job.stowed){
        avatar.harvested?.(job.tree.fruitId,job.tree.variety);
        job.stowed=true;
      }
    }else if(kind==='orchard-prune'){
      tip.copy(hand).lerp(target,reach);tip.y-=.072*reach;visual.segment(hand,tip,.018);
      visual.cut(.38-.34*range(t,.39,.54)+.22*range(t,.58,.79));
      if(t>.45&&t<.91){
        const p=(t-.45)/.46;visual.sprig.visible=true;visual.sprig.position.copy(target);
        visual.sprig.position.x+=Math.sin(p*2.5)*.13;visual.sprig.position.y-=.68*p*p;
        visual.sprig.rotation.set(p*2,.52,p*1.68);
      }else visual.sprig.visible=false;
    }else if(kind==='pollinate'){
      tip.copy(hand).lerp(aim,reach);tip.y+=.065*Math.sin(Math.PI*range(t,.32,.68))-.058;
      visual.segment(hand,tip,.012);
      for(let i=0;i<16;i++){
        const p=(t-.24-i*.022)/.32;if(p<0||p>1)continue;
        point.copy(other).lerp(target,p);const a=i*2.4;
        point.y+=(.115+(i%3)*.043)*Math.sin(Math.PI*p);
        point.x+=Math.cos(a)*.061*Math.sin(Math.PI*p);point.z+=Math.sin(a)*.061*Math.sin(Math.PI*p);
        visual.particle(count++,point,.012+(i%3)*.004);
      }
    }else if(kind==='field-pick'||kind==='sluice-lever'){
      tip.copy(hand).lerp(target,reach);
    }else if(kind==='tie'){
      visual.spool.position.copy(left);visual.spool.rotation.y=age*4;
      const knot=range(t,.18,.38)*(1-range(t,.78,.96));
      tip.copy(hand).lerp(target,reach);tip.x+=.052*knot*Math.cos(t*24);tip.y+=.035*knot*Math.sin(t*24);
      visual.segment(left,tip,.009);
    }else{
      for(let i=0;i<13;i++){
        const p=(t-.24-(i%5)*.032)/.44;if(p<0||p>1)continue;
        point.copy(target);const a=i*2.399,r=.11+p*.10;
        point.x+=Math.cos(a)*r;point.z+=Math.sin(a)*r;point.y+=(.13+(i%3)*.045)*Math.sin(Math.PI*p);
        visual.particle(count++,point,.017+(i%3)*.006);
      }
    }
    visual.count(count);
  }
  function paint(canvas,camera){if(job)view.paint(canvas,camera,job.frameGraft?graftPoints:screenPoints);}
  function frameCamera(camera){
    if(!job?.dialog?.open)return false;
    if(job.frameGraft)return job.frameGraft(camera);
    return job.covering?cover.frameCamera(camera,avatar.object.position):false;
  }
  function dispose(){clear();visual?.dispose();cover?.dispose();visual=null;cover=null;}
  return {start,clear,update,paint,frameCamera,dispose,get active(){return !!job;}};
}
