import {nurseryStock} from './nursery-stock.js';
import {nurseryFurniture} from './nursery-furniture.js';
import {TAU,pick} from './world-geometry.js';

const timber=['#88724f','#a18a62','#ac9164','#917c58'];

function propagationFrame(h,x,z,hasLid,stock,furniture){
  const {s,height,r,block}=h,y=height(x,z),w=1.74,d=1.;
  block(x,z,w,d);furniture.bed(x,y+.326,z,w-.084,d-.075);
  for(const side of [-1,1]){
    const back=side===-1&&hasLid,n=back?4:3;
    for(let j=0;j<n;j++){
      const yy=y+.067+j*.132;
      furniture.board(x,yy,z+side*d*.50,w+.063,.129,.071);
      for(const sign of [-1,1])furniture.bolt(x+sign*(w*.5-.077),yy,z+side*(d*.50+.036),side);
    }
    for(let j=0;j<3;j++)furniture.board(x+side*w*.50,y+.067+j*.132,z,d-.072,.129,.071,Math.PI*.5);
    for(const face of [-1,1]){
      const u=x+side*(w*.5-.078),v=z+face*(d*.5-.070);
      furniture.board(u,y+.22,v,.075,.43,.068);
    }
  }
  for(let j=0;j<2;j++)for(let i=0;i<5;i++){
    const xx=x+(i-2)*.30+(r()-.5)*.037,zz=z+(j-.5)*.37+(r()-.5)*.031;
    const age=.065+.109*r(),id=hasLid?(i<3?'apple':'plum'):(j?'plum':'satsuma');
    stock.plant(xx,y+.326,zz,age,id,true,!hasLid&&i===4&&j===0);
  }
  if(hasLid){
    // Hold the back edge at the two hinge barrels. The front lifts towards the path.
    const tilt=.57,back=z-d*.5,pivot=y+.538,lidZ=back+Math.cos(tilt)*d*.5,lidY=pivot+Math.sin(tilt)*d*.5;
    furniture.glass(x,lidY,lidZ,w,d,tilt);
    for(const sign of [-1,1]){
      furniture.board(x+sign*w*.5,lidY,lidZ,d+.057,.049,.052,Math.PI*.5,-tilt);
      furniture.board(x,lidY+sign*.5*d*Math.sin(tilt),lidZ+sign*.5*d*Math.cos(tilt),w+.063,.049,.059,0,-tilt);
      const xx=x+sign*w*.31;
      furniture.strap(xx,pivot-.05,back-.043,.061,.085,.010);
      furniture.strap(xx,pivot+.018,back+.021,.061,.010,.095,-tilt);
    }
    furniture.board(x,lidY,lidZ,d-.062,.031,.032,Math.PI*.5,-tilt);
    s.beam(x+w*.45,y+.386,z+.38,x+w*.45,lidY+.206,lidZ+.314,.013,'#656755','round');
  }
}

export function growNursery(h) {
  const {s,r,height,block,site}=h, pool=site.pool;
  const stock=nurseryStock(h),furniture=nurseryFurniture(h);
  propagationFrame(h,.15,-2.08,true,stock,furniture);
  propagationFrame(h,2.18,-2.01,false,stock,furniture);furniture.finish();
  // The old spring issues through a mossy stone face above the basin.
  const backX=pool.x-.53,backZ=pool.z-.78,bed=height(backX,backZ);
  for(let j=0;j<5;j++) {
    const x=backX+(j-2)*.37,z=backZ-.22*Math.sin(j*.72),sz=.46+r()*.14;
    s.part('rock',x,bed+.36+.16*Math.sin(j*.77),z,sz,.64+r()*.21,.37,pick(['#7a826d','#8d9680','#999c85'],r),r()*.3,r()*TAU);
    s.part('rock',x,bed+.82+.12*Math.sin(j*.81),z,sz*.83,.23,.31,pick(['#819351','#8d9a63'],r),0,r()*TAU);
  }
  s.part('rock',backX+.14,bed+.45,backZ+.27,.23,.17,.058,'#545f51',-.12);
  s.beam(backX+.13,bed+.40,backZ+.30,backX+.16,pool.y+.025,backZ+.45,.034,'#b6cec0');
  block(backX,backZ,1.91,.72);
  // A split-log flume carries overflow along the first bench.
  const ax=pool.x+1.12,az=pool.z+.26,bx=.72,bz=-.97;
  const len=Math.hypot(bx-ax,bz-az),yaw=Math.atan2(bx-ax,bz-az);
  s.frame((ax+bx)/2,0,(az+bz)/2,yaw,()=>{
    const y=.78;
    for(const side of [-1,1])s.part('box',side*.102,y,0,.082,.15,len,pick(timber,r),0,0,-side*.29);
    s.part('box',0,y-.038,0,.15,.035,len,'#799d89');
    for(const face of [-1,1])for(const side of [-1,1])s.part('box',side*.12,y-.17,face*len*.38,.06,.31,.075,'#8b7351');
  });
  block((ax+bx)/2,(az+bz)/2,.29,len,yaw);
  // A ventilated leaf-mould bin holds the compost shared at this stop.
  const u=-1.40,v=1.85,y=height(u,v);
  for(const side of [-1,1])for(const face of [-1,1])s.part('box',u+side*.58,y+.44,v+face*.45,.10,.86,.10,'#796248');
  for(let j=0;j<4;j++)for(const side of [-1,1]){
    s.part('box',u+side*.57,y+.13+j*.18,v,.085,.14,.91,pick(timber,r));
    if(side===-1 || j<2)s.part('box',u,y+.13+j*.18,v+side*.46,1.17,.14,.084,pick(timber,r));
  }
  s.part('rock',u,y+.29,v,.56,.42,.44,'#66503b');
  for(let i=0;i<38;i++){
    const a=r()*TAU,rad=Math.sqrt(r()),xx=u+Math.cos(a)*rad*.49,zz=v+Math.sin(a)*rad*.37;
    s.part('leaf',xx,y+.32+.34*(1-rad*.56),zz,.06+r()*.03,.018,.036,pick(['#97734b','#aa8757','#7d784b'],r),r()*.2,a);
  }
  block(u,v,1.23,.99);
  for(let j=0;j<2;j++)for(let i=0;i<3;i++){
    const xx=-3.64+i*.61,zz=.96+j*.69;
    stock.plant(xx,height(xx,zz),zz,.41+r()*.42,['apple','plum','satsuma'][(i+j)%3]);
  }
  stock.finish();block(-3.03,1.31,1.67,1.06);
  // A bent willow hoop frames the entrance between two woven nursery hurdles.
  for(const side of [-1,1]){
    const xx=3.43,zz=.70+side*.83,yy=height(xx,zz);
    s.beam(xx,yy,zz,xx-.04,yy+1.49,zz-side*.06,.067,'#927b54');
    s.beam(xx-.04,yy+1.49,zz-side*.06,xx,yy+1.91,zz-side*.36,.049,'#947e57');
    s.beam(xx,yy+1.91,zz-side*.36,xx,yy+2.04,.70,.041,'#9f8a61');
    for(let j=0;j<3;j++) s.part('leaf',xx+.05,yy+1.37+j*.17,zz-side*(.13+j*.056),.095,.13,.044,pick(['#7f9d5a','#91a86b'],r),.1,0,side*.72);
  }
  s.part('box',3.51,height(3.43,-.13)+1.12,-.13,.065,.33,.34,'#8d8058');
}

export function nurseryBorders({s,r,height,detail,block}) {
  // Woven hurdles shelter the young trees. Their open front faces the spring and the trail.
  const posts=[[-3.61,-2.99],[-2.50,-3.17],[-1.37,-3.23],[-.20,-3.14],[.97,-3.12],[2.11,-3.04],[3.00,-2.88]];
  for(let i=0;i<posts.length;i++){
    const [x,z]=posts[i],y=height(x,z);
    s.part('limb',x,y+.44,z,.064,.92,.058,'#8e7755',0,0,(r()-.5)*.08);
    if(i===0)continue;
    const [ax,az]=posts[i-1],ay=height(ax,az);
    for(let j=0;j<5;j++){
      const d=j%2?.052:-.052,hh=.18+j*.12;
      s.beam(ax,ay+hh,az+d,(ax+x)/2,(y+ay)/2+hh+.046,(az+z)/2-d,.032,pick(['#aa916a','#a28a63','#b49b75'],r));
      s.beam((ax+x)/2,(y+ay)/2+hh+.046,(az+z)/2-d,x,y+hh,z+d,.032,pick(['#ac936b','#b39a6d'],r));
    }
    block((ax+x)/2,(az+z)/2,.16,Math.hypot(x-ax,z-az),Math.atan2(x-ax,z-az));
  }
  const clusters=[[-3.9,-.42],[-3.82,.21],[-3.32,-2.26],[-2.10,-2.63],[-1.27,-2.73],[-1.15,.01],[.94,-2.83],[2.57,-2.73],[-3.63,2.60]];
  for(const [cx,cz] of clusters)for(let j=0;j<17;j++){
    const xx=cx+(r()-.5)*.59,zz=cz+(r()-.5)*.52,y=height(xx,zz),a=TAU*r(),scale=.082+.11*r();
    s.part('rock',xx,y+.021,zz,scale,.042+r()*.031,scale*.84,pick(['#7d945c','#93a16c','#7b8e59'],r),.10,a);
    for(let k=0;k<4;k++){
      const b=a+k*1.57,dx=Math.cos(b)*scale,dz=Math.sin(b)*scale;
      detail.tri([xx,y+.04,zz],[xx+dx*.5-dz*.38,y+scale*.84,zz+dz*.5+dx*.38],[xx+dx,y+scale*.77,zz+dz],'#6f9355','#8aa45d','#9bad65');
    }
    if(j%5===0) {
      s.part('limb',xx,y+.15,zz,.012,.24,.012,'#83985c');
      s.part('leaf',xx,y+.28,zz,.055,.031,.051,'#e8cb83');
    }
  }
  for(let j=0;j<8;j++){
    const x=1.84+j*.16,z=.41+j*.083;
    s.part('rock',x,height(x,z)+.016,z,.13+r()*.045,.036,.10+r()*.03,pick(['#a4aa91','#b3b092'],r),0,r()*TAU);
  }
}
