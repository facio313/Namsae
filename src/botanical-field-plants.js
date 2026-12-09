import * as THREE from 'three';
import {point,polar} from './model-form.js';
import {stalk} from './botanical-stalk.js';
import {detailGrid,detailPatch} from './botanical-detail.js';
import {maizeBlade,maizeBraceRoots,maizeSheath} from './botanical-maize-leaf.js';
import {skin,radialFlower} from './botanical-organs.js';

const tau=Math.PI*2,up=point(0,1,0);
const span=(g,a,b)=>Math.max(0,Math.min(1,(g-a)/(b-a)));
const offset=(p,a,d,y=0)=>p.clone().add(polar(a,d,y));

const aubergine=[[-1.04,.012,.13],[-.99,.32,.13],[-.84,.74,.10],[-.59,.95,.06],[-.31,1,0],[.04,.92,-.04],[.35,.78,-.06],[.66,.56,-.05],[.85,.40,-.026],[1,.25,0],[1.012,.012,0]];
export function eggplantFruit(f,seat,a,fruit,index){
  const half=(.037+.095*fruit)*(index===0?1.08:.93);
  const broad=f.cultivar==='early',w=(.028+.043*fruit)*(broad?1.14:1);
  const axis=polar(a,(index%2?.25:.16),1).normalize(),h=half*(broad?.84:1);
  const center=seat.clone().addScaledVector(axis,-h);
  f.harvestPoint??=center;
  skin(f,center,aubergine,point(w,h,w*.94),fruit<.17?'#857389':'#544062',{sides:16,axis,phase:a,lobes:4,amplitude:.019,pattern:'fruit',study:'eggplant-skin'});
  const turn=new THREE.Quaternion().setFromUnitVectors(up,axis),start=f.positions.length/3,uv=[];
  const ring=30,depth=[0,.17,.36,.64,1],color=new THREE.Color();
  function shoulder(y){
    // The calyx closely follows the taper of the berry's actual neck.
    const t=THREE.MathUtils.clamp(-y,0,.57);
    return y>0?.15+.16*(1-y/.082):.29+t*(.90-.35*t);
  }
  function cap(t,theta){
    const lobe=Math.max(0,.5+.5*Math.cos(5*theta+a))**2;
    const low=.17+.36*lobe,y=.081-.081*t-low*t;
    const r=w*(shoulder(y)+.022+Math.sin(Math.PI*t)*.028);
    return point(Math.cos(theta)*r,h*y,Math.sin(theta)*r*.94).applyQuaternion(turn).add(seat);
  }
  for(let j=0;j<depth.length;j++)for(let k=0;k<=ring;k++){
    const t=depth[j],q=tau*k/ring,pos=cap(t,q);
    const normal=cap(t,q+.006).sub(cap(t,q-.006)).cross(cap(Math.min(1,t+.004),q).sub(cap(Math.max(0,t-.004),q))).normalize();
    const tint=f.cultivar==='early'?'#82926a':'#708260';color.set(tint).multiplyScalar(1+.066*Math.cos(5*q+a)*t);
    f.positions.push(pos.x,pos.y,pos.z);f.normals.push(normal.x,normal.y,normal.z);f.colors.push(color.r,color.g,color.b);
    uv.push(.5+.45*Math.sin(5*q+a),t);
    if(j<depth.length-1&&k<ring){const v=start+j*(ring+1)+k;f.indices.push(v,v+1,v+ring+1,v+1,v+ring+2,v+ring+1);}
  }
  detailGrid(f,start,depth.length-1,ring+1,false,2,2,true);
  f.surface(start,'feather',uv);
  (f.calyces??=[]).push([start,f.positions.length/3]);
}

function eggplantLeaf(f,base,a,s,tint,tilt=0){
  const begin=f.positions.length,seat=offset(base,a+.09,s*.45,s*(.30+tilt*.043));
  const join=offset(base,a-.07,s*.23,s*.24);
  const stalkPoints=new THREE.QuadraticBezierCurve3(base,join,seat).getPoints(4);
  stalk(f,stalkPoints,stalkPoints.map((_,i)=>s*(.035-.0046*i)),['#827a70','#887d78','#8a8278','#899074','#8f9772'],{sides:6,groove:.14});
  f.blade(seat,a,s,s*(.52+.043*Math.cos(tilt)),-s*(.219+.098*Math.sin(tilt)),tint,
    {kind:'eggplant',arch:.24+.035*Math.sin(a),curl:s*.101*Math.sin(a+tilt),twist:.29*Math.sin(tilt+a*.63)});
  f.petiole(begin,base,a);
}

export function eggplant(f,g,r){
  const grow=span(g,.086,.92),h=.091+.65*grow,phase=r()*tau,base=point(0,0,0),nodes=[base];
  const n=3+Math.floor(4*grow),leaves=['#799371','#6e8b67','#809372','#6c896d'];
  for(let i=1;i<=n;i++){
    const a=phase+i*2.41,t=i/n;
    nodes.push(polar(phase+t*4.0,(.007+.037*grow)*Math.sin(t*Math.PI*.81),h*t));
    eggplantLeaf(f,nodes[i],a,(.061+.166*grow)*(.75+.29*Math.sin(Math.PI*(t*.79+.11))),leaves[(i+1)%leaves.length],i*1.41);
  }
  const path=new THREE.CatmullRomCurve3(nodes).getPoints(n*2);
  stalk(f,path,path.map((_,i)=>.004+.012*grow*(1-.72*i/(path.length-1))),path.map((_,i)=>i===0?'#77795a':i%4===2?'#8d7579':'#80936b'),{sides:7,capEnd:true,pattern:'stalk'});
  const young=nodes.at(-1);
  for(const sign of [-1,1])f.blade(young,phase+.7+sign*.87,.032+.058*grow,.010+.021*grow,.039+.015*sign,'#92a47f',{kind:'eggplant',arch:.14,twist:sign*.35});
  if(g<.26)return;
  const shoots=g>.56?2:1;
  for(let j=0;j<shoots;j++){
    const i=Math.max(1,Math.floor(n*(j?.67:.38))),node=nodes[i],a=phase+i*2.41+1.70;
    const elbow=offset(node,a,.054+.087*grow,.069+.124*grow),end=offset(elbow,a+.23,.039+.063*grow,.045+.072*grow);
    const path=new THREE.CatmullRomCurve3([node,node.clone().lerp(elbow,.47).add(polar(a+.9,.021,.009)),elbow,end]).getPoints(6);
    stalk(f,path,path.map((_,i)=>.006+.0042*grow-i*.00081),path.map((_,i)=>i%4===0?'#8c747b':'#83916e'),{sides:6,capEnd:true,pattern:'stalk'});
    eggplantLeaf(f,elbow,a+1.17,.070+.125*grow,leaves[j+1],j+.8);eggplantLeaf(f,end,a-.61,.050+.094*grow,'#819774',j+1.9);
    const seat=offset(elbow,a-.98,.071+.042*grow,-.035);
    const stem=new THREE.QuadraticBezierCurve3(elbow,offset(elbow,a-1.08,.076+.045*grow,.045),seat).getPoints(5);
    stalk(f,stem,[.0061,.0056,.0050,.0047,.0047,.0048],stem.map(()=> '#786757'),{sides:6,capEnd:true});
    const fruit=span(g,.49+.098*j,.90+.082*j);
    if(fruit>0)eggplantFruit(f,seat,a-.91,fruit,j);
    else if(g>.35)radialFlower(f,seat,a-.91,.018+.007*grow,'eggplant');
    else f.rock(seat,point(.012,.018,.012),'#a58ca6');
    if(g>.45){
      const bloom=offset(end,a+.83,.060+.027*grow,-.004);
      const axis=new THREE.QuadraticBezierCurve3(end,offset(end,a+.83,.058,.043),bloom).getPoints(4);
      stalk(f,axis,[.0038,.0035,.0032,.0030,.0028],axis.map(()=> '#8d8671'),{sides:5,capEnd:true});
      if(j===0)radialFlower(f,bloom,a+.83,.0188+.0062*grow,'eggplant');
      else f.rock(bloom,point(.011,.017,.010),'#a796ad');
    }
  }
}

function cornHusk(f,base,axis,side,front,angle,radius,length,open,ink){
  const start=f.positions.length/3,uv=[],levels=[0,.20,.46,.70,.88,1],widths=[.67,.91,1,.83,.49,.045];
  const p=f.positions;const rows=levels.length,cols=5,c=new THREE.Color(f.palette?.[ink]??ink);
  for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
    const t=levels[j],s=(k-2)/2,theta=angle+s*widths[j]*1.18;
    const r=radius*(.57+.64*Math.sin(t*Math.PI*.83))*(1+.04*Math.cos(s*4));
    const bend=open*radius*t**3*(1-.23*s*s),x=Math.cos(theta)*r+Math.cos(angle)*bend,z=Math.sin(theta)*r+Math.sin(angle)*bend;
    const v=base.clone().addScaledVector(axis,length*t).addScaledVector(side,x).addScaledVector(front,z);
    const normal=side.clone().multiplyScalar(Math.cos(theta)).addScaledVector(front,Math.sin(theta)).addScaledVector(axis,.10-.17*(1-t)).normalize();
    p.push(v.x,v.y,v.z);f.normals.push(normal.x,normal.y,normal.z);const g=1+.035*(1-Math.abs(s));f.colors.push(c.r*g,c.g*g,c.b*g);
    uv.push(.5+.44*s,t);
    if(j<rows-1&&k<cols-1){const a=start+j*cols+k;f.indices.push(a,a+1,a+cols,a+1,a+cols+1,a+cols);}
  }
  detailGrid(f,start,rows-1,cols);
  f.surface(start,'parallel',uv);
}

export function cornEar(f,base,a,mature,size){
  const axis=polar(a,.42+.32*mature,1).normalize(),side=polar(a+Math.PI/2,1,0),front=axis.clone().cross(side).normalize();
  const len=(.116+.145*mature)*size,rad=(.023+.031*mature)*size;
  const tip=base.clone().addScaledVector(axis,len),axisAngle=1.40;
  f.harvestPoint??=base.clone().addScaledVector(axis,len*.56);
  // Only the narrow outward-facing split in the ripening husk exposes kernels.
  // The shaded back of the ear has continuous husks instead of hidden kernels.
  const at=(u,h,r)=>base.clone().addScaledVector(axis,h*len).addScaledVector(side,Math.cos(u)*rad*r).addScaledVector(front,Math.sin(u)*rad*r);
  const rowCount=13,visible=mature>.47;
  if(visible){
    const taper=t=>t<.61?.82+.042*Math.sin(Math.PI*t/.65):
      .82*Math.sqrt(Math.max(.014,1-((t-.61)/.39)**2));
    const ringAt=[.08,.18,.40,.61,.75,.86,.94,.98,.998];
    stalk(f,ringAt.map(t=>at(0,t,0)),ringAt.map(t=>rad*taper(t)*(t<.16?.63:1)),
      ringAt.map(()=> '#ce9b47'),{sides:12,capEnd:true,pattern:'hull'});
    const rim=[[-.63,-1],[.61,-1],[1,-.53],[1,.42],[.61,.94],[-.60,1],[-1,.43],[-1,-.49]];
    const milk=new THREE.Color('#dad2a2'),colour=THREE.MathUtils.smoothstep(mature,.47,.95);
    const kernelColors=['#e1b34e','#edc763','#e6bc54'].map(c=>new THREE.Color().lerpColors(milk,new THREE.Color(f.palette?.[c]??c),colour));
    const uv=[],start=f.positions.length/3,firstIndex=f.indices.length;
    const kernelsInField=f.detailPatches?[]:null,distantKernels=[];
    for(let row=0;row<rowCount;row++){
      const t=.174+.0634*row,width=taper(t),half=.154,high=.0285*(.85+.15*width);
      const columns=19,hood=t<.70?1.37:t<.86?1.98:Math.PI;
      for(let k=0;k<columns;k++){
        const relative=(k-9)*tau/columns;
        // The husks enclose the rear rows below the shoulder. The exposed
        // tip has kernels all around when a side view looks past a husk.
        if(Math.abs(relative)>hood)continue;
        const theta=axisAngle+relative+.012*Math.sin(row*.8+k);
        const first=f.positions.length/3,ink=kernelColors[(row+k)%3];
        function vertex(u,v,crown){
          const a=theta+u*half,h=t+v*high,narrow=taper(h);
          const head=at(a,h,narrow+.034+crown*.094);
          const n=side.clone().multiplyScalar(Math.cos(a)-u*.26*Math.sin(a))
            .addScaledVector(front,Math.sin(a)+u*.26*Math.cos(a)).addScaledVector(axis,v*.28+.08).normalize();
          f.positions.push(head.x,head.y,head.z);f.normals.push(n.x,n.y,n.z);
          const gain=crown?1:.91+.032*v;
          f.colors.push(ink.r*gain,ink.g*gain,ink.b*gain);uv.push(.50+.45*u,.50+.44*v);
        }
        vertex(0,.13,1);
        for(const [u,v] of rim)vertex(u,v,0);
        for(let j=0;j<rim.length;j++)f.indices.push(first,first+1+j,first+1+(j+1)%rim.length);
        if(kernelsInField){
          // The kernel remains domed and lit on the rounded cob. Its four
          // clipped corners are below a pixel in the wider garden view.
          for(let j=0;j<8;j+=2)kernelsInField.push(first,first+1+j,first+1+(j+2)%8);
          distantKernels.push(first+1,first+3,first+5,first+1,first+5,first+7);
        }
      }
    }
    if(kernelsInField)detailPatch(f,firstIndex,kernelsInField,distantKernels);
    f.surface(start,'cuticle',uv);
  }
  for(let j=0;j<3;j++){
    const dir=axisAngle+Math.PI+(j-1)*(visible?1.39:2.07);
    cornHusk(f,base,axis,side,front,dir,rad,len*(.98+(j%2)*.12),visible?.75:0,j%2?'#83a15b':'#739655');
  }
  for(let i=0;i<7;i++){
    const u=a+i*2.399,start=offset(tip,u,rad*.12,-len*.045);
    const knee=offset(start,u,rad*(.28+.17*(i%3)),rad*.48),end=offset(knee,u+.28,rad*.56,-rad*(.58+.18*(i%3)));
    const tint=mature>.62?'#a38a5c':'#d2c79b';
    f.stem(start,knee,.0018,.0015,tint,4);f.stem(knee,end,.0015,.0007,tint,4);
  }
}

function spikelet(f,at,a,size,ink){
  const from=f.indices.length,out=polar(a,size*.17,-size*.12),low=at.clone().add(out);low.y-=size;
  const s=polar(a+Math.PI/2,size*.20,0),waist=at.clone().lerp(low,.47);
  const l=waist.clone().sub(s),r=waist.clone().add(s),ridge=offset(waist,a,size*.20,0);
  f.triangle(at,l,ridge,ink);f.triangle(r,at,ridge,ink);f.triangle(l,low,ridge,ink);f.triangle(low,r,ridge,ink);
  if(f.detailPatches){
    const ix=f.indices,outline=[ix[from],ix[from+1],ix[from+7],ix[from],ix[from+7],ix[from+3]];
    detailPatch(f,from,outline);
  }
}
function tassel(f,top,phase,flower){
  const stalkTop=offset(top,phase,.019*flower,.269*flower);
  const spine=new THREE.QuadraticBezierCurve3(top,offset(top,phase,.002,.143*flower),stalkTop);
  for(let j=0;j<8;j++){
    const a=phase+j*2.399,foot=j===0?top:spine.getPoint(.055+.041*j);
    const reach=flower*(j===0?.019:.171-.0095*j+.013*Math.sin(j*2.01));
    const height=flower*(j===0?.269:.078+.0125*j);
    const mid=offset(foot,a-.06,reach*.44,height*.67),end=offset(foot,a+.05,reach,height);
    const tint=f.cultivar==='early'?'#beaa87':'#c3a371';
    f.stem(foot,mid,(j===0?.0049:.0038)*flower,.0029*flower,tint,5);
    f.stem(mid,end,.0029*flower,.0012*flower,'#c6ad73',4);
    const n=j===0?10:6;
    for(let k=1;k<=n;k++){
      const t=k/(n+1),p=t<.60?foot.clone().lerp(mid,t/.60):mid.clone().lerp(end,(t-.60)/.40);
      for(const sign of [-1,1]){
        const u=a+sign*1.24,q=offset(p,u,.0038*flower,.0025*flower);
        const size=flower*(.012+.0055*Math.sin(t*Math.PI));
        spikelet(f,q,u,size,k%3?'#b19b69':'#cbb57e');
        if(k>1&&k<n&&k%2===j%2)spikelet(f,offset(q,u+.18,size*.10,-size*.76),u,.51*size,'#d9b360');
      }
    }
  }
}

export function corn(f,g,r){
  const grow=span(g,.071,.94),extension=THREE.MathUtils.smoothstep(g,.31,.95),phase=r()*tau;
  const natural=.101+grow*1.13+.319*extension;
  const h=Math.min(natural,f.ceiling-(.271*span(g,.48,.87)+.014)),nodes=3+grow*5+2*extension;
  const base=point(0,0,0),top=point(.020*grow,h,-.019*grow);
  const center=t=>base.clone().lerp(top,t).add(polar(phase+.43,.012*grow*Math.sin(t*Math.PI),0));
  const radii=t=>.0065+.0175*grow*(1-.71*t);
  const ts=[0,.23,.49,.72,.91,1];
  stalk(f,ts.map(center),ts.map(radii),ts.map(t=>t<.5?'#728c50':'#809853'),{sides:8,pattern:'stalk',capEnd:true});
  maizeBraceRoots(f,g,center,radii,phase);
  const ears=[];
  for(let i=0;i<Math.ceil(nodes);i++){
    const t=(i+.56)/(nodes+.62),a=phase+(i%2)*Math.PI+.27*Math.sin(i*1.64)+.062*Math.cos(i*4.01);
    const seat=center(t),growth=.055+grow*.383+.047*extension,length=growth*(.65+.37*Math.sin(t*Math.PI));
    const flag=1-.38*extension*THREE.MathUtils.smoothstep(t,.68,.97);
    const opening=THREE.MathUtils.smoothstep(nodes-i,0,1);
    const width=(.008+.039*grow+.0045*extension)*(.78+.24*Math.sin(Math.PI*t))*flag*(.09+.91*opening);
    const radius=radii(t),sheath=center(Math.min(.99,t+.045+.026*grow));
    maizeSheath(f,seat,sheath,a,radius,i%2?'#8ba35f':'#7f9956');
    const join=offset(sheath,a,radius*.96,radius*.64);
    const shade=i===0&&extension>.73?'#849655':i%2?'#779c55':'#5d874b';
    maizeBlade(f,join,a,length*(.09+.91*opening)*flag*(Number.isFinite(f.ceiling)?.94:1),width,1-t,i,shade);
    if(grow>.35)f.stem(seat.clone().addScaledVector(up,-.006),seat,radius*1.10,radius*1.16,'#a4b17b',7);
    if(i===5||i===4)ears.push({seat:seat.clone().lerp(sheath,.36),a});
  }
  if(g>.47){
    const mature=span(g,.51,.97);
    for(const [j,{seat,a}] of ears.reverse().entries()){
      if(j&&g<=.79)break;
      // The short shank emerges through the axil beside its sheathing
      // leaf. Growing the ear on that blade's plane buries it in the leaf.
      const heading=a+(j?-.65:.61),heel=offset(seat,a,.019,.016);
      const joint=offset(heel,heading,.018+.033*grow,.031);
      stalk(f,[seat,heel,joint],[.012,.014,.014],['#839558','#899c5c','#849755'],{sides:6,pattern:'stalk'});
      cornEar(f,joint,heading,mature*(j?.87:1),j?.72:1);
    }
  }
  const flower=span(g,.48,.87);if(flower)tassel(f,top,phase+.34,flower);
}
