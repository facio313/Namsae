import * as THREE from 'three';
import {CASE_POSITION} from './travel-case-model.js';
import {islandHandSample} from './volcanic-fruit-3d.js';
import {botanicalMaterial} from './botanical-surface.js';
import {makeMistSpecimen} from './mist-plants.js';
import {TRAVEL_CROPS} from './travel-plants.js';
import {makeMaterial} from './model-form.js';
import {createWorkView} from './garden-chore-view.js';
import {createFieldPicker} from './gardener-field-picker.js';

const x=CASE_POSITION.x,z=CASE_POSITION.z, ease=THREE.MathUtils.smoothstep;
const v=()=>new THREE.Vector3();
export function createTravelCaseWork(scene,avatar,display){
  const target=v(),hand=v(),other=v(),foot=v(),head=v(),tip=v(),reach=v(),focus=v();
  const view=typeof document==='undefined'?null:createWorkView(),material=makeMaterial();
  const labels={water:'유리상자 흙에 물 주기',lid:'유리 뚜껑 여닫기',plant:'여행 화분에서 옮겨 심기',harvest:'모주를 남겨 수확하기',lift:'모주를 여행 화분으로 옮기기'};
  const source=v(),drip=v(),transform=new THREE.Object3D();
  let task=null,item=null,drops=null,grip=null,plantMaterial=null;
  function waterDrops(){
    if(!drops){
      drops=new THREE.InstancedMesh(new THREE.SphereGeometry(1,5,4),new THREE.MeshBasicMaterial({color:'#b0d9d6'}),22);
      drops.name='유리상자 주입구로 떨어지는 물';drops.frustumCulled=false;drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(drops);
    }
    drops.visible=true;drops.count=0;
  }
  function clear(){
    if(drops)drops.visible=false;
    grip?.hide();
    display.finishTransfer();display.releaseLid(true);
    if(item){scene.remove(item);item.geometry.dispose();item=null;}
    if(task){task=null;avatar.overrideTool(null);avatar.update(0,false,'idle',0);}view?.close();
  }
  function start(kind,p){
    if(!Object.hasOwn(labels,kind)||Math.hypot(avatar.object.position.x-x,avatar.object.position.z-(z-.98))>=1.1)return false;
    clear();const dialog=typeof document==='undefined'?null:document.querySelector('#panel[open]');
    task={kind,dt:0,dialog,title:dialog?.querySelector('h2')?.textContent};
    if(kind==='lid'){
      display.holdLid();display.handle(target);
    }
    else if(kind==='water'){target.set(x+.54,1.078,z-.404);waterDrops();}
    else{target.set(x,.864,z);display.beginTransfer(avatar.object.position);}
    if(kind!=='water')grip??=createFieldPicker(scene,material,'유리상자 작업 집게');
    avatar.object.rotation.y=Math.atan2(x-avatar.object.position.x,z-avatar.object.position.z);
    avatar.overrideTool(kind==='water'?'water':false);
    if(p&&TRAVEL_CROPS[p.cropId]&&['plant','lift','harvest'].includes(kind)){
      const pick=kind==='harvest';
      item=p.origin==='island'?islandHandSample(pick?'harvest':'plant',p.cropId,p.varietyId,plantMaterial??=botanicalMaterial()):makeMistSpecimen(p.cropId,p.varietyId,pick?'harvest':'seedling',plantMaterial??=botanicalMaterial());
      item.geometry.computeBoundingBox();const size=item.geometry.boundingBox.getSize(v());
      item.scale.setScalar(Math.min(1,.34/Math.max(.01,size.y),.28/Math.max(.01,size.x,size.z)));
      item.castShadow=true;scene.add(item);
    }
    view?.open('field-pick',labels[kind],true);update(0);return true;
  }
  function update(dt){
    if(!task)return;
    if(task.dialog&&(!task.dialog.open||task.dialog.querySelector('h2')?.textContent!==task.title)){clear();return;}
    task.dt+=dt;const t=task.dt/1.48,kind=task.kind;if(t>=1){clear();return;}
    if(kind==='lid'){
      display.guideLid(ease(t,.28,.73));
      display.handle(target);
    }
    if(t>(kind==='plant'?.72:.35))display.finishTransfer();
    if(t>.87)display.releaseLid();
    avatar.update(dt,false,kind==='water'?'water':'idle',0);
    foot.copy(avatar.object.position);head.copy(foot);head.y+=1.66;
    avatar.workGrip(0,other);other.y-=.12;
    reach.copy(target);if(kind==='harvest'||kind==='lift')reach.lerp(other,ease(t,.48,.85));
    const working=ease(t,.02,.25)*(1-ease(t,.77,.98));
    if(kind==='water')avatar.pourInto(target,working);
    else avatar.workReach(reach,working);
    avatar.workGrip(1,hand);tip.copy(target);
    if(kind==='lid')grip.display(hand,tip,working,ease(t,.15,.27)*(1-ease(t,.74,.86)));
    if(kind==='water'&&drops){
      if(!avatar.waterSpout(source))source.copy(other);
      let n=0;
      for(let j=0;j<22&&source.y>target.y+.015;j++){
        const f=(t-.23-j*.015)/.25;if(f<0||f>1)continue;
        drip.lerpVectors(source,target,f);drip.y=source.y+(target.y-source.y)*(.22*f+.78*f*f);
        drip.x+=Math.sin(j*2.4)*.012*f;
        transform.position.copy(drip);transform.scale.set(.014,.018+.011*f,.014);transform.updateMatrix();
        drops.setMatrixAt(n++,transform.matrix);
      }
      drops.count=n;drops.instanceMatrix.needsUpdate=true;
    }
    if(item){
      if(kind==='plant'){
        tip.copy(hand).lerp(target,ease(t,.21,.70));
        item.visible=t<.72;
      }else{
        tip.lerp(other,ease(t,.35,.82));item.visible=t>=.35&&t<.91;
      }
      item.position.copy(tip);item.rotation.z=.10*Math.sin(t*Math.PI);
      // The padded jaws support the specimen until it reaches the gloved
      // hand or the soil. Both glass leaves are clear before crossing the rim.
      const deploy=kind==='plant'?(1-ease(t,.72,.86)):ease(t,.12,.32)*(1-ease(t,.80,.91));
      grip.display(hand,tip,deploy,1);
    }
  }
  function frameCamera(camera){
    if(!task?.dialog)return;
    focus.copy(foot);focus.x=(focus.x+x)*.5;focus.y=1.12;focus.z=(focus.z+z)*.5;
    const tan=Math.tan(camera.fov*Math.PI/360),d=Math.max(2.85,1.13/(camera.aspect*tan),1.10/tan);
    camera.position.set(focus.x+d*.82,focus.y+d*.33,focus.z-d*.58);camera.lookAt(focus);camera.updateMatrixWorld(true);
  }
  return {start,update,frameCamera,clear,get active(){return !!task;},
    paint(canvas,camera){if(task)view?.paint(canvas,camera,[foot,head,target,hand,tip]);},dispose(){clear();if(grip){grip.mesh.removeFromParent();grip.mesh.geometry.dispose();}if(drops){drops.removeFromParent();drops.dispose();drops.geometry.dispose();drops.material.dispose();}plantMaterial?.dispose();material.dispose();}};
}
