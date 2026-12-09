import {CROPS} from './farm.js';
import {escapeText as safe} from './panel-text.js';
import {glyph,measure} from './plant-care-display.js';

const variety=t=>CROPS[t.cropId]?.varieties?.[t.varietyId]?.name??CROPS[t.cropId]?.name??'이웃 작물';
const seconds=v=>measure(v,'초',Number.isInteger(v)?0:1);
const flight=p=>p.visiting?'벌·나비 방문 중':p.flying?'벌·나비 비행 가능':'벌·나비 휴식 중';

export function bloomLabel(plant){
  const p=plant?.pollination;
  return p?plant.name+' · '+p.stageName+' · 화단 '+p.bloomingCount+'/'+p.total+'포기 개화':'';
}
function fruitStatus(t){
  return t.ready?'가루받이 완료 · 수확 +1':seconds(t.seconds)+' / '+seconds(t.target);
}
export function flowerObservation(view,locatedKey){
  const plants=view.targets.filter(t=>t.pollination);
  if(!plants.length)return '';
  const plant=plants.find(t=>t.key===locatedKey)??plants[0],p=plant.pollination;
  const stages=[...new Set(plants.map(t=>t.pollination.stageName))];
  const status=plants.length===1||locatedKey?p.stageName:stages.join(' · ');
  const recipients=p.targets.map(t=>`<li><span><b>${safe(t.cell+1+'번 칸 · '+variety(t))}</b><small>생장 ${safe(measure(t.growth*100,'%'))}</small></span><span>${safe(fruitStatus(t))}</span></li>`).join('');
  return `<details class="care-blooms" data-care-disclosure="flower"><summary>${glyph('flower-2')}<b>꽃과 가루받이</b><span>${safe(p.bloomingCount+'/'+p.total+'포기 개화')}</span></summary>
    <p><strong>${safe(status)}</strong> · ${safe(flight(p))}</p>
    ${recipients?'<h4>곁의 딸기·단호박</h4><ul>'+recipients+'</ul>':'<p>곁에 딸기나 단호박을 심으면 벌과 나비가 꽃가루를 옮깁니다.</p>'}</details>`;
}
export function flowerForecast(point,targetKey,metricId){
  if(!['bloomingCrowns','pollinatedPlants'].includes(metricId))return '';
  const pollination=side=>point[side+'ByTarget']?.find(t=>!targetKey||t.key===targetKey)?.pollination;
  const before=pollination('untreated'),after=pollination('treated');if(!before||!after)return '';
  const byCell=new Map(before.targets.map(t=>[t.cell,t]));
  const recipients=after.targets.map(t=>{
    const earlier=byCell.get(t.cell);if(!earlier)return '';
    const status=earlier.ready&&t.ready?'두 경우 모두 가루받이 완료':seconds(earlier.seconds)+' → '+seconds(t.seconds)+' / '+seconds(t.target);
    return `<li><b>${safe(t.cell+1+'번 칸 · '+variety(t))}</b><span>${safe(status)}</span></li>`;
  }).join('');
  const identity=targetKey&&before.stageName&&after.stageName?'<p>이 뿌리의 단계 · '+safe(before.stageName===after.stageName?before.stageName:before.stageName+' → '+after.stageName)+'</p>':'';
  return `<details class="care-forecast-blooms" data-care-disclosure="forecast-bloom"><summary>이 시각의 꽃과 곁 작물</summary>${identity}<p>그대로 · ${safe(flight(before))}<br>손질함 · ${safe(flight(after))}</p>${recipients?'<ul>'+recipients+'</ul>':''}</details>`;
}
