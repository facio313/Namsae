import {CROPS,REGIONS,DAY_SECONDS,getConditions,advanceFarm} from './farm.js';

export const PLACES = {
  gardenGate:{name:'텃밭 문패',english:'Garden Entrance',icon:'sprout'},
  potYard:{name:'내 화분 마당',english:'Potting Yard',icon:'sprout'},
  rainGarden:{name:'이슬골 빗물정원',english:'Rain Garden',icon:'droplets'},
  oxField:{name:'구름재 공동 경작지',english:'Highland Furrows',icon:'leaf'},
  oliveTerrace:{name:'해풍 올리브밭',english:'Sea Wind Olive Terrace',icon:'leaf'},
  potatoHome:{name:'씨감자밭 첫이랑',english:'Home Potato Ridge',icon:'sprout'},
  potatoAnnex:{name:'씨감자밭 곁이랑',english:'Additional Potato Ridge',icon:'sprout'},
  riceLower:{name:'다랑논 아랫논',english:'Lower Rice Terrace',icon:'droplets'},
  riceUpper:{name:'다랑논 윗논',english:'Upper Rice Terrace',icon:'droplets'},
  riceAnnex:{name:'다랑논 동쪽 곁논',english:'Eastern Rice Parcel',icon:'droplets'},
  keeper:{name:'지역 정원지기',english:'Garden Keeper',icon:'leaf'},
  orchard:{name:'과수원',english:'Orchard',icon:'leaf'},
  springNursery:{name:'샘가 모종원',english:'Spring Nursery',icon:'droplets',material:'compost'},
  tidePool:{name:'조간대 텃밭',english:'Tide Pool Garden',icon:'waves',material:'mulch'},
  alpineTerrace:{name:'고원 관측밭',english:'Alpine Terrace',icon:'mountain',material:'mulch'},
  cottage:{name:'정원사의 오두막',english:'Gardener’s Cottage',icon:'sunrise'},
  bridge:{name:'개울 건널목',english:'River Crossing',icon:'compass'},
  apiary:{name:'숲속 양봉장',english:'Woodland Apiary',icon:'leaf',crop:'pea'},
  tideLanding:{name:'조수 선착장',english:'Tidal Landing',icon:'waves',crop:'strawberry'},
  stoneGate:{name:'바람의 돌문',english:'The Wind Gate',icon:'mountain',crop:'lavender'}
};
export const FIELD_NOTES={
  meadow:{
    gardenGate:'이슬골의 오래된 나무 울타리를 손질하는 곳입니다. 구간을 골라 나뭇가지를 엮거나 입구에 덩굴 아치를 세울 수 있어요.',
    potYard:'낮은 경계석 안쪽은 내 토분을 놓을 마당입니다. 빈자리를 골라 따뜻한 이슬골 흙에 씨앗을 심어 보세요.',
    rainGarden:'텃밭 남쪽의 물받이와 볕 드는 둑에 여러해살이꽃을 심고, 자란 포기를 나누어 기를 수 있어요.',
    potatoHome:'화분 마당 동쪽에서 씨감자를 심고, 잎이 퍼지면 북을 주어 덩이줄기를 기를 수 있어요.',
    potatoAnnex:'첫이랑 남쪽 말뚝 안의 풀밭이에요. 동전을 모아 이 땅을 사면 감자 한 줄을 더 심을 수 있어요.',
    riceLower:'개울 위로 낮은 돌둑이 이어집니다. 둑 서쪽 수문에서 물을 받아 모를 심을 수 있어요.',
    riceUpper:'윗논에서도 물높이를 따로 조절할 수 있습니다. 이삭이 나온 뒤에는 물을 빼서 낟알을 익혀 보세요.',
    riceAnnex:'아랫논 동쪽의 풀밭을 매입해 바닥을 고르고 둑을 세울 수 있습니다. 개답한 뒤 이곳 수문에서 논물을 받으세요.',
    keeper:'양봉가 단비가 꽃을 찾아오는 벌과 텃밭에 필요한 물 이야기를 들려주었습니다.',
    orchard:'자두나무 곁에 어린 묘목을 심는 둥근 자리가 있습니다. 여름 볕에 자두가 잘 여뭅니다.',
    springNursery:'샘가 낙엽 더미 아래 퇴비가 잘 익었습니다. 모종원에서 나눈 퇴비 한 몫을 내 재배상자에서 쓸 수 있어요.',
    cottage:'초록 지붕 아래 작업대에는 나무상자에 심을 씨앗이 가지런히 담겨 있습니다.',
    bridge:'나무다리 건너편에 벌통이 보입니다. 이 길을 따라가면 이슬골에서 잘 자라는 완두 씨앗을 나눠 받을 수 있어요.',
    apiary:'벌통 옆 덩굴에 완두 꼬투리가 마르고 있습니다. 이슬골에서 여문 씨앗을 정원으로 가져가 보세요.'
  },
  coast:{
    gardenGate:'해안 텃밭의 문패입니다. 열린 통로나 낮은 난간을 고르고 바닷바람이 지나는 내 정원 입구를 꾸며 보세요.',
    potYard:'바닷바람 드는 마당에 토분을 놓을 수 있습니다. 비가 지난 뒤에는 화분의 흙도 촉촉해집니다.',
    keeper:'파도곶 정원지기 소라에게 바닷바람 부는 날 모종을 돌보는 일을 배웠습니다.',
    orchard:'해안 과수원의 온주밀감은 겨울에도 푸른 잎을 달고 열매를 익힙니다.',
    oliveTerrace:'해안 과수원 동쪽의 돌 테두리에 미션올리브 한 그루를 심고 청과 또는 완숙과로 수확할 수 있어요.',
    tidePool:'바닷바람에 마른 흙을 보호하려고 두둑 위에 말린 풀을 덮어 두었습니다. 여분의 짚 한 묶음을 정원으로 가져갈 수 있어요.',
    cottage:'창틀에 소금기가 하얗게 앉았습니다. 해풍이 부는 날에는 흙이 빨리 마르니 물기를 살펴보세요.',
    bridge:'개울을 건너면 바다로 내려가는 길이 나옵니다. 선착장 곁의 교환함에는 해안에서 기른 딸기 씨앗이 있습니다.',
    tideLanding:'작은 나룻배 옆 교환함에 이곳에서 수확한 딸기 씨앗이 담겨 있습니다. 온난한 해안의 재배상자에서 키워 보세요.'
  },
  highland:{
    oxField:'돌담 남쪽 비탈에 긴 고랑 세 줄이 있어요. 땅을 사서 손으로 갈거나 이웃 일소와 함께 당근을 기를 수 있습니다.',
    gardenGate:'고원의 텃밭 문패가 서 있습니다. 목재 담장을 두르거나 정원사가 다가가면 열리는 두짝문을 달 수 있어요.',
    potYard:'고원의 돌을 둘러 놓은 마당입니다. 눈이 내리면 화분의 포기는 쉬었다가 다시 자랍니다.',
    keeper:'묘목지기 마루가 해마다 새 꽃이 피는 사과나무를 보여 주었습니다.',
    orchard:'고원에 뿌리내린 사과나무는 가을에 잘 여물고 겨울에는 쉬어 갑니다.',
    alpineTerrace:'돌담이 찬바람을 막고 마른 풀이 흙을 덮습니다. 관측밭에서 나눈 짚을 재배상자에 펴면 물기가 오래 남아요.',
    cottage:'낮은 구름이 창을 지나갑니다. 벽에 걸린 일기표를 보고 안개와 비가 오는 날을 가늠할 수 있습니다.',
    bridge:'다리 너머 산길에 오래된 돌문이 있습니다. 돌문으로 불어오는 바람에 라벤더 향이 섞여 있습니다.',
    stoneGate:'돌문 둘레의 라벤더가 마른 꽃대를 흔듭니다. 바람이 흩뜨리기 전에 여문 씨앗을 조금 챙길 수 있습니다.'
  }
};
export function restoreFieldwork(raw){
  const places={};
  for(const [r,notes] of Object.entries(FIELD_NOTES)){
    places[r]={};
    for(const id of Object.keys(notes)){
      const d=raw?.places?.[r]?.[id];
      places[r][id]={seen:d?.seen===true,lastGift:Number.isSafeInteger(d?.lastGift)&&d.lastGift>0?d.lastGift:0};
    }
  }
  const safeCount=n=>Number.isSafeInteger(n)&&n>=0?n:0;
  return {places,supplies:{mulch:safeCount(raw?.supplies?.mulch),compost:safeCount(raw?.supplies?.compost)}};
}
export function visitPlace(field,region,id){
  const record=field.places[region]?.[id];
  if(!record)return false;
  const first=!record.seen;record.seen=true;return first;
}
export function gatherLocalSeed(field,farm,id){
  const record=field.places[farm.regionId]?.[id],crop=Object.hasOwn(PLACES,id)?PLACES[id].crop:null;
  const material=Object.hasOwn(PLACES,id)?PLACES[id].material:null;
  if(!record?.seen||!(crop||material))return {ok:false,message:'지역의 씨앗 나눔터를 먼저 방문해 주세요.'};
  const day=getConditions(farm).day;
  if(record.lastGift>=day)return {ok:false,message:'오늘의 씨앗을 받았어요. 내일 다시 들러 주세요.'};
  record.lastGift=day;
  if(material){field.supplies[material]++;return {ok:true,message:(material==='mulch'?'짚 덮개':'퇴비')+' 한 몫을 얻었어요.'};}
  farm.seeds[crop]+=2;
  return {ok:true,message:CROPS[crop].name+' 씨앗 2알을 얻었어요.'};
}
export function restUntilMorning(farm,advance=advanceFarm){
  const start=createMorningOffset(farm);
  advance(farm,start);
  return {ok:true,message:REGIONS[farm.regionId].name+'에 새 아침이 왔어요.'};
}
function createMorningOffset(farm){
  const {hour,minute}=getConditions(farm);
  const minutes=hour*60+minute;
  const remaining=(1440+480-minutes)%1440 || 1440;
  return Math.ceil(remaining*DAY_SECONDS/1440);
}
