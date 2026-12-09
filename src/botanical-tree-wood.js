import {Color,QuadraticBezierCurve3} from 'three';
import {point} from './model-form.js';
import {stalk} from './botanical-stalk.js';

const mid=(a,b,t)=>a.clone().lerp(b,t);
const shade=new Color();

// Round the two elbows of a scaffold without moving the exact wood on which
// a player can tie a scion, cut a spur or reach a hanging fruit.
export function scaffoldWood(f,start,elbow,crown,tip,radii,p){
  const [baseR,elbowR,crownR]=radii;
  const nearElbow=mid(start,elbow,.85),pastElbow=mid(elbow,crown,.071);
  const nearCrown=mid(elbow,crown,.91),pastCrown=mid(crown,tip,.14);
  const bend=new QuadraticBezierCurve3(nearElbow,elbow,pastElbow);
  const shoulder=new QuadraticBezierCurve3(nearCrown,crown,pastCrown);
  const nodes=[start,mid(start,elbow,.10),mid(start,elbow,.36),nearElbow,bend.getPoint(.50),pastElbow,
    mid(elbow,crown,.25),mid(elbow,crown,.68),nearCrown,shoulder.getPoint(.53),pastCrown,
    mid(crown,tip,.59),mid(crown,tip,.86),tip];
  const widths=[baseR*1.24,baseR*1.04,baseR*.88,elbowR*1.075,elbowR*1.06,elbowR,
    elbowR*.90,crownR*1.34,crownR*1.08,crownR*1.02,crownR*.90,crownR*.62,.0067,.0028];
  const colors=nodes.map((_,i)=>i<5?p.bark[0]:i<10?p.bark[1]:p.twigs);
  stalk(f,nodes,widths,colors,{sides:8,pattern:p.surface,groove:.086,capEnd:true});
}

export function shootWood(f,base,joint,end,p,radius){
  const cornerA=mid(base,joint,.83),cornerB=mid(joint,end,.13);
  const curve=new QuadraticBezierCurve3(cornerA,joint,cornerB);
  const points=[base,mid(base,joint,.14),mid(base,joint,.58),cornerA,curve.getPoint(.52),cornerB,mid(joint,end,.63),end];
  const widths=[radius*1.20,radius,radius*.77,radius*.62,radius*.57,radius*.53,radius*.31,radius*.11];
  stalk(f,points,widths,points.map((_,i)=>i<5?p.bark[2]:p.twigs),{sides:6,pattern:p.surface,groove:.065,capEnd:true});
}

export function pruningCut(f,base,cut,radius,p){
  const axis=cut.clone().sub(base).normalize(),shoulder=mid(base,cut,.18);
  const edge=radius*.74;
  stalk(f,[base,shoulder,cut],[radius*1.15,radius,edge],[p.bark[1],p.bark[2],p.bark[2]],{sides:8,pattern:p.surface});
  const u=point(0,0,1);
  if(Math.abs(u.dot(axis))>.94)u.set(1,0,0);
  u.addScaledVector(axis,-u.dot(axis)).normalize();const v=axis.clone().cross(u);
  const end=cut.clone().addScaledVector(axis,.0009);
  const start=f.positions.length/3;
  function vertex(position,tint){
    shade.set(tint);f.positions.push(position.x,position.y,position.z);f.normals.push(axis.x,axis.y,axis.z);
    f.colors.push(shade.r,shade.g,shade.b);
  }
  vertex(end,p.cut);
  for(let i=0;i<8;i++){
    const a=2*Math.PI*i/8,outer=end.clone().addScaledVector(u,Math.cos(a)*edge).addScaledVector(v,Math.sin(a)*edge);
    vertex(mid(end,outer,.82),p.cut);vertex(outer,p.bark[2]);
  }
  for(let i=0;i<8;i++){
    const a=start+1+2*i,b=start+1+2*((i+1)%8);
    f.indices.push(start,a,b,a,a+1,b+1,a,b+1,b);
  }
}

export function terminalBud(f,base,direction,p,scale=1){
  const axis=direction.clone().normalize(),length=.020*scale;
  const seat=base.clone().addScaledVector(axis,-.001),belly=base.clone().addScaledVector(axis,length*.37);
  const tip=base.clone().addScaledVector(axis,length);
  stalk(f,[seat,belly,tip],[length*.20,length*.31,length*.026],[p.twigs,p.scale,p.scale],{sides:6,capEnd:true});
}
