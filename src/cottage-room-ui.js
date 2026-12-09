import {CROPS,REGIONS} from './farm.js';
import {COTTAGES,ROOM_STATIONS} from './cottage-layout.js';
import {specimenImage} from './specimen-image.js';
import {donatedCultivars} from './harvest-exchange.js';
import {flowerVaseCard} from './rain-garden-ui.js';
import './cottage-room.css';

const guidance={
  'cottage-bed':['침대','다음 아침까지 쉬기'],
  'cottage-basil':['바질 창가','바질 잎 따기와 물꽂이'],
  'cottage-shelf':['종자 선반','종자와 모종 돌보기'],
  'cottage-desk':['책상','정원 수첩 읽기'],
  'cottage-exhibit':['전시대','지역 표본 보기'],
  'cottage-case':['여행 식물 유리상자','섬과 숲의 모주 돌보기'],
  'cottage-door':['출입문','바깥 정원으로 나가기']
};
export function cottageGuide(regionId){
  const room=COTTAGES[regionId];
  const stops=ROOM_STATIONS.map(s=>{
    const [name,base]=guidance[s.id],hint=regionId==='meadow'&&s.id==='cottage-exhibit'?'표본 살펴보기와 꽃 꽂기':base;
    return '<button class="cottage-stop" data-cmd="cottage-walk" data-id="'+s.id+'" type="button" aria-label="'+name+' 앞으로 걷기 · '+hint+'"><strong>'+name+'</strong><small>'+hint+'</small></button>';
  }).join('');
  return '<article class="cottage-guide"><h3>'+room.name+'</h3><figure class="room-plan"><div class="cottage-stops" role="group" aria-label="오두막 가구 배치" style="--room-accent:'+room.accent+';--room-linen:'+room.linen+'">'+stops+'</div>'+
    '<figcaption>가구나 출입문을 고르면 그 자리까지 걸어갑니다.</figcaption></figure></article>';
}
export function cottageExhibit(regionId,{archive,transplant,harvestExchange,rainGarden,farm}={}){
  const p=COTTAGES[regionId],donated=archive?.gardens?.[regionId]?.samples??{};
  const samples=Object.values(CROPS).filter(crop=>crop.regionId===regionId).map(crop=>{
    const names=['standard','early'].filter(v=>Object.hasOwn(donated,crop.id+'/'+v)).map(v=>crop.varieties[v].name);
    return names.length?`<div class="entry"><img class="note-pic" alt="" width="48" height="48" src="${specimenImage(crop.id)}">
      <div class="entry-body"><strong>${crop.name}</strong><small>${names.join(' · ')}</small></div></div>`:'';
  }).join('');
  const recent=Object.values(transplant?.ledger??{}).filter(r=>r.destinationRegion===regionId).sort((a,b)=>b.lastDay-a.lastDay)[0];
  const journey=recent?`<section class="specimen"><h3>책상에 올린 포기</h3><p>${REGIONS[recent.originRegion].name}에서 옮겨 온
    ${CROPS[recent.cropId].varieties[recent.varietyId].name}의 표본입니다. 이곳에서 가장 최근에 수확한 날은 ${recent.lastDay}일차예요.</p></section>`:'';
  const award=harvestExchange?.awards?.[regionId];
  const wreath=award?`<section class="specimen"><h3>다섯 정원 나눔 화환</h3><p>${award.year}년 차에 다섯 지역의 수확물을 건넨 기념으로, 정원지기가 엮은 마른 꽃과 이삭을 책장 오른편 벽에 걸어 두었어요.</p>
    <p><strong>함께 나눈 품종</strong><br>${donatedCultivars(award).join(' · ')}</p></section>`:'';
  return `<section class="cottage-case"><div class="entry"><img class="specimen-art" alt="" width="77" height="77" src="${specimenImage(p.flower)}">
    <div class="entry-body"><small>${p.name}</small><h3>${p.exhibit}</h3></div></div><p>${p.description}</p></section>${regionId==='meadow'?flowerVaseCard(rainGarden,farm):''}${wreath}
    <section class="specimen"><h3>종자 선반의 작물 표본</h3>${samples||'<p>이 지역에서 거둔 품종을 종자 보관소에 기증하면 선반에서 그 모습을 볼 수 있어요.</p>'}</section>${journey}<div class="actions"><button type="button" class="action alt" data-cmd="open-herbarium">수확 표본첩 펼치기</button></div>`;
}
