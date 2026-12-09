import * as THREE from 'three';
import {lettuceBlade} from './botanical-lettuce.js';
import {detailPatch} from './botanical-detail.js';
import {point,polar} from './model-form.js';
import {stalk} from './botanical-stalk.js';

const tau=2*Math.PI;
const span=(g,a,b)=>Math.max(0,Math.min(1,(g-a)/(b-a)));
const offset=(p,a,d,y)=>p.clone().add(polar(a,d,y));

const petals=['#9a84b6','#a68ac9','#7f76a6','#b49dcc'];
// A tubular calyx persists under the short corolla. The open flower has an
// upright, notched upper lip and a spreading three-lobed lower landing lip.
function lavenderFloret(f,whorl,a,size,ink,open){
  const forward=polar(a,.79,.61),right=polar(a+Math.PI*.5,1,0),top=right.clone().cross(forward).normalize();
  const tip=whorl.clone().addScaledVector(forward,size*.74),r=size*.33;
  const base=f.positions.length/3;
  f.stem(whorl,tip,r*.46,r*.88,open?'#7f76a6':ink,5);
  if(!open)return {base,lower:base+6,upper:base+9};
  const mouth=tip.clone().addScaledVector(forward,.17*size);
  f.stem(tip,mouth,r*.72,r,ink,5);f.nectarPoint??=mouth;
  const p=(x,y,reach)=>mouth.clone().addScaledVector(right,r*x).addScaledVector(top,r*y).addScaledVector(forward,size*reach);
  const throat=p(0,.02,0),first=f.indices.length;
  const upper=[[-.88,.04,0],[-.91,.69,.13],[-.41,1.16,.24],[0,.89,.23],[.42,1.11,.25],[.88,.64,.13],[.88,.05,0]];
  const lower=[[.90,-.04,0],[1.16,-.34,.27],[.87,-.73,.36],[.43,-.56,.33],[.28,-.93,.49],[-.10,-1.02,.52],[-.40,-.62,.35],[-.81,-.75,.36],[-1.08,-.35,.24],[-.90,-.05,0]];
  const glyph=new THREE.Color(f.palette?.[ink]??ink),indices=[];
  // A continuous membrane spans each lip. Adjacent facets share their rim
  // normals, so an open corolla catches a soft highlight across all its lobes.
  for(const lip of [upper,lower]){
    const start=f.positions.length/3,points=[throat,...lip.map(v=>p(...v))];
    const normals=points.map(()=>new THREE.Vector3()),uv=[.50,.14];
    for(let j=2;j<points.length;j++){
      const edgeA=points[j-1].clone().sub(throat),edgeB=points[j].clone().sub(throat);
      const normal=edgeA.cross(edgeB),front=normal.dot(forward)>0;
      const a=start+j-1,b=start+j;
      f.indices.push(start,front?a:b,front?b:a);
      if(!front)normal.negate();
      for(const k of [0,j-1,j])normals[k].add(normal);
    }
    for(let j=0;j<points.length;j++){
      const pos=points[j],n=normals[j].normalize(),light=j===0?.86:1.015+.034*lip[j-1][1];
      f.positions.push(pos.x,pos.y,pos.z);f.normals.push(n.x,n.y,n.z);
      f.colors.push(glyph.r*light,glyph.g*light,glyph.b*light);
      if(j)uv.push(.50+.38*lip[j-1][0],.18+.68*Math.abs(lip[j-1][1]));
    }
    f.surface(start,'petal',uv);
    indices.push(start);
  }
  if(f.detailPatches){
    const [up,down]=indices;
    // Preserve the upper and lower lips and drop the subpixel rim notches.
    const middle=[up,up+1,up+4,up,up+4,up+7,down,down+1,down+5,down,down+5,down+10];
    detailPatch(f,first,middle);
    return {base,upper:up+3,lower:down+6};
  }

}

// At a distance the whole whorl is only 2–3 screen pixels across. Its outer
// envelope joins actual upper and lower lip vertices from every flower. The
// closer two levels still have separate calyces and individual open mouths.
function whorlDetail(f,start,firstPatch,rim){
  if(!f.detailPatches)return;
  const middle=[],far=[];
  let cursor=start;
  for(let j=firstPatch;j<f.detailPatches.length;j++){
    const p=f.detailPatches[j];
    for(let i=cursor;i<p.from;i++)middle.push(f.indices[i]);
    middle.push(...p.indices);cursor=p.to;
  }
  for(let i=cursor;i<f.indices.length;i++)middle.push(f.indices[i]);
  f.detailPatches.length=firstPatch;
  // Leave an open crown between the separate flowers.
  for(let i=0;i<rim.length;i++){
    const a=rim[i],b=rim[(i+1)%rim.length];
    far.push(a.base,b.lower,a.lower, a.lower,b.lower,a.upper, a.upper,b.lower,b.upper);
  }
  detailPatch(f,start,middle,far);
}

export function lavenderSpike(f,end,stemAxis,a,flower,order){
  const tiers=3+Math.round(flower*4),length=(.031+.077*flower)*(.94+.093*Math.sin(order*1.82));
  f.harvestPoint??=end.clone().addScaledVector(stemAxis,-length*.51);
  for(let k=0;k<tiers;k++){
    const t=k/(tiers-1),step=1-(1-t)**1.42,whorl=end.clone().addScaledVector(stemAxis,-length*(1-step));
    const size=(.0054+.0089*flower)*(1.0-.34*t*t);
    const n=5+(k+order)%2,scale=1-.38*t;
    const start=f.indices.length,firstPatch=f.detailPatches?.length,rim=[];
    // Two dry, broad bracts cup each false whorl on the square flower stalk.
    for(let side=0;side<2;side++){
      const angle=a+k*1.57+side*Math.PI;
      f.leaf(whorl,angle,size*.55*scale,size*.23*scale,size*.55,k%3?'#8a8293':'#929382',{narrow:true,arch:.16});
    }
    for(let j=0;j<n;j++){
      const direction=a+j*tau/n+k*.84,seat=offset(whorl,direction,size*.16,(j%2-.5)*size*.19);
      const shade=flower<.26?'#8d9690':petals[(j+2*k+order)%4];
      const lip=lavenderFloret(f,seat,direction,size*(.90+.12*Math.cos(j+k)),shade,flower>.32&&k<tiers-1&&(j+k+order)%4!==0);
      if(f.detailPatches)rim.push(lip);
    }
    whorlDetail(f,start,firstPatch,rim);
  }
}

function lavenderLeaves(f,at,a,length,rise,tint){
  for(const side of [-1,1]){
    const angle=a+side*Math.PI*.5,reach=length*(1+.052*side*Math.cos(a));
    f.blade(at,angle,reach,reach*(.060+.007*Math.sin(a)),rise*(1+.059*side),tint,
      {kind:'lavender',arch:.085,curl:side*length*.043,twist:side*.26});
  }
}

function shootNode(base,bend,end,t){
  return t<.46?base.clone().lerp(bend,t/.46):bend.clone().lerp(end,(t-.46)/.54);
}

// The shorter, nonflowering shoots carry close pairs of silver leaves under
// the widely spaced flowering stems. Every pair grows from its actual axis.
function leafyLavenderShoot(f,base,a,reach,lift,size,order){
  const end=offset(base,a,reach,lift),bend=offset(base,a+.13,reach*.55,lift*.34);
  stalk(f,[base,bend,end],[.0028,.0021,.0009],
    ['#8f8b76','#8b9e85','#93a790'],{sides:4,pattern:'stalk'});
  const tint=order%3===0?'#9da498':order%3===1?'#829b87':'#93a38d';
  for(let j=0;j<5;j++){
    const t=[.21,.43,.64,.81,.945][j],l=size*(1.11-.59*t);
    const seat=shootNode(base,bend,end,t);
    lavenderLeaves(f,seat,a+j*Math.PI*.5+order*.27,l,l*(.33+.62*t),tint);
  }
}
export function lavender(f,g,r){
  const grow=span(g,.095,.92),phase=r()*tau,flower=span(g,.36,.87);
  const count=3+Math.floor(4*grow),base=point(0,.004,0);
  const crown=point(.004*grow,.018+.010*grow,-.002*grow);
  stalk(f,[point(0,-.010,0),base,crown],[.006+.009*grow,.009+.011*grow,.006+.008*grow],
    ['#786c5a','#928774','#919076'],{sides:6,pattern:'bark'});
  for(let i=0;i<count;i++){
    const a=phase+i*2.399,height=(.082+.50*grow)*(.84+.16*Math.cos(i*2.74));
    const spread=.022+grow*(.14+.095*Math.sin(i*2.17+.55)**2);
    const root=offset(crown,a,.003+.010*grow,-.009+.004*(i%3));
    const elbow=offset(root,a-.13,spread*.46,height*.15),joint=offset(root,a+.10,spread*.71,height*.38);
    const end=offset(root,a+.035,spread,height);
    stalk(f,[root,elbow,joint,end],[.0046+.0026*grow,.0042+.0019*grow,.0027+.0014*grow,.0016],
      ['#87806d','#96917c','#8b9b80','#91a27c'],{sides:5,groove:.13,pattern:'stalk',capEnd:true});
    const leafNodes=2+Math.floor(5*grow);
    for(let k=0;k<leafNodes;k++){
      const t=k/Math.max(1,leafNodes-1);
      const anchor=t<.46?root.clone().lerp(elbow,.20+t*1.70):t<.86?elbow.clone().lerp(joint,(t-.46)/.40):joint.clone().lerp(end,(t-.86)*1.68);
      lavenderLeaves(f,anchor,a+k*Math.PI*.5+.13,.026+.039*grow*(1-.31*t),(.012+.023*grow)*(.62+.66*t),i%3?'#8aa282':'#779384');
    }
    if(grow>.29){
      const dir=a+(i%2?1:-1)*.81,twig=offset(elbow,dir,.039+.087*grow,.039+.086*grow);
      const twigElbow=elbow.clone().lerp(twig,.46).add(polar(dir+.69,.011,-.009));
      stalk(f,[elbow,twigElbow,twig],[.0048,.0034,.0017],['#8e8977','#8b9b80','#8fa385'],{sides:5,groove:.16});
      for(let j=0;j<4;j++){
        const at=shootNode(elbow,twigElbow,twig,.17+.255*j);
        lavenderLeaves(f,at,dir+j*Math.PI*.5,.038+.016*grow-.003*j,.015+.005*j,'#8aa282');
      }
      const side=i%2?1:-1;
      leafyLavenderShoot(f,shootNode(elbow,twigElbow,twig,.47),dir+side*.70,.035+.067*grow,.037+.085*grow,.029+.022*grow,i);
      if(grow>.48){
        const base=root.clone().lerp(elbow,.63),newDir=a-side*.82;
        leafyLavenderShoot(f,base,newDir,.055+.105*grow,.045+.125*grow,.032+.019*grow,i+3);
      }
      if(flower>.48&&i%2===0){
        // A flowering lateral rises from the leafy side shoot. Its shorter
        // spike opens later, building the bush at several distinct heights.
        const lateral=offset(twig,dir+.29,.037+.047*grow,height*(.34+.093*Math.sin(i+1.6)));
        const shoulder=twig.clone().lerp(lateral,.37).add(polar(dir+.28,.009,0));
        stalk(f,[twig,shoulder,lateral],[.0025,.0020,.0014],['#92a084','#899b7c','#93a181'],{sides:4,capEnd:true});
        lavenderLeaves(f,twig.clone().lerp(shoulder,.48),dir+.45,.037,.017,'#93a889');
        lavenderSpike(f,lateral,lateral.clone().sub(shoulder).normalize(),dir+.47,.78*span(flower,.48,1),i+7);
      }
    }
    if(flower)lavenderSpike(f,end,end.clone().sub(joint).normalize(),a,flower,i);
  }
}

export function lettuce(f,g,r){
  const grow=span(g,.10,.99),phase=r()*tau,size=.27+.73*grow;
  const compact=f.cultivar==='early',count=5+Math.floor(grow*15);
  // Internodes are short but real. The four heart leaves attach to the same
  // crown as the spiral of mature leaves, including when the outer row wilts.
  const heights=[-.030,-.009,.015,.042,.073,.10,.119],radii=[.011,.024,.032,.029,.020,.011,.003];
  const crown=heights.map(h=>point(0,h*size,0));
  stalk(f,crown,radii.map(rad=>rad*size),['#b6aa81','#a2af64','#a2af64','#a2af64','#a3b776','#b2bd83','#b7c691'],{sides:9,capEnd:true});
  function seat(a,height){
    let upper=1;while(upper<heights.length-1&&heights[upper]<height)upper++;
    const mix=(height-heights[upper-1])/(heights[upper]-heights[upper-1]);
    const radius=(radii[upper-1]+(radii[upper]-radii[upper-1])*mix)*.73;
    return polar(a,radius*size,height*size);
  }
  for(let i=0;i<count;i++){
    const t=i/(count-1),a=phase+i*2.399+.19*Math.sin(i*1.41+.3);
    const reach=size*(.329-.224*t)*(.92+.10*Math.sin(i*2.61+.37));
    const width=size*(.180-.111*t)*(.96+.09*Math.sin(i*1.73));
    const rise=size*(.032+.134*Math.sin(t*Math.PI*.79)+.028*t)*(compact?1.09:1)*(.92+.12*Math.cos(i*2.04));
    const tones=t>.74?['#cbd59a','#a7b66a','#b9be6e']:t>.38?['#b3c682','#7fa358','#96b05f']:['#acbd88','#678f4d','#799c51'];
    const midrib=lettuceBlade(f,seat(a,.003+.078*t**1.54),a,reach,width,rise,i*1.67+.33,tones,t);
    if(i===Math.round(count*.53))f.harvestPoint=new THREE.Vector3().fromArray(f.positions,midrib*3);
  }
  if(grow>.36)for(let i=0;i<4;i++){
    const a=phase+.91+i*2.399;
    lettuceBlade(f,seat(a,.086+.008*i),a,size*(.071-.011*i),size*(.048-.008*i),size*(.075-.011*i),
      i+1.24,['#d6d3a3','#b8bd79','#bfca81'],1);
  }
}
