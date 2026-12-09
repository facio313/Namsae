import {CROPS} from './farm.js';
import {PLACES} from './fieldwork.js';
import {specimenImage} from './specimen-image.js';
import {wateringAdvice} from './watering-dose.js';
import {
  BORDER_FLOWERS,buyBorderSeedling,plantBorder,waterBorder,liftBorder,
  getBorders,getPollination,borderWateringPlan
} from './flower-borders.js';

function action(label,cmd,id,disabled=false) {
  return `<button class="action alt" data-cmd="flower-${cmd}" data-id="${id}" ${disabled?'disabled':''}>${label}</button>`;
}
function flowerImage(id) {
  return `<img class="note-pic" src="${specimenImage(id)}" width="48" height="48" alt="">`;
}
export function flowerPanel(borders,farm) {
  function render(b,c) {
    const garden=getBorders(borders,farm),local=Object.values(BORDER_FLOWERS).find(f=>f.regionId===farm.regionId);
    const patch=garden[b],current=patch?BORDER_FLOWERS[patch.flowerId]:null;
    const cell=farm.regions[farm.regionId].beds[b][c];
    let cropLine='';
    if(cell.cropId==='strawberry'||cell.cropId==='pumpkin'){
      const pollen=getPollination(borders,farm,b,c);
      cropLine=pollen.ready
        ? `<p>${CROPS[cell.cropId].name}에 꽃가루가 닿았어요. 수확할 때 열매 하나를 더 얻습니다.</p>`
        : patch?`<p>이 칸의 꽃가루받이 ${Math.min(100,Math.floor(100*pollen.seconds/pollen.target))}%</p>`:'';
    }
    const known=Object.values(BORDER_FLOWERS).filter(s=>borders.discovered[s.id]);
    const stock=known.map(s=>{
      const qty=borders.seedlings[s.id];
      const plantLabel=current?(current.id===s.id?'자라는 중':'바꿔 심기'):'화단에 심기';
      return `<div class="entry" style="flex-wrap:wrap"><div class="entry-body" style="display:flex;align-items:center;gap:8px;flex-basis:110px">${flowerImage(s.id)}
        <div><strong>${s.name}</strong><small>모종 ${qty}포기</small></div></div><div class="actions">
        ${action(s.price+' 동전 · 모종','buy',s.id+'-'+borders.purchaseRevision,farm.coins<s.price)}
        ${action(plantLabel,'plant',s.id,!qty||current?.id===s.id)}</div></div>`;
    }).join('');
    const plan=patch&&borderWateringPlan(borders,farm,farm.regionId,b);
    const state=patch?`<div class="entry"><div class="entry-body"><strong>${current.name} · ${patch.stageName}</strong><small>성장 ${Math.round(100*patch.growth)}% · 공동 뿌리 수분 ${Math.round(100*patch.moisture)}%</small></div>
      <div class="actions"><button type="button" class="action" data-cmd="care-open-border">꽃 한 뿌리 확대 돌보기</button>${action(wateringAdvice(plan)+(plan.recommendedMl?' 주기':''),'dose',b,!plan.recommendedMl)}${action('모종 회수','lift',b)}</div></div>
      <details><summary>직접 급수</summary>${action('꽃화단 가득 채우기','water',b,patch.moisture>=.98)}</details>`:'';
    const discovery=local&&!borders.discovered[local.id]
      ?`<div class="entry">${flowerImage(local.id)}<p>${PLACES[local.habitatId].name}에서 ${local.name} 모종 한 포기를 받을 수 있어요.</p></div>
        <button class="action alt" data-cmd="walk-landmark" data-id="${local.habitatId}">모종을 찾으러 걷기</button>`:'';
    return `<section class="specimen flower-care" tabindex="-1"><h3>가장자리 화단</h3>
      <p>상자 가장자리에 꽃을 심으면 벌과 나비가 찾아옵니다. 꽃이 핀 날에는 곁에서 자라는 딸기와 단호박에 꽃가루를 옮깁니다.</p>${state}${cropLine}${stock}${discovery}</section>`;
  }
  function handle(cmd,id,bed,{hint,changed,refresh}) {
    if(!cmd.startsWith('flower-') || !Number.isInteger(bed))return false;
    let result;
    if(cmd==='flower-buy'){
      const [flower,revision]=id.split('-');
      result=buyBorderSeedling(borders,farm,flower,Number(revision));
    }
    if(cmd==='flower-plant')result=plantBorder(borders,farm,bed,id);
    if(cmd==='flower-water'||cmd==='flower-dose')result=waterBorder(borders,farm,bed,cmd==='flower-dose');
    if(cmd==='flower-lift')result=liftBorder(borders,farm,bed);
    if(!result)return false;
    if(result.ok)changed('border',cmd==='flower-dose'?'water':cmd.slice(7));
    refresh();hint(result.message);return true;
  }
  return {render,handle};
}
