import * as THREE from 'three';
import {point,polar} from './model-form.js';
import {skin,radialFlower} from './botanical-organs.js';
import {stalk} from './botanical-stalk.js';
import {detailGrid,detailPatch,gridNormals} from './botanical-detail.js';

const tau=2*Math.PI,up=point(0,1,0),greens=['#547f51','#658c52','#55834e','#7c9958'];
const offset=(p,a,d,y=0)=>p.clone().add(polar(a,d,y));
const span=(g,a,b)=>Math.max(0,Math.min(1,(g-a)/(b-a)));
const tomatoShape=[[-.91,.010],[-.966,.25],[-.84,.58],[-.60,.82],[-.32,.965],[-.02,1],[.31,.964],[.57,.86],[.74,.63],[.815,.416],[.76,.236],[.63,.018]];

function curvedStem(f,a,control,b,r0,r1,tint,segments=4,sides=5){
  const axis=new THREE.QuadraticBezierCurve3(a,control,b),points=axis.getPoints(segments);
  stalk(f,points,points.map((_,i)=>r0+(r1-r0)*i/segments),points.map(()=>tint),{sides,capEnd:true});
}

/** Fine, tapered hairs rise directly from the stem skin. Their three faces
 * catch grazing light from either side; the field view omits subpixel hairs. */
function stemHairs(f,position,tangent,radius,phase,count,length){
  const cross=point(0,0,1);
  if(Math.abs(tangent.z)>.89)cross.set(1,0,0);
  cross.addScaledVector(tangent,-cross.dot(tangent)).normalize();
  const vertical=tangent.clone().cross(cross),first=f.indices.length;
  for(let i=0;i<count;i++){
    const a=phase+i*2.40,radial=cross.clone().multiplyScalar(Math.cos(a)).addScaledVector(vertical,Math.sin(a));
    const p=position.clone().addScaledVector(radial,radius*.973).addScaledVector(tangent,(i/(count||1)-.5)*length*2.2);
    const slant=.12+.34*Math.cos(a*3.29);
    const tip=p.clone().addScaledVector(radial,length*(.63+.33*Math.cos(i+phase)**2)).addScaledVector(tangent,length*slant);
    const axis=tip.clone().sub(p).normalize(),side=tangent.clone().cross(radial).normalize(),back=axis.clone().cross(side);
    const rim=[],normals=[];
    for(let j=0;j<3;j++){
      const theta=a+j*tau/3,n=side.clone().multiplyScalar(Math.cos(theta)).addScaledVector(back,Math.sin(theta));
      rim.push(p.clone().addScaledVector(n,length*.081));normals.push(n);
    }
    for(let j=0;j<3;j++){
      const k=(j+1)%3,tipNormal=normals[j].clone().add(normals[k]).addScaledVector(axis,.13).normalize();
      f.triangle(rim[j],rim[k],tip,i%4?'#a0ac82':'#b6bd92',[normals[j],normals[k],tipNormal]);
    }
  }
  if(f.detailPatches)detailPatch(f,first,[]);
}

function sepal(f,seat,axis,r,angle,mature,short){
  const q=new THREE.Quaternion().setFromUnitVectors(up,axis);
  const width=r*(short?.082:.128),span=r*(short?.80:1.03);
  const rows=[[.08,.25,0],[.25,1,.086],[.49,.91,.11],[.73,.57,.083],[1,.035,.116]];
  const start=f.positions.length/3,ca=Math.cos(angle),sa=Math.sin(angle),uv=[];
  const tint=new THREE.Color(short?'#759048':'#61834c');
  for(let i=0;i<rows.length;i++){
    const [t,w,dy]=rows[i],forward=t*span;
    const h=r*(dy+.20*Math.sin(t*Math.PI)-.26*t*t+(1-mature)*.19*t**3);
    for(const side of [-1,0,1]){
      const breadth=side*w*width;
      const pos=point(ca*forward-sa*breadth,h+(1-Math.abs(side))*width*.27,sa*forward+ca*breadth).applyQuaternion(q).add(seat);
      const normal=point(-ca*(.11-.38*t)-sa*side*.20,1,-sa*(.11-.38*t)+ca*side*.20).normalize().applyQuaternion(q);
      f.positions.push(pos.x,pos.y,pos.z);f.normals.push(normal.x,normal.y,normal.z);f.colors.push(tint.r,tint.g,tint.b);uv.push(.5+side*w*.42,t);
    }
    if(i)for(let k=0;k<2;k++){const b=start+(i-1)*3+k;f.indices.push(b,b+1,b+3,b+1,b+4,b+3);}
  }
  detailGrid(f,start,rows.length-1,3);
  f.surface(start,'feather',uv);
}

const macroTomatoShape=new THREE.CatmullRomCurve3(tomatoShape.map(([y,r])=>point(r,y,0)))
  .getPoints(58).map(p=>[p.y,Math.max(.004,p.x)]);

function foldedCalyx(f,seat,axis,r,a,maturity,short,surfaceHeight){
  const q=new THREE.Quaternion().setFromUnitVectors(up,axis),rows=22,cols=8;
  const start=f.positions.length/3,ca=Math.cos(a),sa=Math.sin(a);
  const width=r*(short?.090:.126),span=r*(short?.69:.88+.055*Math.sin(a*4.7)),uv=[],study=[];
  const ink=new THREE.Color(short?'#677a35':'#586f37'),dryTip=new THREE.Color('#817d40'),tone=new THREE.Color();
  for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){
    const t=j/rows,s=k/cols*2-1,half=(.17+.91*Math.sin(Math.PI*t)**.7)*(1-.85*t*t);
    const long=span*t,curled=s*width*half + r*.078*t*t*Math.sin(a*2.8+t*1.8);
    const x=ca*long-sa*curled,z=sa*long+ca*curled;
    const lift=r*(.012+.055*t**3*(1.1+Math.sin(a*2.3)));
    const dome=(1-Math.abs(s))*.31*width*half+.011*r*(1+s*Math.cos(a*3.+t*2));
    const p=point(x,surfaceHeight(x/r,z/(r*.97))+lift+dome,z).applyQuaternion(q).add(seat);
    f.positions.push(p.x,p.y,p.z);
    tone.copy(ink).multiplyScalar(.77+.20*(1-Math.abs(s))+.15*t);
    if(t>.65)tone.lerp(dryTip,maturity*(t-.65));
    f.colors.push(tone.r,tone.g,tone.b);uv.push(.5+s*.47*half,t);study.push(.5+s*.45,.04+t*.89);
    if(j<rows&&k<cols){const i=start+j*(cols+1)+k;f.indices.push(i,i+1,i+cols+1,i+1,i+cols+2,i+cols+1);}
  }
  gridNormals(f,start,rows,cols+1);
  f.surface(start,'feather',uv);f.studySurface(start,'tomato',study,a);
}

export function tomatoFruit(f,seat,a,size,ripe,index,macro=false){
  const early=f.cultivar==='early',gold=f.cultivar==='heirloom';
  const axis=polar(a,.12,1).normalize(),h=size*(early?.91:gold?1.07:.98);
  const center=seat.clone().addScaledVector(axis,-.65*h);
  f.harvestPoint??=center;
  const hue=t=>new THREE.Color(f.palette?.[t]??t);
  const mature=hue(index%3===0?'#e65d36':'#c7442c'),turning=hue('#d99343');
  const ground=hue('#a6b577'),shoulder=hue('#698846'),cheek=hue('#c2c38b'),tone=new THREE.Color();
  const ink=(t,theta)=>{
    if(ripe>=.965)return mature;
    const rib=.5+.5*Math.cos(theta*5.0+a+.14*Math.sin(3*theta));
    const collar=THREE.MathUtils.smoothstep(t,.51+.16*rib,.94);
    const sun=(.5+.5*Math.cos(theta-a))*(1-.46*t);
    // Colour breaks around the blossom end and sunward cheek first. The
    // shoulder immediately below the calyx retains a little green longer.
    const front=ripe+.14*(1-t)+.076*sun-.12*collar;
    tone.copy(ground).lerp(shoulder,.74*collar).lerp(cheek,.30*sun);
    tone.lerp(turning,THREE.MathUtils.smoothstep(front,.35,.71));
    tone.lerp(mature,THREE.MathUtils.smoothstep(front,.61,.94));
    return tone.lerp(mature,THREE.MathUtils.smoothstep(ripe,.88,.965));
  };
  const shoulderRelief=(t,theta)=>{
    const ridge=Math.cos(theta*5+a+.29*Math.sin(theta*2+a));
    const top=Math.exp(-((t-.77)**2)/.036);
    return 1+ridge*(.012+.044*top)+.014*Math.sin(theta*2.0+a+t*3.1)+.010*Math.cos(theta*3.-t*1.4+a*2.);
  };
  skin(f,center,macro?macroTomatoShape:tomatoShape,point(size,h,size*.97),ink,
    {sides:macro?80:size<.04?16:24,axis,lobes:5,amplitude:gold?.021:.042,phase:a,
      radial:macro?shoulderRelief:undefined,pattern:'tomato',study:'tomato-skin'});
  const n=gold?5:6;
  // Fit each folded lobe to this cultivar's actual shoulder. Recesses at
  // the stem scar and unequal ribs otherwise bury pieces of the calyx.
  function surfaceHeight(x,z){
    const distance=Math.hypot(x,z),theta=Math.atan2(z,x);
    let [prevY,prevR]=macroTomatoShape.at(-1);
    prevR*=shoulderRelief(1,theta);
    for(let i=macroTomatoShape.length-2;i>=0;i--){
      const [y,r]=macroTomatoShape[i],rad=r*shoulderRelief(i/(macroTomatoShape.length-1),theta);
      if(distance<=rad){
        const t=THREE.MathUtils.clamp((distance-prevR)/Math.max(.0001,rad-prevR),0,1);
        return (prevY+(y-prevY)*t-.65)*h;
      }
      prevY=y;prevR=rad;
    }
    return -.60*h;
  }
  for(let j=0;j<n;j++){
    const angle=a+j*tau/n+.048*Math.sin(j*3.41);
    if(macro)foldedCalyx(f,seat,axis,size,angle,ripe,j%3===1,surfaceHeight);
    else sepal(f,seat,axis,size,angle,ripe,j%3===1);
  }
  const scar=center.clone().addScaledVector(axis,-h*.911);
  const radius=size*.045;
  f.triangle(offset(scar,a,radius,-size*.002),offset(scar,a+2.28,radius*.84,-size*.003),offset(scar,a+4.56,radius,-size*.002),'#a98647');
}

function compound(f,origin,a,length,grow,order,age){
  // Keep the spreading compound leaves inside the two narrow glazed rows.
  // This changes their rachis length; the fruits and stem nodes stay intact.
  if(Number.isFinite(f.ceiling))length*=f.cultivar==='early'?.78:.86;
  const start=f.positions.length,reach=polar(a,1,0),cross=polar(a+Math.PI/2,1,0);
  const posture=Math.sin(order*1.83+.5);
  const bow=.094+.20*Math.sin(order*.94),lift=.24-.58*age+.24*posture;
  const arch=.19+.072*Math.cos(order*1.47);
  function axis(t){
    const p=origin.clone().addScaledVector(reach,length*t).addScaledVector(cross,length*bow*t*t);
    p.y+=length*(lift*t+arch*Math.sin(t*Math.PI)-.078*t*t);
    return p;
  }
  const steps=[0,.16,.35,.57,.80,1],points=steps.map(axis);
  const r0=.0028+.0044*grow;
  stalk(f,points,steps.map(t=>r0*(1-.85*t)),steps.map(t=>t<.5?'#7b9659':'#819b60'),{sides:6,groove:.11});
  if(grow>.38){
    for(const t of [.18,.43,.71]){
      const tangent=axis(t+.025).sub(axis(t-.025)).normalize();
      stemHairs(f,axis(t),tangent,r0*(1-.85*t),a+11*t,4,.0020+.0014*grow);
    }
  }
  const pairs=grow>.38?3:grow>.12?2:1;
  for(let k=0;k<pairs;k++){
    const proportion=(k+.5)/pairs;
    for(const side of [-1,1]){
      const t=.17+.61*proportion+side*.019;
      const at=axis(t),angle=a+side*(1.42-.60*proportion)+.10*Math.sin(order*1.56+k+side);
      const l=length*(.49-.093*proportion)*(.97+.13*Math.sin(order*2.01+k+side));
      const joint=offset(at,angle,l*.12,l*(.03+.025*side));
      f.stem(at,joint,r0*.53,r0*.32,'#84985d',5);
      // Paired leaflets tilt on their own petiolules. The lower leaves
      // hang and turn outwards; those around the inflorescence rise first.
      const roll=side*(.25+.33*age)+.16*Math.sin(k*1.41+order+side);
      const rise=l*(.19+.28*Math.sin(k*1.35+order*1.61+side*.57)-.67*age);
      f.blade(joint,angle,l,l*(.368+.047*Math.cos(k*1.79+order)),rise,greens[(order+k+(side+1))%4],
        {arch:.193+.075*Math.sin(k*1.67+order),curl:side*l*.113,twist:roll,spareRib:l<.14});
    }
  }
  if(grow>.30){
    for(const side of [-1,1]){
      const t=.39+.14*side,l=length*(.174+.033*side);
      f.blade(axis(t),a+side*(1.47+.14*Math.sin(order)),l,l*.43,l*.05,'#789451',{arch:.20,spareRib:true});
    }
  }
  const l=length*(.46-.062*age);
  f.blade(points.at(-1),a+.22*Math.sin(order*1.3),l,l*.37,-l*(.17+.35*age),greens[(order+2)%4],{arch:.19,curl:l*bow*.65,twist:.36*posture});
  f.petiole(start,origin,a);
}

function truss(f,nodes,levels,phase,g,grow,cluster,trusses){
  const node=Math.round((levels-1)*(.36+.235*cluster));
  const base=nodes[node],a=phase+node*2.40-1.72;
  const count=g<.35?1:cluster===2?2:3;
  const more=f.cultivar==='heirloom'&&cluster<2&&g>.70?1:0;
  const extent=.10+.112*grow;
  const bend=offset(base,a-.15,extent*.30,.071+.014*grow);
  const end=offset(base,a+.15,extent,.039-.075*grow);
  const line=new THREE.QuadraticBezierCurve3(base,bend,end),points=line.getPoints(5);
  stalk(f,points,points.map((_,i)=>(.0044+.0023*grow)*(1-i*.128)),points.map(()=> '#7c9258'),{sides:6,capEnd:true});
  for(let j=0;j<count+more;j++){
    const total=count+more,t=total===1?1:j/(total-1);
    const fork=line.getPoint(.34+.66*t),side=a+(j%2===0?-1:1)*(j===total-1?.77:1.35);
    const spread=(.037+.053*grow)*(j===0?1.12:1-.055*j);
    const joint=offset(fork,side,spread*.69,.010+.015*(j%2));
    const ripeness=span(g,.42+cluster*.082+j*.025,.915+cluster*.048+j*.031);
    const seat=offset(fork,side,spread,-.025-ripeness*(.032+.012*(j%2)));
    const pedicel=new THREE.CatmullRomCurve3([fork,offset(fork,side+.20,spread*.36,.016),joint,
      offset(joint,side,spread*.16,-.009),seat]);
    const points=pedicel.getPoints(8);
    stalk(f,points,[.0035,.0033,.0031,.0034,.0039,.0031,.0028,.0029,.0032],
      points.map((_,i)=>i<4?'#829658':'#769357'),{sides:6,capEnd:true});
    if(!ripeness||cluster===trusses-1&&j===count-1&&g<.91){
      if(g<.30){f.rock(seat,point(.009,.013,.008),'#b0b768',true);f.workFlower??=seat;}
      else radialFlower(f,seat,side,.0104+.0041*grow,'tomato');
    }else{
      const size=(.023+Math.sqrt(ripeness)*.043)*(1-.064*j)*(1-.045*cluster);
      tomatoFruit(f,seat,side,size*(f.cultivar==='heirloom'?.57:f.cultivar==='early'?.94:1),ripeness,j+cluster);
    }
  }
}

export function tomato(f,g,r){
  const grow=span(g,.105,.88),stretch=THREE.MathUtils.smoothstep(g,.32,.96),phase=r()*tau;
  const compact=f.cultivar==='early';
  // The late flush adds true internodes and their compound leaves. Fruit and
  // lower scaffolds keep their own dimensions, including a hand-height truss.
  const natural=.115+grow*.81+stretch*(compact?.43:.456)+(f.trained?.023:0)*stretch;
  const height=Math.min(natural,f.ceiling-.064),levels=4+Math.floor(grow*4+stretch*(compact?3:4)+1e-6),nodes=[];
  for(let i=0;i<=levels;i++){
    const t=i/levels,radius=(.012+grow*(f.trained?.024:.039))*Math.sin(Math.PI*t*.85);
    nodes.push(point(radius*(Math.sin(phase+t*5)+.29*Math.sin(phase+i*1.62)),height*t,
      radius*(Math.cos(phase*.7+t*4)+.24*Math.cos(phase+i*1.81))));
  }
  const line=new THREE.CatmullRomCurve3(nodes),centers=line.getPoints(levels*3);
  const radii=centers.map((_,i)=>{
    const t=i/(centers.length-1),base=.0028+.0086*grow+.0012*stretch;
    return base*(1-.68*t)+(.0006+.0006*grow)*(i%3===0&&i!==centers.length-1?1:0);
  });
  stalk(f,centers,radii,centers.map((_,i)=>i<centers.length*.24?'#798657':i<centers.length*.67?'#739254':'#89a363'),{sides:8,groove:.063,pattern:'stalk',capEnd:true});
  if(grow>.19)for(let i=1;i<centers.length;i++){
    const tangent=centers[i].clone().sub(centers[i-1]).normalize();
    for(const t of [.20,.63]){
      const p=centers[i-1].clone().lerp(centers[i],t),radius=THREE.MathUtils.lerp(radii[i-1],radii[i],t);
      stemHairs(f,p,tangent,radius,phase+i*1.75+t*6,3,.0023+.0021*grow);
    }
  }
  for(let i=1;i<levels;i++){
    const t=i/levels,a=phase+i*2.40,age=1-t;
    const l=(.081+.264*grow+.034*stretch)*(.79+.23*Math.sin(t*Math.PI)+.07*Math.sin(i*2.4));
    compound(f,nodes[i],a,l,grow,i,age);
  }
  // Small developing leaves at the shoot tip and a leafy axillary side shoot
  // break the axial symmetry without covering the lowest fruit truss.
  if(grow>.44){
    const node=Math.max(2,Math.round(levels*.48)),base=nodes[node],a=phase+node*2.4+.64;
    const apex=offset(base,a,.065+.065*grow,.074+.109*grow),control=offset(base,a-.17,.037,.076);
    curvedStem(f,base,control,apex,.0049,.0026,'#81975a',4);
    const stem=new THREE.QuadraticBezierCurve3(base,control,apex);
    compound(f,stem.getPoint(.57),a+1.10,.085+.064*grow,grow*.54,5,.18);
    compound(f,apex,a-.46,.047+.055*grow,grow*.42,8,.13);
  }
  if(stretch>.16){
    // A basal axillary shoot rises between two mature leaves, carrying young
    // laterals of its own. The short early selection branches farther out.
    const index=Math.max(2,Math.floor(levels*.26)),base=nodes[index],a=phase+index*2.4-.94;
    // The basal side shoot emerges at a real axil before turning upwards.
    // Its oldest leaf is gone; remaining leaves spread around the lower truss.
    const out=(compact?.242:.212)*stretch+.048,high=.13+.32*stretch;
    const curve=new THREE.CubicBezierCurve3(base,offset(base,a-.14,out*.15,high*.26),
      offset(base,a+.07,out*.86,high*.57),offset(base,a,out,high));
    const path=curve.getPoints(7);
    stalk(f,path,path.map((_,i)=>.0068*(1-.71*i/7)),path.map(()=> '#799658'),{sides:6,groove:.11,pattern:'stalk',capEnd:true});
    for(let i=0;i<3;i++){
      const t=.29+.31*i,len=(.140+.111*stretch)*(1-.23*i);
      compound(f,curve.getPoint(t),a+(i%2===0?.92:-1.55)+i*.22,len,.50+.17*stretch,i+6,.52-.19*i);
    }
  }
  const apex=nodes.at(-1);
  for(let j=0;j<3;j++){
    const tip=offset(apex,phase+j*2.2,.009,.012*j);
    f.blade(tip,phase+2.12*j,.035+.056*grow,.012+.025*grow,.024+.025*(j%2),'#89a357',{arch:.19,twist:j*.17});
  }
  if(g>=.23){
    const count=1+(g>.48?1:0)+(g>.73?1:0);
    for(let j=0;j<count;j++)truss(f,nodes,levels,phase,g,grow,j,count);
    if(g>.91){
      // A new axillary flower opens above the older ripening trusses.
      const joint=nodes[levels-2],a=phase+levels*2.4-.88;
      const tip=offset(joint,a,.085,.012);
      curvedStem(f,joint,offset(joint,a-.17,.059,.048),tip,.0035,.0025,'#819657',4);
      radialFlower(f,tip,a,.0132,'tomato');
    }
  }
  return nodes[Math.max(1,Math.round(levels*.64))];
}
