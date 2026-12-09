import {point,randomSource} from './model-form.js';
import {finish as C} from './gardener-surface.js';

export function islandMoss(f,x,y,z,width,depth,seed,surface=null){
  const rand=randomSource(seed),hues=[C.mossDark,C.moss,'#86955a','#a2aa6e','#778753'];
  const rw=(a,r)=>{
    const px=x+Math.cos(a)*width*r,pz=z+Math.sin(a)*depth*r;
    return point(px,(surface?surface(px,pz):y)+.005*(1-r),pz);
  };
  const spokes=17,outer=[],inner=[];
  for(let i=0;i<spokes;i++){
    const a=2*Math.PI*i/spokes,r=.69+.36*rand(),edge=rw(a,r),middle=rw(a,r*.53);
    edge.y+=.002+.004*rand();middle.y+=.010+.009*rand();outer.push(edge);inner.push(middle);
  }
  const centre=point(x,(surface?surface(x,z):y)+.020,z);
  for(let i=0;i<spokes;i++){
    const n=(i+1)%spokes,tint=hues[i%5===0?2:i%2];
    f.triangle(outer[i],inner[i],inner[n],tint);f.triangle(outer[i],inner[n],outer[n],tint);
    f.triangle(centre,inner[n],inner[i],hues[(i+1)%4]);
  }
  for(let i=0;i<15;i++){
    const a=rand()*Math.PI*2,r=Math.sqrt(rand()),size=(.15+rand()*.18)*width;
    const base=rw(a,r);base.y+=.009*(1-r)+.003;
    f.rock(base,point(size,size*(.37+.21*rand()),size*(.64+.45*rand())),hues[i%hues.length],i%3===0,[0,a,0]);
    if(i%2===0){
      const tip=base.clone().add(point(.005,size*.68,-.006));
      f.stem(base,tip,.0021,.0012,C.mossDark,5);
      for(let j=0;j<3;j++)f.leaf(tip,a+j*2.1,size*(.75+rand()*.6),size*.25,size*(.24+rand()*.37),hues[(i+j+1)%hues.length],{arch:.35});
    }
  }
  // A feathery fern curls out of the moss instead of sitting as a flat leaf.
  const base=rw(2.0,.43),az=seed%2?-.44:2.49;
  const dx=Math.cos(az),dz=Math.sin(az),length=width*.95;
  const stem=t=>base.clone().add(point(dx*length*t,length*(.23*Math.sin(t*Math.PI)+t*.64),dz*length*t));
  for(let j=0;j<5;j++){
    const t=j/5;f.stem(stem(t),stem(t+.2),.0017,.0012,C.mossDark,5);
    const scale=length*(.19+.14*Math.sin(t*Math.PI))*(1-.46*t);
    if(j)for(const side of [-1,1])f.leaf(stem(t),az+side*(1.03-.22*t),scale,scale*.21,scale*.28,hues[j],{arch:.23});
  }
}
// Moss follows the front bevel, interlocking with the patch on the crown.
// Folded tiny leaves grow on both sides of the midrib, in the face plane.
export function mossCascade(f,path,width,seed,surface){
  const rand=randomSource(seed),levels=[],shades=[C.mossDark,'#697d4d','#7f8d55','#91a266','#667e49'];
  const spot=(x,y,h)=>point(x,y,surface(x,y)+h);
  for(let j=0;j<path.length-1;j++)for(let k=0;k<3;k++){
    const t=k/3,total=(j+t)/(path.length-1),x=path[j][0]+(path[j+1][0]-path[j][0])*t;
    const y=path[j][1]+(path[j+1][1]-path[j][1])*t,span=width*(1-.73*total)*(.76+.45*rand());
    levels.push({x,y,span,pts:[spot(x-span,y,.0015),spot(x,y,.0065+.003*rand()),spot(x+span,y,.0015)]});
  }
  const [x,y]=path.at(-1);levels.push({x,y,span:.001,pts:[spot(x-.001,y,.002),spot(x,y,.003),spot(x+.001,y,.002)]});
  for(let j=1;j<levels.length;j++){
    const a=levels[j-1].pts,b=levels[j].pts;
    for(let k=0;k<2;k++){
      f.triangle(a[k],b[k],b[k+1],shades[j%2]);f.triangle(a[k],b[k+1],a[k+1],shades[(j+k)%3]);
    }
  }
  for(let j=0;j<levels.length-1;j++){
    const {x,y,span}=levels[j],base=spot(x,y,.006);
    for(const side of[-1,1]){
      const dx=side*span*(.66+.62*rand()),dy=-span*(.14+.85*rand()),width=span*(.20+.21*rand());
      const p=spot(x+dx*.53,y+dy*.44,.009+.003*rand());
      const a=spot(p.x+dy*.17,p.y+width,.005),b=spot(p.x-dy*.17,p.y-width,.005),tip=spot(x+dx,y+dy,.003+.004*rand());
      const tone=shades[(j+(side===1?2:1))%shades.length];
      f.triangle(base,a,p,tone);f.triangle(a,tip,p,tone);f.triangle(base,p,b,shades[(j+2)%5]);f.triangle(p,tip,b,shades[(j+2)%5]);
    }
  }
}

// Two compound fronds rise from one pauldron. Their leaf pairs thin towards
// the tips so the planted side stays readable at ordinary walking distance.
export function shoulderFern(f,base){
  const ink=['#536e42','#66884d','#86a963','#a8b977'];
  for(const [az,length,height] of [[2.87,.103,.144],[1.86,.079,.102]]){
    const dx=Math.cos(az),dz=Math.sin(az);
    const at=t=>base.clone().add(point(dx*length*t*t,height*(1.65*t-.65*t*t),dz*length*t));
    for(let j=0;j<6;j++){
      const t=j/6;f.stem(at(t),at(t+1/6),.0024*(1-.58*t),.0022*(1-.62*t),ink[0],5);
      if(!j)continue;
      const size=(.026+.011*Math.sin(t*Math.PI))*(1-.53*t);
      for(const side of [-1,1])f.leaf(at(t+(side>0?.021:0)),az+side*(1.22-.25*t),size,size*.29,size*(.31+.18*t),ink[1+(j+(side>0?1:0))%3],{arch:.33});
    }
    f.leaf(at(.94),az,.021,.0049,.014,ink[3],{arch:.26});
  }
}
