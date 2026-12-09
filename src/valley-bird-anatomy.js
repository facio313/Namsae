import {Float32BufferAttribute} from 'three';
import {Form,point} from './model-form.js';

const TAU=Math.PI*2;
export const birdSpecies={
  meadow:{name:'제비',back:'#344957',belly:'#d9c8a7',throat:'#a66743',head:'#354650',beak:'#514a3c',
    upper:'#394d58',under:'#6c7270',tips:'#293a44',lining:'#acaea1',tail:'#354753',wing:'forked'},
  coast:{name:'갈매기',back:'#91a0a0',belly:'#efede1',throat:'#ede9d6',head:'#f4f0dc',beak:'#c7a052',
    upper:'#99a5a4',under:'#dbd9c9',tips:'#465156',lining:'#c1c5ba',tail:'#e2e1d2',wing:'long'},
  highland:{name:'말똥가리',back:'#765e49',belly:'#b29b75',throat:'#c7b08a',head:'#8a7357',beak:'#796648',
    upper:'#735943',under:'#b9a786',tips:'#514538',lining:'#98775a',tail:'#9b846c',wing:'fingered'},
};

// Cross sections along the bird's line of flight (+Z). The upper back and
// lower breast meet around the sides, continuing into the neck and forehead.
function fuselage(f,b){
  const r=b.wing==='long'?1:b.wing==='fingered'?1.13:.82;
  const sections=[[-.32,.017,.019,.008],[-.245,.051,.049,.011],[-.14,.084,.081,.017],
    [-.012,.103,.100,.026],[.104,.090,.094,.034],[.177,.061,.061,.040],
    [.232,.066,.063,.070],[.292,.060,.052,.070],[.335,.040,.032,.065],[.353,.020,.021,.060]];
  const rings=sections.map(([z,w,h,y])=>Array.from({length:14},(_,i)=>{
    const a=i*TAU/14;return point(Math.cos(a)*w*r,y+Math.sin(a)*h*r,z);
  }));
  for(let j=1;j<rings.length;j++)for(let i=0;i<14;i++){
    const k=(i+1)%14,sin=Math.sin((i+.5)*TAU/14);
    const tint=j>6?(sin>-.23?b.head:b.throat):j>4&&sin<0?b.throat:sin>.10?b.back:b.belly;
    const normal=(row,col)=>{
      const along=rings[Math.min(rings.length-1,row+1)][col].clone().sub(rings[Math.max(0,row-1)][col]);
      return rings[row][(col+1)%14].clone().sub(rings[row][(col+13)%14]).cross(along).normalize();
    };
    const a=rings[j-1][i],c=rings[j][k],d=rings[j][i],p=rings[j-1][k];
    const na=normal(j-1,i),nb=normal(j-1,k),nc=normal(j,k),nd=normal(j,i);
    f.triangle(a,p,c,tint,[na,nb,nc]);f.triangle(a,c,d,tint,[na,nc,nd]);
  }
  const hooked=b.wing==='fingered',long=b.wing==='long';
  const back=point(0,.084,.335),lower=point(0,.052,.341),end=point(0,hooked?.053:.067,long?.449:hooked?.396:.384);
  for(const side of [-1,1]){
    const edge=point(side*.025,.063,.341);
    f.triangle(back,edge,end,b.beak);f.triangle(lower,end,edge,hooked?'#514c3c':b.beak);
    f.rock(point(side*.057*r,.086,.278),point(.008,.009,.009),'#303632');
    if(long)f.rock(point(side*.057*r,.088,.280),point(.0019,.0026,.0026),'#e8dec2');
  }
  if(hooked)f.triangle(end,point(.005,.064,.380),point(.001,.045,.393),'#4c493e');
}

// Each station is span, leading edge, trailing edge, and dihedral. The three
// planforms are a swept swallow, a gull's angled hand, and a broad raptor arm.
const wings={
  forked:[[.038,.088,-.177,0],[.19,.116,-.181,.014],[.38,.161,-.115,.036],[.56,.154,-.071,.050],
    [.73,.059,-.155,.034],[.89,-.115,-.250,.012],[1,-.315,-.319,-.012]],
  long:[[.037,.095,-.183,0],[.19,.143,-.216,.020],[.41,.202,-.190,.050],[.60,.225,-.133,.069],
    [.73,.160,-.110,.052],[.88,.060,-.146,.020],[1,-.112,-.145,-.022]],
  fingered:[[.040,.123,-.208,0],[.22,.158,-.285,.011],[.43,.188,-.299,.022],[.64,.161,-.268,.041],
    [.77,.149,-.229,.037],[.85,.092,-.161,.031],[.88,.038,-.056,.021]],
};
function feather(f,root,tip,width,tint,ridge,pointed=false){
  const dx=tip.x-root.x,dz=tip.z-root.z,n=Math.hypot(dx,dz);
  const nx=-dz/n,nz=dx/n;
  let last=null;
  const lengths=[0,.31,.62,.82,.94,1],widths=pointed?[.09,.83,1,.70,.31,0]:[.30,.90,1,.90,.55,.10];
  for(let i=0;i<lengths.length;i++){
    const u=lengths[i],k=widths[i]*width,mid=root.clone().lerp(tip,u);
    mid.y+=width*.13*Math.sin(u*Math.PI);
    const left=point(mid.x+nx*k,mid.y-k*.075,mid.z+nz*k);
    const right=point(mid.x-nx*k*.74,mid.y-k*.095,mid.z-nz*k*.74);
    if(last){
      f.triangle(last.left,left,mid,tint);f.triangle(last.left,mid,last.mid,tint);
      f.triangle(last.mid,mid,right,ridge);f.triangle(last.mid,right,last.right,ridge);
    }
    last={left,mid,right};
  }
}

function coverts(f,b,s){
  // Secondary coverts overlap toward the trailing edge. Their tips follow
  // the chord of the wing, leaving its leading edge smooth and uninterrupted.
  const hawk=b.wing==='fingered',gull=b.wing==='long';
  const tones=hawk?['#7b624c','#826953','#745c46']:gull?['#9aa8a7','#a4afad','#a2adac']:['#41525c','#49595e','#3e5058'];
  for(let i=0;i<8;i++){
    const u=i/7,x=.13+u*(hawk?.54:.51),y=.030+.046*u;
    const root=point(s*x,y,.072+.055*u),tip=point(s*(x+.071+.036*u),y-.003,-.139+.065*u);
    feather(f,root,tip,hawk?.042:.036,tones[i%3],tones[(i+1)%3]);
  }
  if(hawk)for(let i=0;i<8;i++){
    const u=i/7,x=.125+u*.47,y=-.008+.033*u;
    const a=point(s*x,y,.039),b0=point(s*(x+.057),y-.001,-.164+.029*u);
    feather(f,a,b0,.011,'#897356','#968167',true);
  }
}
function wing(f,b,s){
  const stations=wings[b.wing],steps=[0,.32,.73,1];
  const skins=[1,-1].map(face=>stations.map(([x,leading,trailing,y])=>steps.map(t=>
    point(s*x,y+(face===1?.025:-.012)*Math.sin(Math.PI*t)*(1-.67*x),leading+(trailing-leading)*t))));
  for(let side=0;side<2;side++)for(let i=1;i<stations.length;i++)for(let j=1;j<steps.length;j++){
    const row=skins[side][i],previous=skins[side][i-1];
    let tint=side===0?b.upper:b.under;
    if(i>=stations.length-2&&b.wing!=='fingered')tint=b.tips;
    else if(j===3)tint=side===0?b.tips:b.lining;
    else if(b.wing==='fingered'&&side===1&&i===4)tint='#79654f';
    const a=previous[j-1],c=row[j],p=row[j-1],d=previous[j];
    const reverse=(s<0)!==(side===1);
    if(reverse){f.triangle(a,c,p,tint);f.triangle(a,d,c,tint);}
    else {f.triangle(a,p,c,tint);f.triangle(a,c,d,tint);}
  }
  coverts(f,b,s);
  const wide=b.wing==='fingered',gull=b.wing==='long';
  if(wide){
    for(let i=0;i<6;i++){
      const t=i/5,start=point(s*(.62+.13*t),.032,-.22+.34*t);
      const end=point(s*(.84+.164*Math.sin(.45+t*2.19)),.013+.015*t,-.355+.44*t);
      feather(f,start,end,.032-i*.0011,b.tips,i%2?b.upper:'#64513e',true);
    }
  }else if(gull){
    for(let i=0;i<3;i++){
      const start=point(s*(.70+i*.061),.047-i*.008,-.102);
      const end=point(s*(.84+i*.063),.014-i*.009,-.160+.002*i);
      feather(f,start,end,.029-i*.004,b.tips,'#566166');
      const spot=end.clone().lerp(start,.14);
      feather(f,spot,end,.010,'#e5e5d8','#cfd4cd');
    }
  }
}
function tail(f,b){
  const fork=b.wing==='forked',raptor=b.wing==='fingered';
  const wide=fork?.14:raptor?.185:.13;
  // The outer feathers open first while the inner vanes remain overlapped
  // at the rump. Swallows alone have the long, split outer streamers.
  for(const i of [-4,4,-3,3,-2,2,-1,1,0]){
    const t=i/4,w=Math.abs(t),start=point(t*.033,.013+(1-w)*.006,-.196);
    const z=fork?-.341-.263*w**2.7:raptor?-.528+.040*w*w:-.428+.025*w*w;
    const end=point(t*wide,.017-w*.012,z);
    feather(f,start,end,fork?.025:raptor?.040:.032,b.tail,i%3?b.tail:b.lining,fork&&w>.65);
    if(raptor){
      const a=start.clone().lerp(end,.72),c=start.clone().lerp(end,.87);a.y+=.0017;c.y+=.0017;
      feather(f,a,c,.018,'#6a5646','#77624d');
    }
  }
}

function mantle(f,b){
  const gull=b.wing==='long',hawk=b.wing==='fingered';
  for(const s of [-1,1]){
    const root=point(s*.043,.099,.080),tip=point(s*(gull?.077:.081),.052,-.157);
    feather(f,root,tip,.019,b.back,b.lining);
    // Small retracted feet sit against the belly, behind the center of lift.
    // They become visible from below while the bird passes overhead.
    const hip=point(s*.034,-.045,-.062),heel=point(s*.039,-.057,-.115);
    f.stem(hip,heel,hawk?.0083:.0048,hawk?.0052:.0030,hawk?'#aa884d':gull?'#a29575':'#5b574e',6);
    for(const bend of [-1,0,1]){
      const toe=point(s*.040+bend*.009,-.053,-.138+Math.abs(bend)*.004);
      f.stem(heel,toe,hawk?.0029:.0019,.0014,hawk?'#a98d55':'#928773',5);
    }
  }
}
export function birdGeometry(region){
  const b=birdSpecies[region],f=new Form(),marks=[];
  function segment(id,draw){const first=f.positions.length/3;draw();marks.push([first,f.positions.length/3,id]);}
  segment(0,()=>{fuselage(f,b);mantle(f,b);});segment(2,()=>tail(f,b));
  for(const s of [-1,1])segment(s,()=>wing(f,b,s));
  const geometry=f.mesh(null,b.name).geometry,tags=new Float32Array(f.positions.length/3);
  for(const [a,z,id] of marks)tags.fill(id,a,z);
  geometry.setAttribute('birdPart',new Float32BufferAttribute(tags,1));
  return geometry;
}
