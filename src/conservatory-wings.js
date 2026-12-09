import {gardenText,paintGardenTexture} from './garden-lettering.js';
import * as THREE from 'three';
import {exhibitHabitat} from './conservatory-habitat.js';
import {livingSoil} from './conservatory-earth.js';
import {roomPart} from './cottage-shell.js';
import {randomSource} from './model-form.js';
import {makeBorderPlant} from './model-border-flowers.js';
import {PLOT_X,PLOT_Z} from './conservatory-layout.js';

const moss=['#6d874e','#859962','#a4ac71'],sea=['#a8a66e','#90a376','#779172'];
const granite=['#8b948e','#a2a69a','#9b9f91','#8f998f'],cedar='#916f50',brass='#bb995c';
export {PLOT_X,PLOT_Z};
function tuft(m,x,y,z,hue,size,seed){
  for(let k=0;k<7;k++){
    const a=seed+k*2.39,r=size*(.33+(k*23%11)/19);
    m.leaf(x+.028*Math.cos(a),y,z+.028*Math.sin(a),a,r,.035+size*.055,size*(.43+(k*3%5)*.10),hue[k%hue.length]);
  }
}
function plantMarkers(m,w){
  for(const x of PLOT_X){
    // A short glazed marker sits behind each growing specimen.
    m.box(x+.50,w.soil+.092,PLOT_Z-.30,.018,.196,.020,cedar);
    m.box(x+.50,w.soil+.169,PLOT_Z-.29,.136,.069,.026,'#dacda8',[.09,0,-.04]);
    m.box(x+.50,w.soil+.173,PLOT_Z-.272,.077,.011,.008,w.accent);
  }
}
function fern(m,x,y,z,height,angle){
  for(let j=0;j<6;j++){
    const a=angle+j*1.05,h=height*(.64+(j*7%5)*.086),r=h*.81,dx=Math.cos(a),dz=Math.sin(a);
    m.stem([x,y,z],[x+dx*r,y+h*.72,z+dz*r],.011,.006,'#5f8652',5);
    for(let k=1;k<=5;k++){
      const t=k/6,w=h*.23*Math.sin(t*Math.PI)**.65;
      for(const side of [-1,1])m.leaf(x+dx*r*t,y+h*t*.72,z+dz*r*t,a+side*1.15,w,.039,h*.077,
        j%3===0?'#86a365':side<0?'#69965d':'#789955');
    }
  }
}
function spring(m,w){
  for(let i=0;i<5;i++){
    const x=.46+i*.21,z=-.69+.24*Math.sin(i*.72);
    m.stone(x,.44,z,.29,.21+i*.055,.27,granite[i%4],[0,i,0]);
    m.stone(x,.50+i*.078,z,.25,.13,.22,moss[i%3]);
  }
  for(const [x,z,h] of [[-1.62,-.86,.49],[-1.49,-.39,.38],[1.42,-.73,.65],[1.64,-.51,.54],[.80,-.96,.42]]){
    tuft(m,x,.38,z,moss,h,x*3);
    for(let i=0;i<3;i++){
      const a=i*2.1+x,xx=x+.094*Math.cos(a),zz=z+.085*Math.sin(a),y=.39+h*(.7+i*.15);
      m.stem([x,.38,z],[xx,y,zz],.014,.009,'#7a8958',6);
      m.stem([xx,y-.015,zz],[xx+.007,y+.091,zz],.026,.027,'#846a45',6);
    }
  }
  fern(m,-1.62,.38,-.68,.49,1);fern(m,1.50,.38,-.57,.64,2);
}
function sand(m,w){
  const rnd=randomSource(379);
  // Driftwood fence holds the back of the dunes; gaps show the gravel.
  for(let i=0;i<16;i++){
    const x=-1.85+i*.246,z=-1.07+.04*Math.sin(i*.43),h=.29+(i*31%11)*.018;
    m.stem([x,.14,z],[x+.043*Math.sin(i),h,z],.085,.073,i%3?'#a28d70':'#b49c78',7);
  }
  for(const [x,z,s] of [[-1.29,-.69,.52],[.67,-.74,.80],[1.49,-.84,.48],[-.31,-.88,.59]])
    m.ball(x,.264,z,s,.10+s*.15,s*.51,'#dcc49b');
  for(let i=0;i<28;i++){const x=-1.71+rnd()*3.4,z=-.96+rnd()*.62;
    m.stone(x,.315+rnd()*.028,z,.028+rnd()*.061,.018+rnd()*.036,.034+rnd()*.044,i%2?'#b9aa8e':'#beb49c',[0,i,0]);}
  for(const [x,z,sz] of [[.82,-.77,.53],[1.46,-.61,.46],[-1.72,-.78,.41],[-.38,-.89,.28]])
    tuft(m,x,.337,z,sea,sz,x*2.5);
  m.stem([-.07,.357,-.58],[.52,.450,-.92],.069,.046,'#ae977a',8);
  m.stem([.24,.397,-.75],[.22,.558,-.89],.039,.024,'#b8a384',7);
  for(let j=0;j<3;j++){
    const x=-1.54+j*.18,z=-.25-j*.065;
    for(let i=0;i<7;i++){const a=.13+i*.38,b=a+.38;
      m.tri([x,.314,z],[x+.12*Math.cos(a),.325+.025*Math.sin(a),z+.11*Math.sin(a)],
        [x+.12*Math.cos(b),.325+.025*Math.sin(b),z+.11*Math.sin(b)],i%2?'#d2a996':'#dfc1a6');}
  }
  for(const [x,z,h] of [[1.36,-.84,.71],[.88,-.74,.60],[-1.65,-.93,.49]]){
    for(let k=0;k<5;k++){const d=(k-2)*.065,y=.33+h*(.82+k*.075);
      m.stem([x,.33,z],[x+d,y,z+.06*Math.cos(k)],.012,.007,'#8e9767',5);
      m.stem([x+d,y-.025,z+.06*Math.cos(k)],[x+d*1.30,y+.097,z+.08*Math.cos(k)],.027,.012,'#c3b483',7);}
  }
}
function rocks(m,w){
  for(let i=0;i<7;i++){const xx=-1.66+i*.54;
    tuft(m,xx,.589,-.50-(i%2)*.33,['#80907b','#8f9b78','#9a9d83'],.24,i);}

}
function labelPlate(m,w){
  m.stem([1.51,.11,1.18],[1.51,.76,1.19],.058,.045,cedar,9);
  m.box(1.51,.80,1.19,.80,.29,.063,'#5a6b60',[0,0,-.018]);
  for(const s of [-1,1])m.ball(1.51+s*.352,.80,1.228,.018,.018,.009,brass);
  m.box(1.51,.928,1.223,.69,.011,.007,brass);
}
export function paperLabel(text,subtitle,width=.66,height=.22){
  if(typeof document==='undefined')return null;
  const canvas=document.createElement('canvas');canvas.width=396;canvas.height=132;
  const ctx=canvas.getContext('2d');if(!ctx)return null;
  const texture=new THREE.CanvasTexture(canvas);texture.userData.conservatoryLabel=true;texture.colorSpace=THREE.SRGBColorSpace;
  paintGardenTexture(texture,()=>{
    ctx.clearRect(0,0,396,132);ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#eee5c8';ctx.font='700 64px '+gardenText;ctx.fillText(text,198,51,376);
    ctx.fillStyle='#d3c49a';ctx.font='500 25px '+gardenText;ctx.fillText(subtitle,198,101,372);
  });
  const material=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false});
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(width,height),material);
  mesh.name='Enamel lettering – '+text;return mesh;
}
export function buildWing(w,material){
  const object=new THREE.Group();object.name=w.name;object.position.set(w.x,0,w.z);object.rotation.y=w.angle;
  const landscape=roomPart(material,w.name+' landscape',m=>{
    ({meadow:spring,coast:sand,highland:rocks})[w.id](m,w);labelPlate(m,w);
  });
  const water=exhibitHabitat(object,w);
  const soilMesh=livingSoil(w),soilMaterial=soilMesh.material;
  object.add(roomPart(material,w.name+' 품종표',m=>plantMarkers(m,w)));
  soilMesh.castShadow=false;object.add(landscape,soilMesh);
  const label=paperLabel(w.name,{meadow:'FRESHWATER',coast:'LITTORAL',highland:'ALPINE'}[w.id]);
  if(label){label.position.set(1.51,.796,1.227);object.add(label);}
  const blooms=makeBorderPlant({meadow:'daisy',coast:'pink',highland:'gentian'}[w.id],'bloom',3,material).mesh;
  blooms.position.set(w.id==='meadow'?-1.12:.85,w.soil+.015,-.78);blooms.scale.set(.82,.92,.70);object.add(blooms);
  return {object,blooms,soilMaterial,water};
}
