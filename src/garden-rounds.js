import {COVER_SPECIES,getCoverBeds} from './cover-crops.js';
import {CROPS,REGIONS,getWateringPlan} from './farm.js';
import {getOrchardTrees,FRUIT_TREES,orchardWateringPlan} from './orchard.js';
import {wateringAdvice} from './watering-dose.js';
import {getRunnerCup,runnerWateringPlan} from './strawberry-runners.js';
import {advanceGrafts,graftFruitCount} from './orchard-grafts.js';
import {LIFT_TRAY_AT} from './seed-trays.js';
import {bedTitle} from './field-signs.js';
import {advancePotYard} from './pot-yard.js';
import {getPaddyPlots,RICE_VARIETIES,PADDY_WATER,PADDY_GATES} from './rice-paddy.js';
import {PADDY_PLOTS} from './rice-paddy-layout.js';
import {travelRoundJobs,OUTDOOR_GARDENS} from './travel-rounds.js';
import {escapeText} from './panel-text.js';

export function gardenRound(context,r){
  const {farm,orchard,seedTrays,potYard,paddy}=context;
  const beds=farm.regions[r].beds.map((bed,b)=>{
    const ripe=[],dry=[];
    bed.forEach((cell,i)=>{
      if(!cell.cropId)return;
      if(cell.growth===1)ripe.push(i);
      else if(getWateringPlan(cell,farm,'bed/'+r+'/'+b+'/'+i).recommendedMl)dry.push(i);
    });
    return {b,ripe,dry};
  });
  if(context.grafts)advanceGrafts(context.grafts,orchard,farm);
  const trees=[],dryTrees=[];
  getOrchardTrees(orchard,farm,r).forEach((tree,i)=>{
    if(!tree)return;
    const b=context.grafts?.gardens[r]?.[i],branch=b?.ripeness===1?b:null;
    const trunk=tree.ripeness===1?tree.fruitCount:0;
    if(trunk||branch)trees.push({i,tree,trunk,branch});
    else{
      const plan=orchardWateringPlan(farm,r,i,orchard.gardens[r][i],b);
      if(plan.recommendedMl)dryTrees.push({i,tree,plan});
    }
  });
  const seedlings=seedTrays.gardens[r].cells.filter(c=>c&&c.growth>=LIFT_TRAY_AT);
  const ripe=beds.reduce((sum,b)=>sum+b.ripe.length,0),dry=beds.reduce((sum,b)=>sum+b.dry.length,0);
  const fruit=trees.reduce((sum,{trunk,branch})=>sum+trunk+(branch?graftFruitCount(branch):0),0);
  const pots={ripe:[],dry:[]},rice={ripe:[],gate:[],straw:[]};
  if(potYard){
    advancePotYard(potYard,farm);
    for(const pot of potYard.gardens[r]){
      if(!pot.cropId)continue;
      if(pot.growth===1)pots.ripe.push(pot);
      else if(getWateringPlan(pot,farm,'pot/'+r+'/'+pot.id).recommendedMl)pots.dry.push(pot);
    }
  }
  if(r==='meadow'&&paddy){
    getPaddyPlots(paddy,farm,r).forEach((plot,i)=>{
      if(plot.strawBundles&&!plot.canHarvest)rice.straw.push({i,plot});
      if(!plot.varietyId)return;
      if(plot.canHarvest){rice.ripe.push({i,plot});return;}
      const young=plot.stage==='seedling'||plot.stage==='tillering';
      const target=young?'fill':'drain';
      const outside=young?plot.water<PADDY_WATER.vegetative:plot.water>PADDY_WATER.ripening;
      if(outside&&plot.gate!==target)rice.gate.push({i,plot,target});
    });
  }
  const runnerCups=context.runners?context.runners.gardens[r].flatMap((cup,b)=>{
    if(cup.stage==='empty')return [];
    const view=getRunnerCup(context.runners,farm,r,b);
    if(view.locked)return [];
    const wateringPlan=runnerWateringPlan(farm,r,b,view);
    return view.stage==='rooted'||view.stage==='wilted'||wateringPlan?.recommendedMl?[{...view,wateringPlan}]:[];
  }):[];
  const covers=context.cover?getCoverBeds(context.cover,farm,r):[];
  const cover={ripe:covers.filter(b=>b.canTurn),dry:covers.filter(b=>b.canWater&&!b.canTurn)};
  return {r,beds,trees,dryTrees,seedlings,ripe,dry,fruit,pots,rice,cover,runnerCups};
}
function summary(row){
  const parts=['익은 밭 '+row.ripe+'칸','마른 밭 '+row.dry+'칸'];
  if(row.fruit)parts.push('과일 '+row.fruit+'개');
  if(row.dryTrees.length)parts.push('마른 과수 '+row.dryTrees.length+'그루');
  if(row.pots.ripe.length)parts.push('익은 토분 '+row.pots.ripe.length+'개');
  if(row.pots.dry.length)parts.push('마른 토분 '+row.pots.dry.length+'개');
  if(row.rice.ripe.length)parts.push('익은 논 '+row.rice.ripe.length+'곳');
  if(row.rice.straw.length)parts.push('볏짚 '+row.rice.straw.reduce((n,p)=>n+p.plot.strawBundles,0)+'단');
  if(row.rice.gate.length)parts.push('수문 조절 '+row.rice.gate.length+'곳');
  const rooted=row.runnerCups.filter(p=>p.stage==='rooted').length;
  if(rooted)parts.push('분리할 딸기 모종 '+rooted+'포기');
  if(row.cover.ripe.length)parts.push('풋거름 환원 '+row.cover.ripe.length+'곳');
  if(row.cover.dry.length)parts.push('마른 풋거름 '+row.cover.dry.length+'곳');
  return parts.join(' · ');
}
export function gardenRoundPanel(context){
  const {farm}=context;
  let filter='harvest';
  const labels={harvest:'수확',water:'물 주기',tray:'모종'};
  function workButton(r,kind,i,text){
    return '<button class="action alt" data-cmd="round-work" data-id="'+[r,kind,i].join('/')+'">'+text+'</button>';
  }
  function entry(name,desc,button){return '<div class="entry"><div class="entry-body"><strong>'+name+'</strong><small>'+desc+'</small></div>'+button+'</div>';}
  function travelRows(jobs,place){
    return jobs.filter(job=>job.place===place).map(job=>entry(job.title,job.detail,
      '<button class="action alt" data-cmd="round-journey" data-id="'+job.id+'">'+job.button+'</button>'));
  }
  function zone(r,travelJobs){
    const row=gardenRound(context,r),jobs=travelRows(travelJobs,r);
    for(const cup of row.runnerCups){
      const action=filter==='water'&&cup.wateringPlan?.recommendedMl?'흙 수분 '+Math.round(cup.moisture*100)+'% · '+wateringAdvice(cup.wateringPlan):
        filter==='tray'&&cup.stage==='rooted'?'분리할 새 포기':filter==='tray'&&cup.stage==='wilted'?'시든 기는줄기 정리':null;
      if(action)jobs.push(entry(CROPS.strawberry.varieties[cup.varietyId].name+' 번식 화분',action,workButton(r,'runner',cup.bed,(cup.bed+1)+'번 화분으로 걷기')));
    }
    if(filter==='harvest'||filter==='water'){
      const key=filter==='harvest'?'ripe':'dry';
      for(const b of row.cover[key]){
        const action=filter==='harvest'?'갈아넣으면 퇴비 '+b.turnCharges+'회':'뿌리 수분 '+Math.round(b.moisture*100)+'%';
        jobs.push(entry(COVER_SPECIES[b.species].name+' 풋거름',action,workButton(r,'cover-'+key,b.bed,(b.bed+1)+'번 밭으로 걷기')));
      }
      for(const b of row.beds){
        const cells=b[key];if(!cells.length)continue;
        const items=cells.map(i=>CROPS[farm.regions[r].beds[b.b][i].cropId].name);
        const name=escapeText(bedTitle(context.fieldSigns,r,b.b));
        jobs.push(entry(name,[...new Set(items)].join(' · '),workButton(r,filter,b.b,cells.length+'칸 '+(filter==='harvest'?'수확하기':'물 주기'))));
      }
      for(const pot of row.pots[key]){
        const variety=CROPS[pot.cropId].varieties[pot.varietyId];
        const task=filter==='harvest'?'수확 가능':'흙 수분 '+Math.round(pot.moisture*100)+'%';
        jobs.push(entry(variety.name,task,workButton(r,'pot-'+key,pot.id,(pot.id+1)+'번 토분으로 가기')));
      }
      for(const {i,plot,target} of (filter==='harvest'?row.rice.ripe:row.rice.gate)){
        const status=[RICE_VARIETIES[plot.varietyId].name,plot.stageName];
        if(target)status.push('수위 '+Math.round(plot.water*100)+'%','수문 '+PADDY_GATES[plot.gate]+' → '+PADDY_GATES[target]);
        const button=target?workButton(r,'rice-gate',i,'수문으로 가기'):workButton(r,'rice-ripe',i,'벼 베러 가기');
        jobs.push(entry(PADDY_PLOTS[i].name,status.join(' · '),button));
      }
      if(filter==='harvest')for(const {i,plot} of row.rice.straw){
        jobs.push(entry(PADDY_PLOTS[i].name,'논둑에 둔 볏짚 '+plot.strawBundles+'단',workButton(r,'rice-straw',i,'볏짚 거두러 가기')));
      }
      if(filter==='harvest')for(const {i,tree,trunk,branch} of row.trees){
        const species=FRUIT_TREES[tree.fruitId],fruit=[];
        if(trunk)fruit.push('원줄기 '+species.varieties[tree.varietyId].name+' '+trunk+'개');
        if(branch)fruit.push('접가지 '+species.varieties[branch.varietyId].name+' '+graftFruitCount(branch)+'개');
        jobs.push(entry((i+1)+'번 '+species.name+'나무',fruit.join(' · '),workButton(r,'tree',i,'나무로 가기')));
      }
      if(filter==='water')for(const {i,tree,plan} of row.dryTrees){
        const name=FRUIT_TREES[tree.fruitId].varieties[tree.varietyId].name;
        jobs.push(entry(name,'뿌리 흙 수분 '+Math.round(tree.moisture*100)+'% · '+wateringAdvice(plan),workButton(r,'tree-dry',i,'나무로 가기')));
      }
    }else if(row.seedlings.length){
      jobs.push(entry('오두막 종자 선반',row.seedlings.map(c=>CROPS[c.cropId].varieties[c.varietyId].name).join(' · '),workButton(r,'tray',0,'선반으로 가기')));
    }
    const none={harvest:'수확할 작물이 없어요.',water:'지금 물을 돌볼 곳이 없어요.',tray:'옮겨 심을 창가 모종이 없어요.'};
    return '<section class="specimen"><h3>'+REGIONS[r].name+'</h3>'+(jobs.join('')||'<p>'+none[filter]+'</p>')+'</section>';
  }
  function work(id,ctx){
    const [r,kind,index]=id.split('/'),i=Number(index);
    if(!Object.hasOwn(REGIONS,r)||!Number.isInteger(i))return;
    const row=gardenRound(context,r);
    if(kind==='runner'){
      const cup=row.runnerCups.find(p=>p.bed===i);
      if(cup)ctx.runner(r,i,cup.anchorCell);else ctx.render();
      return;
    }
    const bed=row.beds[i],cells=kind==='harvest'?bed?.ripe:kind==='water'?bed?.dry:null;
    const tree=(kind==='tree'?row.trees:kind==='tree-dry'?row.dryTrees:[]).find(t=>t.i===i);
    const tray=kind==='tray'&&row.seedlings.length;
    const pot=(kind==='pot-ripe'?row.pots.ripe:kind==='pot-dry'?row.pots.dry:[]).find(p=>p.id===i);
    const rice=(kind==='rice-ripe'?row.rice.ripe:kind==='rice-gate'?row.rice.gate:kind==='rice-straw'?row.rice.straw:[]).find(p=>p.i===i);
    const cover=(kind==='cover-ripe'?row.cover.ripe:kind==='cover-dry'?row.cover.dry:[]).find(b=>b.bed===i);
    if(!cells?.length&&!tree&&!tray&&!pot&&!rice&&!cover){ctx.render();return;}
    if((pot||rice||cover)&&context.scene.trail){context.hint('산책길에서 정원에 도착한 뒤 돌볼 수 있어요.');return;}
    ctx.close();if(farm.regionId!==r)ctx.travel(r);
    if(farm.regionId!==r)return;
    if(cover){
      if(context.scene.indoor)context.scene.leaveRoom();
      context.scene.walkBedEdge(i,()=>ctx.openCover(i));return;
    }
    if(pot){
      if(context.scene.indoor)context.scene.leaveRoom();
      context.scene.walkToPot(pot.id);return;
    }
    if(rice){
      const mark=PADDY_PLOTS[i],scene=context.scene;
      scene.navigate(mark.pin,()=>{if(farm.regionId===r&&scene.place?.id===mark.id)scene.interact();});
      return;
    }
    if(cells?.length){ctx.start(i,cells,kind);return;}
    if(tree){context.scene.visitFixture(context.scene.orchardSpots[i]);return;}
    ctx.goShelf();
  }
  return {summary:r=>summary(gardenRound(context,r)),select(id){if(Object.hasOwn(labels,id))filter=id;},work,
    journey(id,ctx){
      const job=travelRoundJobs(context,filter).find(j=>j.id===id);
      if(!job){ctx.render();return;}
      if(context.scene.trail||context.scene.outdoorKind)return;
      ctx.close();
      if(job.station==='cottage-case')context.goTravelCase(job.place);
      else context.walkToNativeWork(job.place,job.station);
    },
    render(){
      const travelJobs=travelRoundJobs(context,filter);
      const outdoors=Object.entries(OUTDOOR_GARDENS).map(([id,name])=>{
        const jobs=travelRows(travelJobs,id);
        return jobs.length?'<section class="specimen"><h3>'+name+'</h3>'+jobs.join('')+'</section>':'';
      }).join('');
      const tabs=Object.entries(labels).map(([id,label])=>'<button class="chip '+(filter===id?'active':'')+'" aria-pressed="'+(filter===id)+'" data-cmd="round-filter" data-id="'+id+'">'+label+'</button>').join('');
      const regions=[farm.regionId,...Object.keys(REGIONS).filter(r=>r!==farm.regionId)];
      return '<div class="actions" role="group" aria-label="돌볼 일">'+tabs+'</div><p>다른 지역의 일을 고르면 정원사가 그 정원으로 이동합니다.</p>'+outdoors+regions.map(r=>zone(r,travelJobs)).join('');
    }};
}
