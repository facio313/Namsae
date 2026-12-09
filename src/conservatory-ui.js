import {wateringAdvice} from './watering-dose.js';
import {sharedWaterRange} from './shared-watering.js';
import { CROPS, REGIONS, SOIL_RULES, getConditions } from './farm.js';
import { LIFT_LIMIT } from './transplant.js';
import { TRAIL_SPECS } from './trail-world-paths.js';
import { specimenImage } from './specimen-image.js';
import {
  WINGS, advanceConservatory, plantExhibit, wingWateringPlan, waterWing, liftExhibit, recordExhibit, finishExhibit,
} from './conservatory.js';

const percent=n=>Math.floor(n*100+1e-8)+'%';
const variety=p=>CROPS[p.cropId].varieties[p.varietyId].name;
const wingIds=Object.keys(WINGS);
const sources={bed:'텃밭',nursery:'나눔터',tray:'오두막 육묘상자'};
const buttons=new Set(['hall-plant','hall-water','hall-dose','hall-record','hall-lift','hall-clear','hall-keep','hall-finish']);
const wingFrom=id=>wingIds.find(r=>id===r||id==='hall-'+r);
const art=p=>'<img class="note-pic" width="48" height="48" alt="" src="'+specimenImage(p.cropId,p.varietyId)+'">';
const button=(cmd,id,label,alt=false,disabled=false)=>'<button type="button" class="action'+(alt?' alt':'')+'" data-cmd="'+cmd+'" data-id="'+id+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
const entry=(p,small)=>'<div class="entry">'+art(p)+'<div class="entry-body"><strong>'+variety(p)+'</strong><small>'+small+'</small></div></div>';
function origin(p){
  const place=REGIONS[p.originRegion].name+' '+sources[p.source]+' 출신';
  return p.trails.length?place+' · 걸어온 길 '+p.trails.map(id=>TRAIL_SPECS[id].name).join(' → '):place;
}

export function conservatoryPanel({farm,conservatory:state,transplant}){
  let clearing=null;
  function records(outside){
    const all=Object.values(state.catalog).sort((a,b)=>b.recordedDay-a.recordedDay);
    const heading=outside?'<p class="sub">전체 수록 '+all.length+'건</p>':'<h3>식물원 도감 · '+all.length+'건</h3>';
    if(!all.length)return '<section class="specimen">'+heading+
      '<p>'+(outside?'구름재 바람의 돌문에서 식물원으로 들어오세요. ':'')+'화단에서 포기를 다 기른 뒤 기록하면 품종과 출신, 걸어온 길이 남습니다.</p>'+
      (outside?button('go-conservatory','','구름재 돌문으로 가기'):'')+'</section>';
    const empty=[];
    const groups=wingIds.map(id=>{
      const items=all.filter(p=>p.wingId===id);
      if(!items.length){empty.push(WINGS[id].name+' · 0건');return '';}
      return '<section class="specimen"><h3>'+WINGS[id].name+' · '+items.length+'건</h3>'+
        items.map(p=>entry(p,p.plantedDay+'일째 정착 · '+p.recordedDay+'일째 수록<br>'+origin(p))).join('')+'</section>';
    }).join('');
    return heading+groups+(empty.length?'<p class="sub">'+empty.join('　/　')+'</p>':'')+
      (outside?'<div class="actions">'+button('go-conservatory','','구름재 돌문으로 가기',true)+'</div>':'');
  }
  function catalog(){return records(true);}
  function guide(){
    advanceConservatory(state,farm);clearing=null;
    const locations=wingIds.map(id=>{
      const w=state.wings[id],weather=getConditions(farm,id);
      return '<button type="button" class="hall-stop" data-cmd="hall-walk" data-id="hall-'+id+'" aria-label="'+WINGS[id].name+'까지 걷기">'+
        '<span class="hall-biome" data-region="'+id+'" aria-hidden="true"></span><span class="hall-stop-copy"><strong>'+WINGS[id].name+'</strong><small>'+REGIONS[id].climate+' · '+weather.weather+'</small>'+
        '<span>흙 수분 '+percent(w.moisture)+' · 전시 '+w.plots.filter(Boolean).length+'/2</span></span></button>';
    }).join('');
    return '<div class="hall-guide"><p>세 화단은 이슬골·파도곶·구름재의 날씨를 따릅니다. 텃밭이나 오두막에서 어린 포기를 운반 화분에 담아 오세요.</p>'+
      (transplant.held?entry(transplant.held,'운반 중 · 성장 '+percent(transplant.held.growth)+' · '+origin(transplant.held)):'')+
      '<div class="hall-stops" role="group" aria-label="걸어갈 화단">'+locations+'</div>'+records(false)+
      '<button type="button" class="book-text-link" data-cmd="hall-walk" data-id="hall-door">바람의 돌문으로 걷기 ↗</button></div>';
  }
  function plotCard(id,p,i){
    const key=id+':'+i,heading='<small>'+(i+1)+'번 전시 자리</small>';
    if(!p)return '<section class="hall-slot"><div>'+heading+'<h3>빈 자리</h3></div>'+
      (transplant.held?button('hall-plant',key,variety(transplant.held)+' 심기'):'')+'</section>';
    const ready=p.growth===1,recorded=p.recordedDay>0;
    const stage=recorded?p.recordedDay+'일째 도감에 기록':ready?'다 자람 · 도감에 남길 수 있어요':'성장 '+percent(p.growth);
    let actions='';
    if(recorded){
      if(clearing===key)actions='<p>도감에 기록을 보관하고 이 포기의 전시를 마칠까요?</p><div class="actions">'+
        button('hall-keep',key,'계속 전시')+button('hall-finish',key,'자리 비우기',true)+'</div>';
      else actions=button('hall-clear',key,'전시 마치기',true);
    }else if(ready)actions=button('hall-record',key,'이 화단의 도감에 남기기');
    else if(p.growth<LIFT_LIMIT)actions=button('hall-lift',key,'다시 운반 화분에 담기',true,!!transplant.held);
    return '<section class="hall-slot"><div>'+heading+'<div class="hall-species">'+art(p)+'<div><h3>'+variety(p)+'</h3><p>'+stage+' · '+p.plantedDay+'일째 정착</p></div></div>'+
      '<p>'+origin(p)+'</p></div>'+actions+'</section>';
  }
  function wing(value){
    const id=wingFrom(value);if(!id)return guide();
    advanceConservatory(state,farm);
    if(clearing&&!clearing.startsWith(id+':'))clearing=null;
    const w=state.wings[id],air=getConditions(farm,id),plan=wingWateringPlan(state,farm,id);
    const water=w.moisture<=SOIL_RULES.minGrowingMoisture?'흙이 말라 생장이 멈췄어요.':'두 자리가 흙의 물기를 나눠 씁니다.';
    const held=transplant.held?entry(transplant.held,'운반 중 · 성장 '+percent(transplant.held.growth)+' · '+origin(transplant.held)):
      w.plots.includes(null)?'<p>어린 포기를 운반 화분에 담아 오면 빈자리에 심을 수 있어요.</p>':'';
    return '<div class="hall-wing"><section class="hall-ground"><span class="hall-biome" data-region="'+id+'" aria-hidden="true"></span><h3>'+WINGS[id].name+'</h3>'+
      '<p>'+REGIONS[id].climate+' · '+air.season+' · '+air.weather+' · '+air.temperature+'°C</p><div class="moisture"><span>흙 수분</span><meter aria-label="화단 공동 뿌리 수분" min="0" max="1" value="'+w.moisture+'"></meter><b>'+percent(w.moisture)+'</b></div>'+
      '<p>'+water+' 유리 지붕 아래로는 빗물이 들어오지 않아요.</p><p>'+sharedWaterRange(plan)+'</p>'+button('hall-dose',id,wateringAdvice(plan)+(plan.recommendedMl?' 주기':''),false,!plan.recommendedMl)+
      '<details><summary>직접 급수</summary>'+button('hall-water',id,'화단 가득 채우기',true,w.moisture>=.98)+'</details></section>'+
      '<div class="hall-slots">'+w.plots.map((p,i)=>plotCard(id,p,i)).join('')+held+'</div></div>';
  }

  function handle(cmd,key,at,{changed,render,hint}){
    if(!buttons.has(cmd))return false;
    const id=wingFrom(at),parts=typeof key==='string'?key.split(':'):[];
    const same=parts[0]===id&&((cmd==='hall-water'||cmd==='hall-dose')?parts.length===1:parts.length===2&&/^[01]$/.test(parts[1]));
    if(!id||!same||farm.regionId!=='highland'){hint('해당 화단 가까이에서 돌볼 수 있어요.');return true;}
    const i=Number(parts[1]);
    if(cmd==='hall-keep'){clearing=null;render();return true;}
    if(cmd==='hall-clear'){
      if(state.wings[id].plots[i]?.recordedDay){clearing=key;render();}
      return true;
    }
    if(cmd==='hall-finish'&&clearing!==key)return true;
    let outcome;
    if(cmd==='hall-plant')outcome=plantExhibit(state,farm,transplant,id,i);
    if(cmd==='hall-water'||cmd==='hall-dose')outcome=waterWing(state,farm,id,cmd==='hall-dose');
    if(cmd==='hall-record')outcome=recordExhibit(state,farm,id,i);
    if(cmd==='hall-lift')outcome=liftExhibit(state,farm,transplant,id,i);
    if(cmd==='hall-finish')outcome=finishExhibit(state,farm,id,i);
    clearing=null;
    if(outcome?.ok)changed('display',cmd==='hall-dose'?'water':cmd.slice(5));
    render();
    if(outcome)hint(outcome.message);
    return true;
  }
  return {guide,wing,catalog,handle};
}
