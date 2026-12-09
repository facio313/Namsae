import * as THREE from 'three';
import {cropVisualAge,mistVisualAge} from './crop-growth-stage.js';
import {useCropStudyTexture} from './crop-surface-studies.js';
import {botanicalMaterial} from './botanical-surface.js';
import {COTTAGE_CASE} from './cottage-layout.js';
import {Form,makeMaterial,point} from './model-form.js';
import {mistSpecimenGeometry,makeMistSpecimen} from './mist-plants.js';
import {islandCaseSpecimen,islandHandSample} from './volcanic-fruit-3d.js';

export const CASE_POSITION=COTTAGE_CASE;
const wood='#9f7853',trim='#6e6350',brass='#b5a16b',clay='#a97155';
const clamp=THREE.MathUtils.clamp;
function beam(f,a,b,w,color){f.stem(point(...a),point(...b),w,w,color,6);}
function framing(material){
  const f=new Form();
  for(const x of [-.65,.65])for(const z of [-.34,.34]){
    f.box(point(x,.33,z),point(.087,.65,.087),wood);
    f.box(point(x,1.035,z),point(.071,.95,.071),trim);
  }
  f.box(point(0,.57,0),point(1.48,.16,.84),wood);
  for(let i=0;i<7;i++)f.box(point((i-3)*.198,.663,0),point(.188,.039,.76),i%2?wood:'#ad8860');
  for(const z of [-.34,.34])beam(f,[-.69,1.494,z],[.69,1.494,z],.032,brass);
  for(const x of [-.65,.65])beam(f,[x,1.494,-.34],[x,1.494,.34],.032,brass);
  for(const x of [-.58,.58])beam(f,[x,.24,-.31],[x,.24,.31],.028,trim);
  for(const z of [-.31,.31])beam(f,[-.60,.24,z],[.60,.24,z],.027,trim);
  // Clay trough rim and a narrow rubbed brass label on its near edge.
  f.box(point(0,.742,0),point(1.10,.135,.51),clay,[0,0,0],true);
  for(const z of [-.248,.248])f.box(point(0,.816,z),point(1.14,.053,.040),'#bc8664');
  for(const x of [-.55,.55])f.box(point(x,.816,0),point(.038,.053,.50),'#bc8664');
  f.box(point(.38,.578,-.433),point(.27,.070,.014),brass);
  for(const x of [.278,.482])f.oval(point(x,.586,-.444),point(.012,.012,.008),trim);
  // The gardener can water with the lid shut. The open brass cup feeds
  // the clay trough through a narrow pipe on the near right corner.
  const cup=point(.54,1.01,-.404),stem=point(.54,.85,-.404);
  f.stem(stem,cup,.016,.020,brass,8);beam(f,[.54,.85,-.404],[.46,.81,-.18],.017,brass);
  for(let j=0;j<12;j++){
    const a=j*Math.PI/6,b=(j+1)*Math.PI/6;
    const rim=t=>point(cup.x+.076*Math.cos(t),cup.y+.072,cup.z+.076*Math.sin(t));
    const rimA=rim(a),rimB=rim(b);
    f.triangle(rimA,rimB,cup,brass);f.stem(rimA,rimB,.006,.006,'#c9b27b',5);
  }
  return f.mesh(material,'여행 유리상자의 목제 받침과 토분');
}
function lidFrame(material){
  const f=new Form();
  for(const x of [-.66,.66])beam(f,[x,0,0],[x,0,-.70],.030,brass);
  for(const z of [0,-.70])beam(f,[-.67,0,z],[.67,0,z],.030,brass);
  for(const x of [-.31,.31])beam(f,[x,0,0],[x,0,-.70],.012,'#bfb18d');
  beam(f,[-.10,.026,-.675],[.10,.026,-.675],.019,trim);
  return f.mesh(material,'경첩이 달린 재배상자 뚜껑');
}
function glass(w,h,material){
  const g=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);g.renderOrder=2;return g;
}
// The small overlapping lights stack opposite the working hand. At a
// corner the front return light can also slide along the short end rail.
function caseWorkWindow(parent,glazing,metal){
  const centres=[-.53,-.318,-.106,.106,.318,.53];
  const panes=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,.826),glazing,10);
  panes.name='재배상자 앞쪽의 미닫이 유리';panes.renderOrder=2;
  const lift=new Form();
  beam(lift,[0,-.045,0],[0,.045,0],.012,brass);
  for(const y of [-.045,.045])beam(lift,[0,y,0],[0,y,.020],.009,trim);
  const hardware=lift.mesh(metal,'황동 손잡이');
  const pulls=new THREE.InstancedMesh(hardware.geometry,metal,2);pulls.name='두 작업창의 황동 손잡이';pulls.castShadow=true;
  for(const mesh of [panes,pulls]){mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);parent.add(mesh);}
  const strip=new THREE.Object3D(),matrix=new THREE.Matrix4();let amount=-1,approach=0;
  function set(value){
    if(amount===value)return;amount=value;
    strip.rotation.y=0;strip.scale.set(.213,1,1);
    for(let i=0;i<centres.length;i++){
      const side=Math.sign(centres[i]),park=approach?-approach:side,shift=(park*.53-centres[i])*value;
      const closedTrack=Math.min(i,centres.length-1-i),openTrack=park<0?i:centres.length-1-i;
      const track=THREE.MathUtils.lerp(closedTrack,openTrack,value);
      strip.position.set(centres[i]+shift,1.076,-.34-track*.006);strip.updateMatrix();panes.setMatrixAt(i,strip.matrix);
      if(i===2||i===3)pulls.setMatrixAt(i-2,matrix.makeTranslation(side*.054+shift,1.037,-.373-track*.006));
    }
    strip.rotation.y=Math.PI/2;strip.scale.set(.319,1,1);
    for(const [end,side] of [[6,-1],[8,1]]){
      for(let i=0;i<2;i++){
        const slide=i===0&&approach===side?value:0;
        strip.position.set(side*(.65+.006*slide),1.076,(i-.5)*.32+.32*slide);
        strip.updateMatrix();panes.setMatrixAt(end+i,strip.matrix);
      }
    }
    panes.instanceMatrix.needsUpdate=true;pulls.instanceMatrix.needsUpdate=true;
  }
  set(0);
  return {orient(offset){approach=Math.abs(offset)>.43?Math.sign(offset):0;},
    update(open,dt){set(open?Math.min(1,amount+dt/.19):Math.max(0,amount-dt/.27));},close(){set(0);},dispose(){panes.dispose();pulls.dispose();}};
}
export function createTravelCaseDisplay(parent,palette){
  const object=new THREE.Group(),m=makeMaterial(),glassMat=new THREE.MeshStandardMaterial({color:'#abdad0',transparent:true,opacity:.13,roughness:.18,metalness:.08,depthWrite:false,side:THREE.DoubleSide});
  object.name='여행 식물 유리 재배상자';object.position.set(CASE_POSITION.x,0,CASE_POSITION.z);parent.add(object);
  object.add(framing(m));
  const soilMat=new THREE.MeshStandardMaterial({color:'#605039',roughness:1});
  const soil=new THREE.Mesh(new THREE.BoxGeometry(1.05,.038,.458),soilMat);soil.name='유리상자 안의 흙';soil.position.y=.80;object.add(soil);
  const backGlass=glass(1.27,.826,glassMat);backGlass.position.set(0,1.076,.34);object.add(backGlass);
  const workWindow=caseWorkWindow(object,glassMat,m);
  const lid=new THREE.Group();lid.name='여행상자 유리 뚜껑';lid.position.set(0,1.506,.345);object.add(lid);lid.add(lidFrame(m));
  const sheet=glass(1.28,.655,glassMat);sheet.position.z=-.35;sheet.rotation.x=Math.PI/2;lid.add(sheet);
  // A hygrometer's needle is visible beside the planter in all three regional cottages.
  const badge=new Form();badge.oval(point(-.575,.860,-.346),point(.066,.066,.018),'#ded3ac');
  badge.stem(point(-.575,.86,-.37),point(-.575,.86,-.382),.014,.012,palette.dark,8);object.add(badge.mesh(m,'유리상자 수분계'));
  const needle=new THREE.Mesh(new THREE.BoxGeometry(.008,.092,.009),m);
  needle.geometry.translate(0,.034,0);needle.position.set(-.575,.86,-.369);
  const a=needle.geometry.getAttribute('position');needle.geometry.setAttribute('color',new THREE.Float32BufferAttribute(Array.from({length:a.count},()=>[.16,.22,.16]).flat(),3));object.add(needle);
  let plant=null,plantMaterial=null,key='',angle=0,aim=0,first=true,access=false,holding=false,pending=null,lidStart=null;
  function clear(){if(plant){plant.removeFromParent();plant.geometry.dispose();plant=null;}key='';}
  function releasePlantMaterial(){plantMaterial?.dispose();plantMaterial=null;}
  function sync(row){
    if(!row)return;
    aim=row.lid==='open'?1.06:0;if(first){angle=aim;first=false;}lid.rotation.x=angle;
    const wet=clamp(row.moisture,0,1);
    soilMat.color.set('#8a7151').multiplyScalar(1-wet*.50);needle.rotation.z=.84-wet*1.68;
    if(holding){pending=row;return;}
    const p=row.plant,stage=row.stage;
    if(!p){clear();releasePlantMaterial();return;}
    const age=p.origin==='island'?cropVisualAge(p.maturity,691):mistVisualAge(p.maturity,637);
    const ripe=Math.floor(p.ripeness*6),signature=[p.cropId,p.varietyId,stage,age,ripe,p.origin==='mist'?wet<.21:Math.round(Math.min(wet,.24)*20)].join('/');
    if(signature===key)return;clear();key=signature;
    plantMaterial??=botanicalMaterial();
    if(p.origin==='island')plant=islandCaseSpecimen(p.cropId,p.varietyId,stage,age,ripe/6,plantMaterial,wet);
    else{
      const g=mistSpecimenGeometry(p.cropId,p.varietyId,stage,age,wet);
      if(g){useCropStudyTexture(plantMaterial);plant=new THREE.Mesh(g,plantMaterial);}
    }
    if(!plant)return;
    plant.geometry.computeBoundingBox();const bounds=plant.geometry.boundingBox,size=bounds.getSize(new THREE.Vector3());
    const grown=p.maturity*.56+.44;
    // The visible shoot and the buried corm both have to fit the planter.
    const soilDepth=.120/Math.max(.001,-bounds.min.y);
    const scale=Math.min(p.origin==='mist'?1:Infinity,soilDepth,.59*grown/Math.max(.001,size.y),.96/Math.max(.001,size.x),.56/Math.max(.001,size.z));
    plant.scale.setScalar(scale);plant.position.set(0,.821,0);plant.castShadow=true;object.add(plant);
  }
  function update(dt){
    workWindow.update(access,dt);
    if(lidStart!==null)return;
    const target=access?1.27:aim;angle+=(target-angle)*(1-Math.exp(-Math.max(0,dt)*8));
    if(Math.abs(target-angle)<.001)angle=target;lid.rotation.x=angle;
  }
  function dispose(roomMaterials){
    clear();workWindow.dispose();releasePlantMaterial();const gs=new Set();object.traverse(n=>{if(n.geometry)gs.add(n.geometry);});for(const g of gs)g.dispose();
    for(const material of [m,glassMat,soilMat]){
      if(roomMaterials)roomMaterials.add(material);else material.dispose();
    }
    object.removeFromParent();object.clear();
  }
  function finishTransfer(){
    holding=false;
    if(pending){const ready=pending;pending=null;sync(ready);}
  }
  const soilContact=new THREE.Vector3();
  return {object,sync,update,dispose,soilHeight(x,z){
    soil.worldToLocal(soilContact.set(x,soil.getWorldPosition(soilContact).y,z));
    const {width,height,depth}=soil.geometry.parameters;
    if(Math.abs(soilContact.x)>width*.5||Math.abs(soilContact.z)>depth*.5)return null;
    soilContact.y=height*.5;return soil.localToWorld(soilContact).y;
  },soilAt:()=>soil.localToWorld(new THREE.Vector3(0,soil.geometry.parameters.height/2,0)),get specimen(){return plant;},
    handle(target){return lid.localToWorld(target.set(0,.026,-.675));},
    holdLid(){lidStart=angle;},
    guideLid(progress){
      if(lidStart===null)return;
      angle=lidStart+(aim-lidStart)*clamp(progress,0,1);lid.rotation.x=angle;
    },
    beginTransfer(from){workWindow.orient(from?from.x-CASE_POSITION.x:0);holding=true;access=true;},
    finishTransfer,
    releaseLid(snap=false){access=false;lidStart=null;if(snap){angle=aim;lid.rotation.x=aim;workWindow.close();}}
  };
}

export function createTravelCarrier(avatar){
  const back=avatar.getObjectByName('Apron and shell');
  let group,material,plantMaterial,key='';
  function clear(){
    if(group){group.traverse(n=>n.geometry?.dispose());group.removeFromParent();group=null;}key='';
  }
  function sync(plant){
    const next=plant?[plant.cropId,plant.varietyId].join('/'):'';
    if(next===key)return;clear();if(!plant||!back)return;
    material??=makeMaterial();group=new THREE.Group();key=next;
    group.name='왼쪽 허리에 멘 여행 식물 주머니';group.position.set(-.245,.244,-.318);group.rotation.z=.10;back.add(group);
    const f=new Form();
    f.oval(point(0,0,0),point(.111,.123,.091),'#a07850');
    f.stem(point(0,.051,0),point(0,.106,0),.115,.109,'#b69c6b',12);
    f.stem(point(0,.101,0),point(0,.111,0),.105,.10,'#62533e',12);
    f.box(point(-.056,-.016,-.081),point(.058,.088,.013),plant.origin==='mist'?'#849a78':'#beb380');
    group.add(f.mesh(material,'씨뿌리를 감싼 여행 주머니'));
    const sample=plant.origin==='island'?islandHandSample('plant',plant.cropId,plant.varietyId,plantMaterial??=botanicalMaterial()):makeMistSpecimen(plant.cropId,plant.varietyId,'seedling',plantMaterial??=botanicalMaterial());
    sample.geometry.computeBoundingBox();const size=sample.geometry.boundingBox.getSize(new THREE.Vector3());
    sample.scale.setScalar(Math.min(.235/Math.max(size.y,.01),.20/Math.max(size.x,size.z,.01)));sample.position.y=.111;group.add(sample);
  }
  return {sync,dispose(){clear();material?.dispose();plantMaterial?.dispose();material=plantMaterial=null;}};
}
