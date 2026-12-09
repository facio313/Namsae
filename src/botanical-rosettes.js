import * as THREE from 'three';
import {point,polar} from './model-form.js';
import {strawberryFruit} from './botanical-berry.js';
import {stalk} from './botanical-stalk.js';
import {leafBlade,squashLeaf} from './botanical-leaves.js';
import {skin,radialFlower} from './botanical-organs.js';
import {detailPatch} from './botanical-detail.js';

const tau=2*Math.PI;
const offset=(p,a,d,y=0)=>p.clone().add(polar(a,d,y));
const span=(g,a,b)=>Math.max(0,Math.min(1,(g-a)/(b-a)));

const cotyledons={
  carrot:{length:.094,width:.009,rise:.008},tomato:{length:.083,width:.018,rise:.010},
  strawberry:{length:.042,width:.023,rise:.009},pumpkin:{length:.078,width:.040,rise:.027},
  lavender:{length:.036,width:.012,rise:.008},lettuce:{length:.052,width:.026,rise:.011},
  eggplant:{length:.067,width:.023,rise:.014},
};

function firstTomatoLeaf(f,base,dir,length,rise,pairs){
  const first=f.positions.length,tip=offset(base,dir,length*.54,rise*.56);
  const shaft=new THREE.QuadraticBezierCurve3(base,offset(base,dir+.08,length*.26,rise*.48),tip);
  const samples=shaft.getPoints(3),width=length*.025;
  stalk(f,samples,[width,width*.87,width*.65,width*.44],samples.map(()=> '#879c61'),{sides:4});
  if(pairs>.014){
    for(const side of [-1,1]){
      const at=shaft.getPoint(.58+side*.052),angle=dir+side*1.19;
      const l=length*.39*pairs;
      f.blade(at,angle,l,l*.388,rise*(.21+.08*side)*pairs,'#85a164',{kind:'tomato',arch:.18,twist:.22*side});
    }
  }
  const l=length*.64;
  f.blade(tip,dir+.06,l,l*.39,rise*.51,'#809e5d',{kind:'tomato',arch:.14,twist:.19});
  f.petiole(first,base,dir);
}

export function seedling(f,g,r){
  const a=r()*tau,opened=THREE.MathUtils.smootherstep(g,.006,.107),early=f.cultivar==='early',id=f.cropId;
  const s=.155+THREE.MathUtils.smoothstep(g,0,.146)*.98;
  if(id==='corn'){
    const base=point(0,-.002,0),whorl=point(.004*s,.040*s,0);
    f.stem(base,whorl,.0065*s,.004*s,'#8ca25c',6);
    f.blade(whorl,a,(.009+.052*opened)*s,(.004+.008*opened)*s,(.074-.030*opened)*s,'#819e50',{kind:'corn',arch:.21});
    f.blade(whorl,a+Math.PI,(.005+.047*opened)*s,(.003+.007*opened)*s,.087*s,'#9caf59',{kind:'corn',arch:.16,twist:.48});
    const spear=THREE.MathUtils.smoothstep(g,.087,.145);
    if(spear)f.blade(whorl,a+.18,.016*s*spear,.007*s*spear,.079*s*spear,'#a0b865',{kind:'corn',arch:.12,twist:.59});
    return whorl;
  }
  const height=(id==='pea'?.070:id==='pumpkin'?.043:.036)*s;
  const base=point(0,-.002,0),top=polar(a+.8,(.004+.019*(1-opened))*s,height);
  const knee=offset(base,a+.8,.001*s,height*(1.23-.48*opened));
  const path=new THREE.QuadraticBezierCurve3(base,knee,top).getPoints(4);
  const tint=id==='eggplant'?'#987d71':'#8a9e68',radius=id==='pumpkin'?.0059:id==='pea'?.0032:id==='carrot'||id==='strawberry'?.0018:.0024;
  stalk(f,path,path.map((_,i)=>s*(radius*(1-.11*i))),path.map(()=>tint),{sides:5,pattern:'stalk'});
  if(id==='pea'){
    // Pea cotyledons remain in the seed below ground. The two small stipules
    // and folded first leaf appear on the exposed shoot.
    for(const sign of [-1,1])f.blade(top,a+sign*1.12,.031*s,.013*s,.013*s,'#90aa66',{kind:'stipule',hand:sign,arch:.14});
    const end=offset(top,a,.022*s,.030*s);f.stem(top,end,.0045*s,.003*s,'#81a15f',5);
    for(const sign of [-1,1])f.blade(end,a+sign*.74,.036*s,.014*s,.014*s,'#94af6f',{kind:'pea',arch:.20});
    const extension=THREE.MathUtils.smoothstep(g,.089,.160);
    if(extension){
      const tip=offset(end,a+.36,.028*s*extension,.054*s*extension);
      f.stem(end,tip,.0037*s,.0028*s,'#8ca76a',5);
      for(const sign of [-1,1])f.blade(tip,a+sign*1.35,.035*s*extension,.018*s*extension,.010*s*extension,'#8ba968',{kind:'stipule',hand:sign,arch:.15});
      const endTendril=offset(tip,a+.27,.026*s*extension,.025*s*extension);
      f.stem(tip,endTendril,.0023*s,.001*s,'#a2b876',4);
    }
    return top;
  }
  const dims=cotyledons[id];
  for(let i=0;i<2;i++){
    const dir=a+i*Math.PI+.05*i,stalk=offset(top,dir,.009*s,.005*s);
    f.stem(top,stalk,.0016*s,.00125*s,'#90a05e',5);
    const reach=dims.length*s*(i?.92:1);
    f.blade(stalk,dir,reach*(.13+.87*opened),dims.width*s*(.42+.58*opened),
      dims.rise*s*opened+reach*.83*(1-opened),'#92a95f',{kind:'cotyledon',arch:id==='lettuce'?.12:.19,embryo:id,fold:1-opened,twist:i?.26:-.22});
  }
  if(g>.042){
    const progress=THREE.MathUtils.smoothstep(g,.042,.12),tip=top.clone();tip.y+=.012*s*progress;
    f.stem(top,tip,.0038*s,.0028*s,'#879a59',5);
    const dir=a+1.46;
    if(id==='carrot'){
      const l=.051*s*progress,at=offset(tip,dir,l*.51,l*.53);
      f.blade(tip,dir,l,l*.14,l*.85,'#769b54',{kind:'carrot'});
      for(const sign of [-1,1])f.blade(at,dir+sign*.92,l*.55,l*.084,l*.35,'#769b54',{kind:'carrot'});
    }else if(id==='tomato'){
      firstTomatoLeaf(f,tip,dir,.057*s*progress,.043*s*progress,THREE.MathUtils.smoothstep(g,.061,.118));
    }else if(id==='pumpkin'){
      const l=.058*s*progress;
      squashLeaf(f,tip,dir,l,l*.61,l*.42,'#82a45d',a);
    }else{
      const l=.047*s*progress,w=l*(id==='lavender'?.19:.41);
      f.blade(tip,dir,l,w,l*.64,early&&id==='lettuce'?'#a79572':'#84a557',{kind:id==='lettuce'?'smooth':id,arch:.20});
    }
    if(g>.101){
      const second=span(g,.10,.18),origin=offset(tip,dir+.52,.007,.005+.011*second);
      f.stem(tip,origin,.0029,.0022,'#90a366',5);
      const l=(.022+.044*second)*s,w=l*(id==='carrot'?.12:id==='lavender'?.19:.40);
      if(id==='pumpkin')squashLeaf(f,origin,dir+2.8,l,l*.54,l*.73,'#93ad67',a+.7);
      else if(id==='tomato')firstTomatoLeaf(f,origin,dir+2.92,l,l*.82,second);
      else if(id==='strawberry'){
        for(const side of [-1,0,1])f.blade(origin,dir+2.8+side*.93,l*(side?.63:.85),w*(side?.58:.82),l*.34,'#87a466',{kind:'strawberry',arch:.16});
      }else f.blade(origin,dir+2.92,l,w,l*(id==='carrot'?.87:.54),'#8ca660',{kind:id==='lettuce'?'smooth':id,arch:.17,spareRib:true});
    }
  }
  return top;
}

const carrotBody=[[-1.02,.016,.19],[-.965,.078,.14],[-.918,.20,.107],[-.84,.37,.094],[-.72,.52,.081],[-.55,.65,.045],[-.38,.77,.004],[-.23,.86,-.030],[-.10,.96,-.028],[-.035,1,0],[.013,.956,0],[.048,.70,0],[.063,.36,0],[.044,.012,0]];
const earlyCarrot=[[-1.02,.014,.19],[-.965,.098,.14],[-.918,.25,.107],[-.84,.40,.094],[-.72,.56,.081],[-.55,.72,.045],[-.38,.84,.004],[-.23,.92,-.030],[-.10,.99,-.028],[-.035,1,0],[.013,.93,0],[.048,.68,0],[.063,.36,0],[.044,.012,0]];

function carrotSegment(f,base,a,length,width,rise,tint,divided){
  const start=f.positions.length/3,first=f.indices.length,uv=[],far=[];
  const colour=new THREE.Color(f.palette?.[tint]??tint);
  // A terminal division has its own short rib and a narrow, rounded blade.
  // The two subordinate blades enter that rib rather than intersecting at
  // the free ends of three large triangles.
  function blade(seat,heading,l,w,h,roll){
    const ca=Math.cos(heading),sa=Math.sin(heading),index=f.positions.length/3;
    const stages=[0,.34,.72,1],widths=[0,.97,.78,0];
    for(let j=0;j<stages.length;j++){
      const t=stages[j],half=w*widths[j],curve=l*.13*Math.sin(Math.PI*t);
      const curl=l*roll*t*t,along=l*t;
      const tangentY=h+l*.13*Math.PI*Math.cos(Math.PI*t);
      for(const side of j===0||j===stages.length-1?[0]:[-1,0,1]){
        const x=side*half+curl,y=h*t+curve+(.19*Math.abs(side)+side*.14)*half;
        f.positions.push(seat.x+ca*along-sa*x,seat.y+y,seat.z+sa*along+ca*x);
        const nx=-ca*tangentY/l+sa*side*.17,nz=-sa*tangentY/l-ca*side*.17,n=Math.hypot(nx,1,nz);
        f.normals.push(nx/n,1/n,nz/n);
        const gain=1.01+.038*(1-Math.abs(side))*Math.sin(t*Math.PI);
        f.colors.push(colour.r*gain,colour.g*gain,colour.b*gain);uv.push(.5+side*.44*widths[j],t);
      }
    }
    // Each end is one vertex. Separate coincident triangles at the tip
    // contribute no visible area to a divided blade just millimetres wide.
    for(const v of [0,2,1,0,3,2,1,2,4,2,5,4,2,3,5,3,6,5,4,5,7,5,6,7])f.indices.push(index+v);
    far.push(index,index+3,index+7,index,index+7,index+1);
  }
  blade(base,a,length,width*.71,rise,.075*Math.sin(a));
  if(divided){
    const t=.32,origin=offset(base,a,length*t,rise*t+length*.13*Math.sin(Math.PI*t));
    for(const side of [-1,1])blade(origin,a+side*.59,length*(side<0?.65:.58),width*.47,rise*.50,side*.095);
  }
  detailPatch(f,first,far);f.surface(start,'feather',uv);
}

function carrotCrownHeight(root){return .006+.010*root;}
export function carrotRoot(f,root,phase){
  const radius=.009+.023*root,length=(.051+.185*root)*(f.cultivar==='early'?.91:1);
  const body=f.cultivar==='early'?earlyCarrot:carrotBody;
  const ground=new THREE.Color(f.palette?.['#e98a3f']??'#e98a3f'),shoulder=new THREE.Color('#9d9158'),tone=new THREE.Color();
  const radial=(t,a)=>1+.022*Math.sin(5*a+1.7*t)+.010*Math.cos(9*a-3.1*t);
  const pigment=(t,a)=>tone.copy(ground).lerp(shoulder,THREE.MathUtils.smoothstep(t,.67,.94)*(.54+.19*Math.cos(a-phase)));
  skin(f,point(0,0,0),body,point(radius,length,radius*.97),pigment,{sides:22,radial,pattern:'rind',study:'carrot-skin'});
  const fine=point(radius*.20,-length*1.018,0);f.stem(fine,offset(fine,phase,.006,-.029),.0023,.00053,'#ad8359',5);
  for(let i=1;i<=8;i++){
    const j=1+i%8,[y0,r0,b0]=body[j],[y1,r1,b1]=body[j+1];
    const y=(y0*.45+y1*.55)*length,rr=(r0*.45+r1*.55)*radius,bend=(b0*.45+b1*.55)*radius;
    const a=phase+i*2.399,arc=(theta,lift)=>point(bend+Math.cos(theta)*(rr+.00065),y+lift,Math.sin(theta)*(rr+.00065)*.97);
    f.triangle(arc(a-.29,0),arc(a+.27,.0009),arc(a+.075,.0030),'#ba7943');
    if(i%3===0){const start=arc(a+.06,0),middle=offset(start,a,.007,-.007);f.stem(start,middle,.0012,.00062,'#b98959',4);}
  }
  f.harvestPoint=point(0,carrotCrownHeight(root),0);
}
export function carrot(f,g,r){
  const grow=span(g,.09,1),root=span(g,.34,.98),phase=r()*tau;
  const crown=point(0,carrotCrownHeight(root),0),rad=.003+.007*grow;
  if(root>0)carrotRoot(f,root,phase);
  stalk(f,[point(0,-.004,0),point(0,crown.y*.65,0),crown],[rad*.83,rad,rad*.79],
    ['#9f925c','#a19b66','#91a264'],{sides:8,capEnd:true});
  const count=4+Math.floor(6*grow);
  for(let i=0;i<count;i++){
    const a=phase+i*2.399+.097*Math.sin(1.68*i),theStart=f.positions.length,inner=i/(count-1);
    const tall=(.126+.337*grow)*(.71+.28*inner+.13*Math.sin(i*1.83+.8));
    const reach=(.083+.242*grow)*(1.0-.43*inner+.11*Math.cos(i*1.67));
    const seat=offset(crown,a,rad*(.68-.37*inner),-.0025);
    const droop=(1-inner)*(.16+.09*Math.cos(i*1.67))+.047*Math.sin(i*1.95);
    const tip=offset(seat,a+.105*Math.cos(i),reach*(1.05+.11*(1-inner)),tall*(1-droop));
    const spine=new THREE.CubicBezierCurve3(seat,offset(seat,a-.08,reach*.15,tall*.44),
      offset(seat,a+.071,reach*.64,tall*(.91+.26*(1-inner))),tip);
    const petiole=spine.getPoints(7);
    stalk(f,petiole,petiole.map((_,j)=>(.0030+.0022*grow)*(1-j*.102)),
      petiole.map((_,j)=>j<2?'#a6a978':j<5?'#769755':'#678b52'),{sides:5,groove:.23});
    const levels=3+Math.floor(3*grow);
    for(let k=0;k<levels;k++){
      const t=k/levels,at=spine.getPoint(.235+.703*t);
      const length=(.044+.123*grow)*(1-.62*t)*(.92+.10*Math.sin(k+i*1.7)-.08*inner);
      for(const sign of [-1,1]){
        const startSide=f.positions.length,side=a+sign*(1.22-.37*t),sub=offset(at,side,length,length*(.08+.52*t+.12*Math.sin(i+k)));
        // The lateral shaft and all its divisions share the bend registered below.
        leafBlade(f,'carrot',at,side,length,.003+.0027*grow,sub.y-at.y,'#648d50',{arch:.068});
        const divisions=grow>.5&&k<levels-1?3:2;
        for(let h=1;h<=divisions;h++){
          const ff=h/(divisions+1),origin=at.clone().lerp(sub,ff),size=length*(.48-.16*ff);
          origin.y+=length*.068*Math.sin(ff*Math.PI);
          const tint=(i+k)%3?'#557f43':'#709449';
          for(const sideSign of [-1,1]){
            const angle=side+sideSign*.78;
            carrotSegment(f,origin,angle,size,size*.144,size*(.16+.27*ff+.12*Math.sin(k+i+sideSign)),tint,h<3&&grow>.36&&k<4);
          }
        }
        carrotSegment(f,sub,side,length*.30,length*.045,length*.10,'#769753',grow>.57&&k<2);
        f.bend(startSide,at,side,.23,length);
      }
    }
    f.blade(tip,a,.022+.033*grow,.0038,.036,'#8da652',{kind:'carrot',arch:.14});
    f.petiole(theStart,seat,a);
  }
}

export {strawberryFruit};

function berryCrown(f,phase,grow){
  const radius=.008+.011*grow;
  const sections=[[-.012,.006],[.002,.83*radius],[.013,1.00*radius],[.025,.86*radius],[.034,.48*radius]];
  const nodes=sections.map(([y],i)=>offset(point(0,0,0),phase,.0017*i,y*(.67+.33*grow)));
  stalk(f,nodes,sections.map(entry=>entry[1]),['#756653','#8a735e','#8e7e5e','#849265','#83975c'],{sides:9,groove:.15,capEnd:true});
  return nodes.at(-2);
}

// A runner daughter opens the same three serrated leaflets as the mother.
export function strawberryLeaflets(f,tip,a,len,inner,i,grow,wilted=false){
  for(const [j,swing] of [-1.08,0,1.08].entries()){
    const dir=a+swing,base=offset(tip,dir,.006+.010*grow,.002),l=len*(j===1?1:.84);
    f.stem(tip,base,.0027,.0022,wilted?'#9e8965':'#779254',5);
    const slope=wilted?-.47+.08*Math.sin(i+j):-.36+.71*inner+.17*Math.sin(i*2.15+j*.67);
    const inks=wilted?['#a29561','#93865c','#ac9e72']:['#557d46','#62874b','#4e7944'];
    f.blade(base,dir,l,l*(.45+.043*Math.sin(i+j)),l*slope,inks[(j+i)%3],
      {spareRib:j!==1,arch:wilted?.07:.19+.066*Math.cos(i+j),curl:(j-1)*l*.072,twist:(j-1)*.29+.24*Math.sin(i*1.79)});
  }
}

export function strawberry(f,g,r){
  const grow=span(g,.1,.88),phase=r()*tau,crown=berryCrown(f,phase,grow);
  const count=3+Math.floor(7*grow);
  for(let i=0;i<count;i++){
    const inner=i/(count-1),a=phase+i*2.399+.12*Math.sin(i*2.03);
    const root=offset(crown,a,(.005+.010*grow)*(1-.38*inner),-.010+.013*inner);
    // Paired, papery stipules clasp the leaf stalk at the compact crown.
    for(const side of [-1,1]){
      const edge=offset(root,a+side*1.6,.0037,-.004);
      f.leaf(edge,a+side*.94,.008+.005*grow,.0046,.012+.015*grow,i<3?'#ad896e':'#b2ab7d',{narrow:true,arch:.16});
    }
    const range=f.positions.length;
    const lift=(.044+.154*grow)*(.55+.63*inner+.13*Math.cos(i*1.7));
    const spread=(.044+.137*grow)*(1-.52*inner+.08*Math.sin(i*1.39));
    const tip=offset(root,a,spread,lift),knee=offset(root,a-.08,spread*.42,lift*(.71+.09*Math.sin(i*1.6)));
    const petiole=new THREE.QuadraticBezierCurve3(root,knee.clone().add(polar(a+.75,.013,.014)),tip).getPoints(4);
    stalk(f,petiole,petiole.map((_,j)=>(.0036+.0023*grow)*(1-j*.116)),
      [i%3?'#8b8967':'#9e816b','#92916c','#87955b','#819658','#779451'],{sides:6,groove:.18});
    const len=(.053+.117*grow)*(1-.29*inner+.083*Math.cos(i*1.7));
    strawberryLeaflets(f,tip,a,len,inner,i,grow);
    f.petiole(range,root,a);
  }
  if(g<=.32)return;
  // The primary flowers and two smaller, lateral berries branch from the
  // same inflorescence axes. Their thin pedicels arch under the ripe fruit.
  const forks=[];
  for(let i=0;i<2;i++){
    const a=phase+.38+i*2.34,start=offset(crown,a,.009,-.008);
    const fork=offset(start,a+(i?.07:-.09),.082+.050*grow,.088+.045*grow+i*.022);
    const axis=new THREE.QuadraticBezierCurve3(start,offset(start,a-.12,.031+.027*grow,.082+.042*grow),fork).getPoints(5);
    stalk(f,axis,axis.map((_,j)=>.0047-j*.00037),axis.map((_,j)=>j<3?'#8d9666':'#80945a'),{sides:6});
    forks.push(fork);
  }
  for(let i=0;i<2+(g>.58?1:0);i++){
    const a=phase+[.25,2.86,1.30][i],fork=forks[i===1?1:0];
    const size=span(g,.48+.070*i,.9+.055*i);
    const elbow=offset(fork,a,.036+.031*grow,.012+.010*i);
    const seat=offset(elbow,a-.19,.016+.013*grow,-.016-size*(.041-i*.003));
    const axis=new THREE.QuadraticBezierCurve3(fork,elbow.clone().add(point(0,.024,0)),seat).getPoints(5);
    stalk(f,axis,axis.map((_,j)=>.0029-j*.00014),axis.map((_,j)=>j<3?'#879762':'#799455'),{sides:5,capEnd:true});
    if(!size||i===2&&g<.82)radialFlower(f,seat,a,.016+.009*grow,'strawberry');
    else strawberryFruit(f,seat,a,.010+Math.sqrt(size)*(.030-.0052*i),size,i);
  }
  if(g>.49){
    const branch=forks[1],a=phase+3.62,tip=offset(branch,a,.047,.026);
    f.stem(branch,tip,.0028,.0020,'#88995f',5);
    radialFlower(f,tip,a,.018,'strawberry');
  }
}
