import * as THREE from 'three';
import {Form,point} from './model-form.js';
import {seeded,pick} from './world-geometry.js';

const tau=2*Math.PI,up=point(0,1,0),none=point(0,0,0);
const timber={
  meadow:['#805e45','#99704e','#a67f58','#ad8962','#997858','#bc9870'],
  coast:['#79766a','#8d8573','#aa9980','#968b79','#ad977d','#b6a68e'],
  highland:['#796553','#8b715a','#98795f','#a18265','#917b65','#b29978'],
};
export const woods=region=>timber[region]??timber.meadow;
export function fenceSpan(a,b){
  const x=b[0]-a[0],z=b[1]-a[1],length=Math.hypot(x,z),dx=x/length,dz=z/length;
  return {length,dx,dz,angle:-Math.atan2(dz,dx),at(u,y,v=0){return point(a[0]+dx*u-dz*v,y,a[1]+dz*u+dx*v);}};
}
export class FenceForm extends Form{
  constructor(){super();this.grain=[];this.board=[];}
  finish(d=none,vine=0,centre=null,round=0){
    const start=this.grain.length/4,count=this.positions.length/3;
    if(start===count)return;
    const side=point(0,0,1);
    if(Math.abs(d.z)>.90)side.set(1,0,0);
    const cross=side.cross(d).normalize(),deep=d.clone().cross(cross);
    const o=centre??point(...this.positions.slice(start*3,start*3+3));
    const seed=Math.abs(Math.sin(o.x*19.37+o.z*37.41+o.y*7.27)*1307.29)%1;
    const row=[.058,.168,.31,.455,.56,.68,.786,.92][Math.floor(seed*8)];
    for(let i=start;i<count;i++){
      this.grain.push(d.x,d.y,d.z,vine);
      const at=i*3,x=this.positions[at]-o.x,y=this.positions[at+1]-o.y,z=this.positions[at+2]-o.z;
      const along=x*d.x+y*d.y+z*d.z;
      const a=x*cross.x+y*cross.y+z*cross.z,b=x*deep.x+y*deep.y+z*deep.z;
      const nx=this.normals[at],ny=this.normals[at+1],nz=this.normals[at+2];
      const cut=Math.abs(nx*d.x+ny*d.y+nz*d.z)>.76;
      const sideFace=Math.abs(nx*cross.x+ny*cross.y+nz*cross.z);
      const deepFace=Math.abs(nx*deep.x+ny*deep.y+nz*deep.z);
      const across=round&&!cut?((i-start)%(round+1))/round*.35:sideFace>deepFace?b:a;
      this.board.push(along*.72+seed,row+across*.64,cut?.45+seed*.11+a*2.84:-1,cut?.49+(seed-.5)*.16+b*2.84:-1);
    }
  }
  wood(a,b,r1,r2,tint,sides=7){
    this.stem(a,b,r1,r2,tint,sides);this.finish(b.clone().sub(a).normalize(),0,a,sides);
  }
  beam(a,b,width,depth,tint){
    const dir=b.clone().sub(a),length=dir.length();
    if(!length)return;
    const rotation=new THREE.Quaternion().setFromUnitVectors(up,dir.divideScalar(length));
    this.box(a.clone().lerp(b,.5),point(width,length,depth),tint,rotation);this.finish(dir,0,a);
  }
  woodBox(at,size,tint,angle=0){
    this.box(at,size,tint,[0,angle,0]);this.finish(size.y>=size.x&&size.y>=size.z?up:size.x>size.z?point(Math.cos(angle),0,-Math.sin(angle)):point(Math.sin(angle),0,Math.cos(angle)),0,at);
  }
  fitting(at,size,tint,angle=0){this.box(at,size,tint,[0,angle,0]);this.finish();}
  pin(at,size,tint){this.rock(at,point(size,size*.81,size),tint);this.finish();}
  result(mat,name){
    if(!this.indices.length)return null;
    this.finish();const mesh=this.mesh(mat,name);
    mesh.geometry.setAttribute('boardUV',new THREE.Float32BufferAttribute(this.board,4));
    mesh.geometry.setAttribute('fibre',new THREE.Float32BufferAttribute(this.grain,4));return mesh;
  }
}

// A continuous twig weaves from one side of each upright to the other.
// One shared ring per bend keeps the silhouette round and avoids doubled end caps.
function twig(f,points,radius,end,tint,vine=0,sides=5){
  const begin=f.positions.length/3,rgba=new THREE.Color(tint);
  let along=0;
  for(let i=0;i<points.length;i++){
    if(i)along+=points[i].distanceTo(points[i-1]);
    const dir=points[Math.min(i+1,points.length-1)].clone().sub(points[Math.max(0,i-1)]).normalize();
    const side=dir.clone().cross(Math.abs(dir.y)>.92?point(1,0,0):up).normalize(),other=side.clone().cross(dir).normalize();
    const r=THREE.MathUtils.lerp(radius,end,i/(points.length-1));
    for(let j=0;j<sides;j++){
      const a=j*tau/sides,n=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(other,Math.sin(a));
      const p=points[i].clone().addScaledVector(n,r);f.positions.push(p.x,p.y,p.z);f.normals.push(n.x,n.y,n.z);
      f.colors.push(rgba.r,rgba.g,rgba.b);f.grain.push(dir.x,dir.y,dir.z,vine);f.board.push(along*.72,.18+Math.sin(a)*r*.72,-1,-1);
      if(i){const k=begin+(i-1)*sides+j,l=begin+(i-1)*sides+(j+1)%sides;f.indices.push(k,k+sides,l,l,k+sides,l+sides);}
    }
  }
}
function post(f,at,h,w,tones,r,angle){
  // Saw cuts wander a few millimetres across the head. The clipped corners
  // belong to the post itself, so the top can show one continuous cut face.
  const half=w*(.483+.028*r()),depth=half*.95,cut=.006+.004*r();
  const shape=[[-half+cut,-depth],[half-cut,-depth],[half,-depth+cut],[half,depth-cut],[half-cut,depth],[-half+cut,depth],[-half,depth-cut],[-half,-depth+cut]];
  const co=Math.cos(angle),si=Math.sin(angle),tilt=(r()-.5)*.115,notch=1+Math.floor(r()*6);
  const p=(x,y,z)=>point(at.x+co*x+si*z,at.y+y,at.z-si*x+co*z);
  const base=shape.map(([x,z])=>p(x,-.052,z));
  const top=shape.map(([x,z],i)=>p(x,h+x*tilt-(i===notch?.007:0),z));
  const middle=p(0,h,0),tone=pick(tones.slice(0,4),r);
  for(let i=0;i<shape.length;i++){
    const j=(i+1)%shape.length;
    f.triangle(base[i],top[i],base[j],tone);f.triangle(base[j],top[i],top[j],tone);
    f.triangle(middle,top[j],top[i],tones[4]);
  }
  f.finish(up,0,at);
}
function picket(f,span,u,base,w,h,thick,tint,crowned=true){
  const lo=-.027,rise=Math.min(.088,w*.47);
  const outline=[[-w*.50,lo],[w*.50,lo]];
  if(crowned){
    for(let j=0;j<=8;j++){const a=j*Math.PI/8;outline.push([Math.cos(a)*w*.50,h-rise+Math.sin(a)*rise]);}
  }else outline.push([w*.5,h-.012],[w*.5-.008,h],[-w*.5+.011,h-.004],[-w*.5,h-.015]);
  const front=outline.map(([dx,y])=>span.at(u+dx,base+y,thick*.5));
  const back=outline.map(([dx,y])=>span.at(u+dx,base+y,-thick*.5));
  const centerF=span.at(u,base+h*.58,thick*.5),centerB=span.at(u,base+h*.58,-thick*.5);
  for(let i=0;i<outline.length;i++){
    const j=(i+1)%outline.length;f.triangle(centerF,front[i],front[j],tint);f.triangle(centerB,back[j],back[i],tint);
    f.triangle(front[j],front[i],back[i],tint);f.triangle(front[j],back[i],back[j],tint);
  }
  f.finish(up);
}
function rails(f,span,ground,tones,r,style){
  const n=Math.ceil(span.length/(style==='board'?1.55:2.12)),ends=[];
  for(let i=0;i<=n;i++){
    const t=i*span.length/n,p=span.at(t,0);p.y=ground(p.x,p.z);ends.push(p);
  }
  for(let i=1;i<=n;i++)for(let k=0;k<2;k++){
    const a=ends[i-1],b=ends[i],h=style==='board'?.32+k*.58:.265+k*.354;
    const off=style==='board'?.061+.001*k:0;
    const p=span.at((i-1)*span.length/n,a.y+h,off),q=span.at(i*span.length/n,b.y+h+(r()-.5)*.026,off);
    if(style==='rail')f.wood(p,q,.076-.008*k,.070-.005*k,tones[1+k],7);
    else f.beam(p,q,.073,.073,tones[k]);
  }
  if(style==='board'){
    const count=Math.ceil(span.length/.195),width=span.length/count;
    for(let i=0;i<count;i++){
      const u=(i+.5)*width,at=span.at(u,0),h=1.126+.060*Math.sin(i*.59)+.051*r(),base=ground(at.x,at.z);
      picket(f,span,u,base,width-.010,.044+h,.069+.009*r(),pick(tones.slice(1),r),false);
      if(i%3===1)for(const k of [.33,.915])f.pin(span.at(u,base+k,.107),.013,'#756854');
    }
  }
  return ends;
}
function wattle(f,span,ground,tones,r){
  const num=Math.max(2,Math.ceil(span.length/.39)),step=span.length/num;
  const rods=['#8a6e50','#a88a61','#a17e57','#8f7355','#b19471','#967f60'];
  const at=(u,h,n)=>{const p=span.at(u,0,n);p.y=ground(p.x,p.z)+h;return p;};
  for(let i=1;i<num;i++){
    const u=i*step;f.wood(at(u,-.035,0),at(u+.017*(r()-.5),.82+.064*r(),(r()-.5)*.026),.030,.023,tones[1],6);
  }
  for(let row=0;row<9;row++){
    const points=[],base=.105+row*.079,sub=num*5;
    for(let k=0;k<=sub;k++){
      const t=k/sub,u=t*span.length;
      const weave=Math.cos(t*num*Math.PI+row*Math.PI)*.047;
      const sag=.012*Math.sin(t*num*Math.PI)**2+.008*Math.sin(row*.47+t*5.6);
      points.push(at(u,base-sag,weave));
    }
    twig(f,points,row%3?.032:.039,row%3?.028:.033,pick(rods,r));
  }
  for(const u of [.067,span.length-.067])for(let k=0;k<3;k++){
    const h=.60+k*.032;
    f.wood(at(u-.056,h-.022,.043),at(u+.059,h+.027,.044),.010,.009,'#beb18f',5);
  }
  return [at(0,0,0),at(span.length,0,0)];
}

export function fenceSection(f,line,style,ground,region,seed,skipPosts=[]){
  if(style==='open')return;
  const tones=woods(region),r=seeded(seed),posts=new Map();
  for(let i=1;i<line.length;i++){
    const span=fenceSpan(line[i-1],line[i]),ends=style==='wattle'?wattle(f,span,ground,tones,r):rails(f,span,ground,tones,r,style);
    for(const p of ends){if(skipPosts.some(([x,z])=>Math.hypot(p.x-x,p.z-z)<.04))continue;posts.set(p.x.toFixed(3)+'/'+p.z.toFixed(3),[p,span.angle]);}
  }
  for(const [p,a] of posts.values())post(f,p,(style==='board'?1.25:style==='wattle'?.86:.76)+.075*r(),style==='board'?.145:.143,tones,r,a);
}

function leaf(f,at,a,size,tint){
  f.leaf(at,a,size,size*.30,-.034*size/.13,tint,{arch:.31,curl:size*.09});f.finish(none,1);
}
function hangingBlossom(f,center,a,size){
  for(let j=0;j<5;j++){
    const dir=a+j*tau/5,p=center.clone().add(point(Math.cos(dir)*size,-.007,Math.sin(dir)*size));
    const left=center.clone().lerp(p,.55).add(point(-Math.sin(dir)*size*.38,.008,Math.cos(dir)*size*.38));
    const right=center.clone().lerp(p,.55).add(point(Math.sin(dir)*size*.38,.008,-Math.cos(dir)*size*.38));
    f.triangle(center,right,p,'#e8d9b9');f.triangle(center,p,left,'#f2e7c8');
  }
  f.finish(none,1);
}
function trailingVine(f,span,ground,r,flip){
  const sign=flip?-1:1,root=flip?span.length:0,stems=['#766343','#86714d'],leaves=['#577b4e','#769759','#8caa69','#708f55'];
  const lower=span.at(root,0),base=ground(lower.x,lower.z),path=[];
  for(let i=0;i<=22;i++){
    const u=i/22,a=u*7.5+flip,pt=span.at(root+.123*Math.cos(a),base+.07+u*2.17,.141*Math.sin(a)-.092);path.push(pt);
    if(i<3||i%2===0)continue;
    for(let j=0;j<3;j++)leaf(f,pt,span.angle+j*2.26+i*.82,.082+r()*.09,pick(leaves,r));
  }
  const reach=span.length*(flip?.36:.69),top=[];
  for(let i=0;i<18;i++){
    const t=i/17,a=t*6.9+.6,offset=root+sign*t*reach,depth=-.025+.19*Math.sin(a),pt=span.at(offset,base+2.413+.050*Math.cos(a),depth);top.push(pt);
    if(i%2===0&&i>0&&Math.abs(offset-span.length/2)>.72){
      const strand=[pt],len=(.21+r()*.25)*(1-t*.27),front=i%4===0?1:-1;
      for(let k=1;k<=5;k++){
        const u=k/5,off=span.at(offset+sign*.12*u,pt.y-len*u,depth+front*.25*Math.min(1,u*2));
        strand.push(off);leaf(f,off,a+k*2.31,.084+.068*r(),pick(leaves,r));
        if(i%4===2&&k>2)hangingBlossom(f,off,a+k,.022+.011*r());
      }
      twig(f,strand,.010,.0026,stems[1],0,4);
    }
    for(let j=0;j<4;j++)leaf(f,pt,a+j*1.66,.115+.085*r(),pick(leaves,r));
  }
  path.push(top[0]);twig(f,path,.021,.011,stems[0]);twig(f,top,.016,.004,stems[1]);
}
export function gateFrame(f,span,ground,region,kind,seed){
  if(kind==='plain')return;
  const tones=woods(region),r=seeded(seed),high=kind==='arbor',groundAt=u=>{const p=span.at(u,0);return ground(p.x,p.z);};
  for(const u of [0,span.length]){
    const base=groundAt(u);post(f,span.at(u,base),high?2.27:1.13,high?.18:.175,tones,r,span.angle);
    if(high){
      for(const side of [-1,1])f.beam(span.at(u,base+.13,side*.185),span.at(u,base+.64,side*.055),.058,.072,tones[0]);
      f.beam(span.at(u,base+1.78,0),span.at(u+(u===0?.40:-.40),base+2.205,0),.08,.08,tones[2]);
    }else for(const h of [.28,.78])f.fitting(span.at(u,base+h,0),point(.188,.061,.185),'#777467',span.angle);
  }
  if(high){
    for(const off of [-.16,.16]){
      f.beam(span.at(-.23,groundAt(0)+2.22,off),span.at(span.length+.23,groundAt(span.length)+2.22,off),.13,.12,tones[1]);
    }
    const ns=8;
    for(let j=0;j<ns;j++){
      const u=-.13+(span.length+.26)*j/(ns-1),h=groundAt(clampAlong(u,span.length))+2.32;
      f.beam(span.at(u,h,-.39),span.at(u,h,.39),.075,.10,tones[j%2?2:3]);
    }
    trailingVine(f,span,ground,r,false);trailingVine(f,span,ground,r,true);
  }
}
const clampAlong=(u,l)=>Math.max(0,Math.min(l,u));
export function swingLeaf(material,length,dir,region){
  const f=new FenceForm(),woodsHere=woods(region),r=seeded(18031+(dir+1)*7);
  const x=t=>dir*t;
  for(const h of [.31,.77])f.beam(point(x(.06),h,.025),point(x(length-.03),h,.025),.071,.074,woodsHere[0]);
  f.beam(point(x(.13),.30,.072),point(x(length-.13),.76,.072),.060,.054,woodsHere[1]);
  const count=8,span=fenceSpan([0,0],[dir,0]);
  for(let i=0;i<count;i++){
    const u=.112+(length-.196)*i/(count-1),height=.89+.121*Math.cos(i/(count-1)*Math.PI/2);
    picket(f,span,u,.175,.112,height-.175,.068,pick(woodsHere.slice(1,5),r));
  }
  for(const h of [.31,.77]){
    f.fitting(point(x(.22),h,-.046),point(.35,.047,.021),'#626b61');
    for(const u of [.09,.31])f.pin(point(x(u),h,-.067),.017,'#aa9c78');
  }
  f.fitting(point(x(length-.12),.73,-.057),point(.11,.092,.023),'#7e775f');
  f.fitting(point(x(length-.08),.735,-.082),point(.18,.026,.026),'#a38d69');
  const mesh=f.result(material,dir===1?'양개문의 서쪽 짝':'양개문의 동쪽 짝');return mesh;
}
