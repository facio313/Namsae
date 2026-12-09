import {escapeText as safe} from './panel-text.js';
import {rankPlants} from './plant-care-inspection.js';
import {CARE_GROUPS,firstMetric,glyph,measure,measureRange,readingLabel,readStatus,targetUnit} from './plant-care-display.js';

// Some plants share a crop model across sites, but fruit trees, rice and
// the two island gardens use variety-specific specimen illustrations.
export function careSpecimenKey(targets){
  const plant=targets[0];
  if(!plant||plant.address.kind==='cover'||targets.some(t=>t.cropId!==plant.cropId||t.varietyId!==plant.varietyId))return '';
  if(['tree','graft','rice','mist','island','case','potato','olive'].includes(plant.address.kind)){
    return plant.cropId+'-'+plant.varietyId;
  }
  return ['early','heirloom'].includes(plant.varietyId)?plant.cropId+'-'+plant.varietyId:plant.cropId;
}

export function overviewGrowthLabel(view){
  const {targets}=view;
  if(!targets.length)return '';
  const first=targets[0];
  if(targets.some(t=>t.address.kind!==first.address.kind)){
    const varieties=new Set(targets.map(t=>t.cropId+'/'+t.varietyId));
    return varieties.size+'개 품종';
  }
  const stages=targets.map(t=>t.development?.stageName??t.propagation?.stageName??t.pollination?.stageName);
  if(stages.every(Boolean)){
    const different=new Set(stages);
    return different.size===1?stages[0]:'생육 단계 '+different.size+'가지';
  }
  if(!targets.every(t=>Number.isFinite(t.growth)))return '';
  const percents=targets.map(t=>t.growth>=1?100:Math.min(99,Math.round(100*t.growth)));
  const low=Math.min(...percents),high=Math.max(...percents);
  return '생장 '+(low===high?low:low+'–'+high)+'%';
}

function summaryValue(metric,count){
  const {low,high,unit,precision}=metric;
  if(count>1&&measure(low,unit,precision)!==measure(high,unit,precision)){
    return measureRange(low,high,unit,precision);
  }
  return readingLabel(metric);
}

function representative(view,group){
  const preferred=firstMetric(view,group.id);
  if(preferred?.status==='ok'){
    return view.metrics.find(m=>m.group===group.id&&m.status!=='ok')??preferred;
  }
  return preferred;
}

function stateRow(group,metric,targets){
  const mixed=metric.status==='mixed',state=mixed?targetUnit(targets)+'별 차이':readStatus(metric.status);
  return `<button type="button" class="care-overview-row" data-care="overview-metric" data-group="${group.id}" data-id="${safe(metric.id)}" data-tone="${metric.status==='ok'?'calm':'attention'}">
    <span class="care-overview-symbol" aria-hidden="true">${glyph(group.icon)}</span><span class="care-overview-label"><strong>${safe(group.label)}</strong><small>${safe(metric.label)} ${safe(summaryValue(metric,targets.length))}</small></span>
    <span class="care-overview-state">${safe(state)}</span>${glyph('chevron-right')}
  </button>`;
}

function priorityReading(view){
  const finding=view.findings?.[0];
  const metric=view.metrics.find(m=>m.id===finding?.metricId)??view.metrics.find(m=>m.status!=='ok');
  if(!metric){
    return {title:'지금은 편안해요',evidence:'모든 측정값이 적정해요'};
  }
  const group=CARE_GROUPS.find(g=>g.id===metric.group),unit=targetUnit(view.targets);
  const affected=rankPlants(view,metric,'deviation').filter(sample=>sample.deviation>0);
  const sample=affected.find(sample=>sample.row.key===finding?.targetKey)??affected[0];
  const label=metric.id==='ph'?'토양 산도':metric.label.split(' · ').at(-1);
  const subject=(label.charCodeAt(label.length-1)-0xac00)%28?'이':'가';
  const title=metric.status==='mixed'?`${label} 상태가 ${unit}마다 달라요`:
    label+subject+(metric.status==='high'?' 높아요':' 낮아요');
  const prefix=view.targets.length>1?`${view.targets.length}${unit} 중 ${affected.length}${unit}가 적정 범위를 벗어났어요. `:'';
  let evidence='';
  if(sample){
    const {row,value,ideal:[low,high]}=sample;
    let digits=metric.precision;
    const bound=value<low?low:high;
    while(digits<3&&measure(value,'',digits)===measure(bound,'',digits))digits++;
    const duplicateName=view.targets.some(t=>t.key!==row.key&&t.name===row.name);
    const source=view.targets.length>1?(duplicateName?row.label:row.name):'현재';
    const amount=measure(value,metric.unit,digits)===measure(bound,metric.unit,digits)?
      measure(bound,metric.unit,metric.precision)+(value<bound?' 미만':' 초과'):measure(value,metric.unit,digits);
    evidence=source+' '+amount+' · 적정 '+measureRange(low,high,metric.unit,metric.precision);
  }
  const thirsty=metric.id==='moisture'&&metric.status==='low'&&view.targets.length===1;
  return {title:thirsty?'목이 말라요':title,evidence:[thirsty?title:'',prefix+evidence].filter(Boolean).join(' · '),group,metric};
}

export function careOverview(view){
  if(!view.targets.length||!view.metrics.length)return '';
  const {title,evidence,group,metric}=priorityReading(view);
  const rows=CARE_GROUPS.map(group=>{
    const metric=representative(view,group);
    return metric?stateRow(group,metric,view.targets):'';
  }).join('');
  const primary=metric?`<button type="button" class="care-overview-cta" data-care="overview-metric" data-id="${safe(metric.id)}">${safe(group.label)} 돌보기${glyph('arrow-right')}</button>`:'';
  return `<section class="care-overview" aria-label="돌봄 요약">
    <div class="care-overview-lead" data-tone="${metric?'attention':'calm'}">
      <div class="care-overview-reading"><h3>${glyph(group?.icon??'check')} ${safe(title)}</h3><p>${safe(evidence)}</p></div>${primary}</div>
    <details class="care-overview-more" data-care-disclosure="all-readings"><summary>전체 상태 보기${glyph('chevron-down')}</summary>
      ${view.placeLabel?'<small>'+safe(view.placeLabel)+'</small>':''}<div class="care-overview-list">${rows}</div>
    </details></section>`;
}
