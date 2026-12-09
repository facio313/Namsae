import {OrchardOrganForm,orchardOrganSurface} from './orchard-organ-surface.js';
import * as THREE from 'three';
import {OrchardWoodForm} from './orchard-wood-surface.js';
import {OrchardLeafForm} from './orchard-leaf-studies.js';
import {stalk} from './botanical-stalk.js';
import {growthScaffold,closeScaffold} from './orchard-growth.js';
export {treeScale} from './orchard-growth.js';
import {scaffoldWood,shootWood,pruningCut,terminalBud} from './botanical-tree-wood.js';
import {orchardLeaf as blade,orchardBlossom as rosette,orchardFruit as fruit,bearingBlossom} from './botanical-tree-organs.js';
import { point, polar, randomSource } from './model-form.js';

const TAU=Math.PI*2;
const species={
  plum:{
    bark:['#53524c','#6a6258','#857563'],surface:'prunus',twigs:'#796b52',cut:'#a38b6a',scale:'#9b7352',
    leaves:['#71994a','#5d8743','#86a04a','#557c48','#9ca858'],
    green:'#8ca459',ripe:'#74456d',shadow:'#53384f',blush:'#ba97c2',bloom:['#f8e1e3','#f6c8d3','#ffedf0'],bud:'#cd8f9c',
  },
  satsuma:{
    bark:['#675e4c','#786b53','#83745d'],surface:'smooth-bark',twigs:'#788258',cut:'#a49376',scale:'#81915b',
    leaves:['#396e4c','#467e52','#638750','#477b59','#729856'],
    green:'#86a94b',ripe:'#f59b35',shadow:'#d97428',blush:'#ffd570',bloom:['#fff9e2','#f6f0d4','#fff5e8'],bud:'#e7e7bc',
  },
  apple:{
    bark:['#625c53','#79665a','#8a7564'],surface:'apple-bark',twigs:'#786951',cut:'#b39a79',scale:'#917054',
    leaves:['#648746','#82a257','#588553','#6d924c','#98a75b'],
    green:'#a1b066',ripe:'#cf5148',shadow:'#9e4942',blush:'#ed9d5f',bloom:['#f8e6e3','#fff3df','#efc5cc'],bud:'#bd7484',
  },
};
const mid=(a,b,t)=>a.clone().lerp(b,t);
const offset=(p,a,r,y)=>p.clone().add(polar(a,r,y));
const blend=(a,b,t)=>new THREE.Color(a).lerp(new THREE.Color(b),t);

export function orchardPalette(id,varietyId){
  const palette=species[id];
  return varietyId==='early'?{...palette,early:true,fruitScale:.94,fruitHeight:{plum:1.09,apple:1.04,satsuma:.85}[id],ripe:{plum:'#a86072',satsuma:'#e9ac42',apple:'#c86f49'}[id]}:palette;
}

function roots(wood,origin,radius,palette,rnd){
  for(let j=0;j<5;j++){
    const a=j*TAU/5+rnd()*.5;
    const elbow=offset(origin,a,radius*1.15,.035);
    const at=offset(origin,a,radius*.16,.137),low=offset(origin,a+.16,radius*2.1,-.018);
    const stones=[at,mid(at,elbow,.48),elbow,mid(elbow,low,.58),low];
    stalk(wood,stones,[radius*.55,radius*.46,radius*.34,radius*.23,.003],
      [palette.bark[0],palette.bark[0],palette.bark[1],palette.bark[1],palette.bark[1]],{sides:7,pattern:palette.surface});
  }
}
function trunk(wood,levels,radii,palette){
  const sides=12,start=wood.positions.length/3,uv=[];
  let distance=0;
  for(let j=0;j<levels.length;j++){
    if(j>0)distance+=levels[j-1].distanceTo(levels[j]);
    const axis=levels[Math.min(levels.length-1,j+1)].clone().sub(levels[Math.max(0,j-1)]).normalize();
    const u=point(0,0,1).cross(axis).normalize(),v=axis.clone().cross(u);
    for(let k=0;k<=sides;k++){
      const a=k*TAU/sides,normal=u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a));
      const r=radii[j]*(1+.035*Math.sin(3*a+j*.22)),at=levels[j].clone().addScaledVector(normal,r);
      const tint=blend(palette.bark[0],palette.bark[2],.29+.14*Math.sin(a*3+j*.34)+.11*j/levels.length);
      wood.positions.push(at.x,at.y,at.z);wood.normals.push(normal.x,normal.y,normal.z);wood.colors.push(tint.r,tint.g,tint.b);uv.push(k/sides,Math.min(1,distance/1.2));
      if(j && k<sides){
        const b=start+(j-1)*(sides+1)+k,c=b+sides+1;
        wood.indices.push(b,b+1,c,b+1,c+1,c);
      }
    }
  }
  wood.surface(start,palette.surface,uv);
  // Short horizontal lenticels follow the bark of the exposed lower trunk.
  for(let j=1;j<levels.length;j++){
    if(radii[j-1]<.055)continue;
    for(let i=0;i<8;i++){
      const t=.1+(i%4)*.23,a=i*2.399+j*.51,center=mid(levels[j-1],levels[j],t);
      const r=THREE.MathUtils.lerp(radii[j-1],radii[j],t)*.995;
      const v=(angle,dy)=>offset(center,angle,r,dy);
      const tint=blend(palette.bark[1],palette.cut,.25+(i%3)*.08);
      wood.triangle(v(a-.17,0),v(a+.21,.002),v(a+.05,.009),tint);
    }
  }
}
function bearingSpurs(branchCount,fruitCount){
  const bearing=new Set();
  for(let i=0;i<fruitCount;i++){
    // Spread the visible harvest around the outside of the tree. Each fruit is one
    // fruit in the player's basket, including the extra spur after pruning.
    const target=i*TAU/fruitCount+.18;
    let best=-1,score=-Infinity;
    for(let j=0;j<branchCount;j++){
      const value=Math.cos(j*2.399-target)-.09*j/branchCount;
      if(!bearing.has(j) && value>score){score=value;best=j;}
    }
    if(best>=0)bearing.add(best);
  }
  return bearing;
}

function visibleCount(state){
  return Math.min(8,Math.max(0,Math.floor(state.fruitCount??(state.fruitId==='plum'?3:4))));
}

// All supporting wood, leaves and prune/graft sites persist through fruit set
// and ripening. Only the attachment and geometry of a swelling fruit change.
export function fruitAtSpurs(state,spurs){
  const forms={fruit:new OrchardOrganForm(),fruitOrgans:[],fruitSites:[]};
  forms.fruit.detailPatches=[];
  if(state.stage==='fruit'||state.stage==='ripe'){
    const slots=bearingSpurs(spurs.length,visibleCount(state)),id=state.fruitId,p=orchardPalette(id,state.varietyId);
    for(const [j,spur] of spurs.entries())if(slots.has(j)){
      fruit(forms,spur.from,spur.angle,id,p,state.stage==='ripe'?1:state.ripeness,randomSource(spur.seed));
    }
  }
  return forms;
}

// Build the same scaffold for all adult stages. The second RNG is local to each
// twig so flowering, leaf fall and changing fruit colour don't move any limbs.
function adult(forms,id,p,stage,ripeness,seed,pruned,fruitCount){
  const rnd=randomSource(seed),wood=forms.wood,tilt=rnd()*TAU;
  const plum=id==='plum',citrus=id==='satsuma',apple=id==='apple';
  const base=point(0,-.023,0),fork=offset(base,tilt,.076,citrus?.56:plum?.84:.73);
  const neck=offset(fork,tilt+.65,.09,apple?.68:.37);
  // A nursery tree carries a low graft union. The displaced scion has grown
  // into the rootstock, leaving a short shoulder and a slanting graft scar.
  const stock=mid(base,fork,.25),union=mid(base,fork,.34).add(polar(tilt+.39,.028,0));
  const shoulder=mid(base,fork,.48).add(polar(tilt+.39,.041,0));
  trunk(wood,[base,stock,union,shoulder,mid(shoulder,fork,.52),fork,neck],
    [.135,.102,.119,.096,.090,.087,.053],p);
  for(let j=0;j<4;j++){
    const a=tilt+.78+2.24*j,t=.20+.19*j,seat=mid(shoulder,fork,t);
    const from=offset(seat,a,.083,0),collar=offset(from,a,.016,.006),bud=offset(collar,a,.014,.031);
    stalk(wood,[from,collar,bud],[.013,.011,.0025],[p.bark[1],p.bark[2],p.scale],{sides:6,pattern:p.surface});
  }
  roots(wood,base,.14,p,rnd);
  const leader=offset(neck,tilt+.83,apple?.10:.15,apple?1.05:.52);
  const bend=mid(neck,leader,.60).add(polar(tilt+1.76,.039,0));
  const leaderAt=t=>t<=.60?mid(neck,bend,t/.60):mid(bend,leader,(t-.60)/.40);
  trunk(wood,[neck,bend,leader],[.055,.038,.010],p);
  // The preceding nursery flush survives on a young whip. Its short, crooked
  // laterals carry resting buds long before the main crown has spread.
  for(let j=0;j<3;j++){
    const t=[.18,.42,.72][j],a=tilt+2.399*j+1.47,axis=leaderAt(t);
    const seat=offset(axis,a,.049-.036*t,.001),length=(j===1?.116:.079)*(citrus?.86:1);
    const elbow=offset(seat,a,length*.58,.014+.012*j);
    const spur=offset(elbow,a+.24,length*.49,.034+.011*j);
    shootWood(wood,seat,elbow,spur,p,j===1?.0115:.0087);
    terminalBud(wood,spur,spur.clone().sub(elbow),p,citrus?1.26:1.55);
    if(citrus){
      const flush=randomSource(seed+4827+j*337);
      for(let k=0;k<2;k++){
        blade(forms.leaf,mid(elbow,spur,.36+.39*k),a+(k?.87:-.82),id,p,flush,.79+.17*flush());
        const carried=forms.leaf.growingLeaves?.at(-1);if(carried)carried.retained=true;
      }
    }
    if(j===1){
      const knot=mid(elbow,spur,.39),tip=offset(knot,a-.98,.028,.031);
      stalk(wood,[knot,tip],[.0048,.0027],[p.twigs,p.scale],{sides:5,pattern:p.surface});
      terminalBud(wood,tip,tip.clone().sub(knot),p,1.08);
    }
  }
  const branchCount=apple?10:citrus?8:7;
  const bearing=bearingSpurs(branchCount,stage==='fruit'||stage==='ripe'?fruitCount:0);
  function twig(a,b,angle,index){
    const detail=randomSource(seed+index*91+475),bloom=stage==='bloom',dormant=stage==='dormant';
    const nodes=dormant?(citrus?4:0):bloom?(citrus?5:plum?1:3):(citrus?6:7);
    for(let k=0;k<nodes;k++){
      const pos=mid(a,b,.075+(k+.12*Math.sin(k*1.89+index))/Math.max(nodes,1)*.91);
      const side=k%2===0?1:-1;
      const leafAngle=angle+side*(.50+detail()*.95)+.14*Math.sin(index*.7+k*.96);
      blade(forms.leaf,pos,leafAngle,id,p,detail,(.92+detail()*.39)*(1-.16*k/Math.max(1,nodes)));
    }
    // Current-season terminal growth is mainly vegetative. Blossoms cluster
    // on last year's shoots and the compact spurs along the older scaffold.
    if(bloom && (citrus?index%4!==2:plum?index%4!==1:index%2===0)){
      const count=citrus?2:plum?3:4;
      const origin=mid(a,b,.39+detail()*.37),spur=offset(origin,angle,.045,.027);
      wood.stem(origin,spur,.009,.0058,p.twigs,5);
      for(let k=0;k<count;k++){
        const heading=angle+k*2.40+(detail()-.5)*.60;
        const seat=plum?mid(a,b,.29+k*.21):spur;
        const stemTip=offset(seat,heading,citrus?.068:plum?.046:k===0?.036:.084,(citrus?.064:plum?.040:k===0?.091:.062)+detail()*.028);
        wood.stem(seat,stemTip,.0053,.0036,p.twigs,5);
        if(k>0 && detail()<.31)forms.flowers.rock(stemTip,point(.023,.030,.023),p.bud);
        else rosette(forms,stemTip,heading,id,p,detail);
      }
    }
    if(dormant && !citrus)terminalBud(wood,b,b.clone().sub(a),p,1.15);
  }
  const leaderAxis=leader.clone().sub(neck),topDetail=randomSource(seed+137);
  for(let j=0;j<(apple?4:3);j++){
    const t=.57+.095*j,at=leaderAt(t),a=tilt+j*2.40;
    const middle=offset(at,a,.048+.019*j,.044+.013*j),end=offset(middle,a+.16,.038+.009*j,.072+.017*j);
    shootWood(wood,at,middle,end,p,.0084);
    if(stage==='dormant'&&!citrus)terminalBud(wood,end,end.clone().sub(middle),p,.83);
    else if(stage!=='bloom'||!plum)for(let k=0;k<(stage==='bloom'?2:4);k++)
      blade(forms.leaf,mid(middle,end,.10+.19*k),a+(k%2?.96:-1.24),id,p,topDetail,.65+.14*topDetail());
  }
  terminalBud(wood,leader,leaderAxis,p,citrus?.73:1.03);
  for(let j=0;j<branchCount;j++){
    const t=j/(branchCount-1),a=tilt+j*2.399+(rnd()-.5)*.24;
    const level=fork.y+(leader.y-fork.y)*(.04+t*.93);
    const start=!apple?mid(fork,neck,.06+t*.88):level<=neck.y?mid(fork,neck,(level-fork.y)/(neck.y-fork.y)):leaderAt((level-neck.y)/(leader.y-neck.y));
    const width=(apple?1.24-.78*t:citrus?1.03-.29*t:1.14-.25*t)*(.91+.17*rnd());
    const rise=(apple?.24+.08*t:citrus?.62+.37*t:.89+.31*t);
    const elbow=offset(start,a,width*.41,rise*(plum?.39:citrus?.67:.22));
    const crown=offset(elbow,a+.10*(j%2?1:-1),width*.53,rise*(plum?.51:.25));
    const tip=offset(crown,a+.12,width*.13,rise*.26+(apple?.11:.035));
    if(j<4)forms.graftSites.push({at:mid(elbow,crown,.25),axis:crown.clone().sub(elbow).normalize(),radius:.038-.012*t});
    // Bud scales remain visible on a planted whip. An emerging scaffold
    // unfolds from the bud on the surface of the parent, not its centre.
    const branchRadius=apple?.086-.064*t:.084-.036*t;
    const budSeat=offset(start,a,branchRadius*.91,.003),budAxis=polar(a,.44,.90);
    const heel=offset(budSeat,a,.013+.009*(1-t),.015);
    stalk(wood,[budSeat,heel,heel.clone().addScaledVector(budAxis,.024)],[.014,.013,.004],
      [p.bark[1],p.twigs,p.scale],{sides:6,pattern:p.surface});
    terminalBud(wood,heel,budAxis,p,apple?1.91:citrus?1.31:1.70);
    const branch=growthScaffold(forms,heel,t),firstCut=forms.cutSites.length;
    scaffoldWood(wood,start,elbow,crown,tip,[.051-.019*t,.036-.011*t,.019-.005*t],p);
    // Interior shoots break up the empty space between trunk and canopy.
    // Citrus carries alternate blades along a leafy flush. Short apple and
    // plum spurs bear compact rosettes in the same place through the seasons.
    const spurRandom=randomSource(seed+1907+313*j),spurs=pruned&&j%3===1?1:2;
    for(let i=0;i<spurs;i++){
      const foot=i===0?mid(start,elbow,.49+.22*spurRandom()):mid(elbow,crown,.31+.22*spurRandom());
      const dir=a+(i?1:-1)*(.80+.32*spurRandom()),long=citrus?.13:.068;
      const bend=offset(foot,dir,long*.49,.037),end=offset(bend,dir+.16,long*.51,.041+(citrus?.05:.014));
      shootWood(wood,foot,bend,end,p,citrus?.0098:.0091);
      if(stage==='dormant'&&!citrus){terminalBud(wood,end,end.clone().sub(bend),p,.80);continue;}
      const count=stage==='bloom'?(plum?1:3):citrus?5:4;
      for(let q=0;q<count;q++){
        const pos=citrus?mid(bend,end,.04+.92*q/(count-1)):mid(bend,end,.53+.12*q);
        const angle=citrus?dir+(q%2?1:-1)*(1.05+.15*spurRandom()):dir+q*2.399+.19*spurRandom();
        blade(forms.leaf,pos,angle,id,p,spurRandom,.76+.21*spurRandom());
      }
      if(stage==='bloom'&&!citrus){
        for(let q=0;q<(plum?2:3);q++){
          const d=dir+q*2.399,seat=offset(end,d,.026+.012*spurRandom(),.023+.014*spurRandom());
          wood.stem(end,seat,.0029,.0022,p.twigs,4);rosette(forms,seat,d,id,p,spurRandom);
        }
      }
    }
    for(let k=0;k<4;k++){
      const origin=k===3?crown:mid(elbow,crown,.08+k*.30);
      const direction=a+(k%2?-1:1)*(.65+.43*rnd());
      const side=offset(origin,direction,(apple?.29:citrus?.32:.37)*(.63+.43*rnd()),.08+rnd()*.17);
      const end=offset(side,direction+(rnd()-.5)*.5,.09+rnd()*.13,(plum?.18:.085)+rnd()*.13);
      const from=mid(origin,side,.58);
      const shoot=offset(from,direction+(k%2?1:-1)*.86,.14+rnd()*.12,.11+rnd()*.13);
      if ((j+k)%5===0) forms.cutSites.push(mid(origin,side,.25));
      if(pruned && (j+k)%5===0){
        const cut=mid(origin,side,.25);pruningCut(wood,origin,cut,.017,p);continue;
      }
      shootWood(wood,origin,side,end,p,.0174);
      twig(side,end,direction,j*10+k*2);
      const shootBase=mid(from,shoot,.14),shootMid=mid(from,shoot,.59);
      stalk(wood,[from,shootBase,shootMid,shoot],[.0108,.0087,.0061,.0014],[p.twigs,p.twigs,p.twigs,p.twigs],{sides:5,pattern:'stalk',capEnd:true});
      twig(from,shoot,direction+(k%2?1:-1)*.86,j*10+k*2+1);
      if(stage!=='dormant'||citrus){
        // Several short spur leaves live below the terminal spray, along the
        // actual supporting branch. The oldest wood remains open underneath.
        const detail=randomSource(seed+581+j*77+k*19);
        const n=stage==='bloom'?(plum?0:2):citrus?4:3;
        for(let q=0;q<n;q++){
          const base=mid(origin,side,.15+.69*q/Math.max(1,n-1));
          blade(forms.leaf,base,direction+(q%2?1.20:-1.05),id,p,detail,.62+.21*detail());
        }
      }
    }
    twig(crown,tip,a,j*10+8);
    const bearingFoot=mid(crown,tip,.59),bearingAngle=a+(j%2?-.89:.95);
    const bearingElbow=offset(bearingFoot,bearingAngle,apple?.054:citrus?.043:.037,.009);
    const bearingTip=offset(bearingElbow,bearingAngle+.16,apple?.037:citrus?.033:.028,-.013);
    shootWood(wood,bearingFoot,bearingElbow,bearingTip,p,apple?.0084:.0075);
    const spur={from:bearingTip,angle:a,seed:seed+j*79};forms.fruitSpurs.push(spur);
    if(stage==='bloom')bearingBlossom(forms,spur.from,a,id,p,randomSource(spur.seed));
    if(bearing.has(j))fruit(forms,spur.from,a,id,p,stage==='ripe'?1:ripeness,randomSource(spur.seed));
    closeScaffold(forms,branch,firstCut);
  }
}

export function treeForms(state,index=0,outdoorDetail=false){
  const id=state.fruitId;
  const p=orchardPalette(id,state.varietyId);
  const forms={wood:new OrchardWoodForm(),leaf:new OrchardLeafForm(),flowers:new OrchardOrganForm(),fruit:new OrchardOrganForm(),fruitOrgans:[],fruitSites:[],fruitSpurs:[],blossomSites:[],blooms:[],cutSites:[],graftSites:[]};
  if(outdoorDetail)for(const part of ['wood','leaf','flowers','fruit'])forms[part].detailPatches=[];
  const seed=({plum:173,satsuma:731,apple:479}[id])+index*217+(state.varietyId==='early'?29:0);
  const juvenile=state.stage==='rootstock'||state.stage==='sapling';
  if(juvenile||state.maturity<1){
    forms.growth={branches:[],leaves:[],cuts:[]};
    forms.leaf.growingLeaves=forms.growth.leaves;
  }
  adult(forms,id,p,juvenile?'leaf':state.stage,state.ripeness,seed,state.pruned,visibleCount(state));
  return forms;
}
export function pickedFruitGeometry(id,variety,material){
  orchardOrganSurface(material);
  const form=new OrchardOrganForm(),sites=[],p=orchardPalette(id,variety);
  fruit({fruit:form,fruitSites:sites},point(0,0,0),.4,id,p,1,randomSource(419));
  const geometry=form.mesh(material,'Picked fruit').geometry;
  return geometry.translate(-sites[0].x,-sites[0].y,-sites[0].z);
}


export {blade as orchardLeaf,fruit as orchardFruit,rosette as orchardBlossom};
