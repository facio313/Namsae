import {CylinderGeometry,Group,Mesh,MeshStandardMaterial} from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {BASIL} from './window-basil.js';

const jarX=.36,jarBase=.056;
function basilSprig(form,x,y,z,size,pairs,angle,droop=false,pale=false){
  const height=.26*size,stem='#698447';
  form.stem(point(x,y,z),point(x+.013*size,y+height,z),.007*size,.003*size,stem);
  for(let i=0;i<pairs;i++){
    const t=(i+1)/(pairs+1),base=point(x+.013*size*t,y+height*t,z);
    const length=(.16-.076*t)*size;
    for(let side=0;side<2;side++){
      const a=angle+i*Math.PI*.5+side*Math.PI;
      const start=base.clone().add(point(Math.cos(a)*.024*size,.009*size,Math.sin(a)*.024*size));
      form.stem(base,start,.0035*size,.0025*size,stem,5);
      form.leaf(start,a,length,length*.33,(droop?-.30:.25)*length,pale?(i===pairs-1?'#b4bc65':'#84944a'):i===pairs-1?'#80aa50':(side+i)%2?'#577d37':'#456d31',{arch:.19,curl:.04});
    }
  }
}
function pot(form,x,plant,i){
  const y=.052;
  const rim=i%2?'#c89466':'#b77e55';
  form.stem(point(x,y,0),point(x,y+.13,0),.075,.103,'#9d6949',16);
  form.stem(point(x,y+.119,0),point(x,y+.154,0),.106,.11,rim,16);
  const dry=plant&&plant.waterMl<=BASIL.dryMl;
  form.stem(point(x,y+.152,0),point(x,y+.155,0),.096,.096,dry?'#8e7552':'#53462f',16);
  if(!plant)return;
  const stage=Math.min(4,Math.floor(plant.shoot/25)),size=.73+stage*.15;
  basilSprig(form,x,y+.154,0,size,stage+2,.24+i*.65,dry);
  if(stage>=2)basilSprig(form,x+.016,y+.235,0,size*.7,stage,.75+i,dry);
  if(stage>=3)basilSprig(form,x-.019,y+.221,-.017,size*.78,stage,2.65+i,dry);
}
function bottle(form,cutting){
  const center=(y)=>point(jarX,jarBase+y,.015);
  form.stem(center(0),center(.012),.068,.072,'#88a69f',14);
  if(!cutting)return;
  form.stem(center(.085),center(.214),.0035,.004,'#76934f',6);
  basilSprig(form,jarX,jarBase+.18,.015,.75,2,.85);
  const stage=Math.floor(cutting.rooted/BASIL.rootSeconds*3);
  for(let i=0;i<stage*2;i++){
    const a=i*2.4,y=jarBase+.105+i*.002;
    const mid=point(jarX+Math.cos(a)*.027,y-.014,.015+Math.sin(a)*.027);
    form.stem(point(jarX,y,.015),mid,.0024,.0019,'#efe3bb',5);
    form.stem(mid,point(mid.x+.005,y-.036-stage*.010,mid.z),.0019,.001,'#d2cf9d',5);
  }
}

function hydroBottle(form,tank){
  const lid=jarBase+.265,z=.015;
  const at=(x,y,d)=>point(jarX+x,y,z+d);
  form.stem(at(0,lid,0),at(0,lid+.018,0),.108,.11,'#b3956d',20);
  form.stem(at(0,lid+.018,0),at(0,lid+.021,0),.043,.043,'#534f3d',14);
  for(let i=0;i<7;i++){
    const a=i*2.39,r=.024+i*.005;
    const start=at(Math.cos(a)*.018,lid,Math.sin(a)*.018);
    const middle=at(Math.cos(a)*r,lid-.093-i*.003,Math.sin(a)*r);
    const tip=at(Math.cos(a+.65)*r,jarBase+.048+i*.008,Math.sin(a+.65)*r);
    form.stem(start,middle,.0046,.0036,'#eee3b7',6);
    form.stem(middle,tip,.0036,.0015,'#e2d49f',6);
    const branch=at(Math.cos(a-.56)*(r+.015),tip.y+.019,Math.sin(a-.56)*(r+.015));
    form.stem(middle.clone().lerp(tip,.54),branch,.0024,.001,'#f2e9bf',5);
  }
  const stage=Math.min(4,Math.floor(tank.plant.shoot/25)),size=.80+stage*.14,dry=tank.waterMl<=BASIL.hydro.minWaterMl,pale=tank.feed===0;
  basilSprig(form,jarX,lid+.020,z,size,2+stage,.54,dry,pale);
  if(stage>=2)basilSprig(form,jarX+.015,lid+.08,z,size*.75,stage,2.0,dry,pale);
  if(stage>=3)basilSprig(form,jarX-.014,lid+.10,z+.014,size*.70,stage,.04,dry,pale);
}

export function createWindowBasilDisplay(parent,state,region,station){
  const object=new Group(),material=makeMaterial();
  object.position.set(-2.17,1.12,-3.00);object.name='바질 창가와 물꽂이 병';object.userData.station=station;parent.add(object);
  const glassMaterial=new MeshStandardMaterial({color:'#b3d1ca',roughness:.22,transparent:true,opacity:.27,depthWrite:false});
  const glass=new Mesh(new CylinderGeometry(.076,.072,.195,16,1,true),glassMaterial);
  glass.name='창가의 유리병';glass.position.set(jarX,jarBase+.098,.015);object.add(glass);
  const waterMaterial=new MeshStandardMaterial({color:'#9cbdb4',transparent:true,opacity:.36,depthWrite:false});
  const water=new Mesh(new CylinderGeometry(.070,.065,.108,16),waterMaterial);
  water.name='바질 병의 수면';water.position.set(jarX,jarBase+.065,.015);object.add(water);
  glass.renderOrder=1;
  let batch,key;
  function sync(){
    const win=state.gardens[region];
    const tank=win.reservoir?.plant?win.reservoir:null;
    const waterHeight=tank ? .22*tank.waterMl/BASIL.hydro.maxWaterMl : .108;
    water.visible=waterHeight>0;
    water.scale.set(tank?1.43:1,waterHeight/.108,tank?1.43:1);
    water.position.y=jarBase+.011+waterHeight*.5;
    glass.scale.set(tank?1.45:1,tank?1.36:1,tank?1.45:1);
    glass.position.y=jarBase+.098*glass.scale.y;
    const next=win.slots.map(p=>p?Math.floor(p.shoot/25)+(p.waterMl<=BASIL.dryMl?'d':'w'):'empty').join('/')+'|'+
      (tank?'hydro/'+Math.floor(tank.plant.shoot/25)+'/'+(tank.waterMl<=BASIL.hydro.minWaterMl)+'/'+(tank.feed===0):win.cutting?Math.floor(win.cutting.rooted/BASIL.rootSeconds*3):'empty');
    if(next===key)return;
    key=next;
    const form=new Form(),width=(win.slots.length+1)*.37+.10,center=.56-width/2;
    form.box(point(center,.025,0),point(width,.05,.32),'#aa8059');
    for(const x of [center-width*.32,center+width*.32]){
      form.box(point(x,-.074,-.095),point(.045,.15,.047),'#735d45');
      form.stem(point(x,-.137,-.112),point(x,-.004,.087),.018,.018,'#80674d',6);
    }
    win.slots.forEach((p,i)=>pot(form,-.37*i,p,i));
    if(tank)hydroBottle(form,tank);else bottle(form,win.cutting);
    if(batch){batch.geometry.dispose();batch.removeFromParent();}
    batch=form.mesh(material,'바질 토분, 잎과 새 뿌리');object.add(batch);
  }
  sync();
  function frameBottle(cam,focus){
    focus.set(jarX,jarBase+(state.gardens[region].reservoir?.plant ? .29 : .17),.015);
    object.localToWorld(focus);
    const reach=Math.max(1,.62/cam.aspect);
    cam.position.set(focus.x+.45*reach,focus.y+.20*reach,focus.z+.89*reach);
    cam.lookAt(focus);cam.updateMatrixWorld(true);
  }
  return {object,sync,frameBottle,dispose(){
    object.removeFromParent();batch.geometry.dispose();glass.geometry.dispose();water.geometry.dispose();material.dispose();glassMaterial.dispose();waterMaterial.dispose();
  }};
}
