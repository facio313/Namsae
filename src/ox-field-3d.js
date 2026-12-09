import * as THREE from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {createPlant} from './model-crops.js';
import {CROPS} from './farm.js';
import {OX_HAND_STROKES,oxJobView} from './ox-field.js';
import {OX_PLOT,oxPoseForJob} from './ox-plough-layout.js';
import {createOxPlough} from './ox-plough-3d.js';
import {createOxFurrows} from './ox-furrows-3d.js';

function fieldSign(parent,floor){
  const post=new Form(),m=makeMaterial(),p=OX_PLOT.at(-.56,-2.42);
  post.stem(point(0,0,0),point(0,1.12,0),.047,.044,'#806244');
  post.box(point(0,.87,0),point(.63,.36,.068),'#a67c4c',[0,0,-.02],true);
  for(const z of [-.040,.040])for(let i=-1;i<=1;i++){
    post.stem(point(-.19,.79+.065*i,z),point(.19,.91+.065*i,z),.011,.011,'#e1c991');
  }
  const mesh=post.mesh(m,'세 줄 밭 표찰');
  mesh.position.set(p.x,floor(p.x,p.z),p.z);mesh.rotation.y=-OX_PLOT.angle;parent.add(mesh);
}
export function createOxFieldScene(parent,floor){
  const group=new THREE.Group();group.name=OX_PLOT.name;parent.add(group);
  const soil=createOxFurrows(OX_PLOT,floor);group.add(soil.object);fieldSign(group,floor);
  const foliage=[[],[],[]],keys=['','',''];
  let ox=null;
  function frame(state,time){
    if(!state)return;
    const job=oxJobView(state,time);
    if(!job){if(ox)ox.object.visible=false;return;}
    if(!ox){ox=createOxPlough();group.add(ox.object);}
    ox.object.visible=true;ox.setPose(oxPoseForJob(job),floor);
    if(!job.turning)soil.progress(job.row,Math.max(state.rows[job.row].worked/OX_HAND_STROKES,job.fraction),job.row===1);
  }
  function sync(state){
    if(!state)return;
    for(const [row,slot] of state.rows.entries()){
      soil.progress(row,slot.worked/OX_HAND_STROKES,row===1);
      const crop=slot.crop,progress=crop?crop.growth/CROPS.carrot.varieties[crop.varietyId].growSeconds:0;
      const stage=Math.floor(progress*8)/8,key=crop?crop.varietyId+'/'+stage:'';
      if(keys[row]===key)continue;
      keys[row]=key;
      for(const plant of foliage[row]){plant.removeFromParent();plant.userData.dispose();}
      foliage[row]=[];
      if(!crop)continue;
      for(let j=0;j<3;j++){
        const plant=createPlant('carrot',stage,610+row*9+j,crop.varietyId),p=OX_PLOT.at((j-1)*1.55,(row-1)*OX_PLOT.spacing+.08);
        plant.name=(row+1)+'번 고랑 '+CROPS.carrot.varieties[crop.varietyId].name;
        plant.position.set(p.x,floor(p.x,p.z)+.10,p.z);group.add(plant);foliage[row].push(plant);
      }
    }
    frame(state,state.elapsed);
  }
  return {sync,frame,subject:()=>ox?.object.visible?ox.object:null};
}
