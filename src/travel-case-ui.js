import {harvestLabel} from './basket-ui.js';
import {COTTAGES} from './cottage-layout.js';
import {REGIONS} from './farm.js';
import {travelPlantPicture} from './travel-plant-picture.js';
import {TRAVEL_CROPS,caseManualWaterMl,caseWateringPlan,getTravelCase,travelPlantWork} from './travel-plants.js';
import {wateringAdvice} from './watering-dose.js';
import './travel-case-ui.css';

const originName={mist:'비안개숲',island:'검은모래섬'};
const name=plant=>TRAVEL_CROPS[plant.cropId].varieties[plant.varietyId].name;
const pct=value=>Math.round(value*100)+'%';
const lidName=lid=>lid==='open'?'열림':'닫힘';
const unreadable='이 버전에서 저장된 여행 식물 기록을 읽을 수 없어요.';

function button(label,cmd,id,{disabled=false,primary=false,describedBy=''}={}){
  const description=describedBy?' aria-describedby="'+describedBy+'"':'';
  return `<button type="button" class="action${primary?'':' alt'}" data-cmd="${cmd}" data-id="${id}"${description}${disabled?' disabled':''}>${label}</button>`;
}

function plantRoute(origin,cottage){
  return `<span class="travel-case-route"><span class="travel-case-sr">원산지 </span>${originName[origin]}<span class="travel-case-route-arrow" aria-hidden="true">→</span><span class="travel-case-sr">도착지 </span>${cottage}</span>`;
}

function handRow(plant,action=''){
  const picture=plant?travelPlantPicture(plant.cropId,plant.varietyId):'';
  const content=plant?`<strong>${name(plant)}</strong><small>${originName[plant.origin]}에서 온 한 포기</small>`:'<strong>비어 있음</strong>';
  return `<div class="travel-case-hand">${picture}<div><h4>손에 든 여행 화분</h4>${content}</div>${action}</div>`;
}

function growReading(plant){
  const growing=plant.maturity<1;
  const value=growing?plant.maturity:plant.ripeness;
  const percent=value===1?'100%':Math.min(99,Math.round(value*100))+'%';
  return {label:growing?'포기 성장':'수확물 여문 정도',value,percent};
}

function reading(label,value,action='',fraction){
  const bar=fraction===undefined?'':`<span class="travel-case-meter" aria-hidden="true"><i style="width:${pct(fraction)}"></i></span>`;
  const control=action?`<dd class="travel-case-work">${action}</dd>`:'';
  return `<div class="travel-case-reading"><dt>${label}</dt><dd><strong>${value}</strong>${bar}</dd>${control}</div>`;
}

function nextCare(box,hand,plan){
  const plant=box.plant;
  if(!plant)return hand?{work:'plant',short:'옮겨 심을 자리',text:'손에 든 '+name(hand)+' 한 포기를 이 유리상자에 심을 수 있어요.'}:
    {text:'검은모래 선창이나 비안개숲 돌계단에서 수확해 본 품종 한 포기를 가져오세요.'};
  if(box.stage==='ripe')return {work:'harvest',short:'거둘 때',text:'수확물 '+box.quantity+'개가 여물었어요. 거두면 남은 모주에서 다시 자랍니다.'};
  const humid=plant.origin==='mist';
  if(plan.recommendedMl)return {work:'water',short:'물 줄 때',text:'옆 주입구로 물을 주어 뿌리 수분을 '+pct(plan.target)+' 안팎으로 맞춰 주세요.'};
  if(plan.status==='infiltrating')return {short:'겉흙 물이 스며드는 중',text:'겉흙에 남은 물이 뿌리에 닿은 뒤 수분을 다시 살펴보세요.'};
  if(plan.status==='wet')return {short:'흙이 마를 때',text:'뿌리 수분이 적정 범위보다 높아요. 흙이 마른 뒤 다시 확인하세요.'};
  if(humid&&box.lid==='open')return {work:'lid',short:'뚜껑 닫을 때',text:'비안개숲 포기는 뚜껑을 닫아 습기를 지켜 주세요.'};
  if(!humid&&box.lid==='closed')return {work:'lid',short:'뚜껑 열 때',text:'검은모래섬 포기는 뚜껑을 열어 햇빛과 바람을 들이세요.'};
  return {text:(plant.maturity<1?'포기가 자라는 동안':'수확물이 여무는 동안')+' 흙 수분을 '+pct(TRAVEL_CROPS[plant.cropId].ideal)+' 안팎으로 유지해 주세요.'};
}

export function travelCasePanel(context){
  const {farm,travelPlants:state,mistGarden,volcanicGarden,basket,scene}=context;

  function origin(kind){
    const mist=kind==='mist',source=mist?mistGarden:volcanicGarden,stock=mist?source.seeds:source.saplings;
    const material=mist?'씨뿌리':'모종',revision=state.revision,hand=state.hand;
    const destinations=Object.keys(REGIONS).filter(id=>!state.cases[id].plant).map(id=>COTTAGES[id].name);
    const space=state.readOnly?'':`<dl class="travel-case-spaces"><dt>빈 유리상자</dt>
      <dd>${destinations.length?destinations.join(' · '):'세 오두막 모두 재배 중'}</dd></dl>`;
    let content='';
    if(state.readOnly||source.readOnly)content=`<p class="travel-case-hint">${unreadable}</p>`;
    else if(hand){
      const home=hand.origin===kind;
      const giveBack=home?button('원산지에 돌려놓기','case-hand-return',revision):'';
      content=handRow(hand,giveBack)+`<p class="travel-case-hint">${home?'빈 오두막 유리상자에 옮겨 심거나 이곳에 돌려놓을 수 있어요.':originName[hand.origin]+'에 돌려놓거나 빈 오두막 유리상자에 옮겨 심으세요.'}</p>`;
    }else{
      const rows=[];
      for(const crop of Object.values(TRAVEL_CROPS).filter(c=>c.origin===kind)){
        for(const variety of Object.values(crop.varieties)){
          const seen=source.harvests[crop.id][variety.id];
          if(!seen)continue;
          const available=stock[crop.id][variety.id];
          const choice='travel-case-source-'+crop.id+'-'+variety.id;
          const take=button(available?'화분에 담기':material+' 없음','case-hand-take',crop.id+'/'+variety.id+'/'+revision,{disabled:!available,describedBy:choice});
          rows.push(`<li>${travelPlantPicture(crop.id,variety.id)}
            <div id="${choice}"><strong>${variety.name}</strong><small>수확 ${seen}개 · 남은 ${material} ${available}개</small></div>${take}</li>`);
        }
      }
      content=rows.length?`<p class="travel-case-hint">여행 화분이 비어 있어요. 옮겨 심을 ${material} 한 개를 고르세요.</p><ul class="travel-case-sources">${rows.join('')}</ul>`:
        '<p class="travel-case-hint">여행 화분이 비어 있어요. 이곳에서 첫 수확을 마친 품종을 가져갈 수 있어요.</p>';
      if(rows.length&&!mist)content+='<p class="travel-case-footnote">돌담밭에 심은 모종은 다른 품종으로 교체하면 되찾을 수 있어요.</p>';
    }
    return `<section class="travel-case travel-case-source"><header class="travel-case-source-head"><p class="travel-case-kicker">${originName[kind]} · 원산지</p><h3>오두막으로 가져갈 포기</h3></header>${space}${content}</section>`;
  }

  function box(){
    const cottage=COTTAGES[farm.regionId].name;
    const journalLink=`<footer class="travel-case-footer">${button('세 오두막 재배 기록','open-case-journal','')}</footer>`;
    if(state.readOnly)return `<article class="travel-case travel-case-box"><p class="travel-case-kicker">${cottage}</p><p>${unreadable}</p>${journalLink}</article>`;
    const current=getTravelCase(state,farm),plant=current.plant,revision=current.revision;
    const hand=state.hand,plan=caseWateringPlan(farm,farm.regionId,current),care=nextCare(current,hand,plan);
    const picture=plant?travelPlantPicture(plant.cropId,plant.varietyId,true):'';
    const address=plant?plantRoute(plant.origin,cottage):cottage;
    const changeLid=button(current.lid==='open'?'뚜껑 닫기':'뚜껑 열기','case-lid',(current.lid==='open'?'closed':'open')+'/'+revision,{primary:care.work==='lid'});
    const manualMl=caseManualWaterMl(current);
    const manual=button(manualMl?manualMl.toLocaleString('ko-KR')+' mL 직접 주기':'물이 충분해요','case-water',revision,{disabled:!manualMl});
    const water=plan?button(wateringAdvice(plan)+(plan.recommendedMl?' 주기':''),'case-dose',revision,{disabled:!plan.recommendedMl,primary:care.work==='water'}):manual;
    let growth='',pick='';
    if(plant){
      const progress=growReading(plant);
      growth=reading(progress.label,progress.percent,'',progress.value);
      pick=button(current.stage==='ripe'?harvestLabel(basket,name(plant)+' '+current.quantity+'개 거두어',current.coins):'수확 대기 중','case-harvest',revision,{disabled:current.stage!=='ripe',primary:current.stage==='ripe'});
    }else if(hand)pick=button(name(hand)+' 옮겨 심기','case-plant',revision,{primary:true});
    const transfer=plant?button(hand?'화분을 비워야 옮길 수 있어요':'모주를 화분에 옮기기','case-lift',revision,{disabled:!!hand}):'';
    const readings=[
      growth,
      reading('흙 수분',pct(current.moisture)+(plan?'<small>적정 '+pct(plan.low)+'~'+pct(plan.high)+'</small>':''),water,current.moisture),
      reading('유리 뚜껑',lidName(current.lid),changeLid)
    ].join('');
    return `<article class="travel-case travel-case-box">
      <section class="travel-case-spread">
        <header class="travel-case-identity"><div>
          <p class="travel-case-kicker">${address}</p>
          <h3>${plant?name(plant):'빈 유리상자'}</h3>
          ${plant?`<p class="travel-case-phase">${current.stageName}</p>`:''}
        </div>${picture}</header>
        <div class="travel-case-treatment">
          <dl class="travel-case-readings">${readings}</dl>
          ${plan?'<details class="travel-case-history"><summary>직접 급수</summary>'+manual+'</details>':''}
          <div class="travel-case-next"><p>${care.text}</p>${pick}</div>
        </div>
      </section>
      ${handRow(hand,transfer)}${journalLink}
    </article>`;
  }

  function journal(){
    const rows=Object.keys(REGIONS).map(region=>{
      const currentBox=getTravelCase(state,farm,region),plant=currentBox.plant;
      const ledger=state.harvests[region],cottage=COTTAGES[region].name;
      const harvests=[];
      let total=0;
      for(const crop of Object.values(TRAVEL_CROPS)){
        for(const variety of Object.values(crop.varieties)){
          const count=ledger[crop.id][variety.id];
          if(count){
            total+=count;
            harvests.push(`<li><span>${variety.name}</span><b>${count}개</b></li>`);
          }
        }
      }
      const history=total?`<details class="travel-case-history"><summary>누적 수확 ${total}개</summary><ul>${harvests.join('')}</ul></details>`:'';
      const current=region===farm.regionId?' · 현재 지역':'';
      const next=nextCare(currentBox,state.hand,caseWateringPlan(farm,region,currentBox));
      const condition=`흙 수분 ${pct(currentBox.moisture)} · 뚜껑 ${lidName(currentBox.lid)}${next.short?`<b> · ${next.short}</b>`:''}`;
      const occupant=plant?`${travelPlantPicture(plant.cropId,plant.varietyId)}<span>
        <strong>${name(plant)}</strong><small>${originName[plant.origin]} · ${currentBox.stageName} ${growReading(plant).percent}</small>
      </span>`:'<span class="travel-case-vacant">빈 유리상자</span>';
      return `<li class="travel-case-destination">
        <button type="button" class="travel-case-walk" data-cmd="case-walk" data-id="${region}"
          aria-label="${cottage} 유리상자로 걷기" aria-describedby="travel-case-ledger-${region} travel-case-condition-${region}">
          <span class="travel-case-address"><strong>${cottage}</strong><small>${REGIONS[region].climate}${current}</small></span>
          <span class="travel-case-occupant" id="travel-case-ledger-${region}">${state.readOnly?'재배 상태 확인 불가':occupant}</span>
          <span class="travel-case-box-state" id="travel-case-condition-${region}">${state.readOnly?'':condition}</span>
          <span class="travel-case-go">유리상자로 걷기 <span aria-hidden="true">→</span></span>
        </button>${history}
      </li>`;
    });
    const hand=state.readOnly?`<p class="travel-case-hint">${unreadable}</p>`:handRow(state.hand);
    return `<section class="travel-case travel-case-journal">${hand}<ul class="travel-case-destinations">${rows.join('')}</ul></section>`;
  }
  function handle(cmd,id,page,{open,close,render}){
    if(cmd==='open-case-journal'){open('case-journal');return true;}
    if(cmd==='case-walk'&&page==='case-journal'&&Object.hasOwn(REGIONS,id)){close();context.goTravelCase(id);return true;}
    if(!cmd?.startsWith('case-'))return false;
    const building=scene.building,place=scene.place?.id,site={kind:building,regionId:farm.regionId};
    const data=String(id??'').split('/'),rev=Number(data.pop());
    let action;
    if((building==='mist'&&place==='mist-entry'&&page==='mist-entry')||(building==='island'&&place==='isle-dock'&&page==='island-dock')){
      if(cmd==='case-hand-take')action={kind:'take',cropId:data[0],varietyId:data[1]};
      if(cmd==='case-hand-return')action={kind:'return'};
    }else if(building==='cottage'&&place==='cottage-case'&&page==='cottage-case'){
      const kind=cmd.slice(5);
      if(kind==='dose')action={kind:'water',recommended:true};
      else if(['plant','lift','water','lid','harvest'].includes(kind))action={kind,lid:data[0]};
    }
    if(!action||!Number.isSafeInteger(rev))return true;
    const prior=state.hand??state.cases[farm.regionId].plant;
    const result=travelPlantWork(state,{farm,volcanicGarden,mistGarden,basket,site},action,rev);
    if(result.ok){
      if(building==='cottage')scene.caseWork(action.kind,prior);
      context.changed('case',action.kind);
    }
    render();context.hint(result.message);return true;
  }
  return {origin,box,journal,handle};
}
