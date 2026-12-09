import {escapeText as safe} from './panel-text.js';
import {REGIONS} from './garden-weather.js';
import {WINGS} from './conservatory-layout.js';
import {underBedRoof} from './plant-care-water.js';
import {propagationLimit} from './plant-care-propagation-ui.js';
import {GREENHOUSE_PRICE} from './greenhouse.js';
import {glyph,measure,measureRange,targetUnit} from './plant-care-display.js';

const risingConcerns=new Set(['salinity','pollution','compaction','pests','disease','pestRisk','diseaseRisk']);
export function recommendedOrder(metric){
  return metric.status==='high'||risingConcerns.has(metric.id)?'high':'low';
}
export function rankPlants(view,metric,order){
  const rated=view.targets.map((row,i)=>{
    const value=row.readings?.[metric.id],ideal=metric.ideals?.[i];
    const deviation=Number.isFinite(value)&&ideal?Math.max(ideal[0]-value,0,value-ideal[1]):0;
    return {row,i,value,ideal,deviation};
  });
  return rated.sort((a,b)=>{
    if(!Number.isFinite(a.value)||!Number.isFinite(b.value))return Number(Number.isFinite(b.value))-Number(Number.isFinite(a.value))||a.i-b.i;
    const diff=order==='deviation'?b.deviation-a.deviation:order==='high'?b.value-a.value:a.value-b.value;
    return diff||a.i-b.i;
  });
}
export function rankedReadings(view,metric,sort,located,canLocate){
  if(view.targets.length<2)return '';
  const order=sort??recommendedOrder(metric),list=rankPlants(view,metric,order),unit=targetUnit(view.targets);
  const auto=rankPlants(view,metric,recommendedOrder(metric))[0];
  const dry=['moisture','surfaceMoisture'].includes(metric.id);
  const extreme=(recommendedOrder(metric)==='high'?'가장 높은 ':dry?'가장 마른 ':'가장 낮은 ')+unit;
  const quick=canLocate&&metric.low!==metric.high?`<button type="button" class="care-quick-locate" data-care="locate" data-id="${auto.i}" aria-label="${safe(extreme+' 현장에서 찾기, '+auto.row.name+', '+auto.row.label)}">${glyph('crosshair')}${extreme} 찾기 <b>${safe(measure(auto.value,metric.unit,metric.precision))}</b></button>`:'';
  return `${quick}<details class="care-by-plant" data-care-disclosure="measure"><summary>${unit}별 측정 <span>${view.targets.length}</span></summary>
    <label class="care-sort">${unit} 순서<select name="care-rank">${[['low','낮은 값부터'],['high','높은 값부터'],['deviation','적정에서 먼 순']].map(([id,title])=>`<option value="${id}" ${order===id?'selected':''}>${title}</option>`).join('')}</select></label>
    <ul>${list.map(({row,i,value,ideal})=>{
      const idealText=ideal?'적정 '+measureRange(ideal[0],ideal[1],metric.unit,metric.precision):'';
      const current=row.key===located;
      return `<li${current?' class="is-located"':''}><button type="button" class="care-ranked-plant" ${current?'aria-current="location"':''} data-care="${canLocate?'locate':'single-target'}" data-id="${i}" aria-label="${safe(row.label+' '+row.name+' '+measure(value,metric.unit,metric.precision)+(canLocate?' 위치 보기':' 한 '+unit+' 선택'))}">
        <span><b>${safe(row.name)}</b><small>${safe(row.label??'')}</small></span><span><b>${safe(measure(value,metric.unit,metric.precision))}</b><small>${safe(idealText)}</small></span>${glyph(canLocate?'crosshair':'chevron-right')}</button>
        ${current?`<button type="button" class="care-only" data-care="single-target" data-id="${i}">이 ${unit}만 선택</button>`:''}</li>`;
    }).join('')}</ul></details>`;
}
export function diagnosis(view,finding){
  if(!finding?.cause)return '';
  const facts=(finding.evidence??[]).map(e=>{
    const metric=view.metrics.find(m=>m.id===e.metricId);
    return '<li><span>'+safe(e.label)+'</span><b>'+safe(measure(e.value,e.unit,metric?.precision))+'</b></li>';
  }).join('');
  const pos=view.targets.findIndex(t=>t.key===finding.targetKey),specific=view.targets.length>1&&pos>=0;
  const title=specific?'원인과 근거 · '+(finding.affectedKeys?.length??1)+targetUnit(view.targets):'원인과 근거';
  return `<details class="care-diagnosis" data-care-disclosure="cause-${safe(finding.metricId)}"><summary>${safe(title)}</summary>
    ${specific?`<button type="button" class="care-quick-locate" data-care="locate" data-id="${pos}">${glyph('crosshair')}${safe(view.targets[pos].label)} · ${safe(finding.targetName)}</button>`:''}
    <p>${safe(finding.cause)}</p>${facts?'<ul>'+facts+'</ul>':''}
    ${finding.actionReason?'<p class="care-reason">'+safe(finding.actionReason)+'</p>':''}</details>`;
}

const nutritionNames={nitrogen:'질소',phosphorus:'인',potassium:'칼륨'};
export function nutrientResponse(view,result,when,metricId){
  if(when==='history'&&!Object.hasOwn(nutritionNames,metricId))return '';
  const raw=when==='history'?view.targets:result?.affectedTargets??[];
  const rows=raw.map(t=>({plant:t,notes:Object.entries(t.nutrition??{}).filter(([id,n])=>Object.hasOwn(nutritionNames,id)&&
    (!metricId||id===metricId)&&Number.isFinite(n.before)&&Number.isFinite(n.after)&&Number.isFinite(n.growth)&&Number.isFinite(n.rateChange))})).filter(row=>row.notes.length);
  if(!rows.length)return '';
  const title=when==='history'?'직전 양분 손질':when==='estimate'?'양분별 예상 생장 반응':'양분별 실제 생장 반응';
  const entries=rows.map(({plant,notes})=>{
    const propagation=plant.propagation??view.targets.find(t=>t.key===plant.key)?.propagation;
    const limit=propagationLimit(propagation,Math.max(...notes.map(([,n])=>n.growth)));
    const readings=notes.map(([id,n])=>{
      const sign=n.rateChange>=.005?'+':n.rateChange<=-.005?'−':'',pct=sign+measure(Math.abs(n.rateChange),'%p',2);
      const ideal=n.ideal?' · 적정 '+measureRange(n.ideal[0],n.ideal[1],'점',0):'';
      const phase=[n.phaseLabel,(n.growthLabel??'생장')+' '+measure(100*n.growth,'%')].filter(Boolean).join(' · ');
      return '<div><dt>'+nutritionNames[id]+' · '+safe(phase)+'</dt><dd>'+safe(measure(n.before,'',1)+' → '+measure(n.after,'점',1)+ideal)+'</dd><dd>생장 배율 <b>'+safe(pct)+'</b></dd></div>';
    }).join('');
    return `<li><strong>${safe(plant.name)}<small>${safe(plant.label)}</small></strong><dl>${readings}</dl>${limit?'<p>'+safe(limit)+'</p>':''}</li>`;
  }).join('');
  return `<details class="care-nutrient-response" data-care-disclosure="nutrition-${safe(when)}"><summary>${title}</summary><p>같은 양이라도 품종과 생장 단계에 따라 양분 효과가 달라집니다. 배율이 90%에서 91%가 되면 +1%p입니다.</p><ul>${entries}</ul></details>`;
}
export function mistRootContext(view,canWalk=false){
  const row=view.targets[0],roots=row?.mistRoots;
  if(!roots||view.targets.length!==1)return '';
  const ids=['moisture','waterlogging','rootGrowth'];
  const drain=canWalk?'<button type="button" class="care-workbench-link" data-care="mist-drain">'+glyph('waves')+'<span>숲 배수 수문으로 걷기</span>'+glyph('chevron-right')+'</button>':'';
  const values=ids.map(id=>{
    const m=view.metrics.find(item=>item.id===id),v=id==='moisture'?row.readings?.moisture:roots[id];
    if(!m||!Number.isFinite(v))return '';
    return '<li><span>'+safe(m.label)+'</span><b>'+safe(measure(v,m.unit,m.precision))+'</b></li>';
  }).join('');
  return '<details class="care-diagnosis" data-care-disclosure="mist-roots"><summary>뿌리에 쌓인 과습'+(roots.trendLabel?' · '+safe(roots.trendLabel):'')+'</summary>'+
    '<p>숲 두둑이 함께 쓰는 수문 · '+safe(roots.drainLabel)+'<br>과습이 생장에 미치는 영향은 뿌리 수분이 바뀐 뒤에도 남을 수 있습니다.</p><ul>'+values+'</ul>'+drain+'</details>';
}

export function islandWaterContext(view,canWalk=false,short=false){
  const water=view.islandWater;
  if(!water)return '';
  const link=canWalk?'<button type="button" class="care-workbench-link" data-care="isle-net">'+glyph('droplets')+'<span>안개 그물로 물 받으러 가기</span>'+glyph('chevron-right')+'</button>':'';
  const detail='<p>그물 '+water.dew.toFixed(1)+'바가지 · 지금 물통으로 옮길 수 있는 양 '+water.collectable+'바가지</p>'+link;
  return short?detail:'<details class="care-diagnosis" data-care-disclosure="island-water"><summary>섬 물통 · '+water.tank+'/'+water.capacity+'바가지</summary>'+detail+'</details>';
}

export function sharedWaterLabel(rows){
  if(rows?.length&&rows.every(r=>r.kind==='water'&&r.address?.kind==='rice'))return '공동 논 수위';
  if(rows?.length&&rows.every(r=>['water','infiltration'].includes(r.kind)&&r.address?.kind==='border'))return '공동 꽃화단 수분';
  if(rows?.length&&rows.every(r=>['water','infiltration'].includes(r.kind)&&r.address?.kind==='hall'))return '같은 전시 화단의 수분';
  if(rows?.length&&rows.every(r=>['water','infiltration'].includes(r.kind)&&r.address?.kind==='cover'))return '풋거름 밭 공동 수분';
  if(targetUnit(rows)==='부위'){
    if(rows.every(r=>r.kind==='soil'))return '같은 나무의 흙';
    if(rows.every(r=>r.kind==='water'||r.kind==='infiltration'))return '같은 나무의 수분';
    return '같은 나무의 뿌리';
  }
  return '';
}
export function applicationFootprint(result){
  const n=result?.applicationUnits;
  if(!Number.isInteger(n)||n<1||result.affected<2)return '';
  if(result.unitKind==='soil')return '뿌리 흙 '+n+'곳';
  if(result.unitKind==='plant')return '부위별 손질 '+n+'회';
  return '';
}
export function sharedChanges(result){
  const rows=result?.sharedEffects;
  if(!rows?.length)return !rows&&result?.shared?'<p class="care-terms">'+safe(result.shared.trim())+'</p>':'';
  const labels={soil:'같은 흙이 바뀜',water:'수분도 바뀜',infiltration:'뿌리에 함께 스며듦'};
  const external=rows.filter(r=>!r.selected).length;
  const counts=[rows.length-external?'선택 안 '+(rows.length-external)+'곳':'',external?'선택 밖 '+external+'곳':''].filter(Boolean).join(' · ');
  const items=list=>list.map(r=>'<li><span>'+safe(r.label)+' · '+safe(r.name)+'</span><b>'+safe(labels[r.kind]??'함께 변함')+'</b></li>').join('');
  const subject=sharedWaterLabel(rows)||'공유 흙·수분';
  const tail=rows.length>6?`<details data-care-disclosure="shared-list"><summary>나머지 ${rows.length-6}곳의 자리</summary><ul>${items(rows.slice(6))}</ul></details>`:'';
  return `<details class="care-shared" data-care-disclosure="shared"><summary>${subject} · ${counts}에도 영향</summary><ul>${items(rows.slice(0,6))}</ul>${tail}</details>`;
}
function conditionReading(row,metric,direction){
  const precision=metric.precision??0,unit=metric.unit;
  const text=measure(row.reading,unit,precision);
  const below=direction==='below',bound=row.ideal?.[below?0:1];
  if(!Number.isFinite(bound)||!(below?row.reading<bound:row.reading>bound)||text!==measure(bound,unit,precision))return {text,precision};
  const finer=measure(row.reading,unit,precision+1);
  return finer===measure(bound,unit,precision+1)
    ?{text:text+(below?' 미만':' 초과'),precision}
    :{text:finer,precision:precision+1};
}
export function scopeControl(view,action,scope,quote){
  if(view.targets.length<2||!action.scopeRule)return '';
  const rule=action.scopeRule,metric=view.metrics.find(m=>m.id===rule.metricId),primary=view.metrics.find(m=>m.id===action.metricId);
  const applied=quote?.affectedTargets??[],excluded=quote?.excludedTargets??[],rows=[...applied,...excluded];
  const needed=rows.filter(r=>rule.direction==='below'?r.delta<0:r.delta>0).length;
  const unit=targetUnit(view.targets),label=(rule.direction==='below'?'부족한 ':'높은 ')+unit+'만';
  const summary=scope==='needed'?label+' · '+applied.length+unit:'선택 전체 · '+view.targets.length+unit;
  const cap=[];
  if(scope==='needed'&&quote?.maxCost>quote.cost)cap.push('전체 최대 '+quote.maxCost+'코인 → '+quote.cost+'코인');
  if(scope==='needed'&&quote?.maxWaterCost>quote.waterCost)cap.push('안개물 전체 최대 '+quote.maxWaterCost+'바가지 → '+quote.waterCost+'바가지');
  return `<details class="care-scope-rule" data-care-disclosure="treatment"><summary><span>처리 범위</span><b>${safe(summary)}</b></summary>
    <div class="care-scope-options" role="group" aria-label="직접 처리할 조건">${[['all','선택 전체'],['needed',label+' ('+needed+')']].map(([id,title])=>`<button type="button" data-care="condition" data-id="${id}" aria-pressed="${scope===id}">${safe(title)}</button>`).join('')}</div>
    <p>${safe(rule.label)}</p>${cap.length?'<p>'+safe(cap.join(' · '))+'</p>':''}
    <ul>${rows.map(r=>{
      const peer=quote.sharedEffects?.some(s=>s.key===r.key);
      const status=r.reason==='apply'?'처리':peer?'공유 영향':r.reason==='outside-rule'?'조건 밖':'변화 없음';
      const range=r.ideal&&metric?' · 적정 '+measureRange(r.ideal[0],r.ideal[1],metric.unit,metric.precision):'';
      const criterion=metric?conditionReading(r,metric,rule.direction):null;
      const criterionIsPrimary=criterion&&rule.metricId===action.metricId;
      const projected=primary&&Number.isFinite(r.primaryBefore)&&Number.isFinite(r.primaryAfter)?'<small>'+safe(primary.label+' '+(criterionIsPrimary?criterion.text:measure(r.primaryBefore,primary.unit,primary.precision))+' → '+measure(r.primaryAfter,primary.unit,criterionIsPrimary?criterion.precision:primary.precision))+'</small>':'';
      return '<li><span>'+safe(r.label)+' · '+safe(r.name)+'<small>'+safe(criterionIsPrimary&&projected?range.replace(' · ',''):criterion?criterion.text+range:'')+'</small>'+projected+'</span><b>'+status+'</b></li>';
    }).join('')}</ul></details>`;
}

export function perPlantResult(result,metric,estimate=false){
  const affected=result.affectedTargets??[],excluded=result.excludedTargets??[],rows=[...affected,...excluded];
  if(rows.length<2||!metric)return '';
  const data=rows.filter(r=>Number.isFinite(r.primaryBefore)&&Number.isFinite(r.primaryAfter));
  if(!data.length)return '';
  return `<details class="care-target-results" data-care-disclosure="actual-targets"><summary>${targetUnit(rows)}별 ${estimate?'예상':'실제'} ${safe(metric.label)}</summary><ul>${data.map(r=>{
    const before=measure(r.primaryBefore,metric.unit,metric.precision),after=measure(r.primaryAfter,metric.unit,metric.precision);
    const shared=result.sharedEffects?.some(s=>s.key===r.key),status=affected.includes(r)?'직접 손질':shared?'공유 영향':'제외';
    return `<li><span>${safe(r.label)}<small>${safe(r.name)} · ${status}</small></span><b>${safe(before+' → '+after)}</b></li>`;
  }).join('')}</ul></details>`;
}

function climateReadings(view){
  return ['temperature','humidity','wind'].map(id=>view.metrics.find(m=>m.id===id)).filter(Boolean).map(m=>
    '<li><span>'+safe(m.label)+(view.targets.length>1?' 평균':'')+'</span><b>'+safe(measure(m.value,m.unit,m.precision))+'</b></li>').join('');
}
export function groundPrecipitation(view){
  const sources={rain:'빗물',snow:'눈',mist:'안개물'};
  const rows=view.targets.map(row=>{
    const water=sources[row.climate?.weatherId],kind=row.address?.kind,access=row.precipitationAccess;
    if(!water||!Number.isFinite(access)||!(['mist','pot'].includes(kind)||row.indoor||row.covered))return '';
    const shelter=row.indoor||access===0?'지붕 아래':access<1?'갈대발 아래':'하늘에 열린 자리';
    const where=view.targets.length>1?row.label+' · '+shelter:shelter;
    return '<p>'+safe(where+' · 겉흙에 닿는 '+water+'은 열린 자리의 '+measure(access*100,'%')+'입니다.')+'</p>';
  });
  return rows.join('');
}
export function travelCaseContext(view){
  const row=view.targets[0],box=row?.travelCase;
  if(!box?.window)return '';
  const w=box.window,lid=box.lid==='closed'?'닫힘':'열림',clock=String(w.hour).padStart(2,'0')+':'+String(w.minute).padStart(2,'0');
  const progress=row.growth<1?'모주 생장 '+measure(100*row.growth,'%'):
    (box.origin==='mist'?'땅속줄기 비대 ':'열매 익음 ')+measure(100*row.fruitProgress,'%');
  const preferred=box.preferredLid==='closed'?'닫았을':'열었을';
  return `<details class="care-climate" data-care-disclosure="case-climate"><summary>유리 뚜껑 ${lid} · 창가와 잎 곁</summary>
    <p>${safe(clock+'에 들어온 창가 공기 · '+measure(w.temperature,'°C',1)+' · 습도 '+measure(w.humidity,'%'))}<br>창가 공기는 여섯 시간마다 바뀝니다.</p>
    <ul>${climateReadings(view)}</ul>${groundPrecipitation(view)}
    <p>${safe(box.originLabel+'에서 온 '+row.name+' · '+box.stageName+' · '+progress)}</p>
    <p>${safe('뿌리 수분 '+measure(box.optimalMoisture,'%')+' 부근과 뚜껑을 '+preferred+' 때 잘 자랍니다.')}</p>
    <ul><li><span>열린 상자 대비 기본 증발</span><b>${safe(measure(box.lidDrying,'%',1))}</b></li>
    <li><span>현재 뚜껑의 생장 배율</span><b>${safe(measure(box.lidGrowth,'%'))}</b></li></ul></details>`;
}
export function climateContext(view,manageRoof=false){
  const row=view.targets[0],c=row?.climate;if(!c)return '';
  if(row.travelCase)return travelCaseContext(view);
  const clock=Number.isFinite(c.hour)&&Number.isFinite(c.minute)?String(c.hour).padStart(2,'0')+':'+String(c.minute).padStart(2,'0'):'';
  const wing=row.address?.kind==='hall'?WINGS[row.address.wing]:null,source=wing?REGIONS[wing.id]:null;
  const roof=underBedRoof(row);
  const title=wing?wing.name+'의 '+source.climate+' 바람':roof?'보전 온실 밖과 잎 곁 기후':row.indoor?'실외와 잎 곁 기후':'재배지와 잎 곁 기후';
  const outside=source?source.name+'에서 들어온 공기':roof?'온실 밖 날씨':row.indoor?'실외 기후':'재배지 기후';
  const house=view.greenhouse;
  const link=manageRoof&&house?'<button type="button" class="care-workbench-link" data-care="bed-greenhouse">'+glyph('sprout')+'<span>'+(house.unlocked?'이 밭의 온실 관리':'이 밭에 온실 짓기')+'</span>'+glyph('chevron-right')+'</button>':'';
  const progress=house&&!house.unlocked?'<p>지역 품종 기증 '+house.donated+'/'+house.required+' · 모두 기증하면 무료 온실을 받습니다. 먼저 짓고 싶으면 밭의 흙과 설비에서 자재를 '+GREENHOUSE_PRICE+'동전에 살 수 있어요.</p>':'';
  return `<details class="care-climate" data-care-disclosure="climate"><summary>${safe([c.season,c.weather].filter(Boolean).join(' · '))} · ${safe(title)}</summary>
    <p>${safe([Number.isFinite(c.day)?c.day+'일':'',clock,outside].filter(Boolean).join(' '))} · ${safe(measure(c.temperature,'°C'))} · 습도 ${safe(measure(c.humidity,'%'))}</p>
    <ul>${climateReadings(view)}</ul>${groundPrecipitation(view)}${progress}${link}</details>`;
}
export function nativeAmendment(view){
  const care=view.targets[0]?.bedCare;
  if(!care||!(care.mulchSeconds>0||care.compostHarvests>0))return '';
  const entries=[care.mulchSeconds>0?'재배상자 덮개 '+Math.ceil(care.mulchSeconds)+'초 남음':'',care.compostHarvests>0?'재배상자 밑거름 '+care.compostHarvests+'회 수확까지':''].filter(Boolean);
  return '<p class="care-native-amend">'+safe(entries.join(' · '))+'</p>';
}
