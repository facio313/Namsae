import {Color,MathUtils,Vector3} from 'three';
import {gridNormals} from './botanical-detail.js';
import {skin} from './botanical-organs.js';
import {gingerBlade} from './botanical-ginger-blade.js';
import {point,polar} from './model-form.js';

const tau=2*Math.PI;
const offset=(p,a,d,y)=>p.clone().add(polar(a,d,y));

// Each apparent internode is a leaf base wrapped around the next leaf.
// At the open lip the ligule stands just behind the departing blade.
function sheath(form,base,lip,angle,radius,shade,young){
  const start=form.positions.length/3,uv=[],sides=7;
  const dark=new Color(shade),green=new Color(young),pigment=new Color();
  const axis=lip.clone().sub(base).normalize(),u=polar(angle,1,0).projectOnPlane(axis).normalize();
  const v=axis.clone().cross(u),radial=new Vector3(),position=new Vector3();
  for(let row=0;row<2;row++)for(let k=0;k<=sides;k++){
    const s=k/sides,fold=Math.cos(tau*s);
    const theta=(s-.5)*tau*(row?.974:1.015);
    radial.copy(u).multiplyScalar(Math.cos(theta)).addScaledVector(v,Math.sin(theta));
    const r=radius*(row?.88:1.09)*(1+.07*fold);
    const flange=row?radius*(.51*Math.max(0,fold)**4-.13):0;
    position.copy(row?lip:base).addScaledVector(radial,r).addScaledVector(axis,flange);
    form.positions.push(position.x,position.y,position.z);
    form.normals.push(radial.x,radial.y,radial.z);
    pigment.copy(dark).lerp(green,.14+.39*row+.12*s);
    form.colors.push(pigment.r,pigment.g,pigment.b);uv.push(s,row);
    if(!row&&k<sides){const n=start+k;form.indices.push(n,n+1,n+sides+1,n+1,n+sides+2,n+sides+1);}
  }
  form.surface(start,'stalk',uv);
}

// Three fleshy scales lap around the same growing point. Each outer rim
// rises to one free tip and the inner scale emerges through the opening.
function gingerBud(f,base,angle,closed,early){
  const baseTint=new Color(early?'#a16b65':'#aa9468'),rim=new Color(early?'#e7c6a9':'#dfd19d');
  const mid=new Color(early?'#c59182':'#c2ab81'),tipTint=new Color(early?'#bdab85':'#abb787'),ink=new Color();
  const core=offset(base,angle,.0010*closed,.0053*closed);
  const axis=polar(angle,.20,1).normalize(),profile=[[-1,.68],[-.67,.96],[-.23,1],[.19,.85],[.52,.55],[.80,.28],[.97,.096],[1,.009]];
  skin(f,core,profile,point(.0026*closed,.0067*closed,.0024*closed),
    (t)=>ink.copy(mid).lerp(tipTint,t*.63),{axis,sides:15,pattern:'stalk'});
  const rows=8,cols=18,uv=[];
  for(let layer=0;layer<3;layer++){
    const first=f.positions.length/3,h=closed*(.0086+layer*.00255),width=closed*(.0047-layer*.00086);
    const turn=angle+layer*2.79;
    uv.length=0;
    for(let j=0;j<=rows;j++){
      const t=j/rows,r=width*(.66+.47*Math.sin(Math.PI*t**.86)-.54*t**2);
      const span=Math.PI*(.97-.953*t**1.42),lean=closed*(.0004+(.0018+layer*.00052)*t*t);
      for(let k=0;k<cols;k++){
        const side=2*k/(cols-1)-1,a=turn+side*span+.18*t;
        const edge=Math.abs(side),swell=r*(1+.038*Math.cos(3*a+t)+.045*edge**5);
        const y=h*(t-.075-.11*edge*edge*Math.sin(Math.PI*t));
        f.positions.push(base.x+Math.cos(angle)*lean+Math.cos(a)*swell,base.y+y,base.z+Math.sin(angle)*lean+Math.sin(a)*swell);
        const stripe=.046*Math.cos(7*a+4*t)+.024*Math.sin(11*a-2*t);
        ink.copy(baseTint).lerp(mid,.23+.58*t).lerp(rim,.66*edge**5+.32*t+stripe).lerp(tipTint,layer*.14*t*t);
        f.colors.push(ink.r,ink.g,ink.b);uv.push(.10+.80*k/(cols-1),.055+t*.89);
        if(j<rows&&k<cols-1){const n=first+j*cols+k;f.indices.push(n,n+cols,n+1,n+1,n+cols,n+cols+1);}
      }
    }
    gridNormals(f,first,rows,cols);
    // Looking outwards, increasing azimuth runs round the shoot in XZ.
    for(let i=first*3;i<f.normals.length;i++)f.normals[i]*=-1;
    f.surface(first,'stalk',uv);
  }
}

const shootOnsets=[-.16,.206,.453];

export function gingerPlant(f,base,size,growth,p,rnd,stress,early){
  const dry=stress==='dry',sodden=stress==='logged';
  const angle=rnd()*tau;
  for(const [i,onset] of shootOnsets.entries()){
    const a=angle+i*2.38+.21*rnd(),heightFactor=.62+.14*rnd(),fan=a+.51+.41*rnd();
    const lengths=Array.from({length:8},()=>rnd());
    if(growth<=onset)continue;
    const development=MathUtils.smoothstep(growth,onset,onset+.46);
    let scale=size*(.035+.965*development);
    const origin=offset(base,a,i*.061*scale,0);
    if(i===0&&growth<.17){
      const closed=1-MathUtils.smoothstep(growth,.014,.17);
      gingerBud(f,origin,fan,closed,early);
      const opened=MathUtils.smoothstep(growth,.001,.081);
      if(opened<.001)continue;
      origin.add(polar(fan,.0026*closed,.0117*closed));
      scale*=opened;
    }
    const height=heightFactor*scale*(early?.94:1)*(i===2?.78:1),reach=(.052+.051*i)*scale;
    const leaves=2+6*MathUtils.smoothstep(growth,onset+.045,onset+.56);
    const stem=t=>offset(origin,a+.19*t,reach*(.19*t+.82*t*t),height*t);
    let previous=stem(-.008);
    for(let j=0;j<Math.ceil(leaves);j++){
      const age=Math.min(1,j/(leaves-1)),opening=MathUtils.smoothstep(leaves-j,0,1);
      const t=.12+.84*age,at=stem(t);
      const dir=fan+(j%2)*Math.PI+.19*Math.sin(2.23*j+a)+.17*age;
      const radius=scale*(.0125-.0057*t);
      const shade=j<2?p.base:early?'#85915e':'#79944d';
      sheath(f,previous,at,dir,radius,shade,j<2?p.petiole:p.leaves[1]);
      const neck=offset(at,dir,radius*.71,-.0012*scale);
      // Middle blades expand most. Upper blades are steeper and partly
      // enfold the new spear. A soft droop develops near the free tip.
      const strength=Math.sin(Math.PI*(.08+.82*age));
      const len=(.187+.148*strength+.044*lengths[j])*scale*(i===2?.88:1)*(.023+.977*opening);
      const width=len*(early?.102:.127)*(.82+.19*strength)*(.21+.79*opening);
      const rise=len*((dry?-.30:sodden?-.16:-.078)+1.05*(1-opening)+.76*age**1.47+.086*Math.cos(j*1.7+a));
      const tint=sodden&&j<2?'#b0a65d':dry&&j%3===0?'#8d9865':p.leaves[(i+j)%3];
      gingerBlade(f,neck,dir,len,width,rise,tint,dry?.116:.228+.043*age,
        len*.092*Math.cos(j*1.6+a),(j%2?-.47:.47)+.22*Math.sin(a+age*2.9));
      previous=at.clone().lerp(previous,.11);
    }
    const heel=stem(.93),top=stem(1.025),end=offset(top,fan+.29,.078*scale,.107*scale);
    sheath(f,heel,top,fan+.3,.0068*scale,p.leaves[1],p.leaves[2]);
    // The narrow, folded blade tapers from the final sheath. There is no
    // exposed cut face at the tip of a growing shoot.
    gingerBlade(f,top,fan+.29,.060*scale,.009*scale,end.y-top.y,p.leaves[2],.12,-.019*scale,.85);
  }
}
