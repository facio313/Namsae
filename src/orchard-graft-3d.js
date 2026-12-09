import {MathUtils} from 'three';
import {openingBlossoms} from './orchard-growth.js';
import {bearingBlossom} from './botanical-tree-organs.js';
import {OrchardLeafForm} from './orchard-leaf-studies.js';
import {point,polar,randomSource} from './model-form.js';
import {orchardBlossom,orchardFruit,orchardLeaf,orchardPalette} from './orchard-models.js';

const up=point(0,1,0);
const stages=new Set(['union','leaf','bloom','fruit','ripe','dormant']);
const step=(value,divisions)=>Math.round(Math.max(0,Math.min(1,Number(value)||0))*divisions)/divisions;

export function chooseGraftSite(sites,x,z){
  let best=null,distance=Infinity;
  for(const site of sites){
    const d=(site.at.x-x)**2+(site.at.z-z)**2+(site.at.y-1.12)**2;
    if(d<distance){best=site;distance=d;}
  }
  if(!best)return null;
  const toAisle=Math.atan2(z-best.at.z,x-best.at.x),heading=Math.atan2(best.axis.z,best.axis.x);
  return {...best,turn:Math.sign(Math.sin(toAisle-heading))};
}

function renderBranch(branch,site,index,material){
  const {fruitId:id,varietyId,stage}=branch;
  const f=new OrchardLeafForm(),fruitSites=[],parts={fruit:f,flowers:f,fruitSites,blooms:[],fruitOrgans:[]};
  const age=step(branch.union??(stage==='union'?0:1),64);
  const p=orchardPalette(id,varietyId),rnd=randomSource(1023+index*115+id.length*17+(varietyId==='early'?41:0));
  const axis=site.axis,u=axis.clone().cross(up).normalize(),v=axis.clone().cross(u).normalize();
  const radius=site.radius,heading=Math.atan2(axis.z,axis.x),side=site.turn||(index?1:-1);
  const back=axis.clone().multiplyScalar(-.094),union=axis.clone().multiplyScalar(.068);
  const start=back.clone().addScaledVector(up,radius*.60);
  const join=union.clone().addScaledVector(up,radius*1.05);
  f.stem(start,join,.018,.024,p.twigs,8);

  // A split willow splint runs beside the parent limb. The spiral actually
  // passes around both stems, leaving a light waxed cut visible at its end.
  const splint=up.clone().multiplyScalar(-radius*.76).addScaledVector(u,radius*.36);
  f.stem(back.clone().add(splint).addScaledVector(axis,-.04),union.clone().add(splint).addScaledVector(axis,.06),
    .017,.014,'#cbab74',5);
  const loops=3.5,segments=Math.ceil(loops*9);
  const thread=t=>{
    const a=t*loops*Math.PI*2;
    return axis.clone().multiplyScalar(-.083+t*.135).addScaledVector(u,(radius+.013)*Math.cos(a))
      .addScaledVector(v,(radius+.016)*Math.sin(a)).addScaledVector(up,.004);
  };
  for(let j=0;j<segments;j++)f.stem(thread(j/segments),thread((j+1)/segments),.0065,.0065,j%9<3?'#e1c997':'#b39869',5);
  const knot=thread(1),tail=knot.clone().addScaledVector(u,.033).addScaledVector(up,-.06);
  f.rock(knot,point(.013,.013,.013),'#ad905f');
  f.stem(knot,tail,.006,.0035,'#ceb582',5);

  // The scion forks into the light below the established crown. Each fruit
  // hangs from an actual spur and its centre also drives the gardener's hand.
  const elbow=join.clone().add(polar(heading+side*.38,.23,.13));
  f.stem(join,elbow,.026,.017,p.bark[2],7);
  const heading2=heading+side*.70,firstBud=elbow.clone().add(polar(heading2,.105,.052));
  f.stem(elbow,firstBud,.017,.012,p.twigs,7);
  f.rock(firstBud,point(.013,.008,.013),p.cut);
  for(let i=0;i<2;i++){
    const bud=join.clone().lerp(firstBud,.39+i*.38).addScaledVector(up,.013);
    f.rock(bud,point(.013,.021,.013),age>.60?p.leaves[0]:p.bud);
  }
  const extending=MathUtils.smoothstep(age,.35,.91);
  if(extending>.001){
    const tip=firstBud.clone().addScaledVector(polar(heading2+side*.10,.42,id==='plum'?-.14:-.055),extending);
    f.stem(firstBud,tip,.013*Math.sqrt(extending),.006*Math.sqrt(extending),p.twigs,6);
    const spurs=[];
    for(let i=0;i<3;i++){
      const onset=.38+.073*i,stretch=MathUtils.smoothstep(age,onset,.92+.03*i);
      if(stretch<.001)continue;
      const base=i===0?elbow.clone():firstBud.clone().lerp(tip,.18+(i-1)*.55);
      const a=heading2+(i%2===0?side:-side)*(.74+i*.12);
      const end=base.clone().addScaledVector(polar(a,.22+i*.042,.075+i*.012),stretch);
      f.stem(base,end,.013*Math.sqrt(stretch),.0045*Math.sqrt(stretch),p.twigs,6);
      spurs.push({point:base.clone().lerp(end,.8),a});
      if(stage!=='dormant'||id==='satsuma'){
        for(let j=0;j<4;j++){
          const opened=MathUtils.smoothstep(age,onset+.052+j*.044,.81+.043*j+.019*i);
          if(opened<.004)continue;
          const leafRandom=randomSource(233+index*181+id.length*43+i*713+j*79);
          orchardLeaf(f,base.clone().lerp(end,.19+j*.198),a-.8,id,p,leafRandom,.75*opened);
          orchardLeaf(f,base.clone().lerp(end,.25+j*.198),a+.92,id,p,leafRandom,.85*opened);
        }
      }
      if(stage==='bloom'){
        const spur=end.clone().add(polar(a,.10,-.09));
        f.stem(end,spur,.008,.0045,p.twigs,6);
        for(const sign of [-1,0,1]){
          const flowerAt=spur.clone().add(polar(a+sign*1.4,.064,sign===0?-.043:.003));
          f.stem(spur,flowerAt,.004,.003,p.twigs,5);
          orchardBlossom(parts,flowerAt,a+sign*.7,id,p,rnd);
        }
      }
      if(stage==='dormant')f.rock(end,point(.012,.022,.012),p.bud);
    }
    if(stage==='bloom'||stage==='fruit'||stage==='ripe'){
      const count=branch.quantity===2?2:1,early=varietyId==='early';
      const skin={...p,fruitScale:early?.94:1.01,fruitHeight:early?({plum:1.09,apple:1.04,satsuma:.94}[id]):1};
      const ripe=stage==='ripe'?1:step(branch.ripeness,96);
      for(let i=0;i<count;i++){
        const spur=spurs[2-i*2];
        const pendant=spur.point.clone().add(polar(spur.a,.042,-.065));
        f.stem(spur.point,pendant,.008,.005,p.twigs,5);
        const organs=randomSource(34811+index*529+i*173+(early?59:0));
        if(stage==='bloom')bearingBlossom(parts,pendant,spur.a,id,skin,organs);
        else orchardFruit(parts,pendant,spur.a,id,skin,ripe,organs);
      }
    }
  }
  const mesh=f.mesh(material,'접붙인 과수 가지');
  mesh.position.copy(site.at);
  return {mesh,fruitSites,fruitOrgans:parts.fruitOrgans,blossoms:parts.blooms,flowerPose:openingBlossoms(mesh,parts.blooms)};
}

// Shares the orchard's existing sightline-aware material. A planting well
// without a scion owns no extra mesh, geometry, material or shadow caster.
export function createGraftBranch(group,index,material){
  let visual=null,key='',current=null;
  function clear(){
    if(visual){visual.mesh.removeFromParent();visual.mesh.geometry.dispose();}
    visual=null;key='';current=null;
  }
  function sync(host,branch,site){
    if(!host||!site||!branch||!stages.has(branch.stage)||host.fruitId!==branch.fruitId||
      !['standard','early'].includes(branch.varietyId)||host.varietyId===branch.varietyId){clear();return;}
    const phase=branch.stage==='union'?'leaf':branch.stage;
    const age=step(branch.union??(branch.stage==='union'?0:1),64);
    const state=[host.fruitId,host.varietyId,branch.varietyId,phase,branch.quantity,age,
      phase==='fruit'?step(branch.ripeness,96):0].join('/');
    if(key!==state){
      clear();visual=renderBranch(branch,site,index,material);group.add(visual.mesh);key=state;
    }
    visual.flowerPose?.(branch.ripeness);current=branch;
  }
  function harvestSite(shoulder){
    if(!visual||current.stage!=='ripe')return null;
    let target=null,distance=Infinity;
    for(const local of visual.fruitSites){
      const at=visual.mesh.localToWorld(local.clone()),d=at.distanceToSquared(shoulder);
      if(d<distance){target=at;distance=d;}
    }
    return target?{target,fruitId:current.fruitId,variety:current.varietyId}:null;
  }
  function photoParts(){
    if(!visual)return null;
    return {mesh:visual.mesh,fruit:visual.fruitOrgans,blossoms:visual.blossoms,stage:current.stage,variety:current.varietyId};
  }
  return {sync,harvestSite,photoParts,clear};
}
