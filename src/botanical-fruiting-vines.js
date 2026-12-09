import * as THREE from 'three';
import {point,polar} from './model-form.js';
import {stalk} from './botanical-stalk.js';
import {squashLeaf} from './botanical-leaves.js';
import {skin,peaBlossom,squashBlossom} from './botanical-organs.js';

const tau=Math.PI*2;
const greens=['#487743','#60864a','#477744','#76914d'];
const span=(g,a,b)=>Math.max(0,Math.min(1,(g-a)/(b-a)));
const offset=(origin,a,d,y=0)=>origin.clone().add(polar(a,d,y));
// The two thin valves close along their dorsal and ventral sutures.
// The seeds push against the broad faces. The seams remain slender.
const peaValve=[[-1,.018,.74],[-.92,.31,.62],[-.78,.73,.48],[-.58,.94,.31],[-.26,1,.13],
  [.06,1,-.01],[.37,.94,-.085],[.68,.77,-.083],[.85,.49,-.05],[.95,.24,-.024],[1,.03,0]];
const peaSections=Array.from({length:29},(_,i)=>{
  const y=i/14-1;let j=1;while(j<peaValve.length-1&&peaValve[j][0]<y)j++;
  const a=peaValve[j-1],b=peaValve[j],t=(y-a[0])/(b[0]-a[0]);
  return [y,THREE.MathUtils.lerp(a[1],b[1],t),THREE.MathUtils.lerp(a[2],b[2],t)];
});
export function peaPod(f,base,a,size){
  const long=.145*size,w=.0188*size,axis=polar(a,.20,1).normalize(),twist=-a+.36;
  const center=base.clone().addScaledVector(axis,-long*.50);
  f.harvestPoint??=center;
  const face=(t,q)=>{
    const seed=(.5+.5*Math.cos((t-.18)*Math.PI*12.4))**.70;
    return 1+Math.sin(q)**2*(.25*seed-.09)*Math.sin(Math.PI*t)**.63;
  };
  const pigment=(t,q)=>Math.cos(q)>.97&&t>.12&&t<.90?'#92b752':'#7ca749';
  skin(f,center,peaSections,point(w,long*.50,w*.57),pigment,{sides:10,axis,twist,radial:face,pattern:'wax',study:'pod-skin'});
  for(let j=0;j<5;j++){
    const short=j===2||j===4;
    f.leaf(base,a+j*tau/5,(short?.008:.014)*size,.0036*size,-(short?.006:.009)*size,'#75964f',{narrow:true});
  }
  const turn=new THREE.Quaternion().setFromUnitVectors(up,axis).multiply(new THREE.Quaternion().setFromAxisAngle(up,twist));
  const tip=point(w*peaSections[0][2],-long*.50,0).applyQuaternion(turn).add(center);
  const beak=offset(tip,a+.25,.013*size,-.009*size);
  f.stem(tip,beak,.0018*size,.00053*size,'#92b752',4);
  const suture=[];
  for(let j=0;j<peaSections.length;j+=2){
    const [y,r,bend]=peaSections[j];suture.push(point(w*(r+bend),y*long*.50,0).applyQuaternion(turn).add(center));
  }
  stalk(f,suture,suture.map(()=>.00097*size),suture.map(()=> '#92b752'),{sides:3});
}
const up=point(0,1,0);

function tendril(f,base,a,length,turns,thickness='#85a468'){
  const reach=polar(a,1,0),cross=polar(a+Math.PI/2,1,0),coil=[base];
  const divisions=Math.ceil(turns*9)+2,diameter=Math.min(.0028,.0017+length*.006);
  for(let j=1;j<=divisions;j++){
    const t=j/divisions,th=t*turns*tau,r=length*.15*Math.sin(t*Math.PI*.83);
    const tip=base.clone().addScaledVector(reach,length*t).addScaledVector(cross,Math.sin(th)*r);
    tip.y+=length*.22*t+(1-Math.cos(th))*r;
    coil.push(tip);
  }
  stalk(f,coil,coil.map((_,i)=>diameter*(1-.76*i/divisions)),coil.map(()=>thickness),{sides:5,capEnd:true});
}

function pinnatePeaLeaf(f,base,a,size,reach,pairs,index,terminal=true){
  if(Number.isFinite(f.ceiling)&&f.cultivar==='early'){size*=.91;reach*=.90;}
  const start=f.positions.length;
  for(const side of [-1,1]){
    const position=offset(base,a+side*1.42,size*.020,.001);
    f.blade(position,a+side*1.45,size*.88,size*.51,size*(.145+.083*Math.sin(index*1.71+side)),'#85a56e',{kind:'stipule',hand:side,twist:.31*side});
  }
  const axis=t=>offset(base,a+.16*t,reach*t,reach*(.20*t+.14*Math.sin(Math.PI*t)));
  const times=[0,.28,.58,.80,1],points=times.map(axis);
  stalk(f,points,times.map(t=>.0025+size*(.021-.015*t)),times.map(t=>t<.4?'#77975b':'#86a163'),{sides:5});
  for(let k=0;k<pairs;k++)for(const side of [-1,1]){
    const t=(k+.90)/(pairs+.67)+.020*side,origin=axis(t),dir=a+side*(1.47-.62*t)+.13*Math.sin(index+k+side);
    const l=size*(.86-.19*t)*(.99+.075*Math.sin(2.44*index+k+side));
    const tip=offset(origin,dir,l*.074,.002);
    f.stem(origin,tip,size*.022,size*.015,'#8ca66d',4);
    f.blade(tip,dir,l,l*(.45+.023*Math.cos(index)),l*(.09+.24*Math.sin(index*1.2+side)-.16*t),greens[(index+k+(side+1))%4],{kind:'pea',arch:.205,curl:side*l*.098,twist:.24*side});
  }
  if(terminal){
    const tip=points.at(-1),l=reach*.43;
    tendril(f,tip,a+.20*Math.sin(index),l,index%2?.97:1.24);
    if(pairs>1&&index%2===0)tendril(f,axis(.92),a+.88,l*.79,.85);
  }
  f.petiole(start,base,a);
}

function gripCane(f,start,cane,lower,upper,a){
  // The tendril's free end wraps round the physical radius of the cane.
  // The contact coil stays fixed when the neighboring leaflets wilt.
  const joint=cane.clone().add(polar(a,.0145,lower));
  const arc=new THREE.QuadraticBezierCurve3(start,offset(start,a+.61,.025,.033),joint);
  stalk(f,arc.getPoints(4),[.0033,.0031,.0029,.0027,.0025],Array(5).fill('#88a46b'),{sides:4});
  const coil=[joint];
  for(let i=1;i<=14;i++){
    const t=i/14;coil.push(cane.clone().add(polar(a+t*tau*1.50,.0147,THREE.MathUtils.lerp(lower,upper,t))));
  }
  stalk(f,coil,coil.map((_,i)=>.00265-.0012*i/14),coil.map(()=> '#8fa970'),{sides:4,capEnd:true});
}

export function pea(f,g,r){
  const grow=span(g,.11,.94),extension=THREE.MathUtils.smoothstep(g,.27,.96),phase=r()*tau;
  const natural=.12+grow*.90+extension*(f.trained?.405:.328);
  // The last internodes and a still-coiling tip meet the top of a trained
  // frame. The short earlier selection keeps its cultivar's bushier habit.
  const height=Math.min(natural,f.ceiling-.085);
  const stick=point(-.048,0,-.025),upTip=stick.clone();upTip.y=height+.034;
  if(grow>.25)stalk(f,[stick,upTip],[.0125,.0097],['#8f8062','#ad9b76'],{sides:7,capEnd:true,pattern:'bark'});
  const n=4+Math.floor(5*grow+4*extension+1e-6),nodes=[point(0,0,0)];
  for(let i=1;i<=n;i++){
    const t=i/n;nodes.push(point(.021*Math.sin(phase+t*4.6)-.021*t,height*t,.025*Math.cos(phase+t*5.1)+.009*Math.sin(i*1.68)));
  }
  const spine=new THREE.CatmullRomCurve3(nodes).getPoints(n*2);
  stalk(f,spine,spine.map((_,i)=>.0048+.0070*grow*(1-.69*i/(spine.length-1))),spine.map((_,i)=>i<spine.length*.36?'#749056':'#81a164'),{sides:6,groove:.09,capEnd:true,pattern:'stalk'});
  for(let i=1;i<=n;i++){
    const base=nodes[i],a=phase+i*2.45,t=i/n;
    if(i===n){
      for(const side of [-1,1])f.blade(base,a+side*1.12,.038+.055*grow,.018+.020*grow,.035+.018*grow,'#a0b66d',{kind:'stipule',hand:side,arch:.15,twist:.28*side});
      if(grow>.35)tendril(f,base,a+.34,.044+.031*grow,1.08);
      continue;
    }
    const size=(.055+.115*grow+.008*extension)*(1-.22*t),length=(.077+.167*grow+.020*extension)*(.94+.10*Math.sin(i*1.74));
    const pairs=grow>.82&&i%3===1&&t>.31&&t<.78?3:grow>.38&&i<n-1?2:1;
    pinnatePeaLeaf(f,base,a,size,length,pairs,i,grow>.15);
  }
  if(grow>.47){
    const start=nodes[1],a=phase-1.28;
    const side=offset(start,a,.09+.052*grow,.13+.086*grow),upper=offset(side,a+.37,.025,.18+.116*grow);
    const rising=new THREE.CatmullRomCurve3([start,offset(start,a+.15,.080,.048),side,upper]).getPoints(6);
    stalk(f,rising,rising.map((_,i)=>.0062-i*.00052),rising.map(()=> '#82995e'),{sides:6,capEnd:true});
    pinnatePeaLeaf(f,side,a+.54,.061+.054*grow,.088+.071*grow,2,8);
    pinnatePeaLeaf(f,upper,a-.96,.049+.044*grow,.071+.062*grow,1,9);
    const contact=nodes[Math.max(2,Math.round(n*.66))];
    gripCane(f,contact,stick,contact.y+.048,contact.y+.092,phase+.43);
    if(extension>.53){
      const near=nodes[n-1];
      gripCane(f,near,stick,near.y+.039,near.y+.078,phase+2.19);
      const runner=offset(upper,a+.21,.054,.115+.11*extension),vine=new THREE.QuadraticBezierCurve3(upper,offset(upper,a-.18,.086,.107),runner).getPoints(4);
      stalk(f,vine,[.0048,.0043,.0039,.0034,.0028],vine.map(()=> '#82995e'),{sides:5,pattern:'stalk'});
      pinnatePeaLeaf(f,runner,a+.79,.078+.027*extension,.090+.033*extension,1,11);
    }
  }
  if(g>=.23){
    const count=g>.70?3:g>.41?2:1;
    for(let i=0;i<count;i++){
      const node=nodes[Math.round((n-1)*(.40+i*.22))],a=phase+2.3+i*2.53;
      const spur=offset(node,a,.069+.097*grow,.038+.027*grow);
      const hook=offset(spur,a,.035,-.024);
      const flowerStalk=new THREE.QuadraticBezierCurve3(node,offset(spur,a,.025,.040),hook).getPoints(5);
      stalk(f,flowerStalk,flowerStalk.map((_,j)=>.0046-.00042*j),flowerStalk.map(()=> '#83a25d'),{sides:5,capEnd:true});
      const ripeness=span(g,.49+i*.096,.91+i*.049);
      if(!ripeness||i===count-1&&g<.91){
        if(g<.30){f.oval(hook,point(.012,.017,.011),'#bdc99b');f.workFlower??=hook;}
        else peaBlossom(f,hook,a,.035+.016*grow);
      }else peaPod(f,hook,a,.66+.36*ripeness);
    }
    if(g>.90){
      const base=nodes[n-1],a=phase+2.09,seat=offset(base,a,.074,.026);
      const raceme=new THREE.QuadraticBezierCurve3(base,offset(base,a+.13,.066,.066),seat).getPoints(4);
      stalk(f,raceme,[.0043,.0039,.0035,.0031,.0028],raceme.map(()=> '#87a265'),{sides:5,capEnd:true});
      peaBlossom(f,seat,a,.040+.011*grow);
    }
  }
  return nodes[Math.max(1,Math.round(n*.65))];
}

// An oblate fruit rises gradually from its ground contact, then curves back
// toward the recessed stalk seat. Sample the profile through that turn so a
// near photograph sees a rounded shoulder rather than a bevel.
const pumpkinProfile=[[-.711,.025],[-.755,.22],[-.732,.47],[-.625,.69],[-.455,.855],[-.245,.957],[.006,1],
  [.253,.966],[.435,.864],[.573,.699],[.635,.508],[.605,.324],[.527,.180],[.479,.081],[.473,.015]];
const pumpkinShape=[];
for(let i=0;i<pumpkinProfile.length-1;i++){
  const a=pumpkinProfile[Math.max(0,i-1)],b=pumpkinProfile[i],c=pumpkinProfile[i+1],d=pumpkinProfile[Math.min(pumpkinProfile.length-1,i+2)];
  for(const t of [0,.5]){
    pumpkinShape.push(b.map((v,k)=>v+.5*t*(c[k]-a[k]+t*(2*a[k]-5*v+4*c[k]-d[k]+t*(3*v-3*c[k]+d[k]-a[k])))));
  }
}
pumpkinShape.push(pumpkinProfile.at(-1));

export function pumpkinFruit(f,center,s,yScale,phase,g,axis=point(0,1,0)){
  const dark=new THREE.Color(f.palette?.['#d07b32']??'#d07b32'),ripe=new THREE.Color(f.palette?.['#db873c']??'#db873c');
  const warm=new THREE.Color(f.palette?.['#e59041']??'#e59041'),unripe=new THREE.Color('#849050'),tint=new THREE.Color();
  const harvest=THREE.MathUtils.smoothstep(g,.68,.96),blue=f.cultivar==='heirloom',lobes=blue?11:9;
  const groove=(t,a)=>{
    const angle=a*lobes+phase+.30*Math.sin(2*a+.86)+.23*Math.sin(3.4*t+phase-.47);
    return (.5+.5*Math.cos(angle))**2.5;
  };
  const radial=(t,a)=>{
    const fullness=Math.sin(Math.PI*t)**.68,furrow=(blue?.10:.123)*fullness*groove(t,a);
    return 1.035-furrow+.021*Math.sin(3*a+.45)*fullness+.014*Math.sin(5*a+.74*t);
  };
  const pigment=(t,a)=>{
    const r=groove(t,a),crown=THREE.MathUtils.smoothstep(t,.62,1);
    const glow=THREE.MathUtils.smoothstep(Math.sin(3.9*t+a)*Math.cos(1.2*a),.30,.92);
    tint.copy(ripe).lerp(dark,.38*THREE.MathUtils.smoothstep(r,.2,.94)).lerp(warm,.31*glow);
    tint.lerp(unripe,(1-harvest)*(.85-.14*Math.cos(3*a))+.12*harvest*crown*r);
    return tint;
  };
  // The small ovary does not yet resolve the fully formed ribs of a ripe
  // fruit. Retain its own blossom and stalk seats from the beginning.
  const profile=s<.077?pumpkinProfile:pumpkinShape;
  const sides=s<.026?14:s<.077?32:blue?88:90;
  skin(f,center,profile,point(s,s*yScale,s*.966),pigment,
    {axis,sides,radial,pattern:'rind',study:'squash-rind'});
  if(g>=.68){
    const blossom=center.clone().addScaledVector(axis,-s*.72*yScale),scar=blossom.clone().addScaledVector(axis,-s*.019);
    f.stem(blossom,scar,s*.040,s*.028,'#98744e',7);
  }
  const seat=center.clone().addScaledVector(axis,s*.474*yScale);
  f.harvestPoint??=center;return seat;
}

// The nearly round fruit stalk of C. maxima thickens along its length and
// becomes corky. Its cross-section stays rounded at the point of insertion.
export function squashPeduncle(f,nodes,radii,ripe){
  const path=new THREE.CatmullRomCurve3(nodes),points=path.getPoints(16),n=points.length-1;
  const size=points.map((_,i)=>{const pos=i/n*(radii.length-1),k=Math.floor(pos);return THREE.MathUtils.lerp(radii[k],radii[k+1]??radii[k],pos-k);});
  const tint=points.map((_,i)=>i/n<.35?'#77834e':ripe>.64?i/n>.66?'#9b8f73':'#8c8c68':'#819252');
  stalk(f,points,size,tint,{sides:9,pattern:ripe>.63?'bark':'stalk',groove:.07,capEnd:true});
}

export function pumpkin(f,g,r){
  const grow=span(g,.095,.90),phase=r()*tau,root=point(0,0,0);
  const soil=f.soilAt??(()=>0),length=.135+.22*grow;
  const vine=t=>{
    const node=offset(root,phase+.66*t+.18*Math.sin(4.2*t),length*t,0);
    node.y=soil(node.x,node.z)+.018+.010*Math.sin(3.1*t+.2)+.003*Math.sin(10*t);
    return node;
  };
  const nodes=Array.from({length:13},(_,i)=>vine(i/12));
  const collar=offset(root,phase+Math.PI,.015+.009*grow,0);
  collar.y=soil(collar.x,collar.z)-.009;
  stalk(f,[collar,collar.clone().lerp(nodes[0],.54),nodes[0]],[.0045+.0035*grow,.0055+.0038*grow,.0059+.0041*grow],
    ['#969266','#9da06b','#879753'],{sides:7,groove:.11,pattern:'stalk'});
  stalk(f,nodes,nodes.map((_,i)=>(.0046+.0071*grow)*(1-.59*i/12)),nodes.map((_,i)=>i<5?'#738b46':'#83994e'),
    {sides:7,groove:.14,pattern:'stalk',capEnd:true});
  // The two oldest leaves face away from the advancing vine. Successive
  // alternate leaves diminish towards the folded, still-growing shoot tip.
  const count=3+Math.floor(4*grow);
  for(let j=0;j<count;j++){
    const t=j/(count-.45),a=phase+2.56+j*2.47+.19*Math.sin(j*1.34);
    const node=vine(t),start=f.positions.length,age=1-t;
    const reach=(.068+.116*grow)*(.68+.32*age+.10*Math.sin(j*1.41));
    const rise=(.063+.146*grow)*(.87+.23*Math.sin(j*1.63))*(.91+.11*t);
    const path=new THREE.CubicBezierCurve3(node,offset(node,a-.08,reach*.12,rise*.30),
      offset(node,a+.10,reach*.71,rise*1.02),offset(node,a,reach,rise));
    const petiole=path.getPoints(6);
    stalk(f,petiole,petiole.map((_,i)=>(.0041+.0070*grow)*(1-.55*i/6)),petiole.map((_,i)=>i<4?'#81994f':'#8ba653'),
      {sides:6,groove:.22,pattern:'stalk'});
    const l=(.087+.164*grow)*(.73+.26*age+.080*Math.cos(j*1.77));
    const color=greens[(j+1)%4],angle=a+.17*Math.sin(2*j);
    squashLeaf(f,petiole.at(-1),angle,l,l*(.83+.05*Math.cos(j)),l*(-.20+.17*t+.11*Math.sin(j*2.1)),color,j*.68);
    f.petiole(start,node,a);
  }
  if(grow>.21){
    tendril(f,vine(.61),phase+1.79,.050+.076*grow,1.41,'#8da45a');
    if(grow>.58)tendril(f,vine(.87),phase-.44,.045+.050*grow,.89,'#a8ad66');
  }
  const growing=nodes.at(-1);
  for(const sign of [-1,1]){
    const a=phase+.52+sign*.63;
    f.blade(growing,a,.035+.018*grow,.011+.007*grow,.026+.009*grow,'#97a761',{kind:'smooth',arch:.19,twist:sign*.45});
  }
  if(g<.23)return;
  const base=vine(.45),a=phase-1.10,ripe=THREE.MathUtils.smoothstep(g,.45,.985);
  const firstGrowth=THREE.MathUtils.smoothstep(g,.23,.43),s=.009+.020*firstGrowth+.163*ripe;
  const yScale=f.cultivar==='heirloom'?.87:f.cultivar==='early'?.91:1;
  const tilt=THREE.MathUtils.lerp(1.94,.61,THREE.MathUtils.smoothstep(g,.43,.91));
  const axis=polar(a+Math.PI,Math.sin(tilt),Math.cos(tilt));
  const center=offset(base,a,.059+.125*ripe,0),first=f.positions.length;
  // The unopened corolla sits at the opposite end of the growing ovary
  // from its peduncle. As the fruit gains weight it settles on its side.
  const lift=.048*(1-THREE.MathUtils.smoothstep(g,.43,.70));
  center.y=soil(center.x,center.z)+s*.755*yScale+lift;
  const seat=pumpkinFruit(f,center,s,yScale,phase,g,axis);
  let penetration=-Infinity;
  for(let i=first;i<f.positions.length;i+=3){
    const y=f.positions[i+1];if(y>center.y-s*.43*yScale)continue;
    penetration=Math.max(penetration,soil(f.positions[i],f.positions[i+2])-y);
  }
  const settle=penetration+lift-.0018;
  for(let i=first+1;i<f.positions.length;i+=3)f.positions[i]+=settle;
  center.y+=settle;seat.y+=settle;
  const outer=center.clone().add(polar(a+Math.PI+.072,s*1.05,s*.19));
  const heel=seat.clone().addScaledVector(axis,s*.27),mid=outer.clone().lerp(heel,.59);
  mid.y+=s*.075;
  const radius=.0046+.0087*ripe;
  squashPeduncle(f,[base,outer,mid,heel,seat],[radius*.66,radius*.86,radius,radius*1.03,radius*1.06],ripe);
  if(g<.68){
    const blossom=center.clone().addScaledVector(axis,-s*.72*yScale);
    const spent=THREE.MathUtils.smoothstep(g,.47,.66),open=THREE.MathUtils.smoothstep(g,.285,.385);
    const size=(.019+.064*firstGrowth)*(1-.68*spent);
    squashBlossom(f,blossom,a,size,(.08+.92*open)*(1-.94*spent),-axis.y,spent);
  }
  if(g>.46){
    const open=THREE.MathUtils.smoothstep(g,.46,.59),foot=vine(.78),angle=phase+.90;
    const flower=offset(foot,angle,.043*open,.095*open),points=new THREE.QuadraticBezierCurve3(foot,offset(foot,angle-.13,.033*open,.045*open),flower).getPoints(4);
    const girth=.12+.88*Math.sqrt(open);
    stalk(f,points,[.006,.0058,.0054,.0049,.0045].map(w=>w*girth),points.map(()=> '#8d9d53'),{sides:5});
    squashBlossom(f,flower,angle,.008+.052*open,open);
  }
}
