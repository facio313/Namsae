import {MIST_ROOT_WATCH,mistWaterloggingBand} from './mist-roots.js';
import {PADDY_WATER,PADDY_HEADING_GROWTH} from './rice-water-rules.js';
// These are balancing ranges for the in-game cultivars. Soil and nutrient
// indices are relative scores in this garden rather than laboratory units.
export const CARE_METRICS=Object.freeze({
  surfaceMoisture:{label:'겉흙 수분',group:'water',unit:'%',min:0,max:100,ideal:[24,66]},
  moisture:{label:'뿌리 수분',group:'water',unit:'%',min:0,max:100,ideal:[43,76]},
  waterlogging:{label:'누적 과습',group:'water',unit:'%',min:0,max:100,precision:1,ideal:[0,100],kinds:['mist']},
  rootGrowth:{label:'과습에 따른 생장 배율',group:'water',unit:'%',min:0,max:100,precision:1,ideal:[MIST_ROOT_WATCH,100],kinds:['mist']},
  drainage:{label:'배수성',group:'water',unit:'점',min:0,max:100,ideal:[48,78]},
  compaction:{label:'흙 다짐',group:'soil',unit:'점',min:0,max:100,ideal:[14,42]},
  organic:{label:'유기물',group:'soil',unit:'점',min:0,max:100,ideal:[42,76]},
  ph:{label:'토양 pH',group:'soil',unit:'pH',min:4,max:8.5,precision:1,ideal:[5.8,7.2]},
  pollution:{label:'흙 오염',group:'soil',unit:'점',min:0,max:100,ideal:[0,20]},
  salinity:{label:'염류 집적',group:'soil',unit:'점',min:0,max:100,ideal:[0,24]},
  wind:{label:'잎 주변 바람',group:'air',unit:'m/s',min:0,max:12,precision:1,ideal:[.6,3.7]},
  humidity:{label:'잎 주변 습도',group:'air',unit:'%',min:0,max:100,ideal:[45,77]},
  temperature:{label:'잎 주변 온도',group:'air',unit:'°C',min:-16,max:48,precision:1,ideal:[11,28]},
  shade:{label:'차광',group:'air',unit:'%',min:0,max:100,ideal:[3,37]},
  pests:{label:'해충 밀도',group:'health',unit:'점',min:0,max:100,ideal:[0,22]},
  pestRisk:{label:'해충 유입 위험',group:'health',unit:'점',min:0,max:100,ideal:[0,28]},
  diseaseRisk:{label:'병반 번짐 위험',group:'health',unit:'점',min:0,max:100,ideal:[0,24]},
  disease:{label:'병반 부담',group:'health',unit:'점',min:0,max:100,ideal:[0,20]},
  nitrogen:{label:'잎 양분 · 질소',group:'nutrients',unit:'점',min:0,max:100,ideal:[43,73]},
  phosphorus:{label:'뿌리 양분 · 인',group:'nutrients',unit:'점',min:0,max:100,ideal:[38,71]},
  potassium:{label:'꽃·열매 양분 · 칼륨',group:'nutrients',unit:'점',min:0,max:100,ideal:[40,76]},
});

export const CARE_NUTRIENTS=Object.freeze(['nitrogen','phosphorus','potassium']);
export const CARE_NUTRIENT_PHASES=Object.freeze({
  root:'뿌리·활착기',leaf:'잎 생장기',fruit:'개화·결실기',storage:'땅속줄기 비대기',rest:'겨울 휴면기',
});
const foodWeights={nitrogen:.13,phosphorus:.11,potassium:.12};
export function nutrientStress(id,value,cropId,varietyId,growth,phase){
  const [low,high]=careIdeal(id,cropId,varietyId,growth,phase);
  return foodWeights[id]*Math.min(1.55,Math.max(0,low-value,value-high)/35);
}

const light=[{value:1,label:'조금'},{value:2,label:'보통'},{value:3,label:'넉넉히'}];
const gear=[{value:0,label:'걷기'},{value:1,label:'1단'},{value:2,label:'2단'},{value:3,label:'3단'}];
const scopeChecks={
  sprinkle:['surfaceMoisture','below'],water:['moisture','below'],drain:['moisture','above'],loosen:['compaction','above'],
  compost:['organic','below'],lime:['ph','below'],acidify:['ph','above'],clean:['pollution','above'],rinse:['salinity','above'],
  mist:['humidity','below'],removePests:['pests','above'],pruneSick:['disease','above'],
  feedN:['nitrogen','below'],feedP:['phosphorus','below'],feedK:['potassium','below'],
};
function action(id,label,group,metricId,description,price=0,settings=false){
  const check=scopeChecks[id];
  const scopeRule=check?{metricId:check[0],direction:check[1],
    label:CARE_METRICS[check[0]].label+' · 품종 적정 범위 '+(check[1]==='below'?'미만':'초과')}:null;
  return {id,label,group,metricId,description,price,scopeRule,doses:settings?gear:light,defaultDose:2,settings};
}
export const CARE_ACTIONS=Object.freeze({
  sprinkle:action('sprinkle','겉흙 적시기','water','surfaceMoisture','겉흙부터 적십니다. 흙결을 따라 물이 내려가 뿌리에 나중에 닿습니다.'),
  water:action('water','뿌리에 물 주기','water','moisture','흙에 물을 나눠 붓습니다. 이미 젖은 자리는 물을 덜 받습니다.'),
  drain:action('drain','물길 내기','water','drainage','고인 물을 빼고 흙에 얕은 물길을 냅니다. 마른 자리에서는 수분이 더 줄어듭니다.'),
  loosen:action('loosen','겉흙 풀기','soil','compaction','손갈퀴로 표면을 풀어 단단한 층을 열고 물이 스며들 틈을 만듭니다.'),
  mulch:action('mulch','표면 덮개','soil','moisture','마른 풀로 덮는 두께를 정합니다. 수분이 오래가고 두꺼울수록 빗물이 천천히 닿습니다.',0,true),
  compost:action('compost','부엽토 섞기','soil','organic','부엽토를 넣어 흙의 유기물과 세 양분을 함께 보충합니다.',1),
  lime:action('lime','pH 높이기','soil','ph','정원용 토양 조정제를 섞어 pH 눈금을 높입니다.',1),
  acidify:action('acidify','pH 낮추기','soil','ph','정원용 토양 조정제를 섞어 pH 눈금을 낮춥니다.',1),
  clean:action('clean','오염 흙 걷어내기','soil','pollution','이물질이 섞인 표토를 걷고 깨끗한 흙을 채웁니다. 일부 유기물도 함께 빠집니다.',1),
  rinse:action('rinse','염류 씻어내기','water','salinity','물을 흘려 염류와 표면 잔류물을 씻습니다. 녹아 있던 양분도 조금 빠집니다.'),
  shade:action('shade','그늘발','air','shade','그늘발을 펼쳐 잎이 받는 햇빛과 한낮 온도를 조절합니다.',0,true),
  screen:action('screen','바람막이','air','wind','높이와 방향을 정합니다. 바람이 불어오는 쪽에 세우면 잎 주변 바람이 약해지고 습기가 오래 머뭅니다.',0,true),
  mist:action('mist','미세 분무','air','humidity','잎 뒤까지 분무합니다. 잠시 습도가 높아지며, 이미 습한 포기는 마르는 데 오래 걸립니다.'),
  vent:action('vent','통풍 틈','air','humidity','가림막의 바람길을 열어 습기를 뺍니다. 잎과 흙의 마름도 빨라집니다.',0,true),
  removePests:action('removePests','해충 털어내기','health','pests','잎 뒷면의 벌레를 털어 포기에서 떨어뜨립니다. 재발은 주변 환경에 따릅니다.'),
  pruneSick:action('pruneSick','병든 잎 정리','health','disease','반점이 번진 잎을 골라내 병반 부담을 줄입니다. 심하게 정리하면 회복 시간이 듭니다.'),
  feedN:action('feedN','잎 영양제','nutrients','nitrogen','질소 위주로 보충합니다. 과하면 염류와 연한 잎의 해충 부담이 늘어납니다.',1),
  feedP:action('feedP','뿌리 영양제','nutrients','phosphorus','인 위주로 보충합니다. 뿌리 양분이 충분한 흙에는 염류가 쌓일 수 있습니다.',1),
  feedK:action('feedK','열매 영양제','nutrients','potassium','칼륨 위주로 보충합니다. 꽃과 열매가 자라는 포기의 부족분을 채웁니다.',1),
});

const profiles={
  clover:{moisture:[43,77],temperature:[8,25],nitrogen:[31,61],organic:[45,78]},
  rye:{moisture:[32,67],temperature:[4,23],drainage:[49,79],ph:[5.7,7.4]},
  buckwheat:{moisture:[38,74],temperature:[13,30],nitrogen:[34,66],phosphorus:[44,73]},
  daisy:{moisture:[38,69],temperature:[9,26],potassium:[46,75],shade:[7,38]},
  pink:{moisture:[30,61],drainage:[59,89],salinity:[0,32],temperature:[12,30],shade:[0,30]},
  gentian:{moisture:[46,78],temperature:[7,23],ph:[5.3,6.8],shade:[12,44]},
  carrot:{moisture:[40,69],compaction:[12,35],nitrogen:[34,65],phosphorus:[49,76]},
  tomato:{moisture:[44,72],humidity:[42,70],potassium:[49,81],ph:[5.7,6.9]},
  pea:{moisture:[44,73],nitrogen:[30,58],temperature:[8,23],shade:[8,44]},
  strawberry:{moisture:[47,76],ph:[5.5,6.8],potassium:[46,76]},
  pumpkin:{moisture:[46,78],organic:[48,79],potassium:[47,78]},
  lettuce:{moisture:[53,79],temperature:[8,23],nitrogen:[53,80],shade:[15,51]},
  eggplant:{temperature:[17,32],potassium:[47,80],humidity:[45,74]},
  corn:{moisture:[48,79],nitrogen:[54,83],temperature:[15,32]},
  lavender:{moisture:[24,53],drainage:[66,91],ph:[6.3,7.7],humidity:[30,61],shade:[0,20]},
  rice:{moisture:[37,78],humidity:[55,88],nitrogen:[43,72]},
  taro:{moisture:[61,92],humidity:[62,92],shade:[23,59]},
  ginger:{moisture:[49,79],humidity:[57,86],shade:[19,48],drainage:[52,84]},
  cactus:{moisture:[15,45],humidity:[25,59],drainage:[67,94],nitrogen:[29,58],shade:[0,27]},
  grape:{moisture:[39,65],humidity:[38,69],drainage:[58,86],potassium:[49,77]},
  plum:{moisture:[40,74],phosphorus:[41,72]},
  apple:{moisture:[43,73],humidity:[42,72],ph:[5.6,7.0]},
  satsuma:{moisture:[44,73],temperature:[14,30],potassium:[49,79],ph:[5.5,6.8]},
};
export const limit=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function careIdeal(metricId,cropId,varietyId,growth=.5,phase){
  if(metricId==='waterlogging')return mistWaterloggingBand(cropId);
  const metric=CARE_METRICS[metricId],[baseLo,baseHi]=profiles[cropId]?.[metricId]??metric.ideal;
  let shift=0;
  if(cropId==='rice'&&metricId==='moisture')return growth<PADDY_HEADING_GROWTH?[PADDY_WATER.vegetative*100,100]:[0,PADDY_WATER.ripening*100];
  if(metricId==='surfaceMoisture'){
    const wet=profiles[cropId]?.moisture??CARE_METRICS.moisture.ideal;
    return cropId==='rice'?[...wet]:[Math.max(8,wet[0]-17),Math.min(92,wet[1]-8)];
  }
  if(metricId==='phosphorus'&&(phase===undefined?growth<.30:phase==='root'))shift=4;
  if(metricId==='potassium'&&(phase===undefined?growth>.62:phase==='fruit')&&!['carrot','lettuce','ginger','taro','lavender'].includes(cropId))shift=5;
  if(varietyId==='early'&&metricId==='nitrogen')shift-=3;
  if(varietyId==='heirloom'&&metricId==='potassium')shift+=3;
  return [limit(baseLo+shift,metric.min,metric.max),limit(baseHi+shift,metric.min,metric.max)];
}
export function idealForReading(metricId,row){
  if(metricId==='moisture'&&row.moistureRange)return row.moistureRange;
  return careIdeal(metricId,row.cropId,row.varietyId,row.growth,row.development?.nutrientPhase);
}
export const CARE_TIERS=[
  {xp:0,capacity:1,name:'한 포기 돌봄'},
  {xp:6,capacity:2,name:'두 포기 돌봄'},
  {xp:19,capacity:4,name:'작은 포기 모둠'},
  {xp:43,capacity:6,name:'한 상자 돌봄'},
];
export function careSkill(farm){
  const xp=farm?.plantCare?.xp??0;
  let i=CARE_TIERS.length-1;while(i>0&&xp<CARE_TIERS[i].xp)i--;
  const tier=CARE_TIERS[i];
  return {xp,level:i+1,name:tier.name,capacity:tier.capacity,floorXP:tier.xp,nextXP:CARE_TIERS[i+1]?.xp??null};
}
