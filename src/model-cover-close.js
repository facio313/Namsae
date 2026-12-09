import {Color} from 'three';
import {point,polar} from './model-form.js';

const tau=Math.PI*2,ink=new Color(),mix=new Color();
const at=(p,angle,d,y)=>p.clone().add(polar(angle,d,y));

// One indexed surface from stalk to tip. Pigment follows its own midrib and
// branches, so the lighter clover chevron lies in the lamina.
export function coverBladeSurface(f,base,angle,length,width,rise,type,tint,mark=false,arch=.20,curl=0){
  const from=f.positions.length/3,along=polar(angle,1,0),side=polar(angle+Math.PI*.5,1,0);
  const rings=type==='parallel'?14:18,lanes=8,uv=[];
  for(let row=0;row<=rings;row++)for(let col=0;col<=lanes;col++){
    const t=row/rings,v=col/lanes*2-1,abs=Math.abs(v),sine=Math.max(0,Math.sin(t*Math.PI));
    let span,forward=t;
    if(type==='round'){
      span=sine**.60*(.95+.09*t);
      forward-=.065*Math.exp(-((t-.95)**2)/.0025)*Math.exp(-v*v*11);
    }else if(type==='heart'){
      span=sine**.50*(1.44-t*.86);
      forward-=.26*(abs**1.7)*Math.exp(-((t-.22)**2)/.023);
    }else if(type==='parallel')span=(.07+.93*(1-t)**.68)*(.52+.48*Math.min(t*9,1));
    else span=sine**.73;
    if(row===0||row===rings)span=.009;
    const ripple=1+.026*Math.cos(row*Math.PI)*abs**4,s=width*v*span*ripple;
    const p=base.clone().addScaledVector(along,forward*length).addScaledVector(side,s+curl*t*t);
    p.y+=rise*t+length*arch*sine-width*span*(.31*v*v+.06*abs)+width*.085*v*Math.sin(4.8*t+angle);
    f.positions.push(p.x,p.y,p.z);f.normals.push(0,1,0);
    const chevron=.54+.19*(1-abs),stripe=mark&&abs>.13?Math.exp(-((t-chevron)**2)/.00094):0;
    const lateral=type==='parallel'?.5+.5*Math.cos(v*43):Math.max(0,1-Math.abs(((t*7.2-abs*.79+1)%1)-.5)*13);
    const gain=.94+.047*sine+.026*lateral+.038*(1-abs)**6;
    ink.set(tint).multiplyScalar(gain);
    if(stripe)ink.lerp(mix.set('#c4c69b'),stripe*.37);
    f.colors.push(ink.r,ink.g,ink.b);uv.push(.035+.93*(.5+.5*v*span),.035+.93*t);
    if(row&&col){
      const here=from+row*(lanes+1)+col,left=here-1,prev=here-lanes-1,prevLeft=prev-1;
      f.indices.push(prevLeft,prev,left,prev,here,left);
    }
  }
  // Normals follow the curved lamina across shared rings and fade to the
  // true terminal tangent at the narrow base and tip.
  const a=point(0,0,0),b=a.clone(),c=a.clone(),d=a.clone();
  const get=(i,v)=>v.fromArray(f.positions,i*3);
  for(let row=0;row<=rings;row++)for(let col=0;col<=lanes;col++){
    const index=from+row*(lanes+1)+col;
    get(from+Math.min(rings,row+1)*(lanes+1)+col,b).sub(get(from+Math.max(0,row-1)*(lanes+1)+col,a));
    get(from+row*(lanes+1)+Math.min(lanes,col+1),d).sub(get(from+row*(lanes+1)+Math.max(0,col-1),c));
    d.cross(b).normalize().toArray(f.normals,index*3);
  }
  f.surface(from,type==='round'?'leaflets':type==='heart'?'palmate':type==='parallel'?'parallel':'feather',uv);
  f.tag(from,1);
}

function spoon(f,base,angle,length,width,rise,pigment,fold=1){
  const along=polar(angle,1,0),side=polar(angle+Math.PI*.5,1,0),p=(t,s)=>{
    const v=base.clone().addScaledVector(along,length*t).addScaledVector(side,width*s);
    v.y+=rise*t+length*(.13*Math.sin(Math.PI*t)+fold*.18*s*s);return v;
  };
  const start=p(0,0),mid=p(.56,0),tip=p(.95,0),right=p(.52,.81),rightTop=p(.78,.71),left=p(.52,-.81),leftTop=p(.78,-.71);
  f.triangle(start,left,mid,pigment);f.triangle(mid,right,start,pigment);
  f.triangle(mid,left,leftTop,pigment);f.triangle(mid,leftTop,tip,pigment);f.triangle(mid,tip,rightTop,pigment);f.triangle(mid,rightTop,right,pigment);
}
export function closeCloverHead(f,center,scale){
  const from=f.positions.length/3;
  // The lower points are calyx teeth. Only the open top florets spread their
  // pale standards; older outer wings have the warm tint of fading clover.
  for(let i=0;i<42;i++){
    const level=-.79+(i+.5)/42*1.77,radius=Math.sqrt(1-level*level),a=i*2.3999632;
    const foot=at(center,a,.024*scale*radius,level*.026*scale);
    const calyx=at(foot,a,.017*scale*radius,(.008+level*.007)*scale);
    f.stem(foot,calyx,.0039*scale,.0032*scale,i<12?'#9f967a':'#9fa47e',4);
    const length=(.017+radius*.009)*scale,rise=(.015+level*.012)*scale;
    spoon(f,calyx,a,length,.0068*scale,rise,i<12?'#e2c5ba':i%4?'#f3e8db':'#f8f1e7');
    spoon(f,calyx,a-.40,length*.78,.0048*scale,rise*.67,i<12?'#c9b6a2':'#dbd7c3');
    spoon(f,calyx,a+.40,length*.82,.0048*scale,rise*.71,i%4?'#e9dccb':'#d9bdb4');
  }
  f.head(from,center,.055*scale,'petal');
}
export function closeBuckwheatFlowers(f,base,a,scale){
  const from=f.positions.length/3;
  for(let j=0;j<6;j++){
    const dir=a+j*2.39996,b=at(base,dir,.020*scale*Math.sqrt(j),(.034-.006*j)*scale);
    f.stem(base,b,.0034*scale,.0023*scale,'#ab7770',6);
    if(j===5){f.oval(b,point(.011*scale,.015*scale,.011*scale),'#c898a5');continue;}
    for(let k=0;k<5;k++)spoon(f,b,dir+k*tau/5,.026*scale,.012*scale,.009*scale,j%3?'#f3e9df':'#e3c3c2',.56);
    for(let k=0;k<8;k++){
      const end=at(b,dir+k*tau/8,.0078*scale,(.0125+(k%2)*.003)*scale);
      f.stem(b,end,.00095*scale,.00060*scale,'#dcca98',4);
      f.rock(end,point(.0017*scale,.0023*scale,.0014*scale),'#c18e55');
    }
  }
  f.head(from,base,.04*scale,'petal');
}

export function closeRyeEar(f,base,a,size){
  const from=f.positions.length/3,tip=at(base,a,.038*size,.165*size);
  f.stem(base,tip,.0061*size,.0021*size,'#a59159',7);
  for(let j=0;j<9;j++)for(const sign of [-1,1]){
    const along=a+(sign>0?1.53:-1.48)+(j%2)*.29,t=j/9;
    const start=base.clone().lerp(tip,t),length=(.034-.011*t)*size,rise=(.041-.012*t)*size;
    const end=at(start,along,length,rise);
    for(const [offset,pigment] of [[-.25,'#bdab70'],[.25,'#dcc58a']]){
      spoon(f,start,along+offset,length*1.12,.011*size,rise,pigment,-.83);
      const mid=at(start,along+offset,length*.62,rise*.60);
      f.stem(start,mid,.0013*size,.0010*size,'#c3af70',4);
      f.stem(mid,end,.0010*size,.00064*size,'#b09c5d',4);
    }
    const knee=at(end,along,.008*size,.030*size),bristle=at(end,along,(.021+.008*t)*size,(.070+.017*t)*size);
    f.stem(end,knee,.00135*size,.0008*size,'#d3bd79',4);
    f.stem(knee,bristle,.00080*size,.00014*size,'#dace9c',4);
  }
  f.head(from,base,.12*size,'hull');
}
