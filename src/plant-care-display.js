import {escapeText} from './panel-text.js';

export const CARE_GROUPS=[
  {id:'water',label:'수분',icon:'droplet',focus:'soil'},
  {id:'soil',label:'토양',icon:'layers',focus:'soil'},
  {id:'air',label:'공기',icon:'wind',focus:'air'},
  {id:'health',label:'병충해',icon:'bug',focus:'leaf'},
  {id:'nutrients',label:'양분',icon:'sprout',focus:'soil'},
];

export const CARE_TABS=[{id:'overview',label:'요약',icon:'clipboard-list',focus:'plant'},...CARE_GROUPS];

const names={low:'낮음',ok:'적정',high:'높음',mixed:'포기마다 다름'};
const toolIcons={
  water:'droplet',sprinkle:'droplets',drain:'waves',loosen:'shovel',mulch:'layers',compost:'sprout',
  lime:'flask-conical',acidify:'pipette',clean:'brush',rinse:'droplets',shade:'sun',
  screen:'wind',mist:'cloud-rain',vent:'fan',removePests:'bug',pruneSick:'scissors',
  feedN:'flask-conical',feedP:'flask-conical',feedK:'flask-conical',
};
const defaultMetrics={soil:'compaction',water:'moisture',air:'humidity',health:'pests',nutrients:'nitrogen'};

export const glyph=name=>'<i data-care-icon="'+escapeText(name)+'" aria-hidden="true"></i>';
const safe=escapeText;
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const numberFormats=new Map();
export function measure(value,unit='',precision=0){
  if(!Number.isFinite(value))return '—';
  const digits=clamp(Math.round(Number(precision)||0),0,3);
  if(!numberFormats.has(digits))numberFormats.set(digits,new Intl.NumberFormat('ko-KR',{minimumFractionDigits:digits,maximumFractionDigits:digits}));
  const n=numberFormats.get(digits).format(value),suffix=String(unit??'');
  if(suffix==='pH')return 'pH '+n;
  return n+(!suffix||['%','%p','°C','℃','°'].includes(suffix)?suffix:' '+suffix);
}
export function measureRange(low,high,unit='',precision=0){
  const first=measure(low,'',precision);
  return unit==='pH'?'pH '+first+'–'+measure(high,'',precision):first+'–'+measure(high,unit,precision);
}
export function addressKey(a){
  if(!a||typeof a!=='object')return '';
  return Object.keys(a).sort().map(k=>JSON.stringify(k)+':'+JSON.stringify(a[k])).join(',');
}
export function matchesSite(a,b,key=addressKey){
  const x=a?.address??a?.site??a,y=b?.address??b?.site??b;
  if(x===y)return Boolean(x);
  if(a?.key&&b?.key&&a.key===b.key)return true;
  const ka=key(x),kb=key(y);return Boolean(ka)&&ka===kb;
}
export function careGroup(id){return CARE_TABS.find(g=>g.id===id)??CARE_GROUPS[0];}
export function firstMetric(view,groupId,requested){
  const list=view.metrics.filter(m=>m.group===groupId);
  const flagged=view.findings?.map(f=>list.find(m=>m.id===f.metricId)).find(Boolean);
  return list.find(m=>m.id===requested)??flagged??list.find(m=>m.id===defaultMetrics[groupId])??list[0];
}
export const readStatus=id=>names[id]??'관찰';
export const readingLabel=m=>measure(m.value,m.unit,m.precision);
export const toolGlyph=id=>glyph(toolIcons[id]??'hand');
export function targetUnit(rows){
  return rows?.length&&rows.every(r=>['tree','graft'].includes(r.address?.kind??r.kind))?'부위':'포기';
}
export function isGraftedPair(rows){
  if(rows?.length!==2||targetUnit(rows)!=='부위')return false;
  const [a,b]=rows.map(r=>r.address);
  return a.kind!==b.kind&&a.regionId===b.regionId&&a.slot===b.slot;
}
export function targetTitle(view){
  const first=view.targets[0],same=view.targets.every(t=>t.name===first?.name);
  if(!first)return '식물 관리';
  if(isGraftedPair(view.targets))return '원줄기와 접가지';
  if(view.targets.length>1&&targetUnit(view.targets)==='부위')return '과수원 '+view.targets.length+'부위';
  return view.targets.length===1?first.name:same?first.name+' '+view.targets.length+'포기':'식물 '+view.targets.length+'포기';
}
function rangeM(m){
  if(!Number.isFinite(m.low)||!Number.isFinite(m.high))return '';
  if(measure(m.low,'',m.precision)===measure(m.high,'',m.precision))return '';
  return measureRange(m.low,m.high,m.unit,m.precision);
}
export function gauge(m,count,canSample=false){
  if(!m)return '';
  const position=v=>Number.isFinite(v)&&m.max>m.min?clamp(100*(v-m.min)/(m.max-m.min),0,100):0;
  const ideal=m.ideal,range=rangeM(m),target=Array.isArray(ideal)&&ideal.length===2&&ideal[0]<=ideal[1];
  const idealText=target?measureRange(ideal[0],ideal[1],m.unit,m.precision):'';
  const gaugeLabel=m.label+' '+readingLabel(m)+(target?', 적정 '+idealText:'')+(count>1&&range?', 선택 범위 '+range:'');
  return `<div class="care-gauge" data-status="${safe(m.status)}" aria-label="${safe(gaugeLabel)}">
    <div class="care-reading-top"><h3>${safe(m.label)}</h3><span class="care-status">${safe(readStatus(m.status))}</span></div>
    <div class="care-value">${m.unit==='pH'?'<span>pH</span>':''}<strong>${safe(measure(m.value,'',m.precision))}</strong>${m.unit!=='pH'?'<span>'+safe(m.unit??'')+'</span>':''}${count>1?'<small>평균</small>':''}
      ${canSample?`<button type="button" data-care="sample" class="care-sample-launch" aria-label="${safe(m.label+' 현장에서 재기')}">${glyph('pipette')}현장에서 재기</button>`:''}</div>
    <div class="care-scale" aria-hidden="true">
      ${target?`<i class="care-ideal" style="left:${position(ideal[0])}%;width:${Math.max(0,position(ideal[1])-position(ideal[0]))}%"></i>`:''}
      ${count>1&&range?`<i class="care-spread" style="left:${position(m.low)}%;width:${Math.max(0,position(m.high)-position(m.low))}%"></i>`:''}
      <i class="care-needle" style="left:${position(m.value)}%"></i>
    </div>
    <div class="care-scale-caption"><span>${target?'적정 '+safe(idealText):count>1?'공통 적정 범위 없음':''}</span>${count>1&&range?'<span>선택 '+safe(range)+'</span>':''}</div>
  </div>`;
}
export function soilLayers(layers,active){
  if(!active||!layers.length)return '';
  return `<section class="care-layer-picker" aria-label="흙 단면"><div class="care-layer-heading"><strong>흙 단면</strong><span>깊이 ${safe(active.depth.join('–'))} cm</span></div>
    <div role="group" aria-label="관찰할 깊이">${layers.map(layer=>`<button type="button" data-care="soil-layer" data-id="${safe(layer.id)}" aria-pressed="${active.id===layer.id}" aria-label="${safe(layer.label)}" aria-description="${safe(layer.depth.join('–')+' cm · '+layer.description)}" title="${safe(layer.description)}"><span>${safe(layer.label)}</span><small aria-hidden="true">${safe(layer.depth.join('–'))} cm</small></button>`).join('')}</div></section>`;
}
export function waterTransit(targets){
  const layers=targets.map(t=>t.infiltration).filter(Boolean);
  const shared=layers.find(flow=>Number.isFinite(flow.sharedPending));
  const flowing=layers.filter(flow=>flow.pending>0&&flow.duration>0);
  if(!shared&&!flowing.length)return '';
  const water=shared?shared.sharedPending:flowing.reduce((sum,v)=>sum+v.pending,0)/flowing.length;
  const seconds=Math.ceil(shared?shared.sharedDuration:Math.max(...flowing.map(v=>v.duration)));
  if(!(water>0&&seconds>0))return '';
  const label=shared?'풋거름 밭 공동 수분':targets.length>1?flowing.length+targetUnit(targets)+' 평균':'남은 수분';
  return `<div class="care-transit">${glyph('droplets')}<span>겉흙의 물이 뿌리로 스며드는 중 <b>약 ${safe(seconds)}초</b><small>${safe(label)} +${safe(measure(water,'',1))}%p</small></span></div>`;
}
export function changedReadings(changes,primary){
  if(!Array.isArray(changes))return [];
  const meaningful=changes.filter(c=>Number.isFinite(c.before)&&Number.isFinite(c.after)&&(measure(c.before,'',c.precision)!==measure(c.after,'',c.precision)||['Low','High'].some(k=>Number.isFinite(c['before'+k])&&Number.isFinite(c['after'+k])&&measure(c['before'+k],'',c.precision)!==measure(c['after'+k],'',c.precision))));
  return meaningful.filter(c=>c.id===primary).concat(meaningful.filter(c=>c.id!==primary));
}
export function changeRow(c,withRange=false){
  const before=measure(c.before,c.unit,c.precision),after=measure(c.after,c.unit,c.precision);
  const hasSpread=withRange===true&&[c.beforeLow,c.beforeHigh,c.afterLow,c.afterHigh].every(Number.isFinite)&&(c.beforeLow!==c.beforeHigh||c.afterLow!==c.afterHigh);
  const spread=hasSpread?measureRange(c.beforeLow,c.beforeHigh,c.unit,c.precision)+' → '+measureRange(c.afterLow,c.afterHigh,c.unit,c.precision):'';
  return `<li><span>${safe(c.label)}${hasSpread?'<small class="care-change-range">포기별 '+safe(spread)+'</small>':''}</span><span aria-label="${safe(before+'에서 '+after+'로')}"><small>${safe(before)}</small>${glyph('arrow-right')}<b>${safe(after)}</b></span></li>`;
}
export function doseOptions(action,selected,current,doseUnit='포기'){
  return `<fieldset class="care-dose"><legend>${action.settings?'설치 단계':safe(doseUnit)+'당 작업량'}${current?' · '+safe(current):''}</legend><div>${action.doses.map((dose,i)=>`<label>
    <input type="radio" name="care-dose" value="${i}" ${dose.value===selected?'checked':''}><span>${safe(dose.label)}</span></label>`).join('')}</div></fieldset>`;
}
