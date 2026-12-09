import {canopyWind,canopyLocalBend,canopyWindGLSL,stationShelters} from './canopy-wind.js';
import {BufferAttribute,Color,Group,MathUtils,Vector3} from 'three';
import {point,polar,randomSource} from './model-form.js';
import {BotanicalForm,botanicalMaterial} from './botanical-surface.js';
import {mistVisualAge} from './crop-growth-stage.js';
import {foliageWetness} from './botanical-rain.js';
import {taroRoll,taroSheath,taroShield} from './botanical-taro.js';
import {gingerPlant} from './botanical-ginger.js';
import {skin} from './botanical-organs.js';
import {stalk} from './botanical-stalk.js';
import {MIST_PLANTING_SITES,mistSoilHeight} from './mist-bed-soil.js';
import {MIST_CROPS} from './mist-garden.js';

const tau=2*Math.PI;
const varieties={
  taro:{
    standard:{leaves:['#3b795d','#4e8e68','#619766'],vein:'#9ab485',petiole:'#749568',base:'#515e45',skin:'#785940',scar:'#ac8862'},
    early:{leaves:['#568575','#699984','#7fa68b'],vein:'#b3bd94',petiole:'#a6585c',base:'#70424a',skin:'#70574b',scar:'#b69378'},
  },
  ginger:{
    standard:{leaves:['#46733f','#5a863e','#769647'],vein:'#9aa95d',petiole:'#7a984d',base:'#a28b54',skin:'#c6924f',scar:'#946643'},
    early:{leaves:['#4f8369','#649475','#839d78'],vein:'#a9bc84',petiole:'#9b835a',base:'#a67b70',skin:'#c7a77b',scar:'#a38568'},
  },
};
const stages=new Set(['sprout','leaf','bulking','ripe']);
const leafOnsets=[-.14,.032,.18,.398];
const shootSize=g=>.073+.927*(1-(1-g)**1.38);
const clamp=n=>Math.max(0,Math.min(1,Number.isFinite(n)?n:0));
const offset=(p,a,d,y)=>p.clone().add(polar(a,d,y));

const cormProfile=[[-.129,.009,.004],[-.123,.037,.004],[-.103,.071,.003],[-.080,.091,.003],[-.039,.105,.001],
  [.012,.109,0],[.046,.102,-.001],[.074,.089,-.002],[.098,.067,-.003],[.113,.051,-.003],[.122,.043,-.003]];

function corm(f,center,s,p,early,rootlets=false,cut=false,buried=false){
  const height=s*(early?.91:1),levels=buried?cormProfile.slice(5):cormProfile;
  const brown=new Color(p.skin),rough=new Color(p.scar),shade=new Color();
  const relief=(t,a)=>1+.027*Math.sin(3*a+.61*t)+.015*Math.sin(7*a+.39*t);
  const surface=(t,a)=>shade.copy(brown).lerp(rough,.10+.085*Math.cos(3*a+t*.73));
  skin(f,center,levels,point(s,height,.97*s),surface,{sides:buried?13:23,radial:relief,pattern:'corm',vAt:(_,y)=>(y+.13)/.253});
  // The leafy crown grows from the relatively narrow head of an oblong corm.
  // A cut specimen exposes cream flesh with a few small vascular flecks.
  const n=buried?13:23,top=center.clone().add(point(-.003*s,.1204*height,0)),ring=[];
  for(let i=0;i<n;i++){
    const a=tau*i/n,width=.043*s*relief(1,a);
    ring.push(point(top.x+width*Math.cos(a),center.y+.122*height,top.z+width*.97*Math.sin(a)));
  }
  for(let i=0;i<n;i++)f.triangle(top,ring[(i+1)%n],ring[i],cut?(early?'#e9d5bd':'#e7d6b9'):p.base);
  if(cut)for(let i=0;i<15;i++){
    const a=i*2.399,r=.034*s*Math.sqrt((i+.29)/15),seat=offset(top,a,r,.0021*height);
    f.triangle(offset(seat,a,.0019*s,0),offset(seat,a+2.12,.0013*s,.00015),offset(seat,a+4.42,.0014*s,0),early?'#b18d8c':'#b59a86');
  }
  if(buried)return;
  for(let i=0;i<(rootlets?13:8);i++){
    const a=i*2.399+.27,layer=2+i%5,[y,r,b]=cormProfile[layer];
    const base=point(center.x+(b+r*relief(layer/(cormProfile.length-1),a)*Math.cos(a))*s,
      center.y+y*height,center.z+r*.97*relief(layer/(cormProfile.length-1),a)*Math.sin(a)*s);
    const length=s*(rootlets?.028+.028*(i%3):.022+.017*(i%3));
    const knee=offset(base,a+.14,length*.44,-length*.22),end=offset(knee,a+.48,length*.23,-length*.77);
    stalk(f,[base,knee,end],[.0019*s,.00135*s,.0004*s],[p.scar,'#937454','#a98a67'],{sides:3});
  }
}

// Each ginger finger grows out of an older horizontal joint. Narrow rings
// wrap around the necks and small pointed buds sit just behind the tips.
function rhizome(f,center,s,p,early,buried=false,soilY=0){
  const fingers=[
    [[-.173,.002,-.033],[.125,.011,.021],.065,-.006],
    [[-.090,.009,-.015],[-.140,.037,.078],.044,.016],
    [[.017,.007,.003],[.040,.041,-.107],.048,-.014],
    [[.085,.018,.019],[.174,.046,.078],.043,.012],
    [[.115,.016,.019],[.176,.028,-.010],.027,-.002],
  ];
  const profile=[[0,.30],[.10,.75],[.24,1],[.40,.91],[.49,.79],[.57,.92],[.70,.96],[.82,.77],[.92,.62],[1,.18]];
  for(const [i,[from,to,r,bend]] of fingers.entries()){
    const [x0,y0,z0]=from,[x1,y1,z1]=to,span=Math.hypot(x1-x0,z1-z0),dx=(x1-x0)/span,dz=(z1-z0)/span;
    const ridge=(t,w,a)=>{
      const twist=a+.15*t,across=bend*Math.sin(t*Math.PI)+Math.cos(twist)*r*w;
      return point(center.x+(x0+(x1-x0)*t-dz*across)*s,
        center.y+(y0+(y1-y0)*t+.74*Math.sin(twist)*r*w+.011*Math.sin(Math.PI*t))*s,
        center.z+(z0+(z1-z0)*t+dx*across)*s);
    };
    const sides=i===0?9:7;
    const rings=i===0?profile:profile.filter(([t])=>t!==.40&&t!==.82);
    const start=f.positions.length/3,uv=[],all=[];
    for(let j=0;j<rings.length;j++){
      const [t,w]=rings[j],prev=rings[Math.max(0,j-1)],next=rings[Math.min(rings.length-1,j+1)],ring=[];
      for(let k=0;k<=sides;k++){
        const a=k*tau/sides,pos=ridge(t,w,a),along=ridge(next[0],next[1],a).sub(ridge(prev[0],prev[1],a));
        const around=ridge(t,w,a+.005).sub(ridge(t,w,a-.005)),normal=along.cross(around).normalize();
        const tint=new Color(p.skin).multiplyScalar(1+.036*Math.sin(3*a+t*5)+.03*Math.cos(t*12));
        f.positions.push(pos.x,pos.y,pos.z);f.normals.push(normal.x,normal.y,normal.z);f.colors.push(tint.r,tint.g,tint.b);
        uv.push(k/sides,t);ring.push(pos);
      }
      all.push(ring);
    }
    f.surface(start,'rhizome',uv);f.studySurface(start,'ginger-skin',uv);
    for(let j=1;j<rings.length;j++)for(let k=0;k<sides;k++){
      const a=k*tau/sides,b=(k+1)*tau/sides,[t0,w0]=rings[j-1],[t1,w1]=rings[j];
      const u=all[j-1][k],v=all[j-1][k+1],w=all[j][k+1],x=all[j][k];
      // Lateral fingers completely beneath the soil only need their lifted
      // form when the gardener digs or carries a root.
      if(buried&&i>0&&Math.max(u.y,v.y,w.y,x.y)<soilY-.011)continue;
      const q=start+(j-1)*(sides+1)+k;f.indices.push(q,q+sides+1,q+sides+2,q,q+sides+2,q+1);
      if((t1===.49||i===0&&t1===.92)&&k%6!==4){
        const dt=.012,t=t1-dt,r=w1+(w0-w1)*dt/(t1-t0),tint=new Color(p.skin).lerp(new Color(p.scar),.61);
        const l=ridge(t,r+.010,a),m=ridge(t,r+.010,b),n=ridge(t1,w1+.010,b),o=ridge(t1,w1+.010,a);
        f.triangle(l,o,n,tint);f.triangle(l,n,m,tint);
      }
      if(j===1)f.triangle(ridge(0,0,0),v,u,p.skin);
      if(j===rings.length-1)f.triangle(ridge(1,0,0),x,w,p.skin);
    }
    if(i>0&&i<4){
      const eye=ridge(.83,.76,Math.PI*.43),base=ridge(.92,.54,Math.PI*.43);
      const tip=base.clone().add(point(.014*dx*s,.022*s,.014*dz*s));
      f.stem(eye,base,.013*s,.011*s,early?'#b48b77':'#b88f5c',6);
      f.stem(base,tip,.011*s,.0015*s,early?'#c59887':'#cba06a',6);
    }
  }
}

function taroPlant(f,base,size,growth,p,rnd,stress,early){
  const angle=rnd()*tau;
  for(let i=0;i<leafOnsets.length;i++){
    // Consume each organ's three inherited measurements even before it opens.
    // Existing leaves and neighbouring plants retain their pose as a new leaf emerges.
    const a=angle+i*2.399,age=i/(leafOnsets.length-1),onset=leafOnsets[i];
    const r=.112+.112*(1-age)+rnd()*.072,h=.53+.28*age+rnd()*.13,l=.442+rnd()*.074;
    if(growth<=onset)continue;
    const expansion=MathUtils.smoothstep(growth,onset,onset+.34);
    const scale=size*(.027+.973*expansion),opening=MathUtils.smoothstep(growth,onset+.046,onset+.30);
    const foot=offset(base,a,(.034+.014*(1-age))*scale,.0004);
    const top=offset(base,a,r*scale,scale*h*(early?.94:1)*(stress==='dry'?.85:1));
    const knee=base.clone().lerp(top,.48).add(polar(a,-.047*scale,.017*scale));
    const heel=foot.clone().lerp(knee,.18).add(polar(a,-.013*scale,0));
    const upper=knee.clone().lerp(top,.59).add(polar(a,-.012*scale,.007*scale));
    const leafLength=l*scale*(1-.15*age),insertion=top.clone().add(point(0,-.027*scale,0));
    const joint=top.clone().add(point(0,-.021*leafLength+.0008*scale,0));
    stalk(f,[foot,heel,knee,upper,insertion,joint],[.0285,.026,.019,.013,.0075,.0031].map(v=>v*scale),
      [p.base,early?'#88555a':'#738561',p.petiole,p.petiole,p.petiole,early?'#bb7274':'#91a777'],{sides:7,groove:.19,pattern:'stalk'});
    taroSheath(f,foot,knee,a,scale,p.base,early?'#b17a74':'#8b9e70');
    const tint=stress==='logged'&&i===0?'#b3a866':stress==='dry'&&i%2===0?'#889258':p.leaves[i%3];
    taroShield(f,top,a,leafLength,tint,p.vein,stress,early,age,opening);
    if(opening<.62){
      const roll=(1-opening/.62)*scale,bud=offset(joint,a,.018*roll,.132*roll);
      taroRoll(f,joint,bud,.013*roll,a,tint);
    }
  }
}

function plantRoot(f,base,id,growth,size,p,early,buried){
  const taro=id==='taro',expansion=MathUtils.smoothstep(growth,.25,1);
  const root=base.clone().add(point((taro?.004:.017)*size,(taro?(buried?-.134:-.061):buried?-.088:-.052)*size,(taro?.012:.034)*size));
  // A seed piece swells below ground. Its shoulder only breaks the surface
  // late in the season, while a lifted specimen includes the whole root.
  if(!buried||growth>.55){
    const mass=size*(.49+.75*expansion);
    if(taro){
      corm(f,root,mass,p,early,false,false,buried);
      if(!buried&&expansion>.02){
        const offset=root.clone().add(point(-.11*mass,-.034*mass,.016*mass));
        corm(f,offset,mass*.62*expansion,p,early);
      }
    }else rhizome(f,root,mass,p,early,buried,base.y);
  }
  return root;
}

// A single lifted specimen for the cottage glasshouse, with the same growth,
// exposed shoulders and cultivar as its outdoor parent. The caller owns it.
export function mistSpecimenGeometry(cropId,varietyId,stage,growth,moisture=.6){
  const p=varieties[cropId]?.[varietyId];
  if(!p||!stages.has(stage))return null;
  const f=new BotanicalForm(),base=point(0,0,0),early=varietyId==='early';
  const g=clamp(growth),size=shootSize(g),rnd=randomSource(637+(early?31:0)),stress=moisture<.21?'dry':'balanced';
  if(cropId==='taro')taroPlant(f,base,size,g,p,rnd,stress,early);
  else gingerPlant(f,base,size,g,p,rnd,stress,early);
  plantRoot(f,base,cropId,g,size,p,early,false);
  return f.mesh(null,'여행 온 비안개숲 한 포기').geometry;
}

function plotPose(row,index,stress,foliageOnly=false){
  const {cropId:id,varietyId}=row,early=varietyId==='early',p=varieties[id][varietyId];
  const quant=mistVisualAge(row.growth,413+index*107);
  const size=shootSize(quant),rnd=randomSource(413+index*107+(early?31:0));
  const f=new BotanicalForm(),spans=[];
  let root,tip=-1;
  for(const [j,[x,z]] of MIST_PLANTING_SITES.entries()){
    const base=point(x,mistSoilHeight(x,z)-.0018,z),local=size*(j===1?1:.86+.08*rnd()),start=f.positions.length;
    if(id==='taro')taroPlant(f,base,local,quant,p,rnd,stress,early);
    else gingerPlant(f,base,local,quant,p,rnd,stress,early);
    spans.push([start,f.positions.length]);
    if(j===1&&!foliageOnly){
      for(let i=start;i<f.positions.length;i+=3)if(tip<0||f.positions[i+1]>f.positions[tip+1])tip=i;
    }
    if(!foliageOnly){
      const underground=plantRoot(f,base,id,quant,local,p,early,true);
      if(j===1)root=underground;
    }
  }
  return {f,spans,root,tip:tip/3};
}

// The two poses are built on first exposure. A sheltered, well-watered row
// never uploads extra morph data. Underground corms, rhizomes and work grips
// are not part of a foliage span.
function addStressPose(slot,index,name){
  const {mesh,row}=slot;
  const other=plotPose(row,index,name,true),geometry=mesh.geometry,positions=geometry.attributes.position.array;
  for(const [key,values] of [['position',other.f.positions],['normal',other.f.normals],['color',other.f.colors]]){
    const base=geometry.attributes[key].array,delta=new Float32Array(base.length);
    for(const [i,[start,end]] of slot.spans.entries()){
      const src=other.spans[i][0],ground=mistSoilHeight(...MIST_PLANTING_SITES[i]);
      for(let k=0;k<end-start;k+=3){
        // The basal leaf sheath grips the crown even while its free blade sags.
        const flex=MathUtils.smoothstep(positions[start+k+1]-ground,.004,.060);
        for(let axis=0;axis<3;axis++)delta[start+k+axis]=flex*(values[src+k+axis]-base[start+k+axis]);
      }
    }
    const attribute=new BufferAttribute(delta,3);attribute.name=name;
    (geometry.morphAttributes[key]??=[]).push(attribute);
  }
  const previous=mesh.morphTargetInfluences?.slice();
  geometry.morphTargetsRelative=true;mesh.updateMorphTargets();
  if(previous)previous.forEach((v,i)=>{mesh.morphTargetInfluences[i]=v;});
  geometry.boundingBox=null;geometry.computeBoundingSphere();
}

function stressTargets(slot,index,previous){
  const {mesh,row}=slot;
  const wet=Number.isFinite(row.waterlogging)?row.waterlogging:0;
  const moisture=Number.isFinite(row.moisture)?row.moisture:.60;
  slot.logged=MathUtils.smoothstep(wet,.35,.91);
  slot.dry=(1-slot.logged)*(1-MathUtils.smoothstep(moisture,.075,row.cropId==='taro'?.38:.31));
  for(const name of ['dry','logged']){
    const last=previous?.[name];
    if((slot[name]>.001||last>.001)&&mesh.morphTargetDictionary?.[name]===undefined)addStressPose(slot,index,name);
    const i=mesh.morphTargetDictionary?.[name];
    if(i!==undefined&&previous)mesh.morphTargetInfluences[i]=last??slot[name];
  }
}

export function makeMistSpecimen(cropId,varietyId,kind,material){
  const p=varieties[cropId]?.[varietyId];if(!p||!['harvest','seedling'].includes(kind))return null;
  const f=new BotanicalForm(),base=point(0,0,0),early=varietyId==='early';
  if(kind==='harvest'){
    if(cropId==='taro')corm(f,base,1,p,early,true,true);else rhizome(f,base,1,p,early);
  }else{
    if(cropId==='taro'){
      corm(f,base,.58,p,early,true);taroPlant(f,base,.28,.16,p,randomSource(53),'balanced',early);
    }else{
      rhizome(f,base,.68,p,early);gingerPlant(f,base,.35,.14,p,randomSource(87),'balanced',early);
    }
  }
  return f.mesh(material,'손에 든 비안개숲 작물');
}

export function mistPropGeometry(cropId,varietyId,kind='harvest'){
  return makeMistSpecimen(cropId,varietyId,kind,null)?.geometry??null;
}

export function createMistPlants(parent,beds,farm){
  const group=new Group();group.name='비안개숲 두둑 작물';parent.add(group);
  const slots=beds.map(b=>({bed:b,key:'',mesh:null,root:point(0,0,.24),tip:-1,spans:null,row:null,held:false,dry:0,logged:0}));
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const flows=[false,true].map(covered=>canopyWind('mist','mist',farm,covered)),shelters=stationShelters(beds.length);
  const clock={value:0},wind={value:motion?.matches?0:1},water={value:0},materials=[null,null];
  let disposed=false;
  function createMaterial(shaded){
    // The reed mat intercepts direct rain. Humid air still reaches the leaves.
    const m=botanicalMaterial(water,shaded?.20:1),tissue=m.onBeforeCompile;
    m.onBeforeCompile=(shader,renderer)=>{
      tissue(shader,renderer);
      shader.uniforms.canopyFlow=flows[shaded].uniform;shader.uniforms.canopyStations=shelters.markers;shader.uniforms.mistPlantTime=clock;shader.uniforms.mistPlantWind=wind;
      shader.vertexShader='uniform float mistPlantTime;uniform float mistPlantWind;\n'+shader.vertexShader.replace('#include <common>','#include <common>\n'+canopyWindGLSL+shelters.glsl).replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfloat stemHeight=max(position.y-.12,0.0);transformed.xz+=canopyBend(vec2(.36+.70*sin(mistPlantTime*1.35+position.x*1.9+position.z),.10*sin(mistPlantTime*.74+position.z))*.015*mistPlantWind*localStationAir()*stemHeight*stemHeight);');
    };
    m.customProgramCacheKey=()=> 'wetland-crops-tissue-rain-sway-v3';return m;
  }
  function release(slot){
    if(slot.mesh){slot.mesh.removeFromParent();slot.mesh.geometry.dispose();slot.mesh=null;}
    slot.baseMaterial=null;slot.key='';slot.tip=-1;slot.spans=null;slot.root.set(0,0,.24);
  }
  function display(i){
    const slot=slots[i],row=slot.row;
    if(!varieties[row?.cropId]?.[row.varietyId]||!stages.has(row.stage)){release(slot);return;}
    const key=[row.cropId,row.varietyId,mistVisualAge(row.growth,413+i*107)].join('/');
    const shaded=Number(row.shade===true);
    const material=materials[shaded]??=createMaterial(shaded);
    if(slot.key===key){
      if(slot.baseMaterial!==material){slot.baseMaterial=material;slot.mesh.material=material;}
      stressTargets(slot,i);return;
    }
    const previous={};
    if(slot.mesh&&slot.key.startsWith(row.cropId+'/'+row.varietyId+'/')){
      for(const name of ['dry','logged'])previous[name]=slot.mesh.morphTargetInfluences?.[slot.mesh.morphTargetDictionary?.[name]]??0;
    }
    release(slot);
    const {f,spans,root,tip}=plotPose(row,i,'balanced');
    const mesh=f.mesh(material,row.cropId==='taro'?'토란 포기와 알줄기':'생강 포기와 땅속줄기');
    mesh.position.set(slot.bed.x,slot.bed.y,slot.bed.z);mesh.rotation.y=slot.bed.angle??0;
    slot.mesh=mesh;slot.baseMaterial=material;slot.root.copy(root);slot.spans=spans;slot.tip=tip;slot.key=key;group.add(mesh);
    stressTargets(slot,i,previous);
  }
  function dropUnusedMaterial(){
    for(let i=0;i<materials.length;i++){
      const m=materials[i];
      if(m&&!slots.some(slot=>slot.baseMaterial===m)){m.dispose();materials[i]=null;}
    }
  }
  function sync(rows){
    if(disposed)return;
    for(const [i,slot] of slots.entries()){
      slot.row=rows?.[i]??null;
      if(!slot.held)display(i);
    }
    dropUnusedMaterial();
  }
  // A committed harvest/sowing can refresh the panel before its fork reaches
  // the soil. Retain the existing mesh until contact, then display the latest row.
  function hold(i){
    const slot=slots[i];if(disposed||!slot)return null;
    const token={};slot.held=token;
    return ()=>{
      if(disposed||slot.held!==token)return;
      slot.held=false;display(i);dropUnusedMaterial();
    };
  }
  function workTarget(i){
    const slot=slots[i];if(disposed||!slot)return null;
    const b=slot.bed,a=b.angle??0,c=Math.cos(a),s=Math.sin(a);
    const soil=mistSoilHeight(...MIST_PLANTING_SITES[1]);
    const root=new Vector3(b.x+c*slot.root.x+s*slot.root.z,b.y+soil,b.z-s*slot.root.x+c*slot.root.z);
    const target=root.clone();target.y+=slot.mesh?Math.max(.025,slot.root.y-soil+.055):.02;
    return {root:group.localToWorld(root),target:group.localToWorld(target),cropId:slot.row?.cropId??null,fruitId:slot.row?.cropId??null,variety:slot.row?.varietyId??null};
  }
  function windPose(slot){
    const pos=slot.mesh.geometry.attributes.position,bend=canopyLocalBend(slot.mesh,null,flows[Number(slot.row?.shade===true)].uniform);
    return (i,v)=>{
      const h=Math.max(pos.getY(i)-.12,0),gain=.015*wind.value*(slot.air??1)*h*h,t=clock.value;
      bend(v,gain*(.36+.70*Math.sin(t*1.35+pos.getX(i)*1.9+pos.getZ(i))),gain*.10*Math.sin(t*.74+pos.getZ(i)));
    };
  }
  function inspectCultivar(stationId){
    if(disposed)return null;
    const slot=slots.find(s=>s.bed.id===stationId),row=slot?.row;
    const v=MIST_CROPS[row?.cropId]?.varieties?.[row?.varietyId];
    if(!v||!row.stageName||!slot.mesh||slot.tip<0||slot.held)return null;
    const tip=slot.mesh.getVertexPosition(slot.tip,new Vector3());tip.y+=.075;
    const {x,y,z}=slot.mesh.localToWorld(tip);
    return {cropId:row.cropId,varietyId:row.varietyId,name:v.name,type:row.varietyId==='early'?'조생 품종':'기본 품종',state:row.stageName,anchor:{x,y,z},
      photoPart:()=>slot.mesh?{mesh:slot.mesh,root:slot.mesh.localToWorld(slot.root.clone()),range:slot.spans[1].map(i=>i/3),pose:windPose(slot),poseMargin:.065}:null};
  }
  return {sync,workTarget,hold,inspectCultivar,update(dt,time,conditions){
    if(!materials[0]&&!materials[1])return;
    const blend=1-Math.exp(-Math.min(.25,Math.max(0,dt))*3.5);
    for(const slot of slots){
      const mesh=slot.mesh;if(!mesh?.morphTargetInfluences)continue;
      for(const name of ['dry','logged']){
        const i=mesh.morphTargetDictionary[name];if(i===undefined)continue;
        const old=mesh.morphTargetInfluences[i],target=slot[name];
        if(old!==target)mesh.morphTargetInfluences[i]=Math.abs(target-old)<.002?target:old+(target-old)*blend;
      }
    }
    for(const flow of flows)flow.update(conditions);
    for(const [i,slot] of slots.entries()){
      const flow=flows[Number(slot.row?.shade===true)];
      if(slot.airEpoch===flow.epoch&&slot.airMesh===slot.mesh&&slot.airFlow===flow)continue;
      slot.airFlow=flow;slot.airEpoch=flow.epoch;slot.airMesh=slot.mesh;slot.air=flow.exposure({kind:'mist',regionId:'mist',slot:i});shelters.set(i,slot.mesh,slot.air);
    }
    clock.value=time;wind.value=motion?.matches?0:conditions?.weatherId==='rain'?1.35:1;water.value=foliageWetness(conditions);
  },dispose(){if(disposed)return;disposed=true;for(const slot of slots)release(slot);dropUnusedMaterial();group.removeFromParent();}};
}
