import {Float32BufferAttribute} from 'three';
import {Form,point,randomSource} from './model-form.js';
import {contours} from './fauna-anatomy.js';
import {scaleCoordinates} from './insect-paint.js';

const p=point;
const cuticle={bee:'#54452f',butterfly:'#55564a',ringlet:'#63513f',dragonfly:'#376f66',firefly:'#494634'};

function thread(f,coords,radii,tints,sides=6){
  for(let i=1;i<coords.length;i++)f.stem(coords[i-1],coords[i],radii[i-1],radii[i],Array.isArray(tints)?tints[i-1]:tints,sides);
}
function feelers(f,root,s,type){
  const butterfly=type==='butterfly'||type==='ringlet',bee=type==='bee';
  const tint=cuticle[type],tip=p(s*(butterfly?.033:bee?.026:.017),root.y+(butterfly?.039:.021),root.z+(butterfly?.047:.023));
  thread(f,[root,p(s*(bee?.019:.014),root.y+(bee?.022:.015),root.z+.009),tip],[.0026,.0018,.0011],tint);
  if(butterfly)f.oval(tip,p(.0029,.0041,.0035),type==='ringlet'?'#b59668':'#a3a38a',[.5,0,s*.1]);
}
function legs(f,type){
  const bee=type==='bee',fly=type==='dragonfly',beetle=type==='firefly';
  for(const s of [-1,1])for(let i=0;i<3;i++){
    const rear=i===2,span=bee?.034:beetle?.027:.029;
    const root=p(s*(beetle?.008:.013),-.004,(beetle?.018:.028)-i*(beetle?.010:.015));
    const knee=p(s*(beetle?.015:span+.008*(1-i)),beetle?-.008:-.015,(beetle?.025:.045)-i*(beetle?.015:.035));
    const heel=p(s*(beetle?.014:span+.007),fly?-.031:beetle?-.015:-.037,(beetle?.019:.035)-i*(beetle?.015:.033));
    const toe=p(s*(beetle?.018:span+.018),heel.y-(beetle?.002:.006),heel.z+(beetle?.004:.010));
    const tint=bee?'#6a593b':fly?'#3c544c':beetle?'#605640':'#665d49';
    thread(f,[root,knee,heel,toe],beetle?[.0020,.0017,.0012,.0006]:[bee&&rear?.005:.0039,bee&&rear?.0051:.0030,.0019,.0009],tint);
    if(bee&&rear){
      f.oval(knee.clone().lerp(heel,.53),p(.0062,.0088,.0053),'#c99d46',[.10,s*.21,s*.22]);
    }
  }
}
function bee(f){
  const bands=[-.073,-.059,-.044,-.028,-.011];
  const back=[-.088,...bands.flatMap(z=>[z-.0036,z-.0012,z+.0001,z+.0038]),.002,.009];
  const abdomen=back.map(z=>{
    const t=(z+.089)/.100,bulge=Math.max(.06,Math.sin(Math.PI*t)**.55);
    return [z,-.004+.007*t,.035*bulge*(.73+.36*t),.028*bulge*(.82+.28*t)];
  });
  contours(f,abdomen,20,(z,h)=>{
    if(h<-.64)return '#ac8b5d';
    const offset=z-bands.reduce((a,b)=>Math.abs(z-a)<Math.abs(z-b)?a:b);
    if(offset>-.0043&&offset<.0014)return '#63523b';
    if(offset>=.0014&&offset<.0034)return '#ba9c65';
    return h>.46?'#cba057':'#bd9148';
  });
  const thorax=[[-.007,.004,.013,.015],[.0,.006,.022,.024],[.011,.009,.029,.029],
    [.024,.009,.031,.031],[.037,.008,.026,.027],[.047,.006,.016,.017]];
  contours(f,thorax,18,(_z,h)=>h<-.38?'#716646':h>.75?'#a58b53':'#997e48',true);
  const hairs=f.indices.length,rng=randomSource(218);
  for(let i=0;i<145;i++){
    const a=rng()*Math.PI*2,h=-.23+rng()*1.20,w=Math.sqrt(1-h*h),ny=h,nx=Math.cos(a)*w,nz=Math.sin(a)*w;
    const at=p(.030*nx,.009+.0305*ny,.021+.029*nz),fluff=.0021+.0024*rng();
    const tip=at.clone().add(p((nx*.62+.14)*fluff,(ny*.64-.10)*fluff,(nz*.45-.77)*fluff));
    const across=p(nz*.0012,0,-nx*.0012),color=i%4===0?'#d0b470':i%3?'#b49a60':'#9d874f';
    f.triangle(at.clone().sub(across),at.clone().add(across),tip,color);
  }
  f.fine.push([hairs,f.indices.length]);
  contours(f,[[.039,.010,.014,.016,.23],[.045,.008,.023,.022,.27],[.054,.007,.025,.023,.31],
    [.063,.006,.021,.021,.34],[.071,.003,.011,.011,.43],[.074,.000,.005,.004,.46]],18,
    (z,h)=>z>.063&&h<.45?'#8f764c':h>.64?'#736344':'#5f5640',true);
  for(const s of [-1,1]){
    f.oval(p(s*.0192,.010,.055),p(.0084,.0147,.0123),'#44534b',[.05,s*.24,s*.37]);
    f.rock(p(s*.025,.014,.060),p(.0020,.0023,.0018),'#96a590');
    f.oval(p(s*.019,.024,.026),p(.0041,.0048,.0065),'#8f784e',[.12,s*.31,0]);
    f.oval(p(s*.004,-.003,.069),p(.004,.0046,.0065),'#725c3f',[.31,0,s*.19]);
    feelers(f,p(s*.009,.014,.067),s,'bee');
  }
  thread(f,[p(0,-.006,.068),p(0,-.014,.079),p(.002,-.023,.085)],[.0026,.0017,.0011],'#735841');
}
function butterflyBody(f,type){
  const tint=cuticle[type],dark=type==='ringlet',r=dark?'#8d7650':'#aaa38b';
  contours(f,[[-.079,-.005,.002,.002],[-.068,-.003,.010,.010],[-.048,-.001,.014,.015],
    [-.025,.002,.016,.016],[-.005,.004,.018,.019],[.018,.005,.018,.020],[.035,.007,.013,.015]],
    14,(_z,h,j)=>h<-.45?r:j<4?tint:dark?'#736144':'#7a7a64',true);
  f.oval(p(0,.007,.043),p(.017,.017,.017),tint);
  for(const s of [-1,1]){
    f.oval(p(s*.012,.011,.047),p(.0079,.010,.009),dark?'#554936':'#737b6b');
    feelers(f,p(s*.006,.017,.054),s,type);
  }
  // A short uncoiled proboscis ends near the petals at the visit pose.
  thread(f,[p(0,.001,.056),p(0,-.014,.069),p(.003,-.030,.067),p(.002,-.039,.060)],
    [.0023,.0017,.0013,.0009],dark?'#847052':'#9d9271');
}
function damselfly(f){
  const pale='#639f91',dark='#365f57';
  const sections=[[-.183,-.002,.0030,.0031],[-.172,-.002,.0067,.0060],[-.161,-.001,.0054,.0056]];
  for(let i=0;i<9;i++){
    const t=i/8,z=-.153+.161*t,w=.0053+.0041*t,h=.0056+.0044*t;
    sections.push([z,.0007*t,w,h],[z+.0021,.0007*t,w*.96,h*.95]);
  }
  sections.push([.018,.001,.011,.011]);
  contours(f,sections,14,(_z,h,j)=>j>=4&&j%2===0?dark:h<-.1?'#609580':h>.88?'#92b8a0':pale);
  f.oval(p(0,.007,.031),p(.019,.021,.034),'#488b79',[.21,0,0]);
  for(const s of [-1,1]){
    thread(f,[p(s*.012,.021,.013),p(s*.017,.021,.033),p(s*.011,.025,.049)],
      [.0026,.0024,.0014],'#a9c59a',7);
    f.oval(p(s*.015,.013,.067),p(.0149,.0144,.0159),'#75afa0');
    f.oval(p(s*.019,.018,.073),p(.0075,.0095,.0095),'#4b7d76');
    f.rock(p(s*.023,.024,.077),p(.0034,.0027,.0031),'#c7dbb7',true);
    f.stem(p(s*.009,.024,.075),p(s*.011,.029,.082),.0013,.0006,dark,6);
  }
  f.oval(p(0,.005,.070),p(.014,.009,.012),'#80a78d');
}
function firefly(f){
  contours(f,[[-.057,-.002,.003,.002],[-.050,-.004,.010,.007],[-.035,-.006,.013,.008],
    [-.016,-.004,.015,.009],[.009,-.002,.015,.010],[.020,.001,.011,.008]],14,
    (z,h)=>z<-.030&&h<.14?'#d6df80':h<0?'#7c7753':'#656749');
  for(const s of [-1,1]){
    f.oval(p(s*.020,.007,-.014),p(.0084,.0043,.031),'#635943',[-.12,-s*.55,s*.10]);
    f.oval(p(s*.007,.004,.026),p(.008,.008,.009),'#534a37');
    feelers(f,p(s*.006,.009,.028),s,'firefly');
  }
  f.oval(p(0,.008,.013),p(.014,.0067,.013),'#b58350');
  f.oval(p(0,.011,.013),p(.0081,.0041,.0086),'#6a6650');
}

export function insectBody(type){
  const f=new Form();f.fine=[];
  if(type==='bee')bee(f);
  else if(type==='dragonfly')damselfly(f);
  else if(type==='firefly')firefly(f);
  else butterflyBody(f,type);
  const first=f.indices.length;legs(f,type);f.fine.push([first,f.indices.length]);
  if(type==='firefly'){
    f.flying=[];
    for(const s of [-1,1]){
      const start=f.positions.length/3,root=p(s*.007,.012,.008),mid=p(s*.036,.014,-.001),tip=p(s*.057,.010,-.023);
      const outline=[root,p(s*.018,.013,.007),mid,p(s*.051,.012,-.007),p(s*.058,.0107,-.016),tip,
        p(s*.047,.010,-.025),p(s*.031,.010,-.020),p(s*.018,.0104,-.010)];
      const center=p(s*.031,.014,-.009);
      for(let i=1;i<outline.length;i++)f.triangle(center,outline[i-1],outline[i],i%3?'#acae91':'#b8b99a');
      f.triangle(center,outline.at(-1),root,'#a6ad92');
      f.stem(root,mid,.0011,.0006,'#a1a789',5);
      f.stem(center,p(s*.051,.010,-.021),.0007,.0004,'#929b80',5);
      f.flying.push([start,f.positions.length/3,s]);
    }
  }
  return f;
}

const plots={
  butterfly:[
    [[.004,.031,-.004],[.029,.065,-.010],[.054,.097,-.012],[.082,.119,-.012],[.115,.135,.000],
      [.140,.131,.016],[.156,.114,.030],[.162,.091,.047],[.158,.070,.053]],
    [[.005,.000,-.025],[.036,.013,-.067],[.065,.015,-.090],[.090,.012,-.104],[.109,.002,-.100],
      [.123,-.016,-.085],[.131,-.034,-.065],[.127,-.044,-.049]]],
  ringlet:[
    [[.004,.033,-.007],[.030,.063,-.015],[.061,.085,-.022],[.090,.102,-.018],[.121,.113,-.008],
      [.143,.109,.009],[.160,.094,.024],[.167,.072,.043],[.164,.056,.049]],
    [[.004,.000,-.029],[.036,.011,-.072],[.063,.009,-.092],[.086,.002,-.101],[.109,-.011,-.095],
      [.127,-.025,-.082],[.130,-.039,-.066],[.124,-.052,-.058]]],
  bee:[
    [[.001,.018,-.008],[.023,.035,-.011],[.049,.046,-.006],[.076,.042,.000],[.097,.032,.011],
      [.107,.025,.016],[.109,.021,.019]],
    [[.002,-.005,-.021],[.022,-.003,-.043],[.048,-.007,-.052],[.068,-.016,-.053],[.081,-.027,-.041],
      [.082,-.032,-.035]]],
  dragonfly:[
    [[.002,.032,.018],[.037,.047,.013],[.076,.065,.022],[.119,.079,.032],[.160,.083,.044],
      [.192,.077,.052],[.211,.068,.059],[.214,.064,.062]],
    [[.001,.006,-.017],[.036,.007,-.033],[.075,.002,-.047],[.113,-.002,-.057],[.148,-.015,-.060],
      [.177,-.028,-.057],[.191,-.040,-.052],[.193,-.047,-.048]]],
};
const pigments={
  butterfly:{surface:'#e9e5b9',below:'#c2c49b',rim:'#6e725b',vein:'#969a78',inner:'#e0d9a5'},
  ringlet:{surface:'#ac7a4e',below:'#927753',rim:'#79573f',vein:'#8d694d',inner:'#bd8955'},
  bee:{surface:'#d7ded4',below:'#c6d3c5',rim:'#a6ae95',vein:'#939c83',inner:'#c9d5c3'},
  dragonfly:{surface:'#c5dcd5',below:'#b1cac3',rim:'#81a297',vein:'#77a398',inner:'#b6cec3'},
};
function edge(stations,x){
  let i=1;while(i<stations.length-1&&stations[i][0]<x)i++;
  const a=stations[i-1],b=stations[i],t=Math.max(0,Math.min(1,(x-a[0])/(b[0]-a[0])));
  return [a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t];
}
function dye(f,start,alpha){for(let i=start;i<f.positions.length/3;i++)f.alpha[i]=alpha;}
function wingHeight(x,u,rapid,lobe){
  return (rapid?.008:.012)*Math.sin(u*Math.PI)*Math.sin(Math.PI*Math.min(1,x/(rapid?.22:.17)))+
    x*(rapid?.032:.075)-(lobe?.001:0);
}
function surface(type,lobe,s,x,u,h=.00040){
  const [a,b]=edge(plots[type][lobe],x);
  return p(s*x,wingHeight(x,u,type==='bee'||type==='dragonfly',lobe)+h,a+(b-a)*u);
}
function ribbon(f,pts,width,color,opacity){
  const first=f.positions.length/3;
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);
    if(length<.00001)continue;
    const nx=-dz/length*width,nz=dx/length*width;
    const l0=p(a.x+nx,a.y,a.z+nz),r0=p(a.x-nx,a.y,a.z-nz),l1=p(b.x+nx,b.y,b.z+nz),r1=p(b.x-nx,b.y,b.z-nz);
    f.triangle(l0,r0,r1,color);f.triangle(l0,r1,l1,color);
  }
  dye(f,first,opacity);
}
function wingLobe(f,type,s,lobe){
  const rapid=type==='bee'||type==='dragonfly',tones=pigments[type],sections=plots[type][lobe],dark=type==='ringlet';
  const chord=[0,.12,.30,.52,.72,.88,1],layers=rapid?[1]:[1,-1];
  const span=sections.at(-1)[0],end=sections.length-1;
  for(const side of layers){
    const height=side===1?0:-.00082;
    const grid=sections.map(([x])=>chord.map(u=>surface(type,lobe,s,x,u,height)));
    for(let i=1;i<sections.length;i++)for(let j=1;j<chord.length;j++){
      const u=(chord[j-1]+chord[j])/2;
      let color=rapid?tones.surface:'#ffffff';
      if(rapid){if(u>.85)color=tones.inner;}
      const a=grid[i-1][j-1],b=grid[i][j-1],c=grid[i][j],d=grid[i-1][j],first=f.positions.length/3;
      if((s>0)===(side>0)){f.triangle(a,b,c,color);f.triangle(a,c,d,color);}
      else{f.triangle(a,c,b,color);f.triangle(a,d,c,color);}
      dye(f,first,rapid?(u>.85?.25:.39):1);
      if(!rapid)for(let vertex=first;vertex<f.positions.length/3;vertex++){
        const x=Math.abs(f.positions[3*vertex]),z=f.positions[3*vertex+2],[leading,trailing]=edge(sections,x);
        const across=Math.max(0,Math.min(1,(z-leading)/(trailing-leading)));
        f.paint[vertex]=scaleCoordinates(lobe,side===1?0:1,x/span,across);
      }
    }
  }
  const firstVein=f.indices.length;
  const leading=sections.map(([x])=>surface(type,lobe,s,x,0,.00065));
  ribbon(f,leading,rapid?.00115:.0013,tones.vein,rapid?.89:1);
  // Longitudinal veins branch from the leading spar. Short cross veins
  // enclose transparent cells on damselflies, opaque scales shade butterflies.
  const veins=type==='dragonfly'?[.20,.41,.62,.82]:[.24,.53,.78];
  for(const u of veins){
    const line=[];
    for(let i=1;i<=end;i++){
      const x=sections[i][0],t=x/span;line.push(surface(type,lobe,s,x,u*(.38+.62*t),.00072));
    }
    ribbon(f,line,rapid?.00052:dark?.00069:.00049,tones.vein,rapid?.73:.82);
    if(type==='dragonfly')for(let i=2;i<end;i++){
      const x=sections[i][0],t=x/span,other=Math.min(.97,u+.22);
      ribbon(f,[surface(type,lobe,s,x,u*(.38+.62*t),.00072),surface(type,lobe,s,Math.min(span,x+.009),other*(.38+.62*t),.00072)],.00034,tones.vein,.62);
    }
  }
  f.fine.push([firstVein,f.indices.length]);
  if(type==='dragonfly'){
    ribbon(f,[surface(type,lobe,s,span*.78,.08,.0010),surface(type,lobe,s,span*.88,.10,.0010)],.0026,'#66897c',.91);

  }
}
export function insectWing(type,side){
  const f=new Form();f.fine=[];f.alpha=[];f.paint=[];f.membrane=type==='bee'||type==='dragonfly';
  wingLobe(f,type,side,1);wingLobe(f,type,side,0);return f;
}

// The distant mesh uses the same buffer and retains its complete silhouette.
// Within field-lens range we draw the small legs, hairs and venation as well.
export function insectGeometry(form,material,name){
  const ranges=form.fine,coarse=[],detail=[];
  let index=0;
  for(let i=0;i<form.indices.length;i++){
    while(index<ranges.length&&i>=ranges[index][1])index++;
    const inside=index<ranges.length&&i>=ranges[index][0];
    (inside?detail:coarse).push(form.indices[i]);
  }
  const distanceCount=coarse.length;form.indices=coarse.concat(detail);
  const geometry=form.mesh(material,name).geometry;
  geometry.userData.distantCount=distanceCount;
  if(form.paint&&!form.membrane){
    const count=geometry.attributes.position.count,values=new Float32Array(count*2);
    for(let i=0;i<count;i++){const uv=form.paint[i];values[i*2]=uv?uv[0]:.004;values[i*2+1]=uv?uv[1]:.004;}
    geometry.setAttribute('uv',new Float32BufferAttribute(values,2));
  }
  if(form.membrane){
    const colors=geometry.attributes.color,array=new Float32Array(colors.count*4);
    for(let i=0;i<colors.count;i++){array[i*4]=colors.getX(i);array[i*4+1]=colors.getY(i);array[i*4+2]=colors.getZ(i);array[i*4+3]=form.alpha[i];}
    geometry.setAttribute('color',new Float32BufferAttribute(array,4));
  }
  if(form.flying){
    const tags=new Float32Array(geometry.attributes.position.count);
    for(const [from,to,side] of form.flying)tags.fill(side,from,to);
    geometry.setAttribute('fireWing',new Float32BufferAttribute(tags,1));
    const pos=geometry.attributes.position,lantern=new Float32Array(pos.count);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      if(z<-.029&&Math.abs(x)<.014&&y<-.002)lantern[i]=Math.max(0,Math.min(1,(-.029-z)*125));
    }
    geometry.setAttribute('lantern',new Float32BufferAttribute(lantern,1));
  }
  return geometry;
}
