import {escapeText as safe} from './panel-text.js';
import {measure} from './plant-care-display.js';

const percent=value=>measure(value*100,'%',Number.isInteger(value*100)?0:1);
const progressLabel=p=>p.kind==='runner'?'번식컵 뿌리내림':'모종 생장';
export function propagationLimit(p,progress){
  if(!p||!Number.isFinite(progress)||progress<p.limit)return '';
  return p.kind==='runner'?'이 번식컵의 뿌리내림이 끝났습니다. 떼어 내면 생장 '+percent(p.transplantGrowth)+'인 딸기 묘가 됩니다.':
    '상자에서는 '+percent(p.limit)+'까지 자랍니다. 다음 성장은 옮겨 심은 자리에서 이어집니다.';
}
function guidance(p){
  if(p.kind==='runner')return '뿌리내림이 '+percent(p.liftAt)+'에 이르면 어미에서 분리해 생장 '+percent(p.transplantGrowth)+'인 딸기 모종으로 옮깁니다.';
  return '상자에서는 '+percent(p.limit)+'까지 자랍니다. '+percent(p.liftAt)+'부터 모종의 생장도를 그대로 유지해 옮길 수 있습니다.';
}
export function propagationObservation(view,located=''){
  const source=view.targets.filter(t=>t.propagation);
  if(!source.length)return '';
  const active=source.find(t=>t.key===located);
  if(located&&!active&&view.targets.some(t=>t.key===located))return '';
  const rows=active?[active]:source,first=rows[0].propagation;
  const label=rows.length===1?progressLabel(first)+' '+percent(first.progress)+' · '+first.stageName:'육묘상자 모종 생장 · '+rows.length+'포기';
  const entries=view.targets.length>1?'<ul>'+rows.map(row=>'<li><span>'+safe(row.label+' · '+row.name)+'</span><b>'+safe(percent(row.propagation.progress)+' · '+row.propagation.stageName)+'</b></li>').join('')+'</ul>':'';
  return '<details class="care-climate" data-care-disclosure="propagation"><summary>'+safe(label)+'</summary>'+entries+'<p>'+safe(guidance(first))+'</p></details>';
}
export function propagationForecast(point,targetKey,metricId){
  if(!['growth','runnerRoots'].includes(metricId))return '';
  const subset=rows=>(rows??[]).filter(t=>(!targetKey||t.key===targetKey)&&Number.isFinite(t[metricId]));
  const after=subset(point.treatedByTarget),before=subset(point.untreatedByTarget);
  if(!after.length)return '';
  const total=point.treatedByTarget.length;
  const coverage=!targetKey&&after.length<total?'선택 '+total+'포기 중 '+after.length+'포기의 '+(after.length===1?'예측값입니다.':'평균입니다.') : '';
  if(after.length!==1||before.length!==1||!after[0].propagation||!before[0].propagation)return coverage?'<p class="care-rate-note">'+safe(coverage)+'</p>':'';
  const a=before[0].propagation,b=after[0].propagation;
  const status=a.stage===b.stage?'두 경우 모두 '+b.stageName+'입니다.':'그대로 두면 '+a.stageName+', 손질하면 '+b.stageName+'입니다.';
  return '<p class="care-rate-note">'+safe([coverage,status,guidance(b)].filter(Boolean).join(' '))+'</p>';
}
