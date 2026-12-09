import { CROPS, REGIONS, canWaterCell, getWateringPlan, varietyAvailable } from './farm.js';
import {POT_SHADE_EDGE,POT_SUN_EDGE,potExposure} from './pot-microclimate.js';
import {POT_YARD} from './pot-yard-layout.js';
import { POT_LIMIT, POT_PRICE, tendPot } from './pot-yard.js';
import { STAGES, stageOf } from './seed-archive.js';
import { specimenImage } from './specimen-image.js';
import {wetRootLabel} from './root-wetness.js';
import {wateringAdvice} from './watering-dose.js';
import {manualWaterDetails,waterVisitDetails} from './watering-ui.js';
import './pot-yard-ui.css';

const percent=value=>Math.floor(value*100)+'%';

function action(cmd,label,disabled=false,secondary=false,id=null){
  return `<button type="button" class="action${secondary?' alt':''}" data-cmd="${cmd}"${id!==null?' data-id="'+id+'"':''}${disabled?' disabled':''}>${label}</button>`;
}

function choice(cmd,id,plant,label,detail,disabled=false){
  return `<button type="button" class="pot-yard-choice" data-cmd="${cmd}" data-id="${id}"${disabled?' disabled':''}>
    <img width="38" height="38" alt="" src="${specimenImage(plant.cropId,plant.varietyId)}">
    <span><strong>${label}</strong><small>${detail}</small></span></button>`;
}

function emptyChoices(farm,prefs,held,id){
  const crop=CROPS[prefs.cropId],variety=crop?.varieties[prefs.varietyId],choices=[];
  if(variety){
    const count=farm.seeds[crop.id]??0;
    choices.push(choice('pot-sow',id,prefs,variety.name+' 씨앗 심기','씨앗 수첩에서 선택 · 남은 씨앗 '+count+'알',
      !count||!varietyAvailable(farm,crop.id,variety.id)));
  }
  if(held){
    const name=CROPS[held.cropId].varieties[held.varietyId].name;
    choices.push(choice('pot-transplant',id,held,name+' 모종 옮겨 심기',
      '운반 중인 포기 · '+REGIONS[held.originRegion].name+' 출신 · 성장 '+percent(held.growth)));
  }
  return '<fieldset><legend>빈 토분에 심기</legend>'+choices.join('')+'</fieldset>';
}

function yardMap(rows){
  const {x,z,width,depth}=POT_YARD;
  const north=z-depth/2,west=x-width/2;
  const share=groundZ=>(groundZ-north)/depth*100;
  const marks=rows.map(p=>{
    const name=p.cropId?CROPS[p.cropId].varieties[p.varietyId].name:'빈 토분';
    return '<button class="yard-pin" type="button" data-cmd="pot-walk" data-id="'+p.id+'" style="left:'+((p.x-west)/width*100)+'%;top:'+share(p.z)+'%" aria-label="'+(p.id+1)+'번 토분 · '+name+'까지 걷기">'+(p.id+1)+'</button>';
  }).join('');
  return '<div class="yard-plan" style="--shade-edge:'+share(POT_SHADE_EDGE)+'%;--sun-edge:'+share(POT_SUN_EDGE)+'%">'+
    '<div class="yard-zones" aria-hidden="true"><span>갈대발 아래</span><span>트인 마당</span><span>볕돌 곁</span></div>'+
    '<div class="yard-ground" role="group" aria-label="북쪽 갈대발에서 남쪽 볕돌까지 토분 배치">'+marks+'</div></div>';
}

function yardCard(region,rows,limit,price,coins){
  const count=rows.length,remaining=limit-count,priceText=price?price+'동전':'무료';
  const hint=!remaining?'토분 세 개를 모두 놓았습니다. 토분에서 위치를 옮길 수 있어요.':
    coins<price?'토분을 만들려면 동전 '+(price-coins)+'개가 더 필요해요.':'마당에 토분을 놓으면 그 자리의 빛과 물에 맞추어 작물을 기를 수 있어요.';
  const walks=rows.map(p=>{
    const name=p.cropId?CROPS[p.cropId].varieties[p.varietyId].name:'빈 토분';
    return '<li><button type="button" class="yard-pot-line" data-cmd="pot-walk" data-id="'+p.id+'"><span><strong>'+(p.id+1)+'번 토분 · '+name+'</strong><small>'+potExposure(p.x,p.z).name+' · 흙 수분 '+percent(p.moisture)+'</small></span><b>걸어가기</b></button></li>';
  }).join('');
  return '<div class="pot-yard"><div class="yard-layout"><section><h3>'+REGIONS[region].name+'의 마당</h3>'+yardMap(rows)+
    '<p>북쪽 갈대발 아래는 천천히 마르고, 남쪽 볕돌 곁에는 해가 잘 듭니다.</p></section>'+
    '<section class="yard-stock"><h3>내 토분 <small>'+count+' / '+limit+'</small></h3>'+(walks?'<ul class="pot-walks">'+walks+'</ul>':'')+
    '<p>'+hint+'</p>'+(remaining?action('pot-create',(count?'토분 더 놓기':'첫 토분 놓기')+' · '+priceText,coins<price)+
      '<small class="pot-balance">'+(count?'':'두 번째부터 '+POT_PRICE+'동전 · ')+'보유 '+coins+'동전</small>':'')+'</section></div></div>';
}

function potCard(pot,actions){
  const exposure=potExposure(pot.x,pot.z),{moisture,id}=pot,plant=pot.cropId?pot:null;
  const variety=plant?CROPS[plant.cropId].varieties[plant.varietyId]:null;
  const wetRoots=wetRootLabel(pot);
  const picture=plant?'<img alt="" src="'+specimenImage(plant.cropId,plant.varietyId)+'">':'';
  const growth=plant?'<div><dt>성장</dt><dd>'+percent(plant.growth)+'</dd></div>':'';
  return '<div class="pot-yard"><div class="yard-layout"><section><div class="pot-yard-head"><div><small>'+(id+1)+'번 토분'+(plant?' · '+STAGES[stageOf(plant.growth)]:'')+'</small><h3>'+
    (variety?.name??'빈 토분')+'</h3>'+(plant?.origin?'<small>'+REGIONS[plant.origin.originRegion].name+'에서 온 포기</small>':'')+'</div>'+picture+'</div>'+
    '<dl class="site-readings"><div><dt>흙 수분</dt><dd>'+percent(moisture)+'</dd></div>'+growth+'</dl>'+(wetRoots?'<p>'+wetRoots+'</p>':'')+'<p><strong>'+exposure.name+'</strong> · '+exposure.description+'</p></section>'+
    '<section class="yard-stock">'+actions+'<div class="pot-move">'+action('pot-move','화분 위치 옮기기',false,true,id)+'</div></section></div></div>';
}

const tends=new Map([['pot-sow','sow'],['pot-transplant','transplant'],['pot-water','water'],['pot-half-water','water'],['pot-manual-water','water'],['pot-harvest','harvest']]);

export function potYardPanel(context){
  const {potYard,farm,prefs,transplant}=context;
  const pots=()=>potYard.gardens[farm.regionId];
  function render(id=null){
    const garden=pots();
    if(id===null)return yardCard(farm.regionId,garden,POT_LIMIT,garden.length?POT_PRICE:0,farm.coins);
    const pot=garden.find(p=>p.id===id);
    if(!pot)return '<p>돌보려는 토분에 다가가세요.</p>';
    const choices=pot.cropId?'':emptyChoices(farm,prefs,transplant.held,pot.id);
    const plan=getWateringPlan(pot,farm,'pot/'+farm.regionId+'/'+pot.id);
    const water=action('pot-water',plan.recommendedMl?wateringAdvice(plan)+' 주기':wateringAdvice(plan),!plan.recommendedMl,false,pot.id);
    const half=plan.recommendedMl>1?action('pot-half-water','절반만 · '+Math.ceil(plan.recommendedMl/2).toLocaleString('ko-KR')+' mL',false,true,pot.id):'';

    const harvest=pot.cropId&&pot.growth>=1?action('pot-harvest','수확하기',false,false,pot.id):'';
    const revisit=pot.cropId?waterVisitDetails('pot/'+farm.regionId+'/'+pot.id):'';
    const manual=canWaterCell(pot)?manualWaterDetails(plan,'pot-manual-water',pot.id):'';
    return potCard(pot,choices+'<div class="pot-yard-tools">'+water+half+harvest+'</div>'+revisit+manual);
  }
  function handle(cmd,id,activeId,{changed,refresh,hint,startPlacement,manualDose}){
    if(cmd==='pot-create'){
      if(activeId!==null)return true;
      const count=pots().length;
      if(count>=POT_LIMIT){hint('이 지역에는 토분을 세 개까지 놓을 수 있어요.');return true;}
      if(count&&farm.coins<POT_PRICE){hint('토분을 더 만들려면 동전 '+POT_PRICE+'개가 필요해요.');return true;}
      startPlacement(null);return true;
    }
    if(cmd!=='pot-move'&&!tends.has(cmd))return false;
    if(String(activeId)!==String(id)||!pots().some(p=>p.id===activeId)){hint('돌보려는 토분에 다가가세요.');return true;}
    if(cmd==='pot-move'){startPlacement(activeId);return true;}
    const job=tends.get(cmd);
    const row=pots().find(p=>p.id===activeId);
    const cropId=row.cropId,varietyId=row.varietyId;
    let amount='recommended';
    if(cmd==='pot-manual-water'||cmd==='pot-half-water'){
      const plan=getWateringPlan(row,farm,'pot/'+farm.regionId+'/'+activeId);
      amount=cmd==='pot-manual-water'?manualDose(plan):Math.ceil(plan.recommendedMl/2)||'recommended';
      if(amount===null)return true;
    }
    const result=tendPot(context,activeId,job,amount);
    if(result.ok){
      if(job==='water'||job==='harvest')context.scene?.quickWork({kind:'pot',id:activeId,action:job,cropId,varietyId});
      changed('pot',job);
    }
    refresh();hint(result.message);return true;
  }
  return {render,handle};
}
