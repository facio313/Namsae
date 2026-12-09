import * as THREE from 'three';
import {RUIN_LAMPS} from './ruin-lanterns.js';
import {turnedStone,scrollCapital} from './ruin-carving.js';
import {Stonework} from './stonework.js';
import {terrainHeight,BRIDGE_X,riverZ} from './world-terrain.js';

const tau=Math.PI*2,origin={x:-1.5,z:-18.7},yaw=.43;
const sandstone=['#ded3af','#d8cbaa','#d4c8a9','#e8dbb5','#d5c6a6','#ccc4aa'];
const weathered=['#b1b59a','#b8b59b','#c4bfa4','#a8ad90'];
const choose=(a,r)=>a[Math.floor(r()*a.length)];
const place=(x,z)=>({x:origin.x+x*Math.cos(yaw)+z*Math.sin(yaw),z:origin.z-x*Math.sin(yaw)+z*Math.cos(yaw)});
function clip(poly,nx,ny,d){
  const out=[];let a=poly.at(-1),ad=a[0]*nx+a[1]*ny-d;
  for(const b of poly){
    const bd=b[0]*nx+b[1]*ny-d;
    if((ad>0)!==(bd>0)){
      const t=ad/(ad-bd);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
    }
    if(bd<=0)out.push(b);a=b;ad=bd;
  }
  return out;
}
function pave(stone,r){
  const start=place(0,-2.19),last=place(0,1.54);
  const path=new THREE.CatmullRomCurve3([[start.x,start.z],[origin.x,origin.z],[last.x,last.z],[.61,-15.86],[2.34,-14.23],[BRIDGE_X,riverZ(BRIDGE_X)-3.50]].map(([x,z])=>new THREE.Vector3(x,0,z)));
  const length=path.getLength(),width=1.74,rows=Math.floor(length/.52),centers=[];
  for(let i=0;i<rows;i++)for(let j=0;j<3;j++){
    centers.push([((j+.5)/3-.5)*width+(r()-.5)*.31,((i+.49)/rows)*length+(r()-.5)*.29]);
  }
  const world=(u,s)=>{
    const t=THREE.MathUtils.clamp(s/length,0,1),c=path.getPointAt(t),tangent=path.getTangentAt(t);
    return {x:c.x+tangent.z*u,z:c.z-tangent.x*u};
  };
  for(const c of centers){
    let cell=[[-width/2,0],[width/2,0],[width/2,length],[-width/2,length]];
    for(const q of centers){
      if(q===c||Math.abs(q[1]-c[1])>2)continue;
      const nx=q[0]-c[0],ny=q[1]-c[1];cell=clip(cell,nx,ny,((c[0]+q[0])*nx+(c[1]+q[1])*ny)*.5);
      if(cell.length<3)break;
    }
    if(cell.length<3)continue;
    const shade=r(),tint=new THREE.Color(choose(shade>.15?sandstone:weathered,r)),off=[r(),r()];
    const center=world(...c),low=new THREE.Vector3(center.x,terrainHeight('highland',center.x,center.z)-.013,center.z),top=[],rim=[],base=[];
    const uneven=(r()-.5)*.013;
    for(const v of cell){
      const du=c[0]-v[0],ds=c[1]-v[1],d=Math.max(.001,Math.hypot(du,ds));
      const edge=world(v[0]+du*.014/d,v[1]+ds*.014/d),bevel=world(v[0]+du*.030/d,v[1]+ds*.030/d);
      const h=terrainHeight('highland',edge.x,edge.z);
      base.push(new THREE.Vector3(edge.x,h-.034,edge.z));rim.push(new THREE.Vector3(edge.x,h+.020+uneven,edge.z));
      top.push(new THREE.Vector3(bevel.x,terrainHeight('highland',bevel.x,bevel.z)+.034+uneven,bevel.z));
    }
    stone.face(top,low,tint,off);
    for(let j=0;j<cell.length;j++){
      const n=(j+1)%cell.length;stone.face([base[j],rim[j],rim[n],base[n]],low,tint,off,.80);stone.face([rim[j],top[j],top[n],rim[n]],low,tint,off,.94);
    }
  }
}
function flutedDrum(stone,x,base,z,height,radius,taper,seed,broke,tint){
  const sides=64,rings=[],color=new THREE.Color(tint),off=[seed%1,seed*.37%1];
  const center=new THREE.Vector3(x,base+height*.5,z);
  for(let row=0;row<4;row++){
    const f=[0,.040,.965,1][row],ring=[];
    for(let i=0;i<sides;i++){
      const a=tau*i/sides,flute=.05*(1-Math.cos(a*16))*.5;
      const age=.007*Math.sin(a*7+seed)+.004*Math.cos(a*11-seed);
      const radial=radius*(1-taper*f-flute+age)-(row===0||row===3?.012:0);
      const fracture=broke&&row>=2?Math.max(0,.11+.12*Math.cos(a+.68)+.052*Math.sin(4*a+.45)+.033*Math.sin(7*a))*(row===3?1:1.02):0;
      ring.push(new THREE.Vector3(x+radial*Math.cos(a),base+height*f-fracture,z+radial*Math.sin(a)));
    }
    rings.push(ring);
  }
  const closed=ring=>{
    const p=ring.reduce((s,v)=>s.add(v),new THREE.Vector3()).divideScalar(sides);
    for(let i=0;i<sides;i++)stone.face([ring[i],ring[(i+1)%sides],p],center,color,off);
  };
  closed(rings[0]);closed(rings[3]);
  for(let j=0;j<3;j++)for(let i=0;i<sides;i++){
    const n=(i+1)%sides;stone.face([rings[j][i],rings[j][n],rings[j+1][n],rings[j+1][i]],center,color,off,j===0?.85:j===2?.94:1);
  }
}
function column(stone,x,z,base,scale,height,broken,r){
  const width=scale,angle=(r()-.5)*.08+yaw;
  stone.block(x,base+.095,z,width*1.10,.235,width*1.10,choose(weathered,r),{yaw:angle});
  stone.block(x,base+.263,z,width*.94,.13,width*.93,choose(sandstone,r),{yaw:angle-.026});
  flutedDrum(stone,x,base+.329,z,.13,width*.45,.075,r()*6,false,choose(weathered,r));
  if(height>1.04)turnedStone(stone,x,base+.29,z,[[width*.428,0],[width*.469,.025],[width*.480,.056],[width*.469,.084],[width*.423,.112],[width*.410,.132],[width*.431,.151],[width*.406,.171]],choose(sandstone,r),r,angle);
  const count=Math.max(1,Math.ceil((height-.49)/.55)),drum=(height-.49)/count;
  for(let j=0;j<count;j++){
    const shift=(j/count)**2*.045,rad=width*(.388-.035*j/count);
    flutedDrum(stone,x+shift,base+.465+j*drum,z+shift*.35,drum-.006,rad,.022,r()*7,broken&&j===count-1,choose(sandstone,r));
  }
  if(!broken){
    flutedDrum(stone,x+.035,base+height-.03,z,.155,width*.41,-.17,r()*4,false,choose(sandstone,r));
    turnedStone(stone,x+.035,base+height-.026,z,[[width*.392,0],[width*.407,.020],[width*.410,.048],[width*.392,.068],[width*.420,.082],[width*.471,.125],[width*.485,.165]],choose(sandstone,r),r,angle);
    scrollCapital(stone,x+.035,base+height-.079,z,width,angle,r);
    stone.block(x+.035,base+height+.241,z,width*1.09,.117,width*.98,choose(sandstone,r),{yaw:angle+.025});
  }
}
export function highlandRuins(s,r){
  const stone=new Stonework(r),obstacles=[];
  const floor=(x,z)=>terrainHeight('highland',x,z);
  const placeColumn=(lx,lz,scale,h,broken)=>{
    const p=place(lx,lz);column(stone,p.x,p.z,floor(p.x,p.z),scale,h,broken,r);obstacles.push({...p,r:scale*.48});return p;
  };
  const left=placeColumn(-1.48,-.02,1.06,2.99,false),right=placeColumn(1.46,.03,.95,2.43,true);
  // Only the end of the entablature survives. The sightline through to the
  // bronze solar circle is physically open.
  const beam=place(-1.74,-.12);
  stone.block(beam.x,floor(left.x,left.z)+3.43,beam.z,1.64,.23,.94,choose(weathered,r),{yaw:yaw-.035,roll:.02});
  for(const [x,z,scale,h] of [[-2.03,3.15,.73,1.82],[2.02,3.92,.71,1.08],[-2.53,6.04,.64,.68],[1.92,-2.39,.81,1.37]])placeColumn(x,z,scale,h,true);
  const fallen=place(-2.30,.97);
  stone.block(fallen.x,floor(fallen.x,fallen.z)+.21,fallen.z,.80,.48,.81,choose(weathered,r),{yaw:yaw+.36,roll:.12});
  obstacles.push({...fallen,r:.31});
  for(const [x,z] of RUIN_LAMPS)obstacles.push({...place(x,z),r:.13});
  pave(stone,r);
  stone.mesh(s.group,'구름재 해시계 회랑과 자연석 포장',.57,'sandstone');
  s.frame(right.x,floor(right.x,right.z),right.z,yaw,()=>{
    s.part('box',0,1.42,.366,.39,.37,.047,'#8e805c');
    s.part('box',0,1.42,.392,.345,.325,.018,'#465c51');
    s.part('box',0,1.401,.408,.019,.20,.016,'#d1bf91');
    s.part('leaf',-.059,1.43,.415,.066,.027,.011,'#a3be84',0,0,-.58);
    s.part('leaf',.054,1.48,.415,.058,.03,.011,'#88b4ac',0,0,.53);
  });
  return {id:'stoneGate',x:origin.x+.34,z:origin.z+1.74,obstacles};
}
