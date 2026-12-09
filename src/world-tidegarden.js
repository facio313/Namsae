import { pick, TAU } from './world-geometry.js';
import {storeSheaves,wovenReedFence} from './bound-straw.js';
import {habitatFlowers} from './rockery-botany.js';
import {saltGardenPlants} from './salt-garden-plants.js';
import {shoreRidges} from './shore-ridges.js';
import {addCoastalReefs} from './coastal-reefs.js';

export function tideGarden(h) {
  const {s,r,height,block,site,detail}=h;
  const p=site.pool;
  // Slate shelves and barnacle colonies sit on the exposed lip above the pool.
  for(let k=0;k<13;k++){
    const a=Math.PI*.68+k*.126,q=1.14+r()*.14,xx=p.x+p.rx*Math.cos(a)*q,zz=p.z+p.rz*Math.sin(a)*q;
    const y=height(xx,zz),w=.30+r()*.26,c=pick(['#627671','#77837e','#84948d','#708780'],r);
    s.part('rock',xx,y+.047,zz,w,.16,w*.61,c,.14*r(),-a);
    for(let j=0;j<4;j++){
      const ax=xx+(r()-.5)*w*.85,az=zz+(r()-.5)*w*.60;
      s.part('cone',ax,y+.208,az,.032,.052,.026,pick(['#c7c6ab','#b9b9a0','#d1c9ac'],r),0,r()*TAU);
    }
  }
  for(let k=0;k<6;k++){
    const a=k*1.28+.24,xx=p.x+Math.cos(a)*p.rx*.63,zz=p.z+Math.sin(a)*p.rz*.61,yy=height(xx,zz)+.19;
    // Five uneven arms and a pale center make stars identifiable under clear water.
    for(let j=0;j<5;j++) {
      const b=a+j*TAU/5,len=.19*(.84+r()*.32);
      detail.tri([xx+Math.sin(b)*.045,yy,zz-Math.cos(b)*.045],[xx-Math.sin(b)*.045,yy+.01,zz+Math.cos(b)*.045],[xx+Math.cos(b)*len,yy+.018,zz+Math.sin(b)*len],'#ba895f','#cc9a71','#aa7952');
    }
    s.part('rock',xx,yy+.01,zz,.077,.027,.073,'#b98b67');
  }
  const gaugeX=p.x+1.28,gaugeZ=p.z-.12,gy=height(gaugeX,gaugeZ);
  s.part('box',gaugeX,gy+.46,gaugeZ,.12,1.13,.085,'#9c9a7b');
  for(let j=0;j<9;j++){
    const w=j%3===0?.105:.057;
    s.part('box',gaugeX+.022,gy+.16+j*.095,gaugeZ+.049,w,.023,.012,j%3===0?'#a46651':'#696e62');
  }
  saltGardenPlants(h,shoreRidges(h));
  wovenReedFence(h);
  block(1.40,-2.73,4.0,.21);
  // Three sea-glass floats and net cord mark the start of the exposed rock platform.
  const postX=3.25,postZ=.84,y=height(postX,postZ);
  s.beam(postX,y-.03,postZ,postX-.12,y+1.62,postZ+.04,.087,'#a3997c');
  s.beam(postX-.43,y+1.39,postZ,postX+.57,y+1.49,postZ,.056,'#aa9b79');
  for(let j=0;j<3;j++){
    const xx=postX-.32+j*.34,len=.20+.11*j;
    s.beam(xx,y+1.43,postZ,xx+.012,y+1.43-len,postZ,.013,'#988866');
    s.part('rock',xx,y+1.37-len,postZ,.077,.088,.075,pick(['#83aaa0','#a6b9a2','#94aba4'],r),0,r()*TAU);
  }
  block(postX,postZ,.13,.13);
  const rack=[];
  for(let k=0;k<5;k++){
    const upper=k>2,x=.04+(upper?k-2.5:k)*.19,z=2.23+x*.54;
    rack.push([x,z,Number(upper),1.12+.045*r(),1.03+.13*r()]);
  }
  storeSheaves(h,rack,{coastal:true});
  block(.34,2.23,1.14,.81,-.59);
}

export function tidalShore(h){
  const {s,r,height,local}=h;addCoastalReefs(local,height);
  const mounds=[[-3.76,.24],[-2.94,.65],[-3.52,-2.32],[-1.66,-2.69],[.04,-2.69],[2.75,-2.47],[3.59,-1.7],[1.18,2.73],[-2.17,2.39]];
  const patches=[];
  for(const [cx,cz] of mounds)for(let j=0;j<4;j++){
    const x=cx+(r()-.5)*.48,z=cz+(r()-.5)*.40;
    patches.push({x,z,y:height(x,z),scale:.83+.42*r(),angle:r()*TAU});
    for(let k=0;k<3;k++){
      const xx=x+(r()-.5)*.35,zz=z+(r()-.5)*.34;
      s.part('rock',xx,height(xx,zz)+.010,zz,.018+.018*r(),.008+.008*r(),.015+.014*r(),'#d0c6ab',.14,r()*TAU);
    }
  }
  habitatFlowers(h,'thrift',patches);
}
