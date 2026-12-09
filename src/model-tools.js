import * as THREE from 'three';
import {Form, point} from './model-form.js';
import {hull,plate} from './gardener-surface.js';
import {makeHarvestSpecimen} from './model-crops.js';
import {makeRiceSheaf} from './rice-paddy-plants.js';
import {pickedFruitGeometry} from './orchard-models.js';
import {botanicalMaterial} from './botanical-surface.js';
import {createFieldPicker} from './gardener-field-picker.js';
import {reserveSeedPrint,inkSeedPrint} from './gardener-seed-stamp.js';

const brass='#be984e', rim='#d5b978', teal='#638678';
const honey='#c08a4e', willow='#a47143', bark='#84613f';
const pigments={carrot:'#db9357',tomato:'#db7459',pea:'#9dae62',strawberry:'#d97c70',pumpkin:'#d5a05e',
  lavender:'#ac9abe',lettuce:'#afbf71',eggplant:'#b191bd',corn:'#efc774'};
const ring=new THREE.TorusGeometry(1,.085,6,26);
const loupeGlass=new THREE.SphereGeometry(1,24,9);
const grip=()=>point(0,-.248,.044);
const roseNormal=point(0,1,1).normalize();

function path(form,points,radius,tint,sides=6){
  for(let i=1;i<points.length;i++)form.stem(points[i-1],points[i],radius,radius,tint,sides);
}
function arch(form,rx,rz,top,bottom,tint,width){
  let prev=point(-rx,bottom,-rz);
  for(let i=1;i<=10;i++){
    const a=i*Math.PI/10,cs=-Math.cos(a);
    const next=point(cs*rx,bottom+Math.sin(a)*(top-bottom),cs*rz);
    form.stem(prev,next,width,width,tint,7);prev=next;
  }
}
function seedBag(form){
  const kraft='#bd996a';
  hull(form,[[-.224,.063,.025,.020],[-.216,.081,.031,.027],[-.192,.085,.036,.033],
    [-.066,.089,.043,.038],[-.024,.081,.032,.028]],['#99754d',kraft,kraft,'#d1af7b']);
  plate(form,[[-.086,-.017],[.080,-.020],[.082,-.051],[.057,-.072],[-.069,-.069]],
    .018,.044,'#d9ba83',{rim:'#c7a476',wall:'#9e794f',bevel:.045});
  plate(form,[[-.062,-.087],[.064,-.089],[.061,-.188],[-.059,-.185]],
    .040,.048,'#e3d6ae',{rim:'#938465',wall:kraft,bevel:.036});
  for(const side of [-1,1]){
    path(form,[point(side*.074,-.056,.030),point(side*.078,-.102,.037),point(side*.069,-.202,.025)],.0025,'#a08659',5);
  }
  const print=reserveSeedPrint(form),start=form.colors.length/3;
  form.box(point(.004,-.196,.037),point(.101,.010,.003),'#d9ae6a');
  return {swatch:[start,form.colors.length/3],print};
}

function wateringCan(f,outlets){
  // One continuous revolved section includes the inside of the upper lip.
  // The slightly flattened vessel still clears the gardener's knee in motion.
  const rings=[[-.300,.106],[-.294,.116],[-.283,.116],[-.277,.111],[-.205,.106],[-.132,.099],
    [-.122,.099],[-.119,.104],[-.111,.104],[-.107,.097],[-.113,.092],[-.162,.088]];
  const metals=['#4e7167',brass,'#638377',teal,'#72938a',teal,'#698a82',brass,'#b89d68','#52736b','#415e56'];
  const n=20,section=(i,j)=>{const [y,r]=rings[j],a=i*2*Math.PI/n;return point(Math.sin(a)*r*1.07,y,Math.cos(a)*r*.94-.003);};
  for(let j=1;j<rings.length;j++)for(let i=0;i<n;i++){
    const a=section(i,j-1),b=section((i+1)%n,j-1),c=section((i+1)%n,j),d=section(i,j);
    const dy=rings[j][0]-rings[j-1][0],dr=rings[j][1]-rings[j-1][1];
    const normal=k=>point(dy*Math.sin(k*2*Math.PI/n)/1.07,-dr,dy*Math.cos(k*2*Math.PI/n)/.94).normalize();
    // Smooth around the pressed sheet; keep the actual rolled lip and the
    // change in angle at its base as distinct edges.
    const left=normal(i),right=normal(i+1);
    f.triangle(a,b,c,metals[j-1],[left,right,right]);f.triangle(a,c,d,metals[j-1],[left,right,left]);
  }
  f.oval(point(0,-.161,-.003),point(.092,.006,.082),'#37584f');
  for(const z of [-.084,.084]){
    f.stem(point(0,-.130,z),point(0,-.102,z),.018,.016,brass,10);
  }
  arch(f,0,.085,.004,-.122,teal,.012);
  f.stem(point(0,-.003,-.033),point(0,-.003,.033),.016,.016,'#906949',11);
  for(const z of [-.030,-.012,.009,.028])f.stem(point(0,-.003,z),point(0,-.003,z+.003),.017,.017,'#c1a574',10);
  path(f,[point(.060,-.252,-.088),point(.067,-.174,-.089),point(.060,-.123,-.082)],.003,'#597d72',6);
  for(const y of [-.244,-.194,-.147])f.oval(point(.066,y,-.087),point(.004,.004,.003),brass);
  path(f,[point(0,-.131,.087),point(0,-.134,.129),point(0,-.153,.183)],.005,'#a1895b',6);
  f.stem(point(0,-.253,.069),point(0,-.179,.158),.042,.033,teal,10);
  const end=point(0,-.104,.242), rose=point(0,-.078,.268);
  f.stem(point(0,-.179,.158),end,.033,.021,teal,10);
  f.stem(end,rose,.027,.059,brass,12);
  const normal=roseNormal;
  const edge=rose.clone().addScaledVector(normal,.004);
  f.stem(rose,edge,.058,.057,rim,16);
  const vertical=point(0,normal.z,-normal.y);
  for(let i=0;i<9;i++){
    const a=i*2.4,r=i===0?0:i<4?.02:.038;
    const p=edge.clone().addScaledVector(vertical,r*Math.sin(a));
    p.x+=Math.cos(a)*r;
    const hole=p.clone().addScaledVector(normal,.0008);
    f.stem(p,hole,.0035,.0033,'#816b49',6);outlets?.push(hole);
  }
}

function basket(f){
  const tiers=4, ribs=16;
  const onSide=(a,t,out=0)=>point((.111+.033*t+out)*Math.cos(a),-.286+.128*t,(.091+.031*t+out)*Math.sin(a));
  f.oval(point(0,-.279,0),point(.112,.016,.094),'#8b6846');
  for(let k=0;k<ribs;k++){
    const a=k*2*Math.PI/ribs;
    f.stem(onSide(a,0,.001),onSide(a,1,.001),.008,.0076,k%3===0?honey:willow,5);
  }
  for(let row=0;row<tiers;row++){
    const t=.10+row*.238;
    for(let k=0;k<ribs;k++){
      const a=k*2*Math.PI/ribs,b=(k+1)*2*Math.PI/ribs, bulge=(k+row)%2?.005:-.004;
      const lowA=onSide(a,t-.085,-.007),lowB=onSide(b,t-.085,-.007);
      const highA=onSide(a,t+.085,-.007),highB=onSide(b,t+.085,-.007);
      const strip=(k+row)%3===0?'#b58650':'#a57c4c';
      f.triangle(lowA,highB,lowB,strip);f.triangle(lowA,highA,highB,strip);
      f.stem(onSide(a,t,bulge),onSide(b,t,-bulge),.010,.010,row%2?willow:honey,5);
    }
  }
  f.oval(point(0,-.258,0),point(.109,.023,.088),'#92926b');
  const edge=Array.from({length:ribs+1},(_,i)=>onSide(i*2*Math.PI/ribs,1));
  path(f,edge,.012,'#d2a267',7);
  arch(f,.117,.059,.004,-.167,honey,.014);
  arch(f,.112,.064,.002,-.164,'#cc9b5c',.006);
  const cloth=[point(-.084,-.184,-.067),point(-.028,-.179,-.094),point(-.035,-.157,-.118),point(-.063,-.183,-.130),point(-.090,-.158,-.099)];
  f.triangle(cloth[0],cloth[1],cloth[2],'#b9ad8c');f.triangle(cloth[0],cloth[2],cloth[4],'#c8bda0');
  f.triangle(cloth[2],cloth[3],cloth[4],'#b89e80');
  path(f,[point(-.077,-.161,-.105),point(-.060,-.178,-.124),point(-.048,-.163,-.121)],.0022,'#9d795a',5);

}
function magnifier(f){
  const hinge=point(0,.040,.097),center=point(0,.091,.155);
  const butt=point(0,-.045,-.052);
  f.stem(butt,hinge,.020,.021,'#825c42',11);
  const direction=hinge.clone().sub(butt);
  for(const t of [0,.72,1]){
    const p=butt.clone().addScaledVector(direction,t);
    f.stem(p,p.clone().addScaledVector(direction,.066),.022,.023,t===.72?bark:brass,10);
  }
  f.stem(hinge,center.clone().add(point(0,-.059,-.045)),.017,.016,brass,9);
  const angle=.59;
  f.shape(ring,center,point(.082,.082,.082),brass,[angle,0,0]);
  f.shape(ring,center.clone().add(point(0,-.004,.006)),point(.077,.077,.072),rim,[angle,0,0]);
  path(f,[point(-.059,.096,.168),point(-.054,.114,.181),point(-.042,.129,.192)],.0022,'#d5e7d8',7);
  for(let i=0;i<5;i++){
    const a=butt.clone().addScaledVector(direction,.13+i*.10),b=a.clone().addScaledVector(direction,.024);
    f.stem(a,b,.0207,.021,'#a67e51',10);
  }
  return {center,angle};
}

const toolNames={plant:'Folded seed satchel',water:'Verdigris watering can',harvest:'Willow harvest basket',inspect:'Brass field loupe'};
const wornHandleColors=['#825c42','#906949','#a67e51','#84613f'];
const handlePigments=new Set(wornHandleColors.map(c=>new THREE.Color(c).getHex()));
const canEnamel=new Set([teal,'#4e7167','#638377','#72938a','#698a82','#52736b','#415e56','#37584f','#597d72']
  .map(c=>new THREE.Color(c).getHex()));
function coatTool(mesh,id){
  const colors=mesh.geometry.attributes.color,count=colors.count,finish=new Uint8Array(count);
  const metal=id==='water'||id==='inspect';
  if(metal){
    const tone=new THREE.Color();
    for(let i=0;i<count;i++){
      tone.fromBufferAttribute(colors,i);
      const pigment=tone.getHex();finish[i]=handlePigments.has(pigment)?4:id==='water'&&canEnamel.has(pigment)?1:2;
    }
  }else if(id)finish.fill(id==='harvest'?6:4);
  mesh.geometry.setAttribute('surfaceFinish',new THREE.Uint8BufferAttribute(finish,1));
}

export function gardenerWateringCan(material){
  const form=new Form(),outlets=[];wateringCan(form,outlets);
  const mesh=form.mesh(material,'정원사의 황동 물뿌리개');coatTool(mesh,'water');
  return {mesh,outlets};
}

export const carryingArm={plant:0,water:1,harvest:0,inspect:1};

// Models are made on first use. A neutral gardener used in the field guide
// allocates no tools, and one harvested specimen is visible at a time.
export function createGardenTools(arms,material,root){
  const models=new Map(),samples=new Map();
  const rotation=new THREE.Quaternion(),target=new THREE.Quaternion(),euler=new THREE.Euler();
  const pileCentre=new THREE.Vector3(),dropStart=new THREE.Vector3(),gripInBasket=new THREE.Vector3(),rest=new THREE.Vector3();
  const origin=new THREE.Vector3(),palm=new THREE.Vector3(),itemAt=new THREE.Vector3(),localAt=new THREE.Vector3();
  let gather=null,fieldTool=null,picker=null;
  const shade=new THREE.Color();let selected=null,override=null,portrait=null,active=null,tint='carrot',sample=null,life=0,glass=null;
  function build(id){
    const f=new Form(), group=new THREE.Group();group.name=toolNames[id];group.position.copy(grip());
    let swatch=null,print=null,lens=null;const outlets=id==='water'?[]:null;
    if(id==='plant')({swatch,print}=seedBag(f));
    if(id==='water')wateringCan(f,outlets);
    if(id==='harvest')basket(f);
    if(id==='inspect')lens=magnifier(f);
    const mesh=f.mesh(material,group.name+' shell');
    coatTool(mesh,id);if(outlets)mesh.userData.roseOutlets=outlets;group.add(mesh);
    if(lens){
      glass=new THREE.MeshStandardMaterial({color:'#b3d9d4',transparent:true,opacity:.27,roughness:.14,metalness:.16,depthWrite:false,side:THREE.FrontSide});
      const pane=new THREE.Mesh(loupeGlass.clone(),glass);pane.name='Loupe glass';
      pane.position.copy(lens.center);pane.scale.set(.073,.073,.007);pane.rotation.x=lens.angle;
      group.add(pane);
    }
    group.visible=false;arms[carryingArm[id]].elbow.add(group);
    const part={group,mesh,swatch,print};models.set(id,part);return part;
  }
  function show(id){
    if(active===id)return;
    if(active)models.get(active).group.visible=false;
    active=id;
    if(active){const part=models.get(active)??build(active);part.group.visible=true;}
  }
  function display(fallback=null){
    if(portrait)show(portrait.tool==='none'?null:portrait.tool);
    else show(override===null?(fieldTool??selected??fallback):override||null);
  }
  function beginField(kind){fieldTool=kind;display();}
  function paintSeedBag(cropId){
    const {mesh,swatch,print}=models.get('plant')??build('plant');
    if(mesh.userData.cropId===cropId)return;
    mesh.userData.cropId=cropId;inkSeedPrint(mesh,print,cropId);
    const colors=mesh.geometry.attributes.color;shade.set(pigments[cropId]);
    for(let i=swatch[0];i<swatch[1];i++)colors.setXYZ(i,shade.r,shade.g,shade.b);
    colors.needsUpdate=true;
  }
  function setTool(id,cropId){
    selected=Object.hasOwn(toolNames,id)?id:null;
    display();
    if(selected==='plant'){
      if(Object.hasOwn(pigments,cropId))tint=cropId;
      if(!portrait)paintSeedBag(tint);
    }
  }
  function portraitTool(){
    if(!active)return {tool:'none'};
    const part=models.get(active),grip=part.group.quaternion.toArray().map(v=>Math.round(v*1000)||0);
    return {tool:active,grip,...(active==='plant'?{cropId:part.mesh.userData.cropId??tint}:{})};
  }
  function wearPortraitTool(gear,hips,body){
    portrait=gear;display();
    const part=models.get(active),previous=part?.group.quaternion.clone();
    if(active==='plant')paintSeedBag(gear.cropId??tint);
    if(part){
      if(gear.grip)part.group.quaternion.fromArray(gear.grip.map(v=>v/1000)).normalize();
      else orient(hips,body,active==='water'?.75:active==='inspect'?-.32:active==='plant'?.16:0,
        active==='inspect'?-.49:active==='plant'?-.30:.12,0);
    }
    return ()=>{
      if(portrait!==gear)return;
      if(part)part.group.quaternion.copy(previous);
      portrait=null;display();
      if(gear.tool==='plant'||active==='plant')paintSeedBag(tint);
    };
  }
  function harvested(id,varietyId='standard'){
    const orchard=['plum','apple','satsuma'].includes(id),rice=id==='rice'&&['yeoul','noeul'].includes(varietyId);
    if(!rice&&!orchard&&!Object.hasOwn(pigments,id))return;
    finishGather();
    if(sample)sample.visible=false;
    const key=id+'/'+varietyId;
    if(!samples.has(key)){
      let specimen;
      if(rice)specimen=makeRiceSheaf(varietyId);
      else if(orchard){
        const skin=botanicalMaterial();specimen={geometry:pickedFruitGeometry(id,varietyId,skin),material:skin};
      }else specimen=makeHarvestSpecimen(id,varietyId);
      const {geometry,material}=specimen,mesh=new THREE.Mesh(geometry,material);
      mesh.name='Harvested '+id;mesh.userData.varietyId=varietyId;mesh.visible=false;mesh.castShadow=true;mesh.receiveShadow=true;
      geometry.computeBoundingBox();mesh.position.y=-.238-geometry.boundingBox.min.y;
      (models.get('harvest')??build('harvest')).group.add(mesh);
      if(samples.size>=3){
        const oldest=samples.keys().next().value,unused=samples.get(oldest);
        unused.removeFromParent();unused.geometry.dispose();unused.material.dispose();samples.delete(oldest);
      }
      samples.set(key,mesh);
    }
    sample=samples.get(key);
    // The same crop is commonly picked more than once in succession.
    samples.delete(key);samples.set(key,sample);
    sample.visible=true;life=5.5;
  }
  function finishGather(){
    picker?.hide();
    if(!gather)return;
    releasePlant();
    const basket=models.get('harvest').group;basket.add(gather.mesh);
    gather.mesh.position.copy(rest);gather.mesh.visible=life>0;gather=null;
  }
  function releasePlant(){
    if(!gather?.release)return;
    const release=gather.release;gather.release=null;
    release();gather.mesh.visible=life>0;
  }
  function putAtWorld(item,world){
    item.position.copy(root.worldToLocal(localAt.copy(world))).sub(pileCentre);
  }
  function beginGather(anchor,release=null){
    finishGather();
    if(!sample||active!=='harvest'){release?.();return;}
    rest.copy(sample.position);sample.geometry.boundingBox.getCenter(pileCentre);
    gather={mesh:sample,anchored:!!anchor,held:false,dropping:false,remote:null,release};
    if(anchor){
      origin.copy(anchor);root.add(sample);putAtWorld(sample,origin);sample.visible=!release;
    }else sample.visible=false;
  }
  function gatherAt(t){
    if(!gather||active!=='harvest'){finishGather();return;}
    const item=gather.mesh,basket=models.get('harvest').group;
    if(gather.anchored&&!gather.held){
      arms[1].elbow.localToWorld(palm.copy(grip()));
      if(t<.25)return;
      if(gather.remote===null)gather.remote=palm.distanceTo(origin)>.175;
      const from=gather.remote?.405:.255,to=gather.remote?.625:.425;
      if(t>=from)releasePlant();
      const pull=THREE.MathUtils.smoothstep(t,from,to);
      itemAt.lerpVectors(origin,palm,pull);
      itemAt.y+=Math.min(.050,origin.distanceTo(palm)*.24)*Math.sin(Math.PI*pull);
      putAtWorld(item,itemAt);
      if(gather.remote){
        picker??=createFieldPicker(root,material);
        picker.display(palm,itemAt,THREE.MathUtils.smoothstep(t,.25,.376),THREE.MathUtils.smoothstep(t,.35,.415));
      }
      if(t<to)return;
    }else if(t<.30)return;
    if(!gather.held){
      picker?.hide();arms[1].elbow.add(item);item.position.copy(grip()).sub(pileCentre);item.visible=true;gather.held=true;
    }
    if(t<.70)return;
    if(!gather.dropping){
      arms[1].elbow.localToWorld(gripInBasket.copy(grip()));basket.worldToLocal(gripInBasket);
      dropStart.copy(gripInBasket).sub(pileCentre);basket.add(item);gather.dropping=true;
    }
    const u=THREE.MathUtils.smoothstep(t,.70,.93);
    item.position.lerpVectors(dropStart,rest,u);item.position.y+=.036*Math.sin(u*Math.PI);
    if(u===1)finishGather();
  }
  function orient(hips,body,tilt,yaw,roll){
    if(!active)return;
    const arm=arms[carryingArm[active]], group=models.get(active).group;
    rotation.copy(hips.quaternion).multiply(body.quaternion).multiply(arm.shoulder.quaternion).multiply(arm.elbow.quaternion);
    target.setFromEuler(euler.set(tilt,yaw,roll,'YXZ'));
    group.quaternion.copy(rotation.invert().multiply(target));
  }
  function tick(dt,action){
    if(fieldTool!==action)fieldTool=null;
    display(action==='water'?'water':null);
    if(life>0){life-=dt;if(life<=0){sample.visible=false;sample=null;}}
    return active;
  }
  function waterSpout(out,direction){
    if(active!=='water')return null;
    const {mesh}=models.get('water');
    mesh.localToWorld(out.copy(mesh.userData.roseOutlets[0]));
    if(direction)direction.copy(roseNormal).transformDirection(mesh.matrixWorld);
    return out;
  }
  function overrideTool(id){ override=id;display(); }
  return {setTool,overrideTool,portraitTool,wearPortraitTool,harvested,beginField,beginGather,finishGather,gatherAt,orient,tick,waterSpout,dispose(){glass?.dispose();for(const mesh of samples.values())mesh.material.dispose();samples.clear();}};
}
