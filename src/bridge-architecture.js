import * as THREE from 'three';
import {Stonework} from './stonework.js';
import {BRIDGE_X,bridgeLift,riverZ} from './world-terrain.js';

const cutStone=['#eee5cc','#d1cfba','#e1ddc8','#d3cdbb','#ded9c3','#c6c7af'];
const wetStone=['#a3afa0','#abb4a7','#a2a89c','#b6b7a3'];
const mossStone=['#b2b99b','#c6c8a8','#b2b49b','#c4bfa9'];
const pick=(colors,r)=>colors[Math.floor(r()*colors.length)];
function extrados(z){
  if(Math.abs(z)>2.58)return -1.58;
  return -1.10+1.54*Math.sqrt(Math.max(0,1-(z/2.58)**2));
}
function intrados(a){return [Math.cos(a)*2.20,-1.10+1.20*Math.sin(a)];}
function outside(a){return [Math.cos(a)*2.58,-1.10+1.54*Math.sin(a)];}
function rise(z){return bridgeLift(riverZ(BRIDGE_X)+z);}
function facing(stone,side,r){
  const outsideX=side*1.245,insideX=side*.995,depth=[Math.min(outsideX,insideX),Math.max(outsideX,insideX)];
  const spring=-1.1;
  for(let course=0;course<6;course++){
    const lo=spring-.42+course*.322,hi=lo+.309;
    for(const half of [-1,1]){
      let z0=0;
      while(z0<3.57){
        const z1=Math.min(3.57,z0+.44+r()*.36);let a=z0+.010,b=z1-.010;z0=z1;
        if(b-a<.035)continue;
        // Clip the course to the curved extrados and the sloping deck.
        if(extrados(b)>hi-.014)continue;
        if(extrados(a)>hi-.014){
          let l=a,h=b;for(let i=0;i<10;i++){const m=(l+h)*.5;if(extrados(m)>hi-.016)l=m;else h=m;}a=h;
        }
        const topA=Math.min(hi,rise(a)-.098),topB=Math.min(hi,rise(b)-.098);
        const lowA=Math.max(lo,Math.min(topA-.013,extrados(a)+.004));
        const lowB=Math.max(lo,Math.min(topB-.013,extrados(b)+.004));
        if(Math.min(topA-lowA,topB-lowB)<.004||b-a<.035||Math.max(topA,topB)<lo+.012)continue;
        const aZ=half*a,bZ=half*b;
        stone.extrude([[aZ,lowA],[bZ,lowB],[bZ,topB],[aZ,topA]],...depth,pick(lo<-.48?wetStone:cutStone,r),.011);
      }
    }
  }
  for(let i=0;i<19;i++){
    const a=(i+.031)*Math.PI/19,b=(i+.969)*Math.PI/19;
    const face=side*(1.285+r()*.01),tail=side*.996;
    stone.extrude([intrados(a),intrados(b),outside(b),outside(a)],Math.min(face,tail),Math.max(face,tail),pick(i<4||i>14?wetStone:cutStone,r),.017);
  }
}
export function meadowBridge(parent,r){
  const group=new THREE.Group();group.name='이슬골의 석조 홍예교';group.position.set(BRIDGE_X,0,riverZ(BRIDGE_X));parent.add(group);
  const stone=new Stonework(r);
  // The barrel is bonded across the full width: looking through either portal
  // reveals coursed soffit stones and the opposite riverbank.
  for(let row=0;row<4;row++){
    const x0=-1.01+row*.505,x1=x0+.503;
    const count=17,shift=row%2?.5:0;
    for(let i=0;i<=count;i++){
      const t0=Math.max(0,(i-shift)/count),t1=Math.min(1,(i+1-shift)/count);
      if(t1<=t0)continue;
      const a=t0*Math.PI+.001,b=t1*Math.PI-.001;
      stone.extrude([intrados(a),intrados(b),outside(b),outside(a)],x0,x1,pick(wetStone,r),.003);
    }
  }
  for(const side of [-1,1])facing(stone,side,r);
  const half=3.58,rows=18,step=half*2/rows;
  for(let row=0;row<rows;row++){
    const z=-half+(row+.5)*step,y=rise(z),pitch=-Math.atan2(rise(z+.04)-rise(z-.04),.08);
    stone.block(0,y-.105,z,2.49,.16,step+.016,'#a8a28e',{pitch,wear:.14});
    const widths=row%2?[.43,.86,.81,.39]:[.76,.79,.94],span=widths.reduce((a,b)=>a+b,0);let x=-1.245;
    for(const w0 of widths){
      const width=w0*2.49/span;
      stone.block(x+width*.5,y-.037,z,width-.012,.077,step-.012,pick(cutStone,r),{pitch,wear:.59});x+=width;
    }
    for(const side of [-1,1]){
      const xx=side*1.273;
      stone.block(xx,y+.105,z,.28,.232,step-.011,pick(mossStone,r),{pitch,wear:.93});
      if(row%2===0){
        const longZ=z+step*.5,tilt=-Math.atan2(rise(longZ+.06)-rise(longZ-.06),.12);
        stone.block(xx,rise(longZ)+.263,longZ,.335,.118,step*2-.018,pick(cutStone,r),{pitch:tilt,wear:1});
      }
    }
  }
  stone.mesh(group,'다리의 홍예석·천장 돌·포장');
  return group;
}
