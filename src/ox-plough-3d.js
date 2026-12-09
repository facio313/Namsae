import * as THREE from 'three';
import {Form,makeMaterial,point} from './model-form.js';

const brown='#ad7245',wheat='#b98252',shade='#865635',hair='#69432c',hoof='#494238';
const wood='#936e46',endgrain='#b99361',rope='#ccad70',iron='#565853';
const up=point(0,1,0);

// Elliptical cross-sections follow the spine. Wider upper shoulders and a low
// brisket give the animal its weight without turning the torso into a single oval.
function hide(form,sections){
  const bands=18,ring=[];
  for(const [z,y,width,back,belly] of sections){
    const vertices=[];
    for(let i=0;i<bands;i++){
      const a=i/bands*Math.PI*2,cs=Math.cos(a),sn=Math.sin(a);
      vertices.push(point(cs*width*(1+.05*sn),y+sn*(sn>=0?back:belly),z));
    }
    ring.push(vertices);
  }
  const geometry=new THREE.BufferGeometry(),positions=[],colours=[],indices=[];
  const rgb=new THREE.Color(),c1=new THREE.Color(wheat),c2=new THREE.Color(shade);
  for(const [j,vertices] of ring.entries())for(const [i,p] of vertices.entries()){
    positions.push(p.x,p.y,p.z);
    const side=Math.sin(i/bands*Math.PI*2);
    rgb.copy(c1).lerp(c2,.25-.21*side+.065*Math.cos(j*.83+i*.73));colours.push(rgb.r,rgb.g,rgb.b);
    if(j+1<ring.length){
      const a=j*bands+i,b=j*bands+(i+1)%bands;
      indices.push(a,b,b+bands,a,b+bands,a+bands);
    }
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  return new THREE.Mesh(geometry,form);
}

function curved(form,nodes,radii,tints){
  for(let i=1;i<nodes.length;i++){
    form.stem(nodes[i-1],nodes[i],radii[i-1],radii[i],tints[i-1]??tints[0],8);
  }
}
function bullHead(material){
  const group=new THREE.Group(),f=new Form();group.name='낮춘 한우 머리와 짧은 뿔';
  const skin=hide(material,[[-.12,.03,.10,.15,.15],[0,.03,.243,.23,.20],[.13,.015,.225,.21,.18],
    [.28,-.065,.178,.17,.12],[.41,-.12,.15,.12,.084],[.48,-.12,.12,.07,.055]]);
  group.add(skin);
  f.oval(point(0,-.105,.425),point(.173,.092,.108),'#c6a382',[-.24,0,0]);
  f.oval(point(0,-.132,.491),point(.147,.068,.056),'#9b8069',[-.18,0,0]);
  for(const s of [-1,1]){
    f.oval(point(s*.074,-.122,.535),point(.038,.015,.010),'#51463a',[0,s*.12,s*.16]);
    f.oval(point(s*.208,.064,.134),point(.035,.047,.055),'#79502f',[0,0,-s*.12]);
    f.oval(point(s*.233,.066,.146),point(.014,.029,.035),'#211e19',[0,0,s*.06]);
    f.oval(point(s*.244,.078,.158),point(.004,.006,.007),'#ede1bd');
    f.oval(point(s*.299,.105,-.055),point(.164,.060,.073),brown,[.15,s*.33,s*.29]);
    f.oval(point(s*.335,.104,-.018),point(.099,.027,.049),'#9b694c',[.12,s*.42,s*.29]);
    curved(f,[point(s*.14,.176,-.052),point(s*.205,.25,-.063),point(s*.286,.313,-.091),point(s*.328,.38,-.111),
      point(s*.324,.440,-.100)],[.062,.050,.033,.016,.003],['#c6ae80','#ddc99e','#c5b082','#7d7157']);
  }
  f.oval(point(0,.197,.029),point(.132,.058,.105),hair);
  group.add(f.mesh(material,'눈 · 코 · 귀 · 뿔'));return group;
}
function link(material,r1,r2,tone,name){
  const f=new Form();f.stem(point(0,0,0),point(0,1,0),r1,r2,tone,9);
  const mesh=f.mesh(material,name);return mesh;
}
const direction=point(0,0,0);
function between(mesh,a,b){
  direction.subVectors(b,a);mesh.position.copy(a);mesh.scale.y=direction.length();mesh.quaternion.setFromUnitVectors(up,direction.normalize());
}

function oxLeg(material,side,fore){
  const group=new THREE.Group(),joints=[point(0,0,0),point(0,0,0),point(0,0,0),point(0,0,0)];
  group.name=(side<0?'왼쪽 ':'오른쪽 ')+(fore?'앞다리':'뒷다리');
  const upper=link(material,fore?.114:.168,fore?.081:.095,brown,'위다리'),lower=link(material,fore?.081:.095,.041,shade,'아랫다리');
  const wrist=link(material,.046,.071,shade,'발목');
  const f=new Form();for(const s of [-1,1])f.oval(point(s*.030,.04,.021),point(.034,.043,.077),hoof,[.15,s*.10,0]);
  const foot=f.mesh(material,'갈라진 굽');group.add(upper,lower,wrist,foot);
  return {group,side,fore,set(step,lift,groundLocal,pulse){
    const x=side*(fore?.225:.245),z=fore?.585:-.62;
    const end=groundLocal(x,z+step)+lift;
    joints[0].set(x,fore?.94:.99,z);
    joints[1].set(x+side*.015,.53+pulse+(fore?step*.12:0),z+(fore?-.014:-.135)+step*.27);
    joints[2].set(x+side*.022,end+.18,z+step-.044);
    joints[3].set(x+side*.022,end+.059,z+step);
    between(upper,joints[0],joints[1]);between(lower,joints[1],joints[2]);between(wrist,joints[2],joints[3]);
    foot.position.set(joints[3].x,end+.003,joints[3].z);
  }};
}

function ploughHead(material){
  const f=new Form();
  // Bottom of the forward-pointing iron share is the ground reference.
  const nose=point(0,-.044,.25),edgeL=point(-.17,.004,-.20),edgeR=point(.15,.008,-.23);
  const bevel=point(-.018,.101,-.094);
  f.triangle(nose,bevel,edgeL,iron);f.triangle(nose,edgeR,bevel,'#73776e');
  f.triangle(edgeL,bevel,edgeR,'#565752');f.triangle(nose,edgeL,edgeR,'#40413b');
  f.triangle(edgeR,bevel,point(-.255,.27,-.28),'#706f62');f.triangle(point(-.255,.27,-.28),bevel,point(-.095,.23,-.23),'#828071');
  curved(f,[point(0,.052,.056),point(0,.095,-.25),point(0,.22,-.59),point(0,.60,-.83),point(0,.95,-.90)],
    [.060,.067,.060,.049,.034],[wood,wood,wood,endgrain]);
  f.stem(point(0,.94,-.89),point(0,.98,-1.07),.042,.04,endgrain);
  return f.mesh(material,'쟁깃날 · 흙을 뒤집는 볏 · 손잡이');
}

export function createOxPlough(){
  const object=new THREE.Group(),material=makeMaterial();object.name='호리쟁기를 끄는 황갈색 일소';
  const body=new THREE.Group(),torso=hide(material,[[-.93,1.03,.015,.02,.02],[-.86,1.01,.235,.23,.32],
    [-.70,1.005,.329,.305,.39],[-.49,1.0,.354,.313,.425],[-.19,.99,.375,.30,.435],
    [.16,.995,.372,.318,.423],[.45,1.015,.331,.335,.437],[.63,1.032,.304,.347,.411],
    [.80,1.06,.246,.253,.297],[.956,1.09,.185,.142,.232],[1.08,1.096,.115,.103,.12]]);
  torso.name='어깨와 갈비 · 배와 엉덩이';body.add(torso);
  const head=bullHead(material);head.position.set(0,1.13,1.018);head.rotation.x=.10;body.add(head);
  const f=new Form();
  f.oval(point(0,.936,.89),point(.13,.212,.16),brown,[-.22,0,0]);
  for(const s of [-1,1]){
    f.oval(point(s*.20,.9,.57),point(.139,.242,.185),brown,[-.16,0,0]);
    f.oval(point(s*.202,.90,-.62),point(.155,.283,.231),wheat,[.15,0,0]);
  }
  curved(f,[point(0,1.257,-.78),point(-.088,1.15,-.96),point(-.155,.91,-1.046),point(-.213,.66,-1.07),point(-.274,.46,-1.07)],
    [.054,.043,.029,.022,.024],[brown,brown,shade,hair]);
  f.oval(point(-.274,.444,-1.082),point(.047,.114,.049),hair,[-.06,0,-.17]);
  const yoke=point(0,1.37,.72);
  for(const s of [-1,1]){
    curved(f,[yoke,point(s*.21,1.316,.727),point(s*.346,1.19,.719),point(s*.394,1.048,.714)],
      [.047,.048,.040,.037],[endgrain,wood,wood]);
    f.oval(point(s*.394,1.055,.714),point(.046,.051,.045),'#6a553a');
    curved(f,[point(s*.38,1.08,.728),point(s*.234,.925,.80),point(0,.864,.815)],[.015,.015,.013],[rope]);
  }
  body.add(f.mesh(material,'굽은 나무 멍에와 목끈 · 한우 꼬리'));
  const legs=[oxLeg(material,-1,true),oxLeg(material,1,true),oxLeg(material,-1,false),oxLeg(material,1,false)];
  object.add(body,...legs.map(l=>l.group));
  const headpiece=ploughHead(material),beam=link(material,.035,.056,wood,'봇줄을 받는 쟁기 성에');
  const traces=[-1,1].map(s=>[link(material,.014,.014,rope,'멍에 봇줄'),link(material,.014,.014,rope,'봇줄 끝')]);
  const brace=link(material,.026,.032,'#977249','성에와 쟁기 술을 잇는 한마루');
  object.add(headpiece,beam,brace,...traces.flat());
  const contacts=[];
  function setPose({x,z,heading,distance=0,working=true,walking=true},floor){
    const cos=Math.cos(heading),sin=Math.sin(heading),base=floor(x,z);
    const localFloor=(lx,lz)=>floor(x+cos*lx+sin*lz,z-sin*lx+cos*lz)-base;
    object.position.set(x,base,z);object.rotation.y=heading;
    const pitch=-Math.atan2(localFloor(0,.65)-localFloor(0,-.65),1.30);
    body.rotation.x=pitch;const roll=Math.atan2(localFloor(.26,0)-localFloor(-.26,0),.52);
    body.rotation.z=roll;body.position.y=(localFloor(0,.65)+localFloor(0,-.65))*.5;
    const cycle=distance/1.10;contacts.length=0;
    for(const [i,l] of legs.entries()){
      const phase=(cycle+[.0,.5,.77,.27][i])%1;
      const step=walking?(phase<.7?.23-.46*phase/.7:-.23+.46*(phase-.7)/.3):0;
      const lift=walking&&phase>=.7?.095*Math.sin(Math.PI*(phase-.7)/.3):0;
      l.set(step,lift,localFloor,lift*.12);contacts.push(lift);
    }
    const shoeZ=-2.035,shoeY=localFloor(0,shoeZ+.25)+(working?0:.34);
    headpiece.position.set(0,shoeY,shoeZ);headpiece.rotation.x=working?0:.55;
    const onPlough=(y,z)=>point(0,y,z).applyEuler(headpiece.rotation).add(headpiece.position);
    const hitch=point(0,localFloor(0,-1.13)+.585+(working?0:.07),-1.18);
    const heel=onPlough(.19,-.41);
    between(beam,hitch,heel);between(brace,onPlough(.59,-.83),heel.clone().lerp(hitch,.26));
    for(const [i,s] of [-1,1].entries()){
      const yokePoint=point(s*.394,1.055,.714).applyEuler(body.rotation).add(body.position);
      const middle=point(s*.409,localFloor(s*.409,-.69)+.80,-.69);
      between(traces[i][0],yokePoint,middle);between(traces[i][1],middle,hitch);
    }
    const tip=onPlough(-.044,.25);
    return {hoofLift:[...contacts],bladeY:base+tip.y,bladeGround:base+localFloor(tip.x,tip.z)};
  }
  return {object,setPose,dispose(){object.traverse(o=>o.geometry?.dispose());material.dispose();}};
}
