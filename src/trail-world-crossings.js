import { finishSurface } from './world-surface.js';
import { pick, Triangles } from './world-geometry.js';

const wood=['#8c765b','#9c8365','#ab9271','#927c62','#b59c79'];
const grey=['#82908a','#8c9890','#a4a698','#a9aa9a','#91978c'];
const stoneCap=['#a7a999','#b8b8a6','#a1ac9a'];
const curve=(a,b,t)=>a+(b-a)*t;
function line(s,a,b,r,color,shape='limb',wide=r){s.beam(...a,...b,r,color,shape,wide);}
function rope(s,a,b,sag,r,color,steps=5){
  let last=a;
  for(let i=1;i<=steps;i++){
    const t=i/steps,next=[curve(a[0],b[0],t),curve(a[1],b[1],t)-sag*4*t*(1-t),curve(a[2],b[2],t)];
    line(s,last,next,r,color);last=next;
  }
}
function timberDeck(s,f,r,ropeStyle){
  const {x,half,width}=f.bridge,n=ropeStyle?34:29;
  const deck=(z)=>f.deck(z),d=2*half/n;
  for(let j=0;j<n;j++){
    const z=-half+(j+.5)*d,h=deck(z),pitch=-Math.atan2(deck(z+d*.50)-deck(z-d*.50),d);
    s.part('box',x+(r()-.5)*.045,h-.055,z,width+.03+r()*.045,.109,d*(ropeStyle?.91:.965),pick(wood,r),pitch,(r()-.5)*.008);
    if(j%3===0)for(const side of[-1,1])s.part('round',x+side*width*.38,h+.003,z,.017,.009,.017,'#6c6a5c',pitch);
  }
  if(ropeStyle){
    for(const side of [-1,1]){
      const hx=x+side*(width*.5+.12),foot=x+side*(width*.50-.03),slots=9;
      for(const near of [-1,1]){
        const z=near*(half-.20),y=deck(z);
        line(s,[foot,y-1.16,z],[hx,y+1.35,z],.115,'#82745e');
        line(s,[hx,y+1.24,z],[hx+side*.27,f.land(hx+side*.27,z+near*1.19)+.10,z+near*1.19],.053,'#ad956f');
        for(let band=0;band<4;band++)s.part('round',hx,y+.92+band*.044,z,.127,.036,.127,'#b2a281');
      }
      const top=(z)=>deck(z)+1.19-.24*(1-(z/half)**2),rail=(z)=>deck(z)+.48-.095*(1-(z/half)**2);
      for(let j=0;j<slots;j++){
        const z0=-half+.2+j*(2*half-.4)/slots,z1=-half+.2+(j+1)*(2*half-.4)/slots;
        for(const [Y,rad,tint]of [[top,.051,'#9e8969'],[rail,.032,'#b29c73']]){
          rope(s,[hx,Y(z0),z0],[hx,Y(z1),z1],.021,rad,tint,2);
        }
        rope(s,[hx,top(z0),z0],[foot,deck(z1)+.025,z1],.029,.018,'#ac9570',2);
        rope(s,[foot,deck(z0)+.025,z0],[hx,rail(z1),z1],.018,.014,'#b5a17e',2);
        if(j%2===0)line(s,[foot,deck(z0)-.17,z0],[hx,top(z0),z0],.037,'#968166');
        line(s,[foot,deck(z0)-.18,z0],[foot,deck(z1)-.18,z1],.066,'#726751');
      }
    }
  }else{
    for(const side of[-1,1]){
      const xx=x+side*(width*.5-.095);
      line(s,[xx,deck(-half)-.15,-half],[xx,deck(0)-.15,0],.105,'#75634f','box',.11);
      line(s,[xx,deck(0)-.15,0],[xx,deck(half)-.15,half],.105,'#75634f','box',.11);
      const posts=[-half+.20,-half*.51,.07,half*.51,half-.20];
      for(let j=0;j<posts.length;j++){
        const z=posts[j],yy=deck(z);
        line(s,[xx,Math.min(f.land(xx,z)-.15,yy-.50),z],[xx+side*.035,yy+.88,z],.084,pick(wood,r));
        if(j)rope(s,[xx+side*.035,deck(posts[j-1])+.76,posts[j-1]],[xx+side*.035,yy+.76,z],.092,.029,'#beab81',4);
        s.part('round',xx+side*.032,yy+.75,z,.091,.067,.091,'#aa9772');
      }
    }
  }
}

function archDeck(root,s,f,r){
  const {x,half,width}=f.bridge,span=half-.35,parts=17,tri=new Triangles();
  const crown=f.water(x)+2.05,base=f.water(x)-.08,lift=crown-base;
  const arch=(angle,outer,side)=>[x+side*(width*.5-.02),base+Math.sin(angle)*(lift+outer*.34),Math.cos(angle)*(span+outer*.18)];
  for(let j=0;j<parts;j++){
    const a=j*Math.PI/parts,b=(j+1)*Math.PI/parts,ia=a+.0025,ib=b-.0025,cc=pick(grey,r);
    const lo=[arch(ia,0,-1),arch(ib,0,-1),arch(ib,0,1),arch(ia,0,1)];
    tri.tri(lo[0],lo[1],lo[2],cc);tri.tri(lo[0],lo[2],lo[3],cc);
    for(const side of[-1,1]){
      const v0=arch(ia,0,side),v1=arch(ib,0,side),v2=arch(ib,1,side),v3=arch(ia,1,side);
      const cap=pick(stoneCap,r);
      tri.tri(v0,v1,v2,cap);tri.tri(v0,v2,v3,cap);
      const aa=[v3[0]-.04*side,f.deck(v3[2])-.09,v3[2]],bb=[v2[0]-.04*side,f.deck(v2[2])-.09,v2[2]];
      tri.tri(v3,v2,bb,cc);tri.tri(v3,bb,aa,cc);
    }
  }
  const masonry=tri.mesh(root,{name:'trail-masonry-arch'});
  finishSurface(masonry.material,'rock',false);
  for(const side of[-1,1])for(let row=0;row<9;row++)for(let j=-8;j<=8;j++){
    const z=j*.435+(row%2)*.21;
    if(Math.abs(z)>span+.07)continue;
    const y=f.deck(z)-.23-row*.20;
    const archTop=base+(lift+.34)*Math.sqrt(Math.max(0,1-(z/(span+.18))**2));
    if(y-.095<archTop+.02)continue;
    s.part('masonry',x+side*(width*.5-.034),y,z,.071,.182,.407,pick(grey,r),0,(r()-.5)*.04,.006);
  }
  const rows=19,d=2*half/rows;
  for(let j=0;j<rows;j++){
    const z=-half+(j+.5)*d,h=f.deck(z),pitch=-Math.atan2(f.deck(z+d*.5)-f.deck(z-d*.5),d);
    const joints=(j%3===0?[0,.57,1]:j%3===1?[0,.31,.74,1]:[0,.46,1]);
    for(let k=1;k<joints.length;k++){
      const a=joints[k-1],b=joints[k];s.part('masonry',x+(a+b-1)*width*.5,h-.065,z,width*(b-a)-.014,.127,d-.014,pick(stoneCap,r),pitch);
    }
    for(const side of[-1,1]){
      const xx=x+side*(width*.5-.072),height=.31+.066*Math.sin(z*.88)+.075*(j%3===1);
      s.part('masonry',xx,h+height*.5,z,.20,height,d-.011,pick(grey,r),pitch);
      s.part('masonry',xx,h+height+.035,z,.245,.077,d-.018,pick(stoneCap,r),pitch,(r()-.5)*.06);
      if(j%3===0)s.part('rock',xx-side*.019,h+height+.078,z+.03,.091,.020,.105,'#8c9a67');
    }
  }
  for(const side of[-1,1])for(const end of[-1,1]){
    const xx=x+side*(width*.50+.03),z=end*(half-.17),y=f.deck(z);
    for(let j=0;j<2;j++)s.part('masonry',xx,y+.15+j*.28,z,.38,.29,.41,pick(grey,r));
    s.part('masonry',xx,y+.60,z,.45,.117,.465,'#b1b3a0');
  }
}

function pictogram(s,region,y){
  // Both faces carry the same little coloured region sign, readable from either end.
  for(const side of [-1,1]){
    const z=side*.074;
    if(region==='coast'){
      for(let j=0;j<2;j++)for(let k=0;k<3;k++){
        const u=-.23+k*.145,v=y+.055+j*.105,h=k%2?.052:-.037;
        line(s,[u,v,z],[u+.15,v+h,z],.022,'#a4cbc3');
      }
    }else if(region==='highland'){
      for(const [u,w,h]of [[-.10,.21,.19],[.13,.14,.13]]){
        line(s,[u-w,y+.04,z],[u,y+.04+h,z],.023,'#c0c9ac');
        line(s,[u,y+.04+h,z],[u+w,y+.04,z],.023,'#c0c9ac');
      }
    }else{
      line(s,[0,y+.023,z],[0,y+.24,z],.022,'#b8c398');
      s.part('leaf',-.094,y+.12,z,.112,.042,.019,'#bac896',0,0,.48);
      s.part('leaf',.075,y+.18,z,.107,.046,.019,'#a5bc88',0,0,-.49);
    }
  }
}

function signs(s,field,block){
  const {spec}=field;
  for(let k=0;k<2;k++){
    const end=k===0?spec.route[0]:spec.route.at(-1),next=k===0?spec.route[1]:spec.route.at(-2);
    const dx=next[0]-end[0],dz=next[1]-end[1],len=Math.hypot(dx,dz),side=k?1:-1;
    const x=end[0]+side*dz/len*1.72,z=end[1]-side*dx/len*1.72,region=spec.regions[k],y=field.land(x,z);
    s.frame(x,y,z,Math.atan2(dx,dz),()=>{
      s.part('limb',0,.85,0,.106,1.78,.106,region==='coast'?'#a5967d':'#806c53',0,0,.028);
      s.part('rock',0,.075,0,.28,.16,.27,region==='highland'?'#9ba498':'#ada58b');
      s.part('box',0,1.40,0,.83,.35,.13,'#596b5c',0,0,-.033);
      s.part('box',0,1.74,0,.40,.087,.18,'#ac9270');
      pictogram(s,region,1.28);
      for(const u of[-.32,.32])for(const k of[-1,1])s.part('leaf',u,1.39,k*.071,.022,.019,.012,'#b3a381');
      if(region==='coast')for(let j=0;j<3;j++)s.part('round',0,1.01+j*.054,0,.115,.036,.115,'#bdaf91');
    });
    block(x,z,.35);
  }
}
export function addTrailCrossing(root,s,field,r,block){
  if(field.bridge.style==='arch')archDeck(root,s,field,r);
  else timberDeck(s,field,r,field.bridge.style==='rope');
  signs(s,field,block);
}
