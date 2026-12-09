import {canopyWind,canopyLocalBend,canopyWindGLSL} from './canopy-wind.js';
import {PADDY_HEADING_GROWTH} from './rice-water-rules.js';
import {PADDY_MUD_TOP,RICE_HILLS,RICE_BANK_HILL,riceHillPose} from './rice-paddy-layout.js';
import {closeRiceHills,nearRiceIndices} from './rice-close-view.js';
import {filledSpikelet} from './rice-spikelet.js';
import {stalk} from './botanical-stalk.js';
import {joinBladeRows} from './botanical-detail.js';
import * as THREE from 'three';
import {point,polar} from './model-form.js';
import {BotanicalForm,botanicalMaterial} from './botanical-surface.js';
import {useCropStudyTexture} from './crop-surface-studies.js';
import {gardenRain} from './botanical-rain.js';

// A leaf emerges from its clasping sheath and narrows through a creased
// lamina. Its transverse angle changes towards the tip in the field's breeze.
const spear=[0],edges=[-1,1],crease=[-1,0,1];
const shortBlade=[[0,spear],[.091,edges],[.235,crease],[.424,edges],[.642,edges],[.831,edges],[1,spear]];
const margin=[-1,-.46,0,.46,1];
const nearBlade=[[0,spear],[.04,crease],[.10,crease],[.19,margin],[.30,margin],[.43,margin],[.57,margin],[.70,crease],[.81,crease],[.90,crease],[.96,edges],[1,spear]];
const longBlade=[[0,spear],[.075,edges],[.217,crease],[.381,crease],[.555,edges],[.719,edges],[.87,edges],[1,spear]];

function ribbon(form,base,angle,length,width,height,arch,color,ripe,alternate,steps=4){
  const initial=form.colors.length,start=form.positions.length/3,uv=[];
  const ca=Math.cos(angle),sa=Math.sin(angle),p=point(0,0,0),along=p.clone(),across=p.clone(),aux=p.clone();
  const phase=angle*2.33+base.y*3.67,twist=.25+.57*Math.sin(phase);
  const pigment=new THREE.Color(),shade=new THREE.Color(color),flank=new THREE.Color(alternate??color);
  function sample(t,s,out){
    const theta=Math.PI*t,spread=t**1.30;
    const half=width*(.055+.95*Math.sin(Math.PI*(.036+.964*t))**.73)*(1-.45*t);
    const turn=twist*(.13+.87*t)+.13*Math.sin(6.6*t+phase)*t;
    const curled=(1-Math.abs(s))*(.32+.25*(1-t))*half;
    const sweep=length*.079*Math.sin(phase)*t**1.8;
    const cross=s*half*Math.cos(turn)-curled*Math.sin(turn)+sweep;
    const front=length*spread,y=height*t+arch*Math.sin(theta)+s*half*Math.sin(turn)+curled*Math.cos(turn);
    return out.set(base.x+ca*front-sa*cross,base.y+y,base.z+sa*front+ca*cross);
  }
  let previous=[],prev=null;
  // A curved free tip needs several longitudinal sections. Spend the centre
  // ridge only on the wide part of the blade, using the same number of faces.
  for(const [t,sides] of steps>4?nearBlade:steps>3?longBlade:shortBlade){
    const ring=[];
    for(const side of sides){
      ring.push(form.positions.length/3);sample(t,side,p);form.positions.push(p.x,p.y,p.z);
      sample(t,side+.025,across).sub(sample(t,side-.025,aux));
      sample(Math.min(1,t+.003),side,along).sub(sample(Math.max(0,t-.003),side,aux));
      across.cross(along).normalize();form.normals.push(across.x,across.y,across.z);
      pigment.copy(shade).lerp(flank,.25+.19*side+.12*Math.sin(Math.PI*t));
      form.colors.push(pigment.r,pigment.g,pigment.b);uv.push(.50+.47*side,t);
    }
    joinBladeRows(form.indices,previous,prev,ring,sides);
    previous=ring;prev=sides;
  }
  form.surface(start,'parallel',uv);form.studySurface(start,'rice',uv,angle);
  return [initial,form.colors.length,ripe];
}

// A vegetative culm ends inside a folded emerging leaf. The lower edges
// clasp the last sheath; the upper blade opens and tapers past its collar.
const rolledFar=[[0,crease],[.40,crease],[.76,edges],[1,spear]];
const rolledNear=[[0,margin],[.13,margin],[.30,margin],[.48,margin],[.65,margin],[.79,crease],[.91,crease],[1,spear]];
function emergingLeaf(f,base,angle,height,reach,width,tint,ripe,fine){
  const first=f.positions.length/3,u=[],ink=new THREE.Color(tint),initial=f.colors.length;
  const ca=Math.cos(angle),sa=Math.sin(angle),p=point(0,0,0),a=p.clone(),b=p.clone(),q=p.clone();
  function chart(t,s,out){
    const opening=2.54-2.19*THREE.MathUtils.smoothstep(t,.04,.94);
    const radius=width*(.69+.56*Math.sin(Math.PI*t)**.80)*(1-t**2.4);
    const side=Math.sin(opening*s)*radius/opening;
    const wrap=Math.cos(opening*s)*radius/opening;
    const arc=reach*(.12*t+.88*t**1.58)+wrap;
    const y=height*t+reach*.13*Math.sin(t*Math.PI)+side*.24*t;
    return out.set(base.x+ca*arc-sa*side,base.y+y,base.z+sa*arc+ca*side);
  }
  let previous=[],prev=[];
  for(const [t,sides] of fine?rolledNear:rolledFar){
    const ring=[];
    for(const v of sides){
      chart(t,v,p);
      chart(t,v+.008,a).sub(chart(t,v-.008,q));
      chart(Math.min(1,t+.002),v,b).sub(chart(Math.max(0,t-.002),v,q));
      if(a.lengthSq()<1e-12)a.set(-sa,0,ca);
      a.cross(b).normalize();ring.push(f.positions.length/3);f.positions.push(p.x,p.y,p.z);f.normals.push(a.x,a.y,a.z);
      const shade=.91+.075*Math.abs(v)+.041*t;f.colors.push(ink.r*shade,ink.g*shade,ink.b*shade);
      u.push(.5+v*.47,t);
    }
    joinBladeRows(f.indices,previous,prev,ring,sides);previous=ring;prev=sides;
  }
  f.surface(first,'parallel',u);f.studySurface(first,'rice',u,angle);
  return [initial,f.colors.length,ripe];
}

const fullHull=[[0,0],[.25,.84],[.66,.96],[1,0],[.73,-.85],[.31,-1]];
const huskInk=new THREE.Color();

// The two husks enclose a narrow, laterally flattened caryopsis. The broader
// terminal grains expose their rounded shoulders; distant spikelets retain
// the same keeled cross-section with a shorter outline.
function kernel(f,at,angle,width,height,tint,awn,rounded=true){
  const axis=polar(angle,width*.68,-height),down=axis.clone().normalize();
  const back=polar(angle+Math.PI/2,1,0),face=back.clone().cross(down).normalize();
  const contour=fullHull,uv=[];
  const first=f.positions.length/3,normal=point(0,0,0),p=point(0,0,0);
  huskInk.set(tint);
  function put(t,w,depth,n){
    p.copy(at).addScaledVector(axis,t).addScaledVector(back,w*width).addScaledVector(face,depth*width);
    f.positions.push(p.x,p.y,p.z);f.normals.push(n.x,n.y,n.z);
    f.colors.push(huskInk.r,huskInk.g,huskInk.b);uv.push(.5+w*.465,t);
  }
  if(!rounded){
    // The narrow back grains occupy less than a pixel from the bank. Their
    // two hulls meet at a real keel so the seed still has depth edge-on.
    const front=first,left=first+1,lower=first+2,right=first+3;
    put(0,0,.47,normal.copy(face).addScaledVector(down,-.96).normalize());
    put(.41,-.96,-.41,normal.copy(back).multiplyScalar(-.82).addScaledVector(face,-.56).normalize());
    put(1,0,.34,normal.copy(face).addScaledVector(down,1.02).normalize());
    put(.55,.94,-.36,normal.copy(back).multiplyScalar(.84).addScaledVector(face,-.55).normalize());
    f.indices.push(front,lower,left,front,right,lower,front,left,right,lower,right,left);
  }else for(const sign of [1,-1]){
    const start=f.positions.length/3;
    normal.copy(face).multiplyScalar(sign).addScaledVector(down,-.024).normalize();
    put(sign>0?.43:.54,sign>0?.055:-.095,sign*(sign>0?.54:.40),normal);
    for(const [t,w] of contour){
      normal.copy(back).multiplyScalar(w).addScaledVector(down,(2*t-1)*.64).addScaledVector(face,sign*.30).normalize();
      put(t,w,0,normal);
    }
    const n=contour.length;
    for(let i=0;i<n;i++){
      const left=start+1+i,right=start+1+(i+1)%n;
      if(sign>0)f.indices.push(start,left,right);else f.indices.push(start,right,left);
    }
  }
  f.surface(first,'hull',uv);
  const hullEnd=f.colors.length;
  if(awn){
    const root=at.clone().addScaledVector(axis,.895).addScaledVector(face,width*.12);
    const needle=at.clone().addScaledVector(axis,1.80).addScaledVector(face,width*.20);
    f.triangle(root.clone().addScaledVector(back,width*.115),root.clone().addScaledVector(back,-width*.115),needle,awn);
  }
  return hullEnd;
}

export function panicle(f,base,angle,red,ranges,secondary,late=false,fine=false){
  const length=late?.146:secondary?.192:.247,green=red?'#b6ad7b':'#b3b879',gold=red?'#c79b68':'#dfbe75';
  const straw=red?'#ae8858':'#c7ad70',axis=[];
  const sections=fine?(late?9:13):late?4:6;
  for(let i=0;i<=sections;i++){
    const t=i/sections;
    axis.push(base.clone().add(polar(angle,length*(.19*t+.81*t**1.35),length*(.55*Math.sin(Math.PI*t)-.61*t*t))));
  }
  const rachis=f.colors.length;
  stalk(f,axis,axis.map((_,i)=>.0036-.0018*i/sections),axis.map(()=>'#8d9b60'),{sides:fine?5:3,pattern:'stalk'});
  ranges.push([rachis,f.colors.length,straw]);
  function branchlet(from,to,heading){
    const start=f.colors.length;
    if(fine){
      const distance=from.distanceTo(to),rootWidth=Math.min(.00120,.00042+distance*.012);
      const turn=from.clone().lerp(to,.48);turn.y+=distance*.073;
      stalk(f,[from,turn,to],[rootWidth,rootWidth*.72,rootWidth*.40],['#9ea56b','#9ea56b','#9ea56b'],{sides:3});
    }else{
      const cross=polar(heading+Math.PI/2,.00185,0);
      f.triangle(from.clone().add(cross),from.clone().sub(cross),to,'#9ea56b');
    }
    ranges.push([start,f.colors.length,straw]);
  }
  function grain(at,heading,small,awn,rounded=false){
    const start=f.colors.length,scale=(late?.76:secondary?.88:1)*(small?.89:1);
    const draw=fine?filledSpikelet:kernel;
    const hullEnd=draw(f,at,heading,(red?.00315:.0030)*scale,(red?.0165:.0149)*scale,green,awn&&red?'#a57e69':null,fine?!small&&(!secondary||rounded):rounded);
    ranges.push([start,hullEnd,gold]);
    if(f.colors.length>hullEnd)ranges.push([hullEnd,f.colors.length,'#9f715e']);
  }
  // Each primary branch emerges separately from the rachis. Its terminal
  // spikelet and one or two staggered lateral spikelets hang from pedicels.
  const branches=(late?4:secondary?6:7)+(fine?3:0);
  for(let j=0;j<branches;j++){
    const t=.135+.74*j/(branches-1),index=Math.min(sections-1,Math.floor(t*sections)),node=axis[index].clone().lerp(axis[index+1],t*sections-index);
    const side=j%2===0?1:-1,a=angle+side*(.73+.51*Math.sin(j*1.31));
    const reach=(.093-.055*t)*(late?.65:secondary?.82:1);
    const end=node.clone().add(polar(a,reach,-.012-.060*t));
    branchlet(node,end,a);
    grain(end,a+.14*side,false,true,!late&&(secondary?j===0:j%3===0));
    const fork=node.clone().lerp(end,.44+.11*Math.sin(j*1.87)),heading=a+side*(.90+.25*t);
    const stalk=fork.clone().add(polar(heading,reach*.39,-.014));
    branchlet(fork,stalk,heading);
    grain(stalk,heading,true,j%2===0);
    if((fine||!secondary)&&j!==branches-1){
      const second=node.clone().lerp(end,.72),direction=a-side*.77;
      const tip=second.clone().add(polar(direction,reach*.31,-.007));
      branchlet(second,tip,direction);grain(tip,direction,true,false);
      if(fine&&!late){
        const joint=node.clone().lerp(end,.24),yaw=a-side*(.55+.32*t);
        const lateral=joint.clone().add(polar(yaw,reach*.50,-.012-.006*t));
        branchlet(joint,lateral,yaw);grain(lateral,yaw+.24*side,true,j%3===1);
      }
    }
  }
  grain(axis.at(-1),angle,false,true,!secondary);
}

function compressTiller(form,first,foot,culm){
  const size=.018;
  for(let i=first;i<form.positions.length;i+=3){
    form.positions[i]=foot.x+(form.positions[i]-foot.x)*size;
    form.positions[i+1]=foot.y+(form.positions[i+1]-foot.y)*size;
    form.positions[i+2]=foot.z+(form.positions[i+2]-foot.z)*size;
  }
  for(const node of culm.nodes)node.lerp(foot,1-size);
  for(let i=0;i<culm.radii.length;i++)culm.radii[i]*=size;
}

function hill(variety,part,fine=false){
  const f=new BotanicalForm(),ranges=[],heads=[],culms=[],red=variety==='noeul',phase=red?.72:.21;
  const green=red?'#557854':'#5d8e4d',light=red?'#779762':'#8eac58',sheath=red?'#78714f':'#819557';
  const dryLeaf=red?'#aba467':'#b1b15f',dryTip=red?'#bab271':'#c3b665';
  const young=part==='transplant',count=part==='stubble'?6:4;
  for(let j=0;j<count;j++){
    const first=f.positions.length,a=j*2.399+phase,ft=polar(a,.016+(j%3)*.012,0);
    if(part==='stubble'){
      const end=ft.clone().add(polar(a,.025,.082+(j%3)*.027));
      culms.push({nodes:[ft,end],radii:[.014,.010]});f.stem(ft,end,.014,.010,'#aa995b',4);
      f.rock(end,point(.010,.007,.010),'#d2bb6c');
      if(j%2===0)ribbon(f,ft,a,.15,.009,.020,.022,'#bba361',null,'#ac9453',3);
      continue;
    }
    const height=young?.30+(.023*j):(red?.94:1.01)*(.73+.21*Math.sin(a*3+.51)**2)*(j===3?.81:1);
    const reach=(young?.042:.157)+(j%2)*.048;
    const onCulm=t=>ft.clone().add(polar(a+.095*Math.sin(a)*t,reach*(.24*t+.76*t*t),height*t));
    const leafCulm=young||part==='foliage'||j>=3,upper=leafCulm?(young?.54:.81):1;
    const rings=fine?[0,.15,.36,.60,.80,1]:[0,.42,1],collar=onCulm(upper),tip=onCulm(1);
    const footWidth=young?.0044:.0083,topWidth=leafCulm?(young?.0020:.0031):.0046;
    const start=f.colors.length;
    const nodes=rings.map(t=>onCulm(t*upper)),radii=rings.map(t=>footWidth+(topWidth-footWidth)*t);
    culms.push({nodes,radii});
    stalk(f,nodes,radii,rings.map(()=>sheath),
      {sides:fine?6:j<2?4:3,pattern:'stalk',groove:.07});
    ranges.push([start,f.colors.length,red?'#ac9b63':'#bba969']);
    if(leafCulm){
      collar.y-=young?.008:.013;
      const curling=a+1.53+.41*Math.sin(j*1.7+phase);
      ranges.push(emergingLeaf(f,collar,curling,height*(young?.53:.245),young?.045:.068,young?.010:.013,
        young?'#80a557':light,[red?'#889354':'#a2a859',dryTip],fine));
    }
    for(let k=0;k<3;k++){
      const flag=k===2,t=young?(flag?.42:.17+k*.24):flag?.78:.17+k*.30;
      const b=onCulm(t);
      const reach=(young?.165:flag?.252:.370)*(1-.042*k)*(red?1.10:1)*(.94+.15*Math.cos(1.73*j+.94*k));
      const mature=[k===0?dryLeaf:flag?'#839350':'#919e54',k===0?'#bbad65':dryTip];
      const opening=a+(k%2?2.64:-.43)+.37*Math.sin(j*2.07+k*.83);
      const rise=height*(young?.49:flag?.36:k===0?.035:.117)+.041*Math.sin(j*1.45+k);
      const openingSize=young&&flag?.018:1;
      ranges.push(ribbon(f,b,opening,reach*openingSize,(young?.0078:flag?.0100:.014)*openingSize,rise*openingSize,
        (young?.063:flag?.088:.163)*openingSize,k%2?light:green,mature,k%2?green:light,fine?5:k===1?4:3));
    }
    if(young&&j===3)compressTiller(f,first,ft,culms.at(-1));
    if(part==='heads'&&j<3){
      const start=f.positions.length;panicle(f,tip,a+.55,red,ranges,j!==0,j===2,fine);heads.push({start,end:f.positions.length,tip,a:a+.55});
    }
  }
  // Not all tillers produce an ear. Short younger shoots spread between the
  // bearing culms and fill the lower hill, without a separate draw call.
  if(young||part==='foliage'||part==='heads')for(let j=0;j<2;j++){
    const first=f.positions.length,a=phase+1.49+j*2.82,foot=polar(a,.039+.012*j,-.006);
    const angle=a+.24,reach=.094+.029*j,height=(red?.29:.33)+.038*j;
    const knee=foot.clone().add(polar(a,reach*.23,height*.45));
    const collar=foot.clone().add(polar(angle,reach,height));
    const start=f.colors.length;
    const nodes=[foot,knee,collar],radii=[.0057,.0044,.0028];culms.push({nodes,radii});
    stalk(f,nodes,radii,[sheath,green,light],{sides:fine?5:3,pattern:'stalk'});
    ranges.push([start,f.colors.length,red?'#ac9b63':'#bba969']);
    ranges.push(ribbon(f,knee,a-.43,.237,.011,j?.084:.036,.093,green,[dryLeaf,dryTip],light,fine?5:3));
    ranges.push(emergingLeaf(f,collar,a+1.18,.204+.038*j,.145,.010,light,[dryLeaf,dryTip],fine));
    if(young)compressTiller(f,first,foot,culms.at(-1));
  }
  const mesh=f.mesh(null,'Rice hill'),geometry=mesh.geometry,ripe=new Float32Array(f.colors),tone=new THREE.Color(),from=new THREE.Color(),to=new THREE.Color();
  for(const [start,end,tint] of ranges){
    if(!tint)continue;
    const fading=Array.isArray(tint);
    if(fading){from.set(tint[0]);to.set(tint[1]);}else tone.set(tint);
    for(let i=start;i<end;i+=3){
      if(fading)tone.copy(from).lerp(to,THREE.MathUtils.smoothstep((i-start)/(end-start),.48,1));
      ripe[i]=tone.r;ripe[i+1]=tone.g;ripe[i+2]=tone.b;
    }
  }
  const anchors=new Float32Array(f.positions.length/3*4);
  for(const {start,end,tip,a} of heads)for(let i=start;i<end;i+=3){
    const offset=i/3*4;tip.toArray(anchors,offset);anchors[offset+3]=a;
  }
  geometry.userData.culms=culms;
  if(part==='foliage'){
    // Author both endpoints with identical topology. Three existing shoots
    // open their leaves, while three basal buds lengthen into new tillers.
    const seed=hill(variety,'transplant',fine),p=geometry.attributes.position.array,small=seed.attributes.position;
    const delta=new Float32Array(p.length);
    for(let i=0;i<p.length;i++)delta[i]=small.array[i]-p[i];
    geometry.setAttribute('youngOffset',new THREE.BufferAttribute(delta,3));
    geometry.setAttribute('youngNormal',seed.attributes.normal);
    seed.computeBoundingBox();geometry.userData.seedlingTop=seed.boundingBox.max.y;
    for(const [j,culm] of culms.entries())culm.young=seed.userData.culms[j];
    seed.dispose();
  }
  geometry.setAttribute('headAnchor',new THREE.BufferAttribute(anchors,4));
  geometry.setAttribute('ripeColor',new THREE.BufferAttribute(ripe,3));return geometry;
}
function foliageMaterial(flow){
  const m=botanicalMaterial(gardenRain),uniforms={canopyFlow:flow,paddyTime:{value:0},paddyWind:{value:0}};
  useCropStudyTexture(m);
  const surface=m.onBeforeCompile.bind(m);
  m.onBeforeCompile=shader=>{
    surface(shader);Object.assign(shader.uniforms,uniforms);
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
${canopyWindGLSL}
uniform float paddyTime,paddyWind;
attribute vec4 riceAge;
#define paddyYoung riceAge.x
#define paddyGold riceAge.y
#define paddyHead riceAge.z
attribute vec3 youngOffset,youngNormal;
attribute vec3 ripeColor;
attribute vec4 headAnchor;
vec3 gainWeight(vec3 v,float angle){
  vec3 axis=vec3(-sin(angle),0.,cos(angle));
  float turn=.77*(1.-paddyGold),c=cos(turn);
  return v*c+cross(axis,v)*sin(turn)+axis*dot(axis,v)*(1.-c);
}`).replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
if(paddyYoung>0.)objectNormal=normalize(mix(objectNormal,youngNormal,paddyYoung));
if(headAnchor.y>0.)objectNormal=gainWeight(objectNormal,headAnchor.w);`).replace('#include <color_vertex>',`#include <color_vertex>
vColor.rgb=mix(vColor.rgb,ripeColor,paddyGold);`).replace('#include <begin_vertex>',`#include <begin_vertex>
if(paddyYoung>0.)transformed+=youngOffset*paddyYoung;
if(headAnchor.y>0.)transformed=headAnchor.xyz+paddyHead*gainWeight(transformed-headAnchor.xyz,headAnchor.w);
vec3 foot=instanceMatrix[3].xyz;
float sway=.43+.67*sin(paddyTime*1.57+foot.x*.92+foot.z*.74)+.24*sin(paddyTime*2.71+foot.z*1.53);
vec2 breeze=vec2(sway,.23*sin(paddyTime*1.27+foot.x*.61))*paddyWind*riceAge.w*transformed.y*transformed.y;
transformed.xz+=canopyBend(breeze);`);
  };
  m.customProgramCacheKey=()=> 'paddy-hills-individual-v3';
  return {material:m,uniforms};
}

export function riceHills(parent,plot,index,farm){
  const group=new THREE.Group();group.position.set(plot.x,plot.bedY+PADDY_MUD_TOP-.004,plot.z);parent.add(group);
  const flow=canopyWind('rice','meadow',farm);
  const {material,uniforms}=foliageMaterial(flow.uniform),matrix=new THREE.Object3D(),bases=[],poses=[],stages=[],bands=new Map();
  for(let i=0;i<RICE_HILLS;i++){
    const p=riceHillPose(index,i);matrix.position.set(p.x-plot.x,0,p.z-plot.z);
    matrix.scale.set(p.sx,p.sy,p.sx);matrix.rotation.y=p.turn;matrix.updateMatrix();
    bases.push(matrix.matrix.clone());poses.push(matrix.matrix.clone());
  }
  let cultivar='',averageScale=1,transformVersion=0,ageVersion=0,shelterEpoch=-1,front=[],growths=[],representative=null;
  const reflection={parent:group,count:RICE_HILLS,scale:{y:1},userData:{},geometry:null,
    getMatrixAt(i,out){out.copy(poses[i]);},traitsAt:i=>stages[i],geometryAt:i=>bands.get(stages[i]?.part)?.mesh.geometry};
  function removeBand(part){
    const band=bands.get(part);if(!band)return;band.close?.dispose();band.mesh.removeFromParent();
    band.mesh.geometry.dispose();band.mesh.dispose();bands.delete(part);
  }
  function makeBand(part){
    const mesh=new THREE.InstancedMesh(hill(cultivar,part),material,RICE_HILLS);
    mesh.name=plot.name+(part==='stubble'?' 벤 자리':' '+cultivar);mesh.receiveShadow=true;
    group.add(mesh);const close=closeRiceHills(group,mesh,()=>hill(cultivar,part,true));
    const band={mesh,close,members:[]};bands.set(part,band);return band;
  }
  function place(){
    for(const band of bands.values()){
      band.mesh.scale.y=averageScale;band.close.scale(averageScale);
      band.close.assign(band.members,front,poses,stages,transformVersion,ageVersion);
      band.mesh.userData.riceYoung=stages[band.members[0]].young;
    }
  }
  function sync(row){
    const nextCultivar=row?.varietyId??(row?.stubble?'stubble':'');
    if(cultivar!==nextCultivar){for(const part of [...bands.keys()])removeBand(part);cultivar=nextCultivar;shelterEpoch=-1;growths=[];front=[];}
    if(!cultivar){reflection.geometry=null;representative=null;return;}
    const stubble=cultivar==='stubble',g=row.growth??0;
    const next=Array.from({length:RICE_HILLS},(_,i)=>row.hills?.[i]??g);
    if(next.length===growths.length&&next.every((value,i)=>value===growths[i]))return;
    const smooth=THREE.MathUtils.smoothstep,mean=next.reduce((a,b)=>a+b,0)/next.length;
    const scale=value=>stubble?1:.922+.158*smooth(value,.18,.88);
    averageScale=scale(mean);const groups=new Map();let moved=!growths.length;
    for(let i=0;i<next.length;i++){
      const age=next[i],part=stubble?'stubble':age<PADDY_HEADING_GROWTH?'foliage':'heads';
      const relative=scale(age)/averageScale,y=bases[i].elements[5]*relative;
      if(Math.abs(y-poses[i].elements[5])>1e-8){poses[i].elements[5]=y;moved=true;}
      stages[i]={age,part,air:stages[i]?.air??1,young:part==='foliage'?1-smooth(age,0,PADDY_HEADING_GROWTH):0,
        head:part==='heads'?smooth(age,.56,.77):0,gold:part==='heads'?smooth(age,.62,.99):0};
      if(!groups.has(part))groups.set(part,[]);groups.get(part).push(i);
    }
    growths=next;if(moved)transformVersion++;ageVersion++;
    for(const part of [...bands.keys()])if(!groups.has(part))removeBand(part);
    for(const [part,members] of groups)(bands.get(part)??makeBand(part)).members=members;
    place();
    const primary=[...bands.values()].sort((a,b)=>b.members.length-a.members.length)[0];
    representative=primary.mesh;reflection.geometry=representative.geometry;reflection.scale.y=averageScale;
    reflection.userData.riceYoung=stages[primary.members[0]].young;reflection.transformVersion=transformVersion;reflection.ageVersion=ageVersion;
  }
  function inspectionAnchor(i=RICE_BANK_HILL){
    const state=stages[i],band=bands.get(state?.part);if(!band)return null;
    const mesh=band.mesh;if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    const tall=mesh.geometry.boundingBox.max.y;
    const top=THREE.MathUtils.lerp(tall,mesh.geometry.userData.seedlingTop??tall,state.young);
    const at=new THREE.Vector3(0,top,0).applyMatrix4(poses[i]);mesh.localToWorld(at);at.y+=.06;return at;
  }
  function photoPart(i=RICE_BANK_HILL,fine=true){
    const state=stages[i],band=bands.get(state?.part);if(!band||state.part==='stubble')return null;
    const mesh=fine?band.close.detailed():band.close.displayed(i);
    const {headAnchor:anchor,youngOffset:young}=mesh.geometry.attributes,seat=new THREE.Vector3(),axis=new THREE.Vector3();
    const turn=.77*(1-state.gold),instance=poses[i],mat=instance.elements,bend=canopyLocalBend(mesh,instance,flow.uniform);
    function pose(j,v){
      if(young)v.addScaledVector(seat.fromBufferAttribute(young,j),state.young);
      if(anchor.getY(j)>0){
        seat.fromBufferAttribute(anchor,j);const a=anchor.getW(j);axis.set(-Math.sin(a),0,Math.cos(a));
        v.sub(seat).applyAxisAngle(axis,turn).multiplyScalar(state.head).add(seat);
      }
      const wind=uniforms.paddyWind.value*(state.air??1);
      if(wind){
        const t=uniforms.paddyTime.value,x=mat[12],z=mat[14];
        const gain=wind*v.y*v.y;
        bend(v,gain*(.43+.67*Math.sin(t*1.57+x*.92+z*.74)+.24*Math.sin(t*2.71+z*1.53)),gain*.23*Math.sin(t*1.27+x*.61));
      }
    }
    return {mesh,instance,pose,highlightMeshes:band.close.meshes(),poseKey:state.age,plantId:i};
  }
  function frameCamera(camera,height){
    if(!cultivar||cultivar==='stubble')return;
    const next=nearRiceIndices(group,poses,averageScale,camera,height,front);
    if(next.length===front.length&&next.every(i=>front.includes(i)))return;
    front=next;place();
  }
  return {sync,inspectionAnchor,photoPart,frameCamera,get reflectionMesh(){return representative?reflection:null;},
    update(t,wind,conditions){
      flow.update(conditions);
      if(shelterEpoch!==flow.epoch&&cultivar&&cultivar!=='stubble'){
        shelterEpoch=flow.epoch;
        let changed=false;
        for(const [hill,stage] of stages.entries()){
          const air=flow.exposure({kind:'rice',regionId:'meadow',slot:index,hill});
          if(stage.air!==air){stage.air=air;changed=true;}
        }
        if(changed){ageVersion++;place();}
      }
      uniforms.paddyTime.value=t+index*1.3;uniforms.paddyWind.value=wind;
    },
    dispose(){for(const part of [...bands.keys()])removeBand(part);group.removeFromParent();material.dispose();}};
}

export function makeRiceSheaf(varietyId){
  if(varietyId!=='yeoul'&&varietyId!=='noeul')throw new RangeError('Unknown rice variety: '+varietyId);
  const red=varietyId==='noeul',form=new BotanicalForm(),ranges=[],tint=new THREE.Color();
  const bottom=point(0,-.090,-.032),heads=[point(-.028,.090,.038),point(.025,.115,.031),point(.006,.087,-.010)];
  for(const [i,top] of heads.entries()){
    form.stem(bottom.clone().add(point(i*.002,.003*i,0)),top,.0046,.0034,red?'#b49b67':'#ceb978',5);
    panicle(form,top,.54+i*1.93,red,ranges,i!==1,false,true);
  }
  for(const [from,to,color] of ranges){
    tint.set(color);
    for(let i=from;i<to;i+=3){form.colors[i]=tint.r;form.colors[i+1]=tint.g;form.colors[i+2]=tint.b;}
  }
  const material=botanicalMaterial(),geometry=form.mesh(material,'손에 든 벼 이삭').geometry;
  geometry.computeBoundingBox();
  const size=geometry.boundingBox.getSize(new THREE.Vector3()),center=geometry.boundingBox.getCenter(new THREE.Vector3());
  const scale=.24/Math.max(size.x,size.y,size.z);
  geometry.translate(-center.x,-center.y,-center.z);geometry.scale(scale,scale,scale);
  return {geometry,material};
}
