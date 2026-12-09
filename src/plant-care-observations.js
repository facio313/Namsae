import {CARE_METRICS,CARE_ACTIONS,idealForReading} from './plant-care-catalog.js';
import {underBedRoof} from './plant-care-water.js';

const suggested={
  surfaceMoisture:['sprinkle','drain'],moisture:['water','drain'],drainage:['loosen','mulch'],compaction:['mulch','loosen'],organic:['compost',null],
  ph:['lime','acidify'],pollution:[null,'clean'],salinity:[null,'rinse'],wind:['vent','screen'],humidity:['mist','vent'],
  temperature:['screen','shade'],shade:['shade','shade'],pestRisk:[null,'vent'],diseaseRisk:[null,'vent'],
  pests:[null,'removePests'],disease:[null,'pruneSick'],nitrogen:['feedN','rinse'],phosphorus:['feedP','rinse'],potassium:['feedK','rinse'],
};
const symptom={pests:'잎 뒷면에 벌레와 작은 갉은 자국이 보입니다.',disease:'잎 가장자리에 남은 반점이 보입니다.',
  salinity:'겉흙에 밝은 염류 자국이 남습니다.',pollution:'표토에 이물 조각이 섞여 있습니다.',compaction:'겉흙이 단단하게 눌렸습니다.'};
const food=['nitrogen','phosphorus','potassium'];
const format=(n,digits=0)=>Number(n.toFixed(digits));
function measure(row,id){
  const m=CARE_METRICS[id],value=row.readings[id];
  return m.label+' '+format(value,m.precision??0)+(m.unit==='pH'?'':m.unit);
}
function watchBand(row,id){
  const [min,max]=idealForReading(id,row),v=row.readings[id];
  return {row,min,max,high:v>max,gap:Math.max(0,min-v,v-max)};
}
function observationCause(f,at,log){
  const {row:r,id}=f,soil=r.soil,s=r.settings;
  const recent=log.findLast?.(entry=>entry.targets.includes(r.key));
  if(['pestRisk','diseaseRisk','pests','disease'].includes(id)){
    const foliage=id==='pests'||id==='pestRisk'?'pests':'disease';
    const risk=foliage==='pests'?'pestRisk':'diseaseRisk',drivers=r.riskDrivers[foliage].slice(0,2);
    const sign=id===risk?'':('이미 남은 흔적은 현재 '+measure(r,risk)+'와 따로 변합니다. ');
    if(drivers.length){
      const cause=drivers.map(d=>measure(r,d.metricId)+' ('+d.bound+CARE_METRICS[d.metricId].unit+' '+(d.direction==='above'?'초과':'미만')+')');
      return {ids:drivers.map(d=>d.metricId),text:sign+r.name+'의 돌봄 기준에서 '+cause.join(', ')+' 조건이 '+(foliage==='pests'?'해충 유입':'병반 번짐')+'에 가장 크게 작용합니다.'};
    }
    return {ids:[risk],text:sign+'잎 주변에서 새로 번질 위험은 '+format(r.readings[risk])+'점입니다.'};
  }
  if(id==='waterlogging'){
    const roots=r.mistRoots;
    return {ids:['moisture','rootGrowth'],text:'지금 뿌리 수분 '+format(r.readings.moisture)+'%, 배수로는 ‘'+roots.drainLabel+'’입니다. 앞서 고였던 물의 영향으로 현재 뿌리 생장 배율은 '+format(roots.rootGrowth,1)+'%입니다.'};
  }
  if(id==='moisture'||id==='surfaceMoisture'){
    if(r.address.kind==='rice')return {ids:['humidity','temperature'],text:'이 논의 물 높이는 '+format(r.readings.moisture)+'%입니다. 논물과 해당 생육 단계가 벼의 자라는 시간을 결정합니다.'};
    const top=format(r.readings.surfaceMoisture),root=format(r.readings.moisture),pending=r.infiltration;
    let more='';
    if(pending.sharedPending>.05)more=' 앞으로 '+pending.sharedDuration+'게임초 동안 이 밭의 공동 뿌리 수분으로 '+format(pending.sharedPending,1)+'%p가 스며듭니다.';
    else if(pending.sharedPending===undefined&&pending.pending>.05)more=' '+pending.duration+'게임초 동안 물 '+format(pending.pending,1)+'%p가 뿌리 쪽으로 내려옵니다.';
    else if(r.precipitationAccess>0&&r.precipitationAccess<1&&['rain','mist','snow'].includes(r.climate.weatherId))
      more=' 갈대발 아래에 닿는 '+(r.climate.weatherId==='mist'?'안개물':r.climate.weatherId==='snow'?'눈':'빗물')+'은 열린 자리의 약 '+format(r.precipitationAccess*100)+'%입니다.';
    else if(r.bedCare.mulchSeconds>0||s.mulch)more=' 흙 표면의 덮개가 마르는 속도를 늦춥니다.';
    else if(r.indoor||underBedRoof(r))more=' 이 지붕 아래에는 바깥 비가 직접 닿지 않습니다.';
    else if(r.climate.weatherId==='rain')more=' 현재 비가 겉면에 닿고 있습니다.';
    return {ids:['surfaceMoisture','moisture'],text:'같은 자리의 겉면은 '+top+'%, 뿌리 주변은 '+root+'%입니다.'+more};
  }
  if(['wind','humidity','temperature','shade'].includes(id)){
    const installed=[['shade','그늘발'],['screen','바람막이'],['vent','통풍 틈']].filter(([k])=>s[k]>0).map(([k,name])=>name+' '+s[k]+'단');
    const source=installed.length?installed.join(', ')+' 상태에서 ':r.indoor?'실내에서 ':r.covered?'덮개 아래에서 ':'포기 높이에서 ';
    return {ids:['temperature','humidity','wind'],text:'지역 기온 '+r.climate.temperature+'°C, 습도 '+r.climate.humidity+'%입니다. '+source+measure(r,id)+'로 관측됩니다.'};
  }
  if(food.includes(id)){
    const harvest=soil.harvest;
    const dressing=log.findLast?.(event=>event.targets.includes(r.key)&&CARE_ACTIONS[event.action]?.group==='nutrients');
    const phase=r.development?'현재 단계('+r.development.stageName+')':'현재 생장 단계';
    let cause='이 품종의 '+phase+'에 필요한 '+CARE_METRICS[id].label+' 범위는 '+f.min+'–'+f.max+'점입니다.';
    if(harvest&&Math.abs(harvest[id])>.05&&(!dressing||harvest.at>dressing.at))
      cause+=' 이 자리의 지난 수확('+harvest.quantity+'개)으로 '+format(Math.abs(harvest[id]),1)+'점 '+(harvest[id]<0?'빠졌습니다.':'남았습니다.');
    else if(r.nutrition?.[id]){
      const n=r.nutrition[id],label=n.phaseLabel?n.phaseLabel+' · '+n.growthLabel:'생장';
      cause+=' '+label+' '+format(n.growth*100)+'%에서 손질한 직전 '+format(n.before,1)+'점, 직후 '+format(n.after,1)+'점이었습니다.';
    }
    else if(dressing)cause+=' 이 포기에는 '+Math.max(0,at-dressing.at)+'게임초 전에 '+CARE_ACTIONS[dressing.action].label+'를 주었습니다.';
    else if(r.bedCare.compostHarvests)cause+=' 재배상자 전체에 퇴비 '+r.bedCare.compostHarvests+'회분이 남아 있습니다.';
    return {ids:[id,'salinity'],text:cause};
  }
  if(id==='pollution'||id==='salinity'){
    const coastal=r.address.regionId==='coast'||r.address.kind==='island',roof=r.indoor||underBedRoof(r);
    let text=roof?'이 자리는 지붕 아래여서 비가 표토를 직접 씻어내지 않습니다.':
      r.climate.weatherId==='rain'?'비가 드는 표토입니다. 젖은 날이 이어지면 표면의 염류와 먼지가 조금씩 씻깁니다.':
      coastal?'바닷바람이 닿는 노지입니다. 건조한 날에는 염류와 먼지가 겉면에 남습니다.':'비가 들고 마르는 노지 표토입니다. 물길과 최근 날씨에 따라 잔류량이 달라집니다.';
    if(id==='salinity'&&recent&&['feedN','feedP','feedK'].includes(recent.action))text+=' 최근 영양제 작업도 염류를 더했습니다.';
    return {ids:[id,'drainage'],text};
  }
  if(id==='drainage'||id==='compaction'||id==='organic'){
    let text=measure(r,'compaction')+', '+measure(r,'drainage')+'입니다. 다짐이 높고 배수성이 낮으면 겉에 준 물이 뿌리로 천천히 이동합니다.';
    if(id==='organic'&&r.bedCare.compostHarvests)text='상자 퇴비 '+r.bedCare.compostHarvests+'회분이 현재 유기물과 양분 수치에 포함됩니다.';
    return {ids:['organic','drainage','compaction'],text};
  }
  return {ids:[id],text:r.name+'의 적정 산도는 pH '+f.min+'–'+f.max+'이며, 이 흙은 pH '+format(r.readings.ph,1)+'입니다.'};
}
function remedy(f){
  const {id,high,row}=f;
  if(id==='waterlogging'){
    const recovering=row.mistRoots.trend==='recovering',wet=row.readings.moisture>idealForReading('moisture',row)[1];
    return {actionId:wet&&!recovering?'drain':null,text:recovering?'지금 수분에서는 쌓인 과습이 서서히 줄어듭니다. 다음 측정에서 회복량을 비교할 수 있습니다.':
      '작업대의 숲 배수로는 세 두둑에 함께 작용합니다. 한 자리의 뿌리 수분을 조절한 뒤에도 쌓인 과습이 풀리는 데 시간이 걸립니다.'};
  }
  if(id==='moisture'&&!high&&row.wateringPlan){
    const plan=row.wateringPlan;
    const prediction=plan.arrivalMoisture===null?'':plan.pendingSeconds+'게임초 뒤 뿌리 수분은 약 '+format(plan.arrivalMoisture*100,1)+'%로 예상됩니다. ';
    const where=row.address.kind==='cover'?'풋거름 밭 전체의 물뿌리개 권장량':'이 포기의 물뿌리개 권장량';
    if(!plan.recommendedMl)return {actionId:null,text:prediction+(plan.status==='infiltrating'?'먼저 물이 스며드는 경과를 지켜보세요.':'추가로 줄 물은 0 mL입니다.')};
    return {actionId:'water',text:prediction+where+'은 '+plan.recommendedMl.toLocaleString('ko-KR')+' mL입니다.'};
  }
  if(id==='moisture'&&!high&&(row.infiltration.sharedPending??row.infiltration.pending)>=f.gap)return {actionId:null,text:'이미 겉층에서 이동 중인 물이 부족분에 해당합니다. 먼저 스며드는 경과를 살펴볼 수 있습니다.'};
  if(id==='surfaceMoisture'&&!high&&row.readings.moisture>=idealForReading('moisture',row)[0])
    return {actionId:'sprinkle',text:'뿌리에는 물이 있습니다. 겉면만 적셔도 일부가 뿌리까지 내려가므로 소량부터 변화를 비교할 수 있습니다.'};
  if((id==='temperature'&&!high&&!row.settings.shade)||(id==='shade'&&high&&!row.settings.shade))
    return {actionId:null,text:'이 자리의 기후와 기존 설비가 만드는 조건입니다. 기온이나 볕이 달라지는 시간을 살펴볼 수 있습니다.'};
  const actionId=id==='temperature'&&!high&&row.settings.shade?'shade':suggested[id][high?1:0];
  let text=actionId?CARE_ACTIONS[actionId].description:'지금 측정값과 하루 뒤의 변화를 살펴볼 수 있습니다.';
  if(id==='shade'&&high||id==='temperature'&&!high&&actionId==='shade')text='그늘발 강도를 낮추면 잎이 볕을 더 받습니다.';
  if(id==='pestRisk')text='통풍 틈을 열면 잎 주변 바람이 강해집니다. 이미 붙은 벌레는 털어내기로 따로 줄입니다.';
  if(id==='diseaseRisk')text='통풍 틈을 열면 잎 주변 습도가 내려갑니다. 이미 생긴 병반은 병든 잎 정리로 따로 줄입니다.';
  if(food.includes(id)&&high)text='염류 씻어내기는 남는 양분을 줄이고 뿌리에 물도 더합니다. 다른 두 양분 수치도 함께 확인할 수 있습니다.';
  return {actionId,text};
}
export function careObservations(metrics,rows,at,log=[]){
  return metrics.filter(m=>m.status!=='ok'&&m.id!=='rootGrowth').map(m=>{
    const off=rows.map(r=>watchBand(r,m.id)).filter(v=>v.gap>0).sort((a,b)=>b.gap-a.gap);
    const f={id:m.id,...off[0]},r=f.row,warning=f.gap/(m.max-m.min);
    const cause=observationCause(f,at,log),action=remedy(f);
    const ids=[...new Set([m.id,...cause.ids])];
    const evidence=ids.map(id=>({metricId:id,label:CARE_METRICS[id].label,value:r.readings[id],unit:CARE_METRICS[id].unit}));
    const affectedKeys=off.filter(v=>v.high===f.high).map(v=>v.row.key);
    const range=m.id==='ph'?'pH '+f.min+'–'+f.max:f.min+'–'+f.max+m.unit;
    const description=f.high&&symptom[m.id]||r.name+'의 적정 범위는 '+range+'입니다.';
    return {metricId:m.id,title:m.label+(m.status==='mixed'?' · 포기마다 다름':f.high?' · 높음':' · 낮음'),
      description,cause:cause.text,evidence,actionId:action.actionId,actionReason:action.text,
      targetKey:r.key,targetName:r.name,affectedKeys,severity:warning>.11?'attention':'watch',priority:warning};
  }).sort((a,b)=>b.priority-a.priority);
}
