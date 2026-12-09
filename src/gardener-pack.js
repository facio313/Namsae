import {point} from './model-form.js';
import {finish as C,hull,pipe,washer} from './gardener-surface.js';

function strap(f,centres,width,tint){
  // Each centre includes a slope across the strap so that it hugs the chest.
  for(let i=1;i<centres.length;i++){
    const [x,y,z,s=0]=centres[i-1],[u,v,w,t=0]=centres[i];
    const a=point(x-width,y,z-s),b=point(x+width,y,z+s);
    const c=point(u+width,v,w+t),d=point(u-width,v,w-t);
    f.triangle(a,b,c,tint);f.triangle(a,c,d,tint);
  }
}

function buckle(f,x,y,z,width,height){
  const corners=[point(x-width,y-height,z),point(x+width,y-height,z),point(x+width,y+height,z),
    point(x-width,y+height,z),point(x-width,y-height,z)];
  pipe(f,corners,.0039,C.brassEdge,7);
  f.stem(point(x,y+height,z-.001),point(x,y-height*.62,z-.002),.0029,.0022,C.brass,6);
}

// The waxed lid is pinned under the straps at either side. Its free centre
// hangs lower, with a little fullness below the roll and at the bottom hem.
function lidPoint(u,v,above=0){
  const edge=Math.abs(u),width=.153+.012*Math.sin(Math.PI*v);
  const top=.348-.012*edge*edge,bottom=.215+.025*edge*edge;
  const fold=Math.sin(Math.PI*v);
  const pressure=.0065*Math.exp(-((edge-.69)**2)/.013)*fold;
  const z=-.286-.023*Math.sin(v*Math.PI*.58)-.009*fold+.016*edge**2.7+pressure;
  return point(u*width,top+(bottom-top)*v,z-above);
}
function patchFace(f,at,u0,v0,u1,v1,color){
  const a=at(u0,v0),b=at(u1,v0),c=at(u1,v1),d=at(u0,v1);
  f.triangle(a,b,c,color);f.triangle(a,c,d,color);
}
function canvasLid(f){
  for(let row=0;row<5;row++)for(let col=0;col<16;col++){
    const u=col/8-1,v=row/5;
    patchFace(f,lidPoint,u,v,u+.125,v+.2,row===4?'#90987e':'#9ba18a');
  }
  const hem=(u,v)=>lidPoint(u,v,.0012);
  for(let col=0;col<20;col++){
    const u=col/10-1,v=u+.1;
    patchFace(f,hem,u,.955,v,1,'#7e8870');
    const a=lidPoint(u,1),b=lidPoint(v,1),c=b.clone(),d=a.clone();
    c.y-=.004;c.z+=.005;d.y-=.004;d.z+=.005;
    f.triangle(a,b,c,C.hide);f.triangle(a,c,d,C.hide);
    patchFace(f,(x,y)=>lidPoint(x,y,.0025),u+.018,.917,u+.069,.929,'#d0c3a1');
  }
  for(const s of [-1,1]){
    // The gusset folds inward between the filled pouch and the outer flap.
    const gusset=(t,v)=>{
      const p=lidPoint(s,v);
      p.x+=s*(.005*Math.sin(t*Math.PI)-.009*t-.004*Math.sin(v*Math.PI*3)*t);
      p.z+=t*(.056+.011*Math.sin(v*Math.PI));p.y-=.004*t;
      return p;
    };
    for(let j=0;j<5;j++)for(let k=0;k<2;k++){
      patchFace(f,gusset,k*.5,j*.2,(k+1)*.5,(j+1)*.2,k?'#7e8870':'#90987e');
    }
    const at=(u,v)=>lidPoint(s*.69+u,v,.004);
    for(let j=0;j<5;j++)patchFace(f,at,-.080,j/5,.080,(j+1)/5,C.leather);
    const end=at(0,1),x=end.x;
    strap(f,[[x,end.y,end.z,0],[x*.98,.179,-.305,0],[x*.96,.146,-.291,0]],.012,C.leather);
    const frame=at(0,.68);
    buckle(f,frame.x,frame.y,frame.z-.006,.016,.013);
    for(let k=0;k<2;k++){
      const hole=at(0,.80+k*.10);
      f.stem(hole,hole.clone().add(point(0,0,-.0015)),.0019,.0018,C.crease,5);
    }
  }
  const label=(u,v)=>lidPoint(u,v,.0028);
  for(let j=0;j<4;j++){
    const u=-.28+j*.14;
    patchFace(f,label,u,.40,u+.14,.62,'#d0c3a1');
  }
  const ink=(u,v)=>lidPoint(u,v,.0047);
  pipe(f,[ink(-.095,.565),ink(.006,.519),ink(.107,.450)],.0015,C.crease,5);
  f.triangle(ink(-.004,.525),ink(-.093,.472),ink(-.080,.523),C.crease);
  f.triangle(ink(.037,.491),ink(.118,.510),ink(.102,.474),C.crease);
  // The little pocket is sewn on, not embossed in the canvas.
  for(const s of [-1,1])for(let j=0;j<3;j++){
    const v=.428+j*.060;
    patchFace(f,ink,s*.249-.003,v,s*.249+.003,v+.027,'#ab926b');
  }
}

function rolledCloth(f,y,z){
  // Two narrow straps compress the roll. Its ends keep their rounded hems
  // and the exposed lap falls away from the outer winding.
  function radius(x){
    return .057-.0055*Math.exp(-((Math.abs(x)-.100)**2)/.00018);
  }
  const surface=(x,a,offset=0)=>{
    const r=radius(x)+offset;
    return point(x,y+Math.sin(a)*r*.97+.0018*Math.cos(x*23),z+Math.cos(a)*r);
  };
  const stations=[-.184,-.157,-.151,-.143,-.123,-.100,-.078,-.044,.010,.064,.081,.100,.125,.145,.153,.160,.185];
  const normals=[];
  for(let j=0;j<=20;j++){const a=j*Math.PI/10;normals.push(point(0,Math.sin(a),Math.cos(a)));}
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i],band=i===2||i===14,tint=band?'#7e8870':'#999e80';
    for(let j=0;j<20;j++){
      const t=j*Math.PI/10,u=t+Math.PI/10;
      const a0=surface(a,t),a1=surface(a,u),b0=surface(b,t),b1=surface(b,u);
      f.triangle(a0,b0,b1,tint,[normals[j],normals[j],normals[j+1]]);
      f.triangle(a0,b1,a1,tint,[normals[j],normals[j+1],normals[j+1]]);
    }
  }
  // The visible overlap is stitched through to the next winding.
  const edge=x=>2.12+.12*Math.sin(x*11);
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],b=stations[i];
    const left=surface(a,edge(a),.0008),right=surface(b,edge(b),.0008);
    const lowLeft=surface(a,edge(a)+.072,.0013),lowRight=surface(b,edge(b)+.072,.0013);
    f.triangle(left,right,lowRight,'#757e64');f.triangle(left,lowRight,lowLeft,'#757e64');
    if(b-a>.017)pipe(f,[surface(a+.003,edge(a)+.14,.0016),surface(a+.013,edge(a)+.14,.0016)],.0011,'#c4c3a0',4);
  }
}

// Waxed canvas seed bag, leather carrying harness and rolled kneeling cloth.
// The rear centre below the pouch and each hip are kept free for live plants.
export function carryingHarness(f){
  for(const s of [-1,1]){
    strap(f,[[s*.162,.130,.141,-s*.009],[s*.184,.217,.169,-s*.010],[s*.198,.333,.160,-s*.011],
      [s*.193,.401,.134,-s*.009],[s*.162,.463,.047,-s*.006],[s*.153,.464,-.042,0],
      [s*.153,.392,-.139,0]],.013,C.leather);
    strap(f,[[s*.188,.241,.172,-s*.009],[s*.195,.301,.165,-s*.010]],.014,C.hide);
    washer(f,point(s*.190,.253,.176),point(s*.4,0,.9),.0085,.003,{base:C.leather,rim:C.brassEdge,core:C.brass});
  }
}

export function fieldPack(f){
  hull(f,[[.119,.130,.024,.064,0,-.202],[.136,.156,.041,.082,0,-.203],
    [.188,.168,.046,.087,0,-.209],[.307,.171,.049,.088,0,-.208],
    [.350,.157,.044,.073,0,-.204]],['#655f48',C.leather,C.canvas,'#778164']);
  canvasLid(f);
  // A linen mending patch, its four unequal stitches and a folded field note.
  const patch=[point(.043,.208,-.302),point(.079,.210,-.300),point(.076,.185,-.301),point(.041,.182,-.301)];
  f.triangle(patch[0],patch[1],patch[2],'#8e9277');f.triangle(patch[0],patch[2],patch[3],'#9d9f83');
  for(let i=0;i<4;i++)f.stem(point(.046+.008*i,.203,-.304),point(.048+.008*i,.207,-.304),.0011,.0011,'#d1bd8e',5);
  f.stem(point(-.158,.281,-.240),point(-.162,.319,-.241),.018,.020,'#ac9271',10);
  f.stem(point(-.162,.316,-.241),point(-.162,.326,-.239),.020,.019,'#d5c7a4',10);
  const rollY=.375,rollZ=-.214;
  rolledCloth(f,rollY,rollZ);
  for(const s of [-1,1]){
    // Concentric hem and folded spiral reveal the fabric in profile.
    f.stem(point(s*.178,rollY,rollZ),point(s*.188,rollY,rollZ),.057,.055,'#757e64',16);
    const points=[];
    for(let i=0;i<=17;i++){
      const t=i/17,a=.23+t*Math.PI*3.2,r=.043*(1-t)+.007;
      points.push(point(s*.189,rollY+Math.sin(a)*r,rollZ+Math.cos(a)*r));
    }
    pipe(f,points,.0027,'#b4b594',5);
    f.stem(point(s*.1-.009,rollY,rollZ),point(s*.1+.009,rollY,rollZ),.058,.058,C.leather,16);
  }
  // A closed side sheath beside the spare scion pocket.
  f.stem(point(.168,.178,-.251),point(.177,.295,-.228),.021,.027,C.hide,8);
  f.stem(point(.177,.294,-.228),point(.182,.339,-.217),.015,.015,'#8f6b4b',9);
  f.stem(point(.182,.339,-.217),point(.183,.349,-.216),.017,.014,C.brass,9);
}
