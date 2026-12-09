import {careAddress,careSiteLabel,careVarietyName} from './care-sites.js';
import {waterLayerLabels} from './plant-care-water.js';
import {escapeText} from './panel-text.js';

export function harvestsForSite(ctx,scope){
  return (ctx.farm.plantCare?.harvests??[]).map((row,index)=>({row,index})).filter(({row})=>
    !scope||row.key===scope||row.plants.some(plant=>plant.key===scope||plant.originKey===scope)).reverse();
}
const number=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:1});
const show=(n,unit)=>Number.isFinite(n)?number.format(n)+unit:'측정 없음';
const field=(term,reading)=>'<div><dt>'+term+'</dt><dd>'+reading+'</dd></div>';

function plantHistory(ctx,plant,when,open){
  const label=careSiteLabel(ctx,plant.key),origin=careSiteLabel(ctx,plant.originKey),start=when(plant.since),end=when(plant.lastAt);
  const timing=start===end?start:start+' ~ '+end;
  const water=waterLayerLabels(careAddress(plant.key).kind).root;
  const readings=field('관측한 '+water,show(plant.rootMin,'%')+' ~ '+show(plant.rootMax,'%'))+
    field('건조 / 과습',plant.dry+'회 / '+plant.wet+'회')+field('세 양분 모두 적정',plant.balanced+'회')+
    field('처음과 마지막 병반',show(plant.diseaseFirst,'점')+' → '+show(plant.diseaseAfterLast,'점'));
  const final=plant.final;
  return '<details class="care-yield-plant"'+(open?' open':'')+'><summary>'+escapeText(label)+'</summary><p>'+
    escapeText(timing)+' · 손질 '+plant.actions+'번 · 측정 시점 '+plant.observations+'회</p>'+
    (plant.originKey!==plant.key?'<p>처음 돌본 자리 · '+escapeText(origin)+'</p>':'')+
    '<dl>'+readings+'</dl>'+(final?'<h4>수확할 때</h4><dl>'+
      [[water,final.moisture,'%'],['병반',final.disease,'점'],['질소',final.nitrogen,'점'],
        ['인',final.phosphorus,'점'],['칼륨',final.potassium,'점']].filter(([,v])=>Number.isFinite(v)).map(([k,v,u])=>field(k,show(v,u))).join('')+'</dl>':'')+'</details>';
}
const yieldBonuses={trellis:'지지대',pollination:'꽃가루받이',pruning:'가지 다듬기'};
function yieldSources(row,unit){
  if(!row.bonuses)return '';
  const bonuses=Object.entries(yieldBonuses).filter(([id])=>row.bonuses[id]>0);
  const base=row.quantity-bonuses.reduce((sum,[id])=>sum+row.bonuses[id],0);
  const sources=['기본 '+number.format(base)+unit,...bonuses.map(([id,label])=>label+' +'+number.format(row.bonuses[id])+unit)];
  return '<p>'+escapeText(sources.join(' · '))+'</p>';
}
export function harvestCards(ctx,records,selected,{when,place}){
  if(!records.length)return '<p>손질한 작물을 수확하면 그때의 수량과 관측 기록을 여기서 볼 수 있습니다.</p>';
  return '<div class="care-log">'+records.map(({row,index})=>{
    const address=careAddress(row.key),label=careSiteLabel(ctx,row.key),name=careVarietyName(row.cropId,row.varietyId)??'작물';
    const open=index===selected,where=address?place(address)+' · '+label:label;
    const unit=row.cropId==='rice'?'단':'개',amount=number.format(row.quantity)+unit;
    return '<article class="care-log-entry"><button class="care-log-heading" type="button" data-cmd="care-yield-toggle" data-id="'+index+
      '" aria-expanded="'+open+'"><span><small>'+escapeText(when(row.at)+' · '+where)+'</small><b>'+
      escapeText(name)+' '+amount+' 수확</b></span><span class="care-log-toggle-mark" aria-hidden="true"></span></button>'+
      (open?'<section>'+yieldSources(row,unit)+'<p>수확 전 돌본 '+row.plants.length+'자리의 실제 측정 기록입니다.</p>'+
        row.plants.map((plant,i)=>plantHistory(ctx,plant,when,i===0&&row.plants.length===1)).join('')+'</section>':'')+'</article>';
  }).join('')+'</div>';
}
