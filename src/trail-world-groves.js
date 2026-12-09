import {coniferCrown} from './woodland-conifers.js';
import {waysideGrass} from './wayside-grass.js';
import { Canopy } from './world-canopy.js';
import {addTrailUnderstory} from './trail-understory.js';
import {addTrailExposures} from './trail-exposures.js';
import { pick, seeded, TAU, Triangles } from './world-geometry.js';

const greens={
  alder:['#416744','#587b46','#739249','#8ea45b','#a2ae60'],
  willow:['#5d7950','#748f5a','#8f9f59','#a3b265','#b1b86d'],
  coastal:['#446558','#587e69','#6e9273','#89a07a','#a6ae78'],
  fir:['#3e6159','#587467','#6d8570','#859677','#96a580'],
  larch:['#677d54','#7d8d59','#99a15d','#b0ae67','#c3b16f'],
};

function broad(f,canopy,fine,x,z,h,r,willow){
  const y=f.land(x,z),twist=r()*TAU,sign=r()>.52?1:-1;
  const age=.5+.5*Math.sin(1.37*x+z*.91),spindle=!willow&&age<.27,coppice=!willow&&age>.66;
  const form=willow?'willow':spindle||coppice?'birch':'oak',p=willow?greens.willow:greens.alder;
  const bark=willow?pick(['#847763','#978966','#9d9072'],r):spindle||coppice?
    pick(['#a4a08b','#b4ae99','#918f7b','#a69e88'],r):pick(['#8f806b','#a09274','#93846a','#857b6b'],r);
  const bank=Math.abs(z-f.creekZ(x))-f.creekWidth(x),waterward=-Math.sign(z-f.creekZ(x));
  const toward=willow&&bank<10?waterward*(.09+.08*age):Math.sin(twist)*(.035+.042*age);
  const lean=h*(willow?.13:spindle?.042:.077)*sign;
  function stem(t,ground=0){
    const v=Math.min(1,t/.87),elbow=Math.sin(TAU*v-.14)*Math.sin(Math.PI*v);
    return [x+lean*(v*v+.32*Math.sin(v*Math.PI))+h*.042*elbow*Math.cos(twist),
      y+t*h+ground,z+h*(toward*v*v+.036*elbow*Math.sin(twist))];
  }
  const thickness=h*(willow?.060:spindle?.042:coppice?.050:.068);
  canopy.boles.add([stem(0,-.11),stem(.14),stem(.35),stem(.58),stem(.77),stem(.91)],
    [1.18,.85,.65,.39,.20,.027].map(k=>thickness*k),bark,fine?10:6,fine?8:5,true,true);
  for(let k=0;k<4;k++){
    const a=twist+k*1.57+.23*Math.sin(k*2.6+age),reach=h*(.10+.07*Math.cos(a*2.17+z)**2);
    const rx=x+Math.cos(a)*reach,rz=z+Math.sin(a)*reach,mx=x+(rx-x)*.47,mz=z+(rz-z)*.47;
    canopy.boles.add([stem(.063),[mx,f.land(mx,mz)+.015*h,mz],[rx,f.land(rx,rz)-.04,rz]],
      [thickness*.57,thickness*.29,thickness*.045],bark,3,5,false,true);
  }
  const limbs=willow?6:5,cap=stem(.88),byPath=f.path(x,z)<13.4;
  // A stool of slender alder regrowth, a tall narrow pole, and a spreading
  // mature tree do not all fork at half height. The original root remains fixed.
  for(let j=0;j<limbs;j++){
    const angle=twist+j*TAU/limbs+(r()-.5)*.45,dx=Math.cos(angle),dz=Math.sin(angle);
    const arm=h*(willow?.31:spindle?.18:coppice?.22:.30)*(.6+r()*.55);
    const tier=.50+.22*r()+(j-2)*.021,crownStem=stem(tier),q=r();
    const foot=coppice&&j<2?.018:willow?.26+.18*q:spindle?.48+.15*q:.29+.21*q;
    const start=stem(foot),offset=coppice&&j<2?h*.044:0;
    start[0]+=dx*offset;start[2]+=dz*offset;
    const xx=crownStem[0]+dx*arm,zz=crownStem[2]+dz*arm,hh=y+h*tier;
    const crook=willow?.08:coppice?.055:spindle?.026:.11;
    const turn=Math.sin(angle*2.63+x*.78)*h*crook;
    const middle=[start[0]+dx*arm*.38-dz*turn, start[1]+(hh-start[1])*(coppice&&j<2?.51:.69),
      start[2]+dz*arm*.38+dx*turn];
    const shoulder=[xx-dx*arm*.15+dz*turn*.42,hh+.008*h,zz-dz*arm*.15-dx*turn*.42];
    const wrist=[xx,hh+h*.106,zz],tip=[xx+dx*arm*.19,hh+h*.15,zz+dz*arm*.19];
    const width=(coppice&&j<2?.036:.025)*h;
    const limb=canopy.boles.add([start,middle,shoulder,wrist,tip],[width,width*.77,width*.49,width*.23,width*.046],bark,fine?6:4,fine?6:4,true,coppice&&j<2);
    const crown=h*(willow?.204:spindle?.169:.209)*(.86+r()*.34),inside=pick(p.slice(0,4),r),tilt=.13*r(),yaw=.09*r();
    const center=[xx+dx*crown*.12,hh+h*.15,zz+dz*crown*.12];
    canopy.innerCrown(...center,crown*.82,crown*(willow?.67:spindle?.71:.54),crown*.77,angle+yaw,tilt,fine,form,inside,limb);
    const twigTint=pick(p.slice(1),r);
    const sprays=byPath?2:j%4===0?1:0;
    for(let fork=0;fork<sprays;fork++){
      const sign=(j+fork)%2?1:-1,a=angle+sign*(.69+.37*age),sx=Math.cos(a),sz=Math.sin(a);
      const u=.24+fork*.48,origin=[shoulder[0]+(wrist[0]-shoulder[0])*u,shoulder[1]+(wrist[1]-shoulder[1])*u,shoulder[2]+(wrist[2]-shoulder[2])*u];
      const reach=crown*(.65+.24*Math.cos(a+x)**2);
      const elbow=[origin[0]+sx*reach*.48,origin[1]+h*(willow?.042:.060),origin[2]+sz*reach*.48];
      const tip=[origin[0]+sx*reach+dx*reach*.13,origin[1]+h*(willow?.073:.103),origin[2]+sz*reach+dz*reach*.13];
      canopy.boles.add([origin,elbow,tip],[h*.0098,h*.0057,h*.0014],bark,2,3);
      const bud=[elbow[0]-sz*reach*.41*sign+sx*reach*.24,elbow[1]+h*.054,elbow[2]+sx*reach*.41*sign+sz*reach*.24];
      canopy.boles.add([elbow,bud],[h*.0038,h*.0008],bark,1,3);
      const tile=willow?2:form==='birch'?0:1;
      canopy.sprigs.branch(tip,[sx*reach*.48,willow?-crown*.30:h*.047,sz*reach*.48],[-sz*crown*.14,crown*.054,sx*crown*.14],[sx*.37,.90,sz*.37],inside,twigTint,tile);
      if(byPath)canopy.sprigs.branch(bud,[(sx-sz*sign)*reach*.31,willow?-crown*.18:h*.028,(sz+sx*sign)*reach*.31],
        [-sz*crown*.11,-crown*.048,sx*crown*.11],[sx*.37,.90,sz*.37],inside,twigTint,tile);
    }
    canopy.spray(...center,crown*(willow?1.05:1),crown*(willow?.88:spindle?.85:.72),crown*(coppice?.86:.97),fine,false,form,p,{anchor:wrist,heading:angle});
    if(willow&&fine)for(let n=0;n<6;n++){
      const b=angle+(n-2.5)*.48,ax=Math.cos(b),az=Math.sin(b),drop=crown*(.54+.35*r()),tint=pick(p.slice(1),r);
      const origin=[center[0]+ax*crown*.71,center[1]-.075*crown,center[2]+az*crown*.71];
      canopy.sprigs.branch(origin,[ax*crown*.22,-drop,az*crown*.22],[-az*crown*.145,crown*.029,ax*crown*.145],[ax*.43,.86,az*.43],twigTint,tint,2);
    }
  }
  const radius=h*(willow?.219:spindle?.176:coppice?.205:.245);
  canopy.innerCrown(...cap,radius*.83,radius*.56,radius*.81,twist,.16,fine,form,p[3]);
  canopy.spray(...cap,radius,radius*(spindle?.98:.69),radius*.94,fine,true,form,p,{anchor:cap,heading:twist});
}

function windPine(f,canopy,fine,x,z,h,r){
  const y=f.land(x,z),a=.33+r()*.40,dx=Math.cos(a),dz=Math.sin(a),lean=h*(.16+r()*.08);
  const bark=pick(['#948275','#a28d77','#8d7c6b'],r),crook=Math.sin(x*.73+z*.42)*.11*h;
  function axis(t){
    const angle=Math.min(1,t/.88),bow=Math.sin(angle*Math.PI*1.43),sweep=lean*(angle*angle+.63*bow);
    return [x+dx*sweep-dz*crook*bow,y+h*t,z+dz*sweep+dx*crook*bow];
  }
  const root=axis(0);root[1]-=.13;
  canopy.boles.add([root,axis(.12),axis(.32),axis(.55),axis(.72),axis(.85)],
    [.059,.052,.043,.032,.021,.004].map(v=>v*h),bark,fine?9:7,fine?8:6,true,true);
  for(let j=0;j<(fine?4:2);j++){
    const w=a+1.33+j*1.82,reach=h*(.13+.05*Math.sin(w*1.14)**2),xx=x+Math.cos(w)*reach,zz=z+Math.sin(w)*reach;
    const bx=(xx+x)*.5,bz=(z+zz)*.5;
    canopy.boles.add([axis(.067),[bx,f.land(bx,bz)+h*.013,bz],[xx,f.land(xx,zz)-.045,zz]],
      [h*.028,h*.016,h*.0024],bark,3,5,false,true);
  }
  for(let j=0;j<5;j++){
    const heading=a+(j-2)*.79+(r()-.5)*.33,sx=Math.cos(heading),sz=Math.sin(heading),rad=h*(.19+.085*r());
    const yy=.53+.20*r()+.037*(j-2),cx=h*(.215+.055*r()),cz=cx*(.69+.23*r());
    const start=axis(.31+j*.085),arm=axis(yy),length=rad*(1.+.26*(sx*dx+sz*dz));
    const xx=arm[0]+sx*length,zz=arm[2]+sz*length,top=y+h*yy;
    const knuckle=[start[0]+sx*length*.61,top-h*.048,start[2]+sz*length*.61];
    const tip=[xx+dx*.21*cx,top+h*.078,zz+dz*.21*cz];
    canopy.boles.add([start,knuckle,[xx,top+h*.026,zz],tip],[.024,.018,.010,.0022].map(v=>h*v),bark,fine?6:4,fine?6:4,true);
    canopy.innerCrown(...tip,cx*.89,cx*.35,cz*.88,heading,-.057,fine,'pine',pick(greens.coastal.slice(0,4),r));
    const tint=pick(greens.coastal.slice(1),r);
    canopy.sprigs.branch(tip,[sx*cx*.70,h*.016,sz*cz*.64],[-sz*cx*.34,.09,sx*cz*.34],[sx*.37,.91,sz*.37],greens.coastal[1],tint,3,true);
    canopy.spray(...tip,cx,cx*(.36+.07*Math.sin(heading)),cz,fine,false,'pine',greens.coastal);
  }
}

function conifer(s,f,canopy,fine,x,z,h,r,larch){
  const y=f.land(x,z),p=larch?greens.larch:greens.fir,a=r()*TAU,skirt=h*(larch?.185:.221)*(.92+r()*.16);
  const wood=pick(['#6e6958','#80745d','#887a62'],r),exposed=f.spec.id==='headland'?.53-.17*f.progress(z):f.spec.id==='pass'?.28:.16;
  const wind=exposed*(.72+.35*Math.cos(z*.31-x*.47)),sweep=h*wind;
  const species=larch?'larch':'fir';
  const leader=canopy.boles.add([[x,y-.13,z],[x+sweep*.04,y+h*.39,z+sweep*.018],[x+sweep*.16,y+h*.69,z+sweep*.066],
    [x+sweep*.34,y+h*.997,z+sweep*.14]],[.055,.037,.020,.001].map(v=>v*h),wood,fine?9:6,fine?8:6,true,true,species);
  const variations=Array.from({length:5},()=>r());
  coniferCrown(canopy,leader,skirt,h,a,fine,p,species,wind,wood,variations);
}

function treeKind(spec,t,r){
  let climate=r()<t?spec.regions[1]:spec.regions[0];
  if(climate==='coast')return r()<.72?'coastal':r()<.62?'willow':'alder';
  if(climate==='highland')return r()<.72?'fir':r()<.81?'larch':'alder';
  return r()<.21?'willow':r()<.15?'fir':'alder';
}

function reeds(tri,x,y,z,height,r,tone){
  for(let k=0;k<6;k++){
    const a=r()*TAU,dx=Math.cos(a),dz=Math.sin(a),h=height*(.60+r()*.56),w=.014+.016*r();
    const bx=x+(r()-.5)*.18,bz=z+(r()-.5)*.18;
    const bent=[bx+dx*h*.135,y+h*.62,bz+dz*h*.135],tip=[bx+dx*h*.38,y+h*.91,bz+dz*h*.38];
    tri.tri([bx+dz*w,y,bz-dx*w],[bx-dz*w,y,bz+dx*w],bent,tone);
    tri.tri([bx+dz*w*.48,y+h*.22,bz-dx*w*.48],bent,tip,tone);
    if(k%3===0){
      const stem=[bx+dx*.084,y+h*1.17,bz+dz*.084];
      tri.tri([bx-.008,y,bz],[bx+.011,y,bz+.004],stem,'#93825c');
      tri.tri([stem[0]-.021,stem[1]-.082,stem[2]],[stem[0]+.035,stem[1]+.007,stem[2]+.014],[stem[0]-.003,stem[1]+.19,stem[2]-.006],'#aa8b64','#c0a778','#c6b486');
    }
  }
}

function floorCover(root,s,f,r,block,keepOpen,pressure){
  const cover=new Triangles(),flowers=new Triangles(),id=f.spec.id,discard={tri(){}},turf=waysideGrass(pressure);
  const tones=id==='pass'?['#72854d','#8fa05a','#99a867','#abb574']:id==='headland'?['#77946f','#8c9d74','#abb37c','#c0ba80']:['#749350','#8ba25b','#a5b467','#bab77d'];
  const petals=id==='pass'?['#e8d9ce','#c3b4d3','#efcc72']:id==='headland'?['#b2b2d5','#f4e1cb','#d5abc0']:['#efe9ce','#eec868','#dca7bb'];
  for(let j=0;j<11400;j++){
    const x=(r()-.5)*59,z=(r()-.5)*77,d=f.path(x,z),bank=Math.abs(z-f.creekZ(x))-f.creekWidth(x);
    if(d<.99 || bank<.06 || (f.coastal&&f.seaDistance(x,z)>-1.14))continue;
    const coarse=d>11?j%3!==0:d>5?j%3===0:j%5===0;
    const nearEdge=d<7.5;
    const blades=coarse&&(!nearEdge||j%7===0)?cover:discard;
    const y=f.land(x,z),tone=pick(tones,r),height=(.15+r()*.23)*(d<8?1:.86);
    if((bank<1.32||f.coastal&&f.seaDistance(x,z)>-2.8) && j%2===0){
      reeds(blades,x,y,z,height*(1.28+r()*.96),r,tone);continue;
    }
    if(bank<1.18 && id!=='estuary')continue;
    if(d<9.4&&j%3!==0&&!keepOpen(x,z)){
      const slope=f.progress(z),tone=.84+.20*Math.sin(x*.63+z*.3)**2;
      const grassKind=id==='pass'&&slope>.32||id==='headland'&&slope>.51?3:f.coastal&&f.seaDistance(x,z)>-8.5?2:(j%5<2?0:1);
      const h=height*(d<1.71?.56:.93),width=h*(1.16+.34*Math.sin(x*.56-z*.81)**2);
      turf.patch(x,z,y,h,width,.53+.92*Math.sin(z*.66+x*.24),grassKind,tone,f.land);
    }
    const count=4+Math.floor(r()*4);
    for(let k=0;k<count;k++){
      const a=r()*TAU,dx=Math.cos(a),dz=Math.sin(a),rad=r()*.12;
      const bx=x+dx*rad,bz=z+dz*rad,w=.005+.012*r(),h=height*(.62+r()*.65);
      blades.tri([bx+dz*w,y-.014,bz-dx*w],[bx-dz*w,y-.014,bz+dx*w],[bx+dx*h*.48,y+h,bz+dz*h*.48],tones[0],tone,tone);
    }
    if(j%17===0 && d<8.4){
      const flowerColor=pick(petals,r),n=3+Math.floor(r()*7);
      for(let n1=0;n1<n;n1++){
        const xx=x+(r()-.5)*.52,zz=z+(r()-.5)*.48,yy=f.land(xx,zz),h=.17+r()*.22;
        flowers.tri([xx-.008,yy,zz],[xx+.009,yy,zz+.004],[xx+.025,yy+h,zz+.012],tones[1]);
        const cx=xx+.025,cz=zz+.012;
        for(let p=0;p<5;p++){
          const a=p*TAU/5+j,w=.042+.016*r(),dx=Math.cos(a)*w,dz=Math.sin(a)*w;
          flowers.tri([cx,yy+h,cz],[cx+dx-dz*.48,yy+h+.022,cz+dz+dx*.48],[cx+dx+dz*.48,yy+h+.026,cz+dz-dx*.48],flowerColor);
        }
      }
    }
  }
  for(let j=0;j<550;j++){
    const x=(r()-.5)*63,z=(r()-.5)*78,d=f.path(x,z);
    if(d<1.75 || Math.abs(z-f.creekZ(x))<f.creekWidth(x)+1.35 || f.wet(x,z)||keepOpen(x,z)||d>18 || Math.abs(z)<6 && Math.abs(x-f.bridge.x)<5)continue;
    const scale=.15+r()**2*1.24;
    const y=f.land(x,z),sy=scale*(.36+.31*r()),sz=scale*(.61+.44*r());
    const downhill=Math.min(y,f.land(x+scale*.6,z),f.land(x-scale*.6,z),f.land(x,z+sz*.6),f.land(x,z-sz*.6));
    const seat=y-.045*scale-Math.min(sy*.37,(y-downhill)*.64);
    s.part('bankstone',x,seat,z,scale,sy,sz,pick(['#91998c','#a0a493','#9a9f90','#abb2a1'],r),r()*.19,r()*TAU,r()*.13);
    if(scale>.54)block(x,z,scale*.76);
  }
  for(let i=1;i<f.spec.route.length;i++){
    const [ax,az]=f.spec.route[i-1],[bx,bz]=f.spec.route[i],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz);
    for(let n=0;n<len*5;n++){
      const t=r(),shift=(r()-.5)*1.82,x=ax+dx*t+dz*shift/len,z=az+dz*t-dx*shift/len;
      if(f.onDeck(x,z)||f.wet(x,z))continue;
      const scale=.026+r()**2*.11;
      s.part('rock',x,f.land(x,z)+.018,z,scale,.014+r()*.012,scale*(.43+r()*.47),pick(['#a59b81','#b9ad91','#c1b89c','#a4a28a'],r),0,r()*TAU);
    }
  }
  const grass=cover.mesh(root,{name:'trail-grass',cast:false,receive:true});
  flowers.mesh(root,{name:'trail-wildflowers',cast:false});
  const positions=grass.geometry.attributes.position,flex=new Float32Array(positions.count);
  for(let i=0;i<positions.count;i+=3){flex[i+2]=Math.max(0,positions.getY(i+2)-positions.getY(i));}
  const g=grass.geometry,Attribute=positions.constructor;g.setAttribute('trailFlex',new Attribute(flex,1));
  const time={value:0},wind={value:1};
  grass.material.onBeforeCompile=shader=>{
    shader.uniforms.pathWindTime=time;shader.uniforms.pathWindPower=wind;
    shader.vertexShader='attribute float trailFlex;uniform float pathWindTime;uniform float pathWindPower;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      float wind=sin(position.x*.54+position.z*.33+pathWindTime*1.55);
      transformed.x+=trailFlex*pathWindPower*(.070*wind+.027*sin(position.z*.82+pathWindTime*2.18));
      transformed.z+=trailFlex*pathWindPower*.023*wind;
    `);
  };grass.material.customProgramCacheKey=()=>'walking-path-grasses';
  const turfWind=turf.finish(root);
  return(t,c)=>{time.value=t;wind.value=c?.weatherId==='rain'?1.45:c?.weatherId==='snow'?.55:1;turfWind(t,c?.weatherId);};
}
export function addTrailGroves(root,s,f,block,keepOpen,trees=[],pressure){
  const r=seeded(f.spec.seed+84),canopy=new Canopy(f.spec.seed+128,{trees:f.spec.id==='headland'?greens.coastal:greens.alder});
  const route=f.spec.route;
  for(let j=0;j<1900 && trees.length<102;j++){
    const x=(r()-.5)*76,z=(r()-.5)*88,d=f.path(x,z);
    const a=route[0],b=route.at(-1);
    if(d<4.7 || f.wet(x,z) || keepOpen(x,z) || (f.coastal&&f.seaDistance(x,z)>-3.0) ||
      Math.min(Math.hypot(x-a[0],z-a[1]),Math.hypot(x-b[0],z-b[1]))<6.25 ||
      ((x-f.bridge.x)/11.8)**2+(z/11.8)**2<1 || trees.some(t=>(x-t.x)**2+(z-t.z)**2<10.8))continue;
    const kind=treeKind(f.spec,f.progress(z),r),fine=d<9.5 && Math.abs(z)<36;
    const height=(kind==='coastal'?3.1:kind==='willow'?3.7:kind==='fir'?4.2:3.8)+r()*(kind==='coastal'?2.4:4.1);
    if(kind==='fir'||kind==='larch')conifer(s,f,canopy,fine,x,z,height,r,kind==='larch');
    else if(kind==='coastal')windPine(f,canopy,fine,x,z,height,r);
    else broad(f,canopy,fine,x,z,height,r,kind==='willow');
    block(x,z,height*.074);trees.push({x,z,h:height,pine:kind==='fir'||kind==='larch'||kind==='coastal'});
  }
  const leafWind=canopy.finish(root),grassWind=floorCover(root,s,f,seeded(f.spec.seed+43),block,keepOpen,pressure);
  const understory=addTrailUnderstory(root,f,keepOpen,pressure);
  addTrailExposures(root,f);
  return {frame:understory.frame,update(t,c,reduced){leafWind(t);grassWind(t,c);understory.update(t,c,reduced);}};
}
