import {point,polar} from './model-form.js';
import {BotanicalForm} from './botanical-surface.js';
import {coverBladeSurface,closeCloverHead,closeBuckwheatFlowers,closeRyeEar} from './model-cover-close.js';

export class CoverForm extends BotanicalForm{
  tags=[];
  tag(from,type){this.tags.push({from,to:this.positions.length/3,type});}
  blade(from,base,angle,length,width,pattern){
    const along=polar(angle,1,0),side=polar(angle+Math.PI*.5,1,0),uv=[];
    for(let j=from*3;j<this.positions.length;j+=3){
      const x=this.positions[j]-base.x,z=this.positions[j+2]-base.z;
      uv.push(Math.max(.01,Math.min(.99,.5+(x*side.x+z*side.z)/(2*width))),
        Math.max(.01,Math.min(.99,(x*along.x+z*along.z)/length)));
    }
    this.surface(from,pattern,uv);this.tag(from,1);
  }
  leaf(base,angle,length,width,rise,color,options={}){
    if(this.close)return coverBladeSurface(this,base,angle,length,width,rise,'parallel',color,false,options.arch??.2,options.curl??0);
    const from=this.positions.length/3;super.leaf(base,angle,length,width,rise,color,options);
    this.blade(from,base,angle,length,width,'parallel');
  }
  head(from,base,size,pattern){
    const uv=[];
    for(let j=from*3;j<this.positions.length;j+=3)uv.push(
      .5+.44*Math.sin((this.positions[j]-base.x)/size*1.55),
      .5+.44*Math.sin((this.positions[j+1]-base.y+(this.positions[j+2]-base.z)*.23)/size*1.55));
    this.surface(from,pattern,uv);this.tag(from,2);
  }
}

const tau=2*Math.PI,foot=point(0,-.018,0);
const at=(p,angle,d,y)=>p.clone().add(polar(angle,d,y));
const mix=(a,b,t)=>a.clone().lerp(b,t);

// Three-sided slender petioles and culms have no end caps hidden inside leaves.
function stalk(f,base,tip,wide,narrow,tint){
  if(f.close)return f.stem(base,tip,wide,narrow,tint,7);
  const a=[],b=[];
  for(let i=0;i<3;i++){a.push(at(base,i*tau/3,wide,0));b.push(at(tip,i*tau/3,narrow,0));}
  for(let i=0;i<3;i++){const j=(i+1)%3;f.triangle(a[i],b[i],a[j],tint);f.triangle(a[j],b[i],b[j],tint);}
}

const shapes={
  round:[[0,0],[.17,-.55],[.61,-1],[.91,-.83],[1,-.26],[.94,0],[1,.34],[.87,.83],[.54,.98],[.17,.55]],
  heart:[[0,0],[-.16,-.47],[-.11,-.82],[.14,-.99],[.47,-.79],[.93,-.12],[1,0],[.67,.40],[.30,.91],[.10,1],[-.13,.70],[-.15,.40]],
  oval:[[0,0],[.13,-.61],[.48,-1],[.86,-.69],[1,-.08],[.85,.68],[.43,1],[.11,.55]],
};
function lamina(f,b,a,length,width,lift,type,color,mark=false){
  if(f.close)return coverBladeSurface(f,b,a,length,width,lift,type,color,mark);
  const from=f.positions.length/3;
  const along=polar(a,1,0),across=polar(a+Math.PI/2,1,0);
  const vertex=(t,v,add=0)=>{
    const p=b.clone().addScaledVector(along,t*length).addScaledVector(across,v*width);
    p.y+=lift*t+.20*length*Math.sin(Math.PI*t)-width*Math.abs(v)*.27+add;
    return p;
  };
  const rim=shapes[type].map(([t,v])=>vertex(t,v)),center=vertex(.45,0);
  for(let i=0;i<rim.length;i++)f.triangle(center,rim[(i+1)%rim.length],rim[i],color);
  if(mark){
    // The pale broken chevron is part of each leaflet, visible even before flowering.
    for(const side of [-1,1]){
      const aa=vertex(.59,.05*side,.0017),bb=vertex(.43,.78*side,.0017),cc=vertex(.49,.74*side,.0025),dd=vertex(.65,0,.0018);
      f.triangle(aa,bb,cc,'#97b783');f.triangle(aa,cc,dd,'#91ad7c');
    }
  }
  f.blade(from,b,a,length,width,type==='round'?'leaflets':type==='heart'?'palmate':'feather');
}
function trifoliate(f,origin,a,height,span,size,mark){
  const top=at(origin,a,span,height);
  stalk(f,origin,top,.008,.0048,'#719356');
  for(let k=0;k<3;k++){
    const dir=a+(k-1)*2.11,len=size*(k===1?1.02:.91);
    lamina(f,top,dir,len,len*.61,.01+(k===1?.015:0),'round',['#487d48','#538a4d','#638f53'][k],mark);
  }
}
function cloverHead(f,center,scale){
  if(f.close)return closeCloverHead(f,center,scale);
  const from=f.positions.length/3;
  // Tiny hooded florets spiral around a common head with a calyx below.
  f.rock(at(center,0,0,-.020*scale),point(.040*scale,.026*scale,.040*scale),'#a2aa83');
  f.rock(center,point(.053*scale,.047*scale,.055*scale),'#e4dfcb');
  for(let i=0;i<15;i++){
    const u=(i+.45)/15,y=-.66+1.65*u,rad=Math.sqrt(1-y*y),a=i*2.39996;
    const b=at(center,a,.043*scale*rad,.040*scale*y),tip=at(b,a,.014*scale*rad,.013*scale*(.65+y));
    const aa=at(b,a+Math.PI/2,.014*scale,.007*scale),bb=at(b,a-Math.PI/2,.014*scale,.007*scale);
    const hood=mix(b,tip,.61);hood.y+=.009*scale;
    const ivory=i%4?'#f8f0db':'#eedcd1';
    f.triangle(b,aa,hood,'#d9cfb9');f.triangle(bb,b,hood,'#e3dfc7');f.triangle(aa,tip,hood,ivory);f.triangle(tip,bb,hood,ivory);
  }
  f.head(from,center,.048*scale,'petal');
}
function clover(f,stage){
  if(stage==='sprout'){
    for(const a of [-.38,2.68])lamina(f,point(0,.036,0),a,.062,.032,.016,'oval','#87a562');
    trifoliate(f,foot,.78,.090,.041,.046,false);return;
  }
  const young=stage==='leaf',n=young?3:6;
  for(let i=0;i<n;i++){
    const a=i*2.399+.23,from=at(foot,a,i%2*.042,0),h=young?.107+i*.014:.145+(i%3)*.033;
    trifoliate(f,from,a,h,young?.053+i*.017:.125+(i%3)*.034,young?.061:.101+(i%3)*.011,!young||i===2);
  }
  if(stage==='ripe')for(const [a,h,d,s] of [[.84,.34,.095,1.14],[3.76,.265,.108,.85]]){
    const top=at(foot,a,d,h);stalk(f,foot,top,.008,.0055,'#698c56');cloverHead(f,top,s);
  }
}
function awn(f,base,a,out,h,tint){
  f.triangle(at(base,a+1.57,.0035,0),at(base,a-1.57,.0035,0),at(base,a,out,h),tint);
}
function ear(f,base,a,size){
  if(f.close)return closeRyeEar(f,base,a,size);
  const from=f.positions.length/3;
  const tip=at(base,a,.038*size,.165*size);stalk(f,base,tip,.007,.003,'#acaa66');
  for(let j=0;j<9;j++)for(const side of [-1,1]){
    const dir=a+(side>0?1.53:-1.48)+(j%2)*.29,t=j/9,b=mix(base,tip,t);
    const end=at(b,dir,(.034-.011*t)*size,(.041-.012*t)*size);
    const mid=mix(b,end,.50),left=at(mid,dir+1.57,.012*size,0),right=at(mid,dir-1.57,.012*size,0),spine=at(mid,dir,.008*size,.002);
    const pale=j%3?'#d8c581':'#e0ce8b';
    f.triangle(b,left,spine,'#ad9f61');f.triangle(b,spine,right,'#b5a76e');
    f.triangle(spine,left,end,pale);f.triangle(spine,end,right,'#c6b273');
    awn(f,end,dir,(.021+.008*t)*size,(.070+.017*t)*size,'#d6c782');
  }
  f.head(from,base,.12*size,'hull');
}
function rye(f,stage){
  const little=stage==='sprout',leaf=stage==='leaf';
  const n=little?3:leaf?4:5;
  if(!little&&!leaf)for(let i=0;i<3;i++){
    const a=2.399*i+.72;
    f.leaf(at(foot,a,.026,0),a,.21,.023,.14+i*.011,'#5c897c',{arch:.43,narrow:true,curl:.024});
  }
  for(let i=0;i<n;i++){
    const a=.39+i*2.399,base=at(foot,a,.017+(i%3)*.016,0);
    if(little){f.leaf(base,a,.043+i*.014,.0085,.14+i*.019,i%2?'#80a58b':'#719c7a',{arch:.21,narrow:true});continue;}
    const tall=i===0||i===3,h=leaf?.165+.042*(i%3):(tall?.66:.43)+.027*(i%3);
    const knee=at(base,a,.022,h*.43),top=at(knee,a,(tall?.044:.072),h*.57);
    stalk(f,base,knee,.009,.0068,'#648978');stalk(f,knee,top,.0068,.0047,'#86a08a');
    for(let k=0;k<(leaf?2:3);k++){
      const angle=a+(k%2?1.14:-.62),anchor=k===0?base:k===1?knee:mix(knee,top,.37),w=leaf?.016:.021;
      f.leaf(anchor,angle,leaf?.096+.024*k:.196+.032*(k%2),w,leaf?.105:.127-.015*k,k%2?'#749b89':'#5c8d7b',{arch:.30,curl:k%2?.035:-.024,narrow:true});
    }
    if(stage==='ripe'&&tall)ear(f,top,a,.93+.12*(i%2));
  }
}
function inflorescence(f,base,a,scale){
  if(f.close)return closeBuckwheatFlowers(f,base,a,scale);
  const from=f.positions.length/3;
  for(let j=0;j<6;j++){
    const b=at(base,a+j*2.399,.020*scale*Math.sqrt(j),(.034-.006*j)*scale);
    stalk(f,base,b,.0034*scale,.0023*scale,'#b37c76');
    if(j===5){f.rock(b,point(.014*scale,.017*scale,.014*scale),'#c998a0');continue;}
    const petals=j%3?'#f4e6d9':'#e2b5bd';
    for(let k=0;k<5;k++){
      const ang=a+j+k*tau/5,mid=at(b,ang,.0145*scale,.006*scale),tip=at(b,ang,.026*scale,.011*scale);
      const left=at(mid,ang+1.57,.014*scale,0),right=at(mid,ang-1.57,.014*scale,0);
      f.triangle(b,tip,left,petals);f.triangle(b,right,tip,petals);
    }
    f.triangle(at(b,0,.006*scale,.005*scale),at(b,2.1,.006*scale,.005*scale),at(b,4.2,.006*scale,.005*scale),'#c18a6e');
  }
  f.head(from,base,.04*scale,'petal');
}
function buckwheat(f,stage){
  const little=stage==='sprout',young=stage==='leaf',h=little?.085:young?.235:.47;
  const knee=at(foot,.32,.021,h*.48),joint=at(knee,2.36,.037,h*.31),top=at(joint,.65,.061,h*.21);
  stalk(f,foot,knee,.012,.010,'#aa6f65');stalk(f,knee,joint,.010,.008,'#9c7061');stalk(f,joint,top,.008,.006,'#b08875');
  if(little){
    for(const a of [.48,3.53])lamina(f,knee,a,.082,.047,.025,'oval','#859957');
    lamina(f,top,2.28,.056,.032,.025,'heart','#748d53');return;
  }
  if(!young)for(let i=0;i<2;i++){
    const dir=.62+i*3.11,base=mix(foot,knee,.56+.20*i),blade=at(base,dir,.065,.046);
    stalk(f,base,blade,.0062,.0041,'#aa7167');
    lamina(f,blade,dir,.155-i*.010,.103,.018,'heart',i?'#548251':'#648a54');
  }
  const count=young?3:5;
  for(let i=0;i<count;i++){
    const a=.64+i*2.399,t=i/(count+1),from=mix(knee,top,t),leaf=at(from,a,young?.047:.071,.021);
    stalk(f,from,leaf,.005,.004,'#ac7970');
    const len=(young?.083:.144)*(1+.20*Math.sin(i*2.7));
    lamina(f,leaf,a,len,len*.73,.029-.013*(i%3),'heart',['#66874e','#76925b','#618350'][i%3]);
    if(!young&&i<3){
      const branch=at(from,a,.100+.031*(i%2),.155+.026*(i%2));stalk(f,from,branch,.007,.0043,'#ad7c71');
      lamina(f,mix(from,branch,.71),a+1.21,.076,.047,.034,'heart','#809763');
      if(stage==='ripe')inflorescence(f,branch,a,i===0?.98:.81);
    }
  }
  if(stage==='ripe')inflorescence(f,at(top,.42,.006,.012),1.18,1.05);
}
function stubble(f,species){
  const woody=species==='buckwheat',grass=species==='rye';
  const stalkColor=grass?'#ac965f':woody?'#a78267':'#81915f';
  for(let i=0;i<5;i++){
    const a=i*2.3996,base=at(foot,a,.013+(i%3)*.014,0),tip=at(base,a,.009+(i%2)*.018,.037+(i%3)*.018);
    stalk(f,base,tip,woody?.009:.006,.0055,stalkColor);
    if(i%2===0){
      const end=at(tip,a,.052+(i%3)*.012,-.006);
      if(grass)f.leaf(tip,a,.08,.009,-.020,'#ada26d',{narrow:true,arch:.17});
      else lamina(f,end,a,.038,.020,-.016,woody?'heart':'round',woody?'#957f60':'#8e935f');
    }
  }
}

export function coverGeometry(species,stage,close=false){
  const f=new CoverForm();f.close=close;
  if(stage==='stubble')stubble(f,species);
  else if(species==='clover')clover(f,stage);
  else if(species==='rye')rye(f,stage);
  else buckwheat(f,stage);
  const geometry=f.mesh(null,'풋거름 포기').geometry,organs=new Uint8Array(geometry.attributes.position.count);
  for(const {from,to,type} of f.tags)organs.fill(type,from,to);
  geometry.userData.coverOrgans=organs;return geometry;
}
