import {Color} from 'three';
import {point} from './model-form.js';

const tau=Math.PI*2;
const offset=(p,v,d)=>p.clone().addScaledVector(v,d);
const up=point(0,1,0);

function petal(form,base,axis,direction,length,width,height,pigment,foot){
  const across=axis.clone().cross(direction),uv=[],start=form.positions.length/3;
  // Each fleshy tepal cups towards the stigma, then flares out. The
  // rounded shoulder narrows into the short mucro of a prickly-pear tepal.
  for(const [t,w] of [[0,.12],[.29,.59],[.68,1],[.88,.71],[1,.036]]){
    const lift=height*(.34*t+.66*t*t);
    const pos=offset(base,direction,length*t).addScaledVector(axis,lift);
    for(const s of [-1,0,1]){
      const edge=Math.abs(s);
      const p=offset(pos,across,s*w*width).addScaledVector(axis,width*w*(.16*edge-.045*s));
      p.addScaledVector(direction,-.070*length*t*w*edge);
      const n=axis.clone().addScaledVector(direction,-height*(.34+1.32*t)/length).addScaledVector(across,-.18*s).normalize();
      const c=foot.clone().lerp(pigment,.21+.76*t+.025*edge);
      form.positions.push(p.x,p.y,p.z);form.normals.push(n.x,n.y,n.z);form.colors.push(c.r,c.g,c.b);
      uv.push(.5+.46*s*w,t);
    }
  }
  for(let row=0;row<4;row++)for(let col=0;col<2;col++){
    const a=start+row*3+col;form.indices.push(a,a+3,a+1,a+1,a+3,a+4);
  }
  form.surface(start,'petal',uv);
}

function filament(form,root,tip,side,axis,width,head,color){
  const w=side.clone().multiplyScalar(width),b=tip.clone().addScaledVector(axis,head*.62);
  form.triangle(root.clone().sub(w),root.clone().add(w),tip,'#e9c879');
  // Two joined anther lobes. At normal field distance this remains one
  // calm speck of pollen instead of a separate sphere or draw call.
  const shoulder=offset(tip,axis,head*.27),tipLeft=offset(shoulder,side,-head*.61),tipRight=offset(shoulder,side,head*.61);
  const ridge=offset(shoulder,side.clone().cross(axis),head*.47);
  form.triangle(tip,tipLeft,ridge,color);form.triangle(tip,ridge,tipRight,color);
  form.triangle(tipLeft,b,ridge,color);form.triangle(ridge,b,tipRight,color);
}

export function cactusFlower(form,base,scale,angle){
  const axis=point(.16*Math.cos(angle),1,.16*Math.sin(angle)).normalize();
  const u=axis.clone().cross(point(0,0,1)).normalize(),v=axis.clone().cross(u);
  const radial=a=>u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a));
  // The green ovary belongs to the pad and stays under the yellow tepals.
  const throat=offset(base,axis,.026*scale);
  form.stem(offset(base,axis,-.009*scale),throat,.021*scale,.029*scale,'#84995b',7);
  const amber=new Color('#e4a746'),yellow=new Color('#f3ce69'),gold=new Color('#f4d577'),green=new Color('#91a05e');
  for(const [layer,count] of [9,8].entries())for(let j=0;j<count;j++){
    const a=angle+tau*(j+layer*.47)/count,d=radial(a),q=1+.066*Math.sin(j*3.5+angle);
    const start=offset(throat,d,(layer?.013:.020)*scale);
    petal(form,start,axis,d,(layer?.039:.061)*scale*q,(layer?.021:.024)*scale,
      (layer?.064:.042)*scale*q,layer?gold:yellow,layer?amber:green);
  }
  for(let j=0;j<20;j++){
    const a=j*2.40+angle,r=.012+.011*(j%4)/3,d=radial(a);
    const root=offset(throat,d,r*.53*scale);
    const end=offset(throat,d,r*scale).addScaledVector(axis,(.038+.011*(j%3)/2)*scale);
    filament(form,root,end,axis.clone().cross(d),axis,.0013*scale,.0070*scale,j%3?'#e3a639':'#efbb4d');
  }
  const style=offset(throat,axis,.059*scale);
  form.stem(throat,style,.0038*scale,.0028*scale,'#bdc68a',5);
  for(let j=0;j<5;j++){
    const d=radial(angle+j*tau/5),side=axis.clone().cross(d);
    const node=offset(style,d,.0062*scale).addScaledVector(axis,.0068*scale);
    form.triangle(offset(style,side,.0027*scale),offset(style,side,-.0027*scale),node,'#a3b56d');
  }
}

export function grapeInflorescence(form,top,size,random){
  const move=(p,x,y,z)=>point(p.x+x*size,p.y+y*size,p.z+z*size);
  const middle=move(top,.007,-.074,.006),axis=move(top,.015,-.17,.020);
  form.stem(top,middle,.0064*size,.0043*size,'#9ba369',5);
  form.stem(middle,axis,.0043*size,.0022*size,'#a5ad76',4);
  for(let j=0;j<8;j++){
    const a=j*2.40,seat=top.clone().lerp(axis,.13+.79*j/8);
    const reach=.084-.0056*j,side=point(-Math.sin(a),0,Math.cos(a)),d=point(Math.cos(a),0,Math.sin(a));
    const end=offset(seat,d,reach*size).addScaledVector(up,-.029*size);
    form.stem(seat,end,.0036*size,.00165*size,'#a8af75',4);
    for(let k=0;k<3;k++){
      const opening=(j+k)%3===0;
      const from=seat.clone().lerp(end,.55+.21*k);
      const reach=.015+.010*random(),drop=.007+.011*random(),twist=(k-1)*.019+(random()-.5)*.009;
      const at=offset(from,d,reach*size).addScaledVector(side,twist*size).addScaledVector(up,-drop*size);
      form.stem(from,at,.0018*size,.00105*size,'#a9ae74',3);
      form.rock(at,point(.0051,opening?.0042:.0062,.0051).multiplyScalar(size),opening?'#b9b97b':'#abb377');
      if(!opening)continue;
      // The corolla falls away as a cap. What shows on open grape flowers
      // is the little green ovary and its ring of cream pollen-bearing tips.
      for(let n=0;n<5;n++){
        const h=a+tau*n/5,q=point(Math.cos(h),0,Math.sin(h)),normal=point(-.18,.98,.08);
        const p=offset(at,q,.0074*size).addScaledVector(normal,.0057*size);
        filament(form,at,p,normal.clone().cross(q),normal,.00085*size,.0038*size,'#d4c993');
      }
    }
  }
}
