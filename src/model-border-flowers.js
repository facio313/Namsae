import * as THREE from 'three';
import {Form,point,randomSource} from './model-form.js';
import {BORDER_CROWNS,borderCrownPose} from './border-layout.js';

const TAU=Math.PI*2,up=point(0,1,0);
const foliage={
  daisy:['#739654','#557749','#92aa63'],
  pink:['#78977b','#59806d','#9ead8b'],
  gentian:['#5f875c','#406b56','#83a471'],
};

export function makeFlowerTrough(material){
  const f=new Form();
  // The shallow trough fits into the last 21 cm of the soil bed.
  for(const side of [-1,1]){
    f.box(point(side*.095,.032,0),point(.018,.069,1.72),side<0?'#9d805b':'#9a7954');
    f.box(point(0,.032,side*.854),point(.204,.069,.023),'#a68a63');
    for(const z of [-.61,.61]){
      f.box(point(side*.098,.035,z),point(.022,.072,.040),'#776a50');
      f.rock(point(side*.110,.048,z),point(.004,.006,.006),'#c2aa7a');
    }
  }
  f.box(point(0,.032,0),point(.176,.046,1.695),'#695743');
  const r=randomSource(2391);
  for(let i=0;i<28;i++)f.rock(point((r()-.5)*.159,.056,(r()-.5)*1.64),point(.008+r()*.011,.002+r()*.003,.009),i%3?'#79624a':'#957c5e');
  return f.mesh(material,'Larch edging and planting soil');
}

function leafFan(f,species,origin,growth,rotation,count=5,dry=false){
  const colors=dry?['#939264','#8d7b54','#aaa079']:foliage[species];
  for(let i=0;i<count;i++){
    const a=rotation+i*2.39996;
    const length=growth*(species==='pink'?.111:species==='gentian'?.094:.082);
    const width=growth*(species==='pink'?.010:species==='gentian'?.025:.018);
    f.leaf(origin,a,length,width,growth*(.029+.018*(i%3)),colors[i%3],{arch:species==='pink'?.11:.32,curl:.006,narrow:species==='pink'});
    if(species==='daisy' && count>=4 && !dry){
      const p=origin.clone().add(point(Math.cos(a)*length*.46,growth*.030,Math.sin(a)*length*.46));
      for(const sign of [-1,1])f.leaf(p,a+sign*.77,length*.46,width*.70,growth*.016,colors[i%3],{arch:.12,narrow:true});
    }
  }
}

// A detached, tilted flowering head lets petals face the light at differing
// angles while the returned landing point still sits on the actual disk.
function flowerPlane(center,tiltX,tiltZ){
  const normal=point(tiltX,1,tiltZ).normalize();
  const q=new THREE.Quaternion().setFromUnitVectors(up,normal);
  const at=(x,y,z)=>point(x,y,z).applyQuaternion(q).add(center);
  const ray=(a,r,y,side=0)=>at(Math.cos(a)*r-Math.sin(a)*side,y,Math.sin(a)*r+Math.cos(a)*side);
  return {normal,q,at,ray};
}

function daisy(f,c,p,size,phase){
  const n=16,white=['#fff3d9','#ece8dd','#f3e8de'];
  for(let i=0;i<n;i++){
    const a=phase+TAU*i/n,len=(.083+.005*Math.sin(i*2.71))*size,w=.0125*size;
    const base=p.ray(a,.016*size,-.003*size),spine=p.ray(a,len*.70,-.001*size);
    const l=p.ray(a,len*.66,-.004*size,-w),r=p.ray(a,len*.65,-.004*size,w);
    const ltip=p.ray(a,len,.008*size,-w*.48),tip=p.ray(a,len+.003*size,.007*size),rtip=p.ray(a,len,.008*size,w*.48);
    const ivory=white[i%3];
    f.triangle(base,l,spine,ivory);f.triangle(base,spine,r,'#eee4d6');
    f.triangle(l,ltip,spine,ivory);f.triangle(ltip,tip,spine,ivory);
    f.triangle(tip,rtip,spine,'#f4ebdc');f.triangle(rtip,r,spine,'#f4ebdc');
  }
  f.oval(c,point(.025*size,.011*size,.025*size),'#d3a13e',p.q);
  for(let j=0;j<7;j++){
    const a=phase+j*2.399,r=(j===0?0:.013)*size;
    f.rock(p.ray(a,r,.008*size),point(.006*size,.004*size,.006*size),j%2?'#efc24e':'#f1d778');
  }
  return p.at(0,.013*size,0);
}

function pink(f,c,p,size,phase){
  const n=5,colors=['#de83a0','#e58fa5','#db789b'];
  for(let i=0;i<n;i++){
    const a=phase+i*TAU/n,l=.082*size,w=.039*size;
    const base=p.ray(a,.008*size,.001*size),center=p.ray(a,.045*size,.007*size);
    const left=p.ray(a,l*.52,.003*size,-w*.67),right=p.ray(a,l*.52,.003*size,w*.67);
    f.triangle(base,left,center,'#c56486');f.triangle(base,center,right,'#ce6e8d');
    let prev=left;
    // The five lobes each end in four distinct teeth.
    for(let j=0;j<=6;j++){
      const side=(j-3)*w/3;
      const outer=p.ray(a,l*(j%2?.85:1)-Math.abs(j-3)*.0025*size,.010*size,side);
      f.triangle(prev,outer,center,colors[(i+(j>3?1:0))%3]);prev=outer;
    }
    f.triangle(prev,right,center,colors[(i+1)%3]);
    f.triangle(p.ray(a,.025*size,.006*size),p.ray(a,.057*size,.009*size,-.002*size),
      p.ray(a,.038*size,.008*size,.003*size),'#e9a2b1');
  }
  f.rock(c,point(.013*size,.006*size,.013*size),'#b4577e',true,p.q);
  for(let i=0;i<3;i++)f.rock(p.ray(phase+i*2.1,.006*size,.006*size),point(.003,.003,.003),'#e6c98d');
  return p.at(0,.008*size,0);
}

function gentian(f,c,p,size,phase){
  const n=5,side=['#6475b9','#6c7fbf','#7589c4','#7384c1','#6374b3'];
  const throat=p.at(0,-.041*size,0);
  for(let i=0;i<n;i++){
    const a=phase+i*TAU/n,b=a+TAU/n,mid=(a+b)/2;
    const angles=[a,mid,b],lo=[],middle=[],lip=[];
    for(let j=0;j<3;j++){
      lo.push(p.ray(angles[j],.013*size,-.080*size));
      middle.push(p.ray(angles[j],(j===1?.032:.029)*size,-.035*size));
      lip.push(p.ray(angles[j],(j===1?.044:.037)*size,(j===1?0:-.002)*size));
    }
    for(let j=0;j<2;j++){
      f.triangle(lo[j],lo[j+1],middle[j+1],side[i]);f.triangle(lo[j],middle[j+1],middle[j],side[i]);
      f.triangle(middle[j],middle[j+1],lip[j+1],side[i]);f.triangle(middle[j],lip[j+1],lip[j],j?'#7b88c7':side[i]);
      f.triangle(throat,lip[j],lip[j+1],j?'#585b99':'#646ba6');
    }
    const tip=p.ray(mid,.055*size,.022*size),fold=p.ray(mid,.049*size,.010*size);
    f.triangle(lip[0],lip[1],fold,'#8d94cc');f.triangle(lip[0],fold,tip,'#9da4d5');
    f.triangle(lip[1],lip[2],fold,'#828ac7');f.triangle(fold,lip[2],tip,'#8d93ce');
    f.triangle(middle[1],p.ray(mid+.034,.041*size,-.003*size),p.ray(mid-.031,.042*size,-.004*size),'#a1acd4');
  }
  const pistil=p.at(0,-.006*size,0);
  f.stem(throat,pistil,.003,.003,'#c4baa6',6);
  for(const side of [-1,1])f.rock(p.at(side*.0025*size,-.004*size,0),point(.003,.003,.003),'#ded3ad');
  return p.at(0,.002*size,0);
}

const blooms={daisy,pink,gentian};
function flower(f,species,head,stage,size,phase,tiltX,tiltZ){
  const p=flowerPlane(head,tiltX,tiltZ),color=foliage[species][1];
  const base=p.at(0,species==='gentian'?-.09*size:species==='pink'?-.037*size:-.014*size,0);
  const collar=species==='gentian'?-.060:species==='pink'?-.008:-.004;
  f.stem(base,p.at(0,collar*size,0),.009*size,(species==='gentian'?.015:species==='pink'?.009:.019)*size,color,7);
  if(stage==='bud'){
    const rad=species==='daisy'?.026:species==='pink'?.016:.020;
    const height=species==='daisy'?.025:species==='pink'?.039:.047;
    f.oval(head,point(rad*size,height*size,rad*size),color,p.q);
    f.rock(p.at(0,height*.48*size,0),point(rad*.81*size,height*.63*size,rad*.81*size),
      {daisy:'#dfdfbc',pink:'#d8869a',gentian:'#706f9b'}[species],true,p.q);
    return null;
  }
  return blooms[species](f,head,p,size,phase);
}

function winterCrown(f,species,root,angle,height,index){
  leafFan(f,species,root,.72,angle,species==='pink'?7:4,true);
  if(species==='pink' && index%2)return;
  const p=root.clone().add(point(Math.cos(angle)*.020,height*(species==='gentian'?.47:.40),Math.sin(angle)*.042));
  f.stem(root,p,.0065,.0035,'#877153',6);
  f.rock(p,point(species==='daisy'?.017:.010,species==='daisy'?.010:.023,.011),species==='gentian'?'#745f58':'#a28a61',true);
}

export function makeBorderPlant(species,stageOrStages,index,material,rootPositions=null){
  const f=new Form(),centers=[],centerCrowns=[],crowns=[];
  const vertex=()=>f.positions.length/3;
  const span=(list,from)=>{if(vertex()>from)list.push([from,vertex()]);};
  for(let i=0;i<(rootPositions?.length??BORDER_CROWNS);i++){
    const pose=borderCrownPose(index,i,species);
    const {angle,height,tiltX,tiltZ,headSize,bendX,bendZ}=pose,{x,z}=rootPositions?.[i]??pose;
    const stage=Array.isArray(stageOrStages)?stageOrStages[i]:stageOrStages,root=point(x,0,z);
    const crown={root,stage,range:[vertex()],leaves:[],flowers:[]};crowns.push(crown);
    if(i)crowns[i-1].range.push(vertex());
    if(stage==='dormant'){winterCrown(f,species,root,angle,height,i);continue;}
    if(stage==='sprout'){
      const tip=point(x,.033,z);
      f.stem(root,tip,.0048,.0035,foliage[species][1],5);const from=vertex();
      for(const side of [0,Math.PI]){
        f.leaf(tip,angle+side,.054,species==='pink'?.010:.017,.033,'#9eb565',{arch:.20});
      }
      f.leaf(tip,angle+1.64,.027,.009,.047,foliage[species][2]);span(crown.leaves,from);
      continue;
    }
    const vegetative=stage==='leaf';
    const seat=root.clone().add(point(0,.009,0)),fan=vertex();
    leafFan(f,species,seat,vegetative?.90:1,angle,species==='pink'?9:6);span(crown.leaves,fan);
    const h=height*(vegetative?.40:stage==='bud'?.83:1);
    const middle=point(x+bendX*.35,h*.48,z+bendZ*.23);
    const top=point(x+bendX,h,z+bendZ);
    f.stem(root,middle,.0074,.0058,foliage[species][1],6);
    f.stem(middle,top,.0058,.0044,foliage[species][0],6);
    const upperLeaves=vertex();
    for(let j=0;j<(species==='gentian'?3:2);j++){
      const at=root.clone().lerp(top,.30+j*.17);
      for(const side of [0,Math.PI])f.leaf(at,angle+j*.88+side,(species==='pink'?.073:.071)*(1-j*.15),
        species==='pink'?.007:species==='gentian'?.018:.013,.026,foliage[species][j%3],{arch:.25,narrow:species==='pink'});
    }
    span(crown.leaves,upperLeaves);if(vegetative)continue;
    const firstHead=vertex();
    const landing=flower(f,species,top,stage,headSize,angle,tiltX,tiltZ);
    span(crown.flowers,firstHead);if(landing){centers.push(landing);centerCrowns.push(i);}
    if(i%2===1){
      const sign=i%4===1?1:-1;
      const second=top.clone().add(point(-bendX*.64,-.039,sign*.064));
      f.stem(middle,second,.0046,.0038,foliage[species][0],5);
      const nextHead=vertex();
      const q=flower(f,species,second,stage,headSize*.79,angle+1.4,-tiltX*.8,tiltZ+sign*.24);
      span(crown.flowers,nextHead);if(q){centers.push(q);centerCrowns.push(i);}
    }
  }
  crowns.at(-1).range.push(vertex());
  return {mesh:f.mesh(material,species+' / '+(Array.isArray(stageOrStages)?stageOrStages.join(','):stageOrStages)),centers,centerCrowns,crowns};

}

export {flower as borderFlowerHead};

export function irisFlowerHead(form,head,angle,wilted=false){
  for(let j=0;j<3;j++){
    const turn=angle+j*TAU/3;
    // A yellow signal sits on each hanging fall of the iris.
    form.leaf(head,turn,wilted?.074:.128,wilted?.026:.045,wilted?-.102:-.054,wilted?'#89758a':'#905eaa',{arch:.31,curl:.01});
    form.leaf(head.clone().add(point(0,.004,0)),turn,wilted?.035:.060,.008,wilted?-.040:.003,wilted?'#ae967c':'#dec273',{arch:.28});
    form.leaf(head,turn+Math.PI/3,.051,.019,wilted?-.066:.059,wilted?'#998399':'#a577b5',{arch:.17});
  }
}
