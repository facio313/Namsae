import {canopyWind,canopyLocalBend,canopyWindGLSL,stationShelters} from './canopy-wind.js';
import * as THREE from 'three';
import {cropVisualAge} from './crop-growth-stage.js';
import {terraceSoilMaterial} from './terrace-soil.js';
import {meshContact} from './terrain-contact.js';
import {Form,point,randomSource} from './model-form.js';
import {VOLCANIC_FRUITS} from './volcanic-garden.js';
import {BotanicalForm,botanicalMaterial} from './botanical-surface.js';
import {foliageWetness} from './botanical-rain.js';
import {stalk} from './botanical-stalk.js';
import {opuntiaPad,opuntiaPear,padWaterPose} from './botanical-opuntia.js';
import {fruitSetWeight,installFruitSet} from './botanical-fruit-set.js';
import {cactusFlower,grapeInflorescence} from './botanical-island-blossoms.js';
import {grapeBlade,grapeCluster,grapeWaterPose} from './botanical-grape.js';

const tau=Math.PI*2,clamp=THREE.MathUtils.clamp;
const seasons={spring:[1.01,1.025,.96],summer:[1,1,1],autumn:[1.15,.97,.88],winter:[.91,.97,1.08]};
const fruitTints={
  cactus:{standard:['#b84865','#c9576e','#ae4165'],early:['#ed995e','#f0b571','#dd8d54']},
  grape:{standard:['#66567c','#7d6b8c','#605172'],early:['#b8c77d','#a6bb70','#c5ce96']},
};
const move=(p,x,y,z)=>point(p.x+x,p.y+y,p.z+z);

function chain(f,points,radius,end,tint,sides=5){
  for(let i=1;i<points.length;i++){
    const step=(end-radius)/(points.length-1);
    f.stem(points[i-1],points[i],radius+(i-1)*step,radius+i*step,tint,sides);
  }
}

function soilSurface(layout,material){
  const f=new Form(),sections=[];
  for(const [index,pit] of layout.pits.entries()){
    const random=randomSource(513+index*31),start=f.colors.length,rings=[];
    const center=point(pit.x,layout.ground(pit.x,pit.z)+.026,pit.z);
    const colors=['#eddbc4','#f3dfc3','#f1ddc6','#e8d4c1','#eedac2'];
    for(const radius of [.38,.79,1.18]){
      const ring=[];
      for(let j=0;j<19;j++){
        const a=tau*j/19,r=radius*(.96+random()*.073);
        const x=pit.x+Math.cos(a)*r,z=pit.z+Math.sin(a)*r*.89;
        ring.push(point(x,layout.ground(x,z)+.022+random()*.004,z));
      }
      rings.push(ring);
    }
    for(let j=0;j<19;j++){
      const k=(j+1)%19;
      f.triangle(center,rings[0][k],rings[0][j],colors[j%5]);
      for(let r=1;r<3;r++){
        const a=rings[r-1],b=rings[r],t=colors[(j+r)%5];
        f.triangle(a[j],a[k],b[k],t);f.triangle(a[j],b[k],b[j],t);
      }
    }
    // Small, dark grains of volcanic rock remain visible through the reddish loam.
    for(let j=0;j<58;j++){
      const a=random()*tau,r=.13+Math.sqrt(random())*.94,x=pit.x+Math.cos(a)*r,z=pit.z+Math.sin(a)*r*.87;
      const size=.014+random()*.023,y=layout.ground(x,z)+.026;
      const tip=point(x+size*.15,y+size*.34,z),left=point(x-size,y,z-size*.31),right=point(x+size*.72,y,z-size*.40),back=point(x+size*.27,y,z+size*.68);
      const tint=j%4?'#8d8883':'#b6a18e';
      f.triangle(tip,back,left,tint);f.triangle(tip,right,back,tint);f.triangle(tip,left,right,tint);
    }
    sections.push({start,end:f.colors.length,moisture:-1});
  }
  const mesh=f.mesh(material,'Damp island planting soil');mesh.castShadow=false;
  const g=mesh.geometry,positions=g.attributes.position,uv=[],wetData=new THREE.Float32BufferAttribute(new Float32Array(positions.count),1);
  for(let j=0;j<positions.count;j++)uv.push(positions.getX(j)*.82+.38,positions.getZ(j)*.82+.13);
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('plotWet',wetData);
  const fringe=new Float32Array(positions.count);
  for(const [i,section] of sections.entries()){
    const {x,z}=layout.pits[i];
    for(let j=section.start/3;j<section.end/3;j++)fringe[j]=Math.hypot(positions.getX(j)-x,(positions.getZ(j)-z)/.89)/1.18;
  }
  g.setAttribute('ashFringe',new THREE.Float32BufferAttribute(fringe,1));
  mesh.receiveShadow=true;wetData.setUsage(THREE.DynamicDrawUsage);
  const attribute=g.getAttribute('color'),dry=attribute.array.slice();
  attribute.setUsage(THREE.DynamicDrawUsage);
  function wet(i,moisture){
    const range=sections[i],step=Math.round(clamp(moisture,0,1)*40);
    if(step===range.moisture)return;
    range.moisture=step;const wet=step/40,colors=attribute.array;
    for(let k=range.start;k<range.end;k+=3){
      wetData.array[k/3]=wet;colors[k]=dry[k]*(1-.66*wet);colors[k+1]=dry[k+1]*(1-.58*wet);colors[k+2]=dry[k+2]*(1-.49*wet);
    }
    attribute.needsUpdate=true;wetData.needsUpdate=true;
  }
  return {mesh,wet,height:meshContact(g,.32)};
}

function cactusPear(model,center,size,angle,j,early){
  opuntiaPear(model,center,size,angle,j,early,fruitTints.cactus[early?'early':'standard'][j%3]);
}

function cactus(model,m,early,reproductive){
  const f=model.form,scale=(early?.9:1)*(.49+.51*m);
  const pads=[
    [[0,0,0],[-.025,.53,.014],.205,.079,.05,'#587e68'],
    [[-.055,.32,0],[-.33,.73,.075],.181,.062,-.34,'#678c70'],
    [[-.006,.45,.016],[.20,.94,-.046],.209,.064,.23,'#72956b'],
    [[.049,.23,.034],[.39,.51,.175],.170,.062,.65,'#639068'],
    [[-.31,.667,.065],[-.47,1.12,.035],.185,.063,-.24,'#719775'],
    [[.173,.847,-.02],[.418,1.35,.024],.201,.067,.28,'#618b6d'],
    [[-.30,.683,.09],[-.68,.90,.20],.168,.065,-.69,'#7c9d73'],
    [[.365,.48,.17],[.684,.79,.24],.161,.056,.16,'#78976a'],
    [[.156,.79,-.07],[-.009,1.15,-.18],.163,.058,-.75,'#70966c'],
  ];
  const development=m*(pads.length-1),total=1+Math.ceil(development);
  for(let j=0;j<total;j++){
    const [a,b,w,d,turn,tint]=pads[j];
    const opening=j?THREE.MathUtils.smoothstep(development-j+1,0,1):1;
    const from=point(...a).multiplyScalar(scale),tip=point(...b).multiplyScalar(scale);
    // Young cladodes bud from an areole and broaden as they elongate.
    // Both the junction and the already grown parent pad stay fixed.
    opuntiaPad(model,from,from.clone().lerp(tip,.018+.982*opening),w*scale*(.026+.974*opening),d*scale*(.061+.939*opening),turn,tint,early);
  }
  const quantity=VOLCANIC_FRUITS.cactus.varieties[early?'early':'standard'].quantity;
  const flowering=[[4,-.026],[5,.017],[6,-.023],[7,.016],[8,0]];
  const bearing=[flowering[0],flowering[3],flowering[1]].slice(0,quantity);
  for(const tip of flowering){
    const [j,offset]=tip;
    if(j>=total)continue;
    const at=point(...pads[j][1]).multiplyScalar(scale);at.x+=offset*scale;at.y-=.012;
    const a=(j%2?-.24:.27),size=(j%2?1:.88)*scale,center=move(at,-Math.sin(a)*.066*size,.070*size,.012);
    if(bearing.includes(tip))model.targets.push(center);
    if(reproductive==='bloom'){cactusFlower(f,at,scale*(.82+.13*(j%3)),.34*j);continue;}
    if(reproductive!=='fruit'||!bearing.includes(tip))continue;
    const neck=point(...pads[j][1]).multiplyScalar(scale);
    const heel=move(center,Math.sin(a)*.082*size,-Math.cos(a)*.082*size,0);
    f.stem(move(neck,0,-.024,0),heel,.019*size,.015*size,'#87966a',5);
    cactusPear(model,center,size,a,j,early);
  }
}

const wireSpan=[[-.955,0,-.075],[-.35,-.027,-.082],[.35,-.037,-.085],[.976,0,-.082]];
function vineTie(f,at,side){
  let j=1;while(j<wireSpan.length-1&&at.x>wireSpan[j][0])j++;
  const [x0,y0,z0]=wireSpan[j-1],[x1,y1,z1]=wireSpan[j],t=(at.x-x0)/(x1-x0);
  const wire=point(at.x,.64+y0+(y1-y0)*t,z0+(z1-z0)*t);
  const spine=at.clone().sub(wire),gap=spine.length();spine.normalize();
  const across=point(0,-spine.z,spine.y),center=at.clone().lerp(wire,.5),ring=[];
  for(let i=0;i<=7;i++){
    const a=tau*i/7;
    const node=center.clone().addScaledVector(spine,Math.cos(a)*(gap*.50+.018)).addScaledVector(across,Math.sin(a)*.024);
    node.x+=side*.011*Math.sin(a);ring.push(node);
  }
  stalk(f,ring,ring.map(()=>.0034),ring.map(()=> '#bba686'),{sides:3});
  const knot=ring[2];f.stem(knot,move(knot,side*.012,-.023,.008),.0044,.0017,'#c3b291',3);
}

function trellis(f,surface){
  const left=point(-.93,.015,-.095),right=point(.93,.018,-.12);
  for(const [j,foot] of [left,right].entries()){
    const top=move(foot,j?.046:-.025,1.04,.025),mid=foot.clone().lerp(top,.36);
    const buried=point(foot.x,surface(foot.x,foot.z)-.012,foot.z);
    f.stem(buried,top,.047,.037,j?'#977a54':'#8b704e',7);
    f.stem(move(mid,.026,0,.016),move(top,.020,-.054,.020),.006,.003,'#b09368',4);
    f.box(move(top,0,-.017,0),point(.068,.035,.069),'#b29b71',[.02,.28,0]);
    for(const y of [.63,.94])for(const offset of [-.013,.010]){
      const p=foot.clone().lerp(top,y);f.stem(move(p,0,offset,0),move(p,0,offset+.012,0),.047,.046,'#ada081',8);
    }
  }
  for(const y of [.64,.96])chain(f,wireSpan.map(([x,dy,z])=>point(x,y+dy,z)),.008,.007,'#90836d',4);
}

function bunch(model,top,early,r,j){
  grapeCluster(model,top,early,r,j,fruitTints.grape[early?'early':'standard']);
}

function grape(model,m,early,reproductive,r,withTrellis=true,surface=()=>0){
  const f=model.form;if(withTrellis)trellis(f,surface);model.cropStart=f.positions.length/3;
  const h=.18+.49*m,p0=point(-.095,surface(-.095,.028)-.014,.028),crown=point(.020,h,-.055);
  const trunk=new THREE.CatmullRomCurve3([p0,point(-.12,h*.24,.037),point(-.062,h*.54,-.018),point(-.078,h*.73,-.017),crown]);
  const trunkWood=trunk.getPoints(9);
  stalk(f,trunkWood,trunkWood.map((_,i)=>THREE.MathUtils.lerp(.020+.039*m,.015+.012*m,i/9)),trunkWood.map(()=>m>.5?'#776047':'#8f8a58'),
    {sides:7,groove:.12,pattern:'bark'});
  if(m>.35){
    chain(f,[move(p0,-.10,.006,.052),move(p0,-.022,.045,.011),move(p0,.050,.107,-.02)],.023,.014,'#82664d',5);
    for(let j=0;j<3;j++){
      const a=trunk.getPoint(.22+j*.23);
      f.stem(move(a,-.018,.003,.027),move(a,.014,.045,.022),.006,.002,'#a58c64',4);
    }
  }
  const tips=[],leaves=['#628456','#759356','#53794f','#7d995f'];
  for(const side of [-1,1]){
    const span=.09+.76*m,elbow=move(crown,side*.14*m,.056*m,.013);
    const end=move(crown,side*span,.018*m,side*.021);
    const arm=new THREE.CatmullRomCurve3([crown,elbow,crown.clone().lerp(end,.58).add(point(0,.009,.027)),end]);
    const cordon=arm.getPoints(6);
    stalk(f,cordon,cordon.map((_,i)=>THREE.MathUtils.lerp(.014+.019*m,.008+.004*m,i/6)),cordon.map(()=> '#8b7150'),
      {sides:6,groove:.11,pattern:'bark',capEnd:true});
    const emergence=[-.32,.12,.39,.64];
    for(const [j,birth] of emergence.entries()){
      // Reserve each shoot's variation before it emerges. A new outer spur
      // never makes the existing shoots change their position or orientation.
      const heightNoise=r(),reachNoise=r(),bladeNoise=[[r(),r(),r()],[r(),r(),r()]];
      const open=THREE.MathUtils.smoothstep(m,birth,birth+.28);
      if(open<=.001)continue;
      const t=(j+.58)/4.05,base=arm.getPoint(t),a=(j%2?.50:2.35)*side;
      const height=(.09+.26*m)*(.78+heightNoise*.4)*open,out=side*(.035+.046*reachNoise)*open;
      const mid=move(base,out*.40,height*.52,.022*open),tip=move(base,out,height,(.02+Math.sin(a)*.09)*open);
      const shoot=[base,new THREE.CatmullRomCurve3([base,mid,tip]).getPoint(.27),mid,tip],girth=Math.sqrt(open);
      stalk(f,shoot,[.012,.0105,.0094,.0046].map(w=>w*girth),shoot.map(()=> '#7b8c55'),{sides:5,pattern:'stalk',capEnd:true});
      for(const [k,node] of [mid,tip].entries()){
        const [aim,extent,hanging]=bladeNoise[k],angle=a+side*.96*k+(aim-.5)*.75;
        const unfurl=k?open*open:open;
        const petiole=move(node,Math.sin(angle)*.052*unfurl,.021*unfurl,Math.cos(angle)*.061*unfurl);
        f.stem(node,petiole,.0065*girth,.0038*girth,'#8e9b60',4);
        const size=(.104+.155*m)*(early?.93:1)*(.80+extent*.30)*unfurl;
        grapeBlade(model,petiole,angle,size,(.56+.25*hanging)*unfurl,leaves[(j+k+(side<0?1:0))%4]);
      }
      const young=THREE.MathUtils.smoothstep(m,Math.max(.42,birth+.11),Math.max(.56,birth+.24));
      if(young>0&&j%2===1){
        const next=move(tip,side*.019*young,(.044+.042*m)*young,.021*young),angle=a+side*1.68+.15*Math.sin(j);
        f.stem(tip,next,.0041*young,.0025*young,'#94a373',3);
        grapeBlade(model,next,angle,(.091+.043*m)*young,.13,'#8da364',true);
      }
      const tendril=THREE.MathUtils.smoothstep(m,Math.max(.48,birth+.08),Math.max(.62,birth+.22));
      if(tendril>0&&j%2===0){
        const curl=[];for(let k=0;k<9;k++){
          const a0=k*.79;curl.push(move(tip,side*(.012*k+.013*Math.sin(a0))*tendril,(.015*Math.sin(a0)-k*.002)*tendril,.014*(1-Math.cos(a0))*tendril));
        }
        chain(f,curl,.0038*tendril,.0019*tendril,'#a5a36a',3);
      }
      if(j%2===0)tips.push({base,top:move(base,side*.043,.021,.105+(j%3)*.016)});
    }
    if(withTrellis&&m>.84)for(const x of [.32,.68])vineTie(f,arm.getPoint(x),side);
  }
  const quantity=VOLCANIC_FRUITS.grape.varieties[early?'early':'standard'].quantity;
  const bearing=[tips[1],tips[3],tips[2]].filter(Boolean).slice(0,quantity),size=early?.85:1;
  for(const {top} of bearing)model.targets.push(move(top,.012*size,-.16*size,.017*size));
  const clusters=reproductive==='fruit'?bearing:tips;
  for(const [j,{base,top}] of clusters.entries()){
    if(!reproductive)break;
    const arc=new THREE.QuadraticBezierCurve3(base,move(base,(top.x-base.x)*.65,.046,.069),top).getPoints(3);
    stalk(f,arc,[.0067,.0063,.0059,.0053],arc.map(()=> '#8b8e59'),{sides:5,pattern:'stalk'});
    if(reproductive==='bloom')grapeInflorescence(f,top,early?.83:1,r);
    else bunch(model,top,early,r,j);
  }
}

function plantMaterial(uniforms){
  const material=botanicalMaterial(uniforms.water),tissue=material.onBeforeCompile;
  material.onBeforeCompile=(shader,renderer)=>{
    tissue(shader,renderer);
    shader.uniforms.canopyFlow=uniforms.flow;shader.uniforms.canopyStations=uniforms.shelters.markers;shader.uniforms.islandPlantTime=uniforms.time;shader.uniforms.islandPlantWind=uniforms.wind;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n'+canopyWindGLSL+uniforms.shelters.glsl+'\nattribute float plantFlex; uniform float islandPlantTime; uniform float islandPlantWind;');
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float islandLeafWave=sin(islandPlantTime*0.86+position.x*3.8+position.z*2.4);
      transformed.xz+=canopyBend(vec2(.0048+.0087*islandLeafWave,.0046*sin(islandPlantTime*.93+position.y*4.2))*plantFlex*islandPlantWind*localStationAir());`);
  };
  material.customProgramCacheKey=()=>'island-plant-tissue-rain-sway-v3';
  return material;
}

const makeShapes=()=>({berry:new THREE.SphereGeometry(1,8,5)});
const newModel=shapes=>({form:new BotanicalForm(),leaves:[],pads:[],fruit:[],flex:[],targets:[],shapes});

function buildPlant(pit,index,row,m,reproductive,ground,material,shapes,withTrellis=true){
  const model=newModel(shapes);
  const early=row.varietyId==='early',baseY=ground(pit.x,pit.z),yaw=[-.10,.17,-.04][index%3];
  const sy=Math.sin(yaw),cy=Math.cos(yaw);
  const surface=(x,z)=>ground(pit.x+x*cy+z*sy,pit.z-x*sy+z*cy)-baseY;
  if(row.fruitId==='cactus')cactus(model,m,early,reproductive);
  else grape(model,m,early,reproductive,randomSource(137+index*57+(early?101:0)),withTrellis,surface);
  const mesh=model.form.mesh(material,row.fruitId==='cactus'?'Island prickly pear':'Trained island grapevine');
  Object.assign(mesh.userData,{islandPit:index,fruitId:row.fruitId,varietyId:row.varietyId,harvestTargets:model.targets});
  const flex=new Float32Array(model.form.positions.length/3),positions=model.form.positions;
  for(const part of model.flex)for(let i=part.start;i<part.end;i++){
    const j=i*3,at=part.base;
    flex[i]=Math.min(1,Math.hypot(positions[j]-at.x,positions[j+1]-at.y,positions[j+2]-at.z)/part.length);
  }
  mesh.geometry.setAttribute('plantFlex',new THREE.BufferAttribute(flex,1));
  if(row.fruitId==='grape')grapeWaterPose(model,mesh);else padWaterPose(model,mesh);
  installFruitSet(mesh,model.fruit);
  mesh.position.set(pit.x,baseY,pit.z);mesh.rotation.y=yaw;
  const colors=mesh.geometry.getAttribute('color');colors.setUsage(THREE.DynamicDrawUsage);
  // Use the highest actual pad or leaf. The grape trellis is taller than a
  // young vine and belongs to the pit, so its posts are excluded.
  let tip=0,top=-Infinity;
  for(const {start,end} of model.leaves)for(let i=start;i<end;i+=3){
    if(positions[i+1]>top){top=positions[i+1];tip=i/3;}
  }
  return {mesh,tip,waterPose:mesh.morphTargetDictionary[row.fruitId==='grape'?'vine-dry':'pad-dry'],photoStart:model.cropStart??0,colors,base:colors.array.slice(),fruit:model.fruit,leaves:model.leaves,lastSeason:'',lastRipeness:-1};
}

// A single planted specimen also fits the glass growing cases in the cottages.
export function islandCaseSpecimen(fruitId,varietyId,stage,maturity,ripeness,material,moisture=.45,withTrellis=true){
  if(!Object.hasOwn(VOLCANIC_FRUITS,fruitId)||!Object.hasOwn(VOLCANIC_FRUITS[fruitId].varieties,varietyId))return null;
  const shapes=makeShapes(),phase=stage==='bloom'?'bloom':stage==='fruit'||stage==='ripe'?'fruit':'';
  const plant=buildPlant({x:0,z:0},0,{fruitId,varietyId},clamp(maturity,0,1),phase,()=>0,material,shapes,withTrellis);
  plant.mesh.morphTargetInfluences[plant.waterPose]=dryWeight(fruitId,moisture);
  paint(plant,'summer',ripeness);plant.mesh.position.set(0,0,0);
  for(const shape of Object.values(shapes))shape.dispose();
  return plant.mesh;
}

// The moving seedling and picked fruit use the same forms as the planted crop.
export function islandHandSample(kind,fruitId,varietyId,material,ripeness=1,seed=97){
  const shapes=makeShapes(),model=newModel(shapes),early=varietyId==='early';
  if(kind==='plant'){
    if(fruitId==='cactus')cactus(model,0,early,'');
    else grape(model,0,early,'',randomSource(seed),false);
    model.form.rock(point(0,-.033,0),point(.105,.068,.08),'#6c5041',true);
  }else if(fruitId==='cactus')cactusPear(model,point(0,0,0),early?.9:1,.22,2,early);
  else{
    const size=early?.85:1;
    bunch(model,point(-.012,.16,-.017).multiplyScalar(size),early,randomSource(seed),2);
  }
  const mesh=model.form.mesh(material,kind==='plant'?'Island seedling with its soil plug':'Picked island fruit');
  const colors=mesh.geometry.getAttribute('color');
  paint({colors,base:colors.array.slice(),leaves:model.leaves,fruit:model.fruit,lastSeason:'',lastRipeness:-1},'summer',ripeness);
  for(const g of Object.values(shapes))g.dispose();
  return mesh;
}

function dryWeight(species,moisture){
  if(!Number.isFinite(moisture))return 0;
  return species==='cactus'?1-THREE.MathUtils.smoothstep(moisture,.018,.15):1-THREE.MathUtils.smoothstep(moisture,0,.24);
}

function paint(plant,season,ripeness){
  const attribute=plant.colors,colors=attribute.array,base=plant.base;
  const set=plant.mesh?.morphTargetDictionary?.['fruit-set'];
  if(set!==undefined)plant.mesh.morphTargetInfluences[set]=fruitSetWeight(ripeness);
  if(season!==plant.lastSeason){
    const tint=seasons[season]??seasons.summer;
    for(const part of plant.leaves)for(let i=part.start;i<part.end;i+=3){
      colors[i]=base[i]*tint[0];colors[i+1]=base[i+1]*tint[1];colors[i+2]=base[i+2]*tint[2];
    }
    plant.lastSeason=season;attribute.needsUpdate=true;
  }
  const step=Math.round(THREE.MathUtils.smoothstep(ripeness,.26,1)*48);
  if(step===plant.lastRipeness)return;
  plant.lastRipeness=step;
  const t=step/48;
  for(const {start,end,skin,offset} of plant.fruit){
    // A grape bunch colours berry by berry. All berries still reach the
    // same real harvest stage; this only staggers their intermediate blush.
    const progress=clamp(t+4*t*(1-t)*offset,0,1);
    for(let i=start;i<end;i++)colors[i]=base[i]+(skin[i-start]-base[i])*progress;
  }
  if(plant.fruit.length)attribute.needsUpdate=true;
}

export function createIslandPlants(parent,layout,farm){
  const root=new THREE.Group();root.name='Volcanic island garden plants';parent.add(root);
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const flow=canopyWind('island','island',farm),shelters=stationShelters(layout.pits.length);
  const uniforms={flow:flow.uniform,shelters,time:{value:0},wind:{value:motion?.matches?0:1},water:{value:0}},material=plantMaterial(uniforms),soilMaterial=terraceSoilMaterial(true);
  const shapes=makeShapes();
  const soil=soilSurface(layout,soilMaterial);root.add(soil.mesh);
  const sites=layout.pits.map(()=>({key:'',plant:null,ripe:0,row:null,dry:0}));
  let season='spring',disposed=false,lastTime=null;
  function remove(site){
    if(site.plant){site.plant.mesh.removeFromParent();site.plant.mesh.geometry.dispose();site.plant=null;}
  }
  function sync(rows=[]){
    if(disposed)return;
    for(const [i,site] of sites.entries()){
      const row=rows[i],fruit=row?.fruitId,alive=(fruit==='cactus'||fruit==='grape')&&row.stage!=='empty';
      site.row=row;
      soil.wet(i,row?.moisture??.20);
      const age=alive?cropVisualAge(row.maturity,137+i*57):0;
      const reproductive=row?.stage==='bloom'?'bloom':row?.stage==='fruit'||row?.stage==='ripe'?'fruit':'';
      const key=alive?[fruit,row.varietyId,age,reproductive].join('/'):'';site.ripe=row?.ripeness??0;
      site.dry=alive?dryWeight(fruit,row.moisture):0;
      if(site.key!==key){
        const old=site.plant,previous=old?.mesh.userData.fruitId===fruit?old?.mesh.morphTargetInfluences[old.waterPose]:null;
        remove(site);site.key=key;
        if(alive){
          site.plant=buildPlant(layout.pits[i],i,row,age,reproductive,soil.height,material,shapes);
          site.plant.mesh.morphTargetInfluences[site.plant.waterPose]=previous??site.dry;
          root.add(site.plant.mesh);
        }
      }
      if(site.plant)paint(site.plant,season,site.ripe);
    }
  }
  function update(time,conditions={}){
    if(disposed)return;
    const dt=lastTime===null?0:clamp(time-lastTime,0,.25);lastTime=time;
    const blend=1-Math.exp(-3.8*dt);
    for(const site of sites){
      const mesh=site.plant?.mesh,dry=site.plant?.waterPose;
      if(dry===undefined)continue;
      const weight=mesh.morphTargetInfluences;
      if(weight[dry]!==site.dry)weight[dry]=Math.abs(weight[dry]-site.dry)<.002?site.dry:weight[dry]+(site.dry-weight[dry])*blend;
    }
    flow.update(conditions);
    for(const [i,site] of sites.entries())if(site.airEpoch!==flow.epoch||site.airMesh!==site.plant?.mesh){
      site.airEpoch=flow.epoch;site.airMesh=site.plant?.mesh;site.air=flow.exposure({kind:'island',regionId:'island',slot:i});shelters.set(i,site.airMesh,site.air);
    }
    uniforms.time.value=time;uniforms.wind.value=motion?.matches?0:conditions.phase==='night'?.58:conditions.weatherId==='mist'?.69:1;
    uniforms.water.value=foliageWetness(conditions);
    if(conditions.seasonId&&conditions.seasonId!==season){
      season=conditions.seasonId;
      for(const site of sites)if(site.plant)paint(site.plant,season,site.ripe);
    }
  }
  function inspectCultivar(stationId) {
    if(disposed)return null;
    const site=sites[layout.pits.findIndex(p=>p.id===stationId)],row=site?.row,plant=site?.plant;
    const v=VOLCANIC_FRUITS[row?.fruitId]?.varieties?.[row?.varietyId];
    if(!v||!plant||!row.stageName||!Number.isInteger(plant.tip))return null;
    const tip=plant.mesh.getVertexPosition(plant.tip,new THREE.Vector3());tip.y+=.075;
    const {x,y,z}=plant.mesh.localToWorld(tip),bend=canopyLocalBend(plant.mesh,null,flow.uniform);
    return {cropId:row.fruitId,varietyId:row.varietyId,name:v.name,type:row.varietyId==='early'?'조생 품종':'기본 품종',state:row.stageName,anchor:{x,y,z},
      photoPart:()=>({mesh:plant.mesh,range:[plant.photoStart,plant.mesh.geometry.attributes.position.count],poseMargin:.032,
        pose(i,v){
          const {position:pos,plantFlex}=plant.mesh.geometry.attributes,flex=plantFlex.getX(i)*uniforms.wind.value*(site.air??1),t=uniforms.time.value;
          bend(v,flex*(.0048+.0087*Math.sin(t*.86+pos.getX(i)*3.8+pos.getZ(i)*2.4)),flex*.0046*Math.sin(t*.93+pos.getY(i)*4.2));
        }})};
  }
  return {sync,update,inspectCultivar,soilMesh:soil.mesh,soilAt(i){const p=layout.pits[i];return p?root.localToWorld(point(p.x,soil.height(p.x,p.z),p.z)):null;},dispose(){
    if(disposed)return;disposed=true;root.removeFromParent();sites.forEach(remove);
    soil.mesh.geometry.dispose();soilMaterial.dispose();material.dispose();
    for(const g of Object.values(shapes))g.dispose();
  }};
}
