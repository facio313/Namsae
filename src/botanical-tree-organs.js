import * as THREE from 'three';
import {point,polar} from './model-form.js';
import {photographedBlade} from './orchard-leaf-studies.js';
import {skin} from './botanical-organs.js';
import {stalk} from './botanical-stalk.js';
import {detailGrid,detailPatch} from './botanical-detail.js';

const tau=2*Math.PI;
const up=point(0,1,0);
const fruitShapes={
  plum:{
    radius:.0375,height:1.18,socket:.77,texture:'bloom',
    profile:[[-.98,.01],[-.94,.23],[-.71,.63],[-.43,.87],[-.03,1],[.35,.96],[.67,.78],[.83,.56],[.91,.30],[.80,.10],[.77,.008]],
  },
  satsuma:{
    radius:.048,height:.78,socket:.79,texture:'cuticle',
    profile:[[-.87,.01],[-.93,.25],[-.82,.53],[-.66,.74],[-.38,.95],[-.09,1],[.25,.98],[.56,.82],[.80,.59],[.88,.30],[.82,.13],[.79,.009]],
  },
  apple:{
    radius:.0575,height:.96,socket:.57,texture:'pome',
    profile:[[-.83,.012],[-.94,.27],[-.91,.44],[-.74,.66],[-.39,.88],[-.035,.99],[.35,1],[.63,.88],[.82,.65],[.81,.43],[.66,.20],[.57,.009]],
  },
};
// Interpolate the hand-measured silhouette, including the apple's stalk
// hollow and the two shoulders of the plum. Use surface arc length for UVs.
for(const shape of Object.values(fruitShapes)){
  const base=shape.profile,curve=new THREE.CatmullRomCurve3(base.map(([y,r])=>point(r,y,0)),false,'centripetal');
  const points=curve.getPoints((base.length-1)*2),distances=[0];
  for(let i=1;i<points.length;i++)distances.push(distances[i-1]+points[i].distanceTo(points[i-1]));
  shape.profile=points.map(p=>[p.y,Math.max(.006,p.x)]);
  shape.latitudes=distances.map(d=>d/distances.at(-1));
}
const shaded=new THREE.Color();

export function orchardLeaf(form,at,angle,id,p,rnd,size=1){
  const first=form.positions.length/3;
  const length=({plum:.149,satsuma:.173,apple:.159}[id])*(.78+rnd()*.54)*size;
  const rise=length*(rnd()*.72-.46);
  const tint=p.leaves[Math.floor(rnd()*p.leaves.length)],curl=(rnd()-.5)*length*.38;
  const petiole=at.clone().add(polar(angle,length*(id==='satsuma'?.067:id==='apple'?.145:.115),length*.046));
  form.stem(at,petiole,length*.014,length*.010,id==='plum'?'#909269':'#899664',3);
  const choice=.5+.5*Math.sin(angle*16.23+at.y*7.17+at.x*12.65-at.z*8.53);
  photographedBlade(form,petiole,angle,length,rise,tint,id,choice,curl);
  form.growingLeaves?.push({first,last:form.positions.length/3,at:at.clone()});
}

function sepals(form,seat,phase,radius,id){
  const citrus=id==='satsuma',length=radius*(citrus?.38:.20),width=radius*(citrus?.095:.065);
  for(let i=0;i<5;i++){
    const angle=phase+tau*i/5;
    const center=seat.clone().add(polar(angle,length*.48,citrus?radius*.060:-radius*.08));
    const end=seat.clone().add(polar(angle+.12,length,citrus?radius*.062:-radius*.055));
    const l=center.clone().add(polar(angle+Math.PI/2,width,0)),r=center.clone().add(polar(angle-Math.PI/2,width,0));
    const ridge=center.clone();ridge.y+=radius*(citrus?.035:-.020);
    const tint=citrus?'#708144':'#80613e';
    form.triangle(seat,r,ridge,tint);form.triangle(seat,ridge,l,tint);
    form.triangle(r,end,ridge,tint);form.triangle(ridge,end,l,tint);
  }
}

function pedicelSeat(from,angle,id,rnd){
  const variation=.81+.30*rnd(),length=id==='satsuma'?.021:id==='plum'?.032:.041;
  const top=from.clone().add(polar(angle,.009+rnd()*.013,-length-rnd()*.014));
  return {variation,top};
}

export function bearingBlossom(forms,from,angle,id,p,rnd){
  const {top}=pedicelSeat(from,angle,id,rnd),f=forms.flowers;
  const fore=from.clone().lerp(top,.55).add(polar(angle,.013,-.002));
  stalk(f,new THREE.QuadraticBezierCurve3(from,fore,top).getPoints(4),
    [.0035,.0031,.0028,.0028,.0031],Array(5).fill(id==='satsuma'?'#829052':p.twigs),{sides:5,pattern:'stalk'});
  const ovary=top.clone();ovary.y-=.002;
  f.oval(ovary,point(.006,.005,.006),id==='satsuma'?'#86904e':'#8b9665');
  orchardBlossom(forms,top,angle,id,p,rnd);
  forms.blossomSites?.push(top);return top;
}

// Attached and picked fruit use this same surface. Keep the original pedicel
// and central hand target while seating the stem inside its actual stem cavity.
export function orchardFruit(forms,from,angle,id,p,ripeness,rnd){
  const form=forms.fruit,first=form.positions.length/3,shape=fruitShapes[id],filling=THREE.MathUtils.clamp((ripeness-.40)/.60,0,1);
  const ripe=THREE.MathUtils.smoothstep(filling,.14,.995);
  const {variation,top}=pedicelSeat(from,angle,id,rnd);
  const radius=shape.radius*(.15+.85*filling**.69)*variation*(p.fruitScale??1);
  const citrus=id==='satsuma',stone=id==='plum';
  const height=radius*shape.height*(p.fruitHeight??1);
  const center=top.clone();center.y-=height*.88;
  forms.fruitSites?.push(center);
  const socket=center.clone();socket.y+=height*shape.socket;
  const bend=from.clone().lerp(socket,.55).add(polar(angle,.013,-.002));
  const pedicel=new THREE.QuadraticBezierCurve3(from,bend,socket).getPoints(4);
  const foot=citrus?.0038:stone?.0022:.0029;
  stalk(form,pedicel,pedicel.map((_,i)=>foot*(1-.19*Math.sin(Math.PI*i/4))),pedicel.map(()=>id==='satsuma'?'#829052':p.twigs),{sides:5,pattern:'stalk'});
  const phase=rnd()*tau;
  const base=new THREE.Color(p.green).lerp(new THREE.Color(p.ripe),ripe);
  const shade=new THREE.Color(p.green).lerp(new THREE.Color(p.shadow),ripe);
  const light=new THREE.Color('#b1c371').lerp(new THREE.Color(p.blush),ripe);
  const peel=new THREE.Color(p.early?'#dfb763':'#d69b63'),wash=new THREE.Color('#afb86c');
  const radial=id==='plum'
    ?(t,a)=>1-.102*Math.max(0,Math.cos(a-phase))**27*Math.sin(Math.PI*t)+.021*Math.cos(a-phase+.83)
    :id==='apple'
      ?(t,a)=>1+(.012+.046*Math.abs(2*t-1)**1.45)*Math.cos(5*a+phase)
      :(t,a)=>1+(.007+.013*(2*t-1)**2)*Math.cos(10*a+phase);
  const pigment=(t,a)=>{
    const sun=(.5+.5*Math.cos(a-phase))**1.42;
    const blush=Math.min(1,(id==='apple'?.32:id==='plum'?.59:.37)*sun*(.22+.78*t));
    shaded.copy(base).lerp(shade,.32*(1-sun)).lerp(light,blush);
    if(id==='apple'){
      // The sun-facing side colours first. A few broken vertical streaks
      // reveal the golden ground colour more clearly on the early apple.
      const stripe=(.5+.5*Math.sin(10*a+.72*Math.sin(3*a+5*t)+.79*t))**3;
      const flank=(1-sun)*(.32+.68*Math.sin(Math.PI*Math.min(1,t+.10))**2);
      shaded.lerp(peel,ripe*flank*((p.early?.23:.07)+(p.early?.34:.14)*stripe));
    }else if(id==='satsuma'&&p.early){
      // This early selection keeps a faint green-gold shoulder around its
      // short calyx while the better-exposed cheeks finish orange.
      const shoulder=THREE.MathUtils.smoothstep(t,.50,.94)*(.43+.57*(1-sun));
      shaded.lerp(wash,ripe*(.61*shoulder+.11*(1-sun)));
    }
    return shaded;
  };
  skin(form,center,shape.profile,point(radius,height,radius),pigment,{sides:40,radial,pattern:shape.texture,vAt:t=>shape.latitudes[Math.round(t*(shape.latitudes.length-1))]});
  if(id==='satsuma')sepals(form,socket,phase,radius,id);
  if(id==='apple'){
    const eye=center.clone();eye.y-=height*.833;
    sepals(form,eye,phase+.17,radius,id);
  }
  if(forms.fruitOrgans){
    const bounds=new THREE.Box3(),vertex=point(0,0,0);
    for(let i=first*3;i<form.positions.length;i+=3)bounds.expandByPoint(vertex.fromArray(form.positions,i));
    forms.fruitOrgans.push({first,last:form.positions.length/3,at:center,radius,frame:bounds.getCenter(point(0,0,0))});
  }
}

export function orchardBlossom(forms,at,angle,id,p,rnd){
  const f=forms.flowers,first=f.positions.length/3;
  const n=point(Math.cos(angle)*.62,.65+rnd()*.27,Math.sin(angle)*.62).normalize();
  const u=n.clone().cross(up).normalize(),v=n.clone().cross(u);
  const citrus=id==='satsuma',plum=id==='plum';
  const size=(citrus?.031:plum?.033:.039)*(.82+rnd()*.37),phase=rnd()*tau;
  const ground=new THREE.Color(p.bloom[Math.floor(rnd()*p.bloom.length)]),pink=new THREE.Color(p.bud),pigment=new THREE.Color();
  function vertex(pos,norm,tint,shade){
    f.positions.push(pos.x,pos.y,pos.z);f.normals.push(norm.x,norm.y,norm.z);
    f.colors.push(tint.r*shade,tint.g*shade,tint.b*shade);
  }
  for(let j=0;j<5;j++){
    const a=phase+tau*j/5,dir=u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a));
    const side=n.clone().cross(dir),variation=.90+.13*rnd(),uv=[];
    const start=f.positions.length/3,width=size*(citrus?.284:plum?.44:.47);
    const rim=citrus?[[.055,.09],[.27,.63],[.55,1],[.78,.83],[.94,.41],[1,.016]]:
      [[.045,.12],[.25,.57],[.54,.96],[.76,1],[.93,.76],[1,.046]];
    for(const [t,w] of rim){
      const raised=citrus?.31:.22;
      const middle=at.clone().addScaledVector(dir,size*t*variation).addScaledVector(n,size*(raised*t*t-.11*t));
      for(const s of [-1,0,1]){
        const edge=Math.abs(s),pos=middle.clone().addScaledVector(side,w*width*s).addScaledVector(n,width*w*(.20*edge-.045*s));
        pos.addScaledVector(dir,-size*.11*w*t*t*edge);
        const normal=n.clone().addScaledVector(side,-s*.22).addScaledVector(dir,.11-2*raised*t).normalize();
        // Rosy buds open to translucent white; the petal claw and outer
        // fringes retain more of the warm underside on apple and plum.
        pigment.copy(ground).lerp(pink,(citrus?.034:plum?.13:.21)*((1-t)**2+.33*w*edge));
        vertex(pos,normal,pigment,.94+.056*t+.024*edge);uv.push(.5+.45*w*s,t);
      }
    }
    for(let k=0;k<rim.length-1;k++)for(let q=0;q<2;q++){
      const i=start+k*3+q;f.indices.push(i,i+3,i+1,i+1,i+3,i+4);
    }
    detailGrid(f,start,rim.length-1,3,true);f.surface(start,'petal',uv);f.petalTissue?.(start,id,uv);
    const seat=at.clone().addScaledVector(n,-size*.10),sep=dir.clone().multiplyScalar(size*.43).add(seat);
    sep.addScaledVector(n,-size*.085);const axis=side.clone().multiplyScalar(size*.086);
    f.triangle(at.clone().add(axis),at.clone().sub(axis),sep,citrus?'#89a16d':'#8c986b');
  }
  const core=at.clone().addScaledVector(n,size*.22);
  f.stem(at,core,size*.11,size*.074,'#b5ad6e',5);
  const count=citrus?15:plum?11:13;
  for(let i=0;i<count;i++){
    const a=i*tau/count+phase,dir=u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a));
    const seat=at.clone().addScaledVector(dir,size*.12),height=i%3===0?.38:.28;
    const head=seat.clone().addScaledVector(dir,size*(citrus?.14:.19)).addScaledVector(n,size*height);
    const across=n.clone().cross(dir),sides=across.clone().multiplyScalar(size*.038);
    const left=head.clone().sub(sides),right=head.clone().add(sides),tip=head.clone().addScaledVector(n,size*.073);
    const first=f.indices.length;
    f.triangle(seat.clone().addScaledVector(across,size*.015),seat.clone().addScaledVector(across,-size*.015),head,'#e8ddb0');
    const outer=head.clone().addScaledVector(dir,size*.032);
    f.triangle(left,right,tip,'#e1ac41');f.triangle(left,tip,outer,'#f0c861');f.triangle(outer,tip,right,'#c99940');
    if(i%2===1)detailPatch(f,first,[]);
  }
  forms.blooms?.push({first,last:f.positions.length/3,at:at.clone(),normal:n,radius:size,offset:.15*(.5+.5*Math.sin(at.x*13.21+at.y*11.73+at.z*5.7))});

}
