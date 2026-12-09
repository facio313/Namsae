import {CROPS,REGIONS,SEEDS_PER_PACKET,cropAvailable,varietyAvailable} from './farm.js';
import {PLACES} from './fieldwork.js';
import {FRUIT_TREES} from './orchard.js';
import {PADDY_WATER,RICE_VARIETIES} from './rice-paddy.js';
import {CROSS_FROM,CROSS_UNTIL} from './seed-selection.js';
import {BASIL} from './window-basil.js';
import {SEED_POTATO_PRICE} from './potato-field.js';
import {OX_LAND_PRICE,OX_ROW_PLANTS,oxFieldView,readableOxField} from './ox-field.js';
import {OLIVE_LAND_PRICE} from './olive-terrace.js';
import {OLIVE_PLOT} from './olive-terrace-layout.js';
import {POTATO_PLOTS} from './potato-field-layout.js';
import {OUTDOOR_GATEWAYS} from './world-journey.js';

const percent=n=>Math.round(n*100)+'%';
const regionName=id=>REGIONS[id].name.replace(/ 정원$/,'');

export function cultivarStart(entry,context){
  const {cropId,varietyId}=entry,{farm}=context;
  const crop=CROPS[cropId];
  if(crop){
    const stock=farm.seeds[cropId],home=regionName(crop.regionId);
    const steps=[];
    if(!cropAvailable(farm,cropId)){
      steps.push(`${home}의 ${PLACES[crop.discovery].name}에서 ‘품종 배우기’를 누르면 기본·조생 두 품종과 첫 씨앗 3알을 받아요.`);
    }else if(!varietyAvailable(farm,cropId,varietyId)){
      steps.push(`${home}의 같은 재배상자에 두 품종(기본 ${crop.varieties.standard.name}, 조생 ${crop.varieties.early.name})을 심으세요. 두 포기가 모두 성장 ${percent(CROSS_FROM)} 이상 ${percent(CROSS_UNTIL)} 미만일 때 한 포기를 살펴보고 다른 품종의 ‘꽃가루 나누기’를 고르세요. 표식이 달린 포기를 다 익혀 수확하면 이 품종이 등록돼요.`);
    }
    steps.push(`지금 ${crop.name} 씨앗은 ${stock}알이에요. 이 작물의 품종은 한 봉투를 함께 써요.`);
    const unlocked=varietyAvailable(farm,cropId,varietyId);
    steps.push(`${unlocked?'씨앗 수첩':'등록 후 씨앗 수첩'}에서 씨앗이 떨어지면 ${SEEDS_PER_PACKET}알을 ${crop.price}동전에 살 수 있어요. ${entry.name} 품종을 골라 ‘이 씨앗 들기’를 누르고 빈 칸에 한 알을 심으세요.`);
    const guide={steps,seedBook:!context.scene?.outdoorKind&&!context.scene?.trail};
    const field=context.oxField??context.extensions?.oxField;
    if(cropId==='carrot'&&['standard','early'].includes(varietyId)&&readableOxField(field,farm)){
      const rows=oxFieldView(field).rows;
      const ready=rows.findIndex(row=>row.ready);
      const row=ready!==-1?ready:rows.findIndex(row=>!row.crop);
      steps.push((field.owned?'구름재 공동 경작지에서는':'구름재 공동 경작지 세 고랑을 '+OX_LAND_PRICE+'동전에 사면')+' 갈아 둔 한 고랑에 '+entry.name+' 씨앗 '+OX_ROW_PLANTS+'알을 함께 심을 수 있어요.');
      guide.startSite={kind:'garden-station',regionId:'highland',station:'oxField'};
      if(field.owned&&row!==-1)guide.startSite.oxRow=row;
      guide.walkLabel='구름재 공동 경작지'+(field.owned&&row!==-1?' '+(row+1)+'번 고랑으로':'로')+' 걷기';
    }
    return guide;
  }
  const tree=FRUIT_TREES[cropId];
  if(tree){
    const count=context.orchard.saplings[cropId];
    return {steps:[
      `본토 과수원의 ‘묘목 고르기’에서 ${tree.name} 묘목을 고르세요. 보관 중인 묘목은 ${count}그루예요. 한 그루에 ${tree.saplingPrice}동전이에요.`,
      `${entry.name} 품종을 고른 뒤 빈 과수 자리에 걸어가 ‘심기’를 누르세요. 묘목 한 그루가 필요해요.`,
    ]};
  }
  if(cropId==='basil'){
    const regionId=farm.regionId;
    return {steps:[
      '본토 오두막의 바질 창가에서 모종을 '+BASIL.seedlingPrice+'동전에 사서 빈 토분에 심으세요.',
      '흙에 물을 주고 정원에서 시간을 보내세요. 새잎 생장 100%에 잎 한 묶음을 딸 수 있어요. '+BASIL.cutAt+'%부터는 곁순 하나를 물꽂이해 새 포기를 기를 수도 있어요.',
    ],startSite:{kind:'basil',regionId,station:'cottage-basil'},walkLabel:regionName(regionId)+' 오두막 바질 창가로 걷기'};
  }
  if(cropId==='potato'){
    const site=POTATO_PLOTS[0];
    return {steps:[
      '이슬골 화분 마당 동쪽 씨감자밭에서 씨감자 한 알을 '+SEED_POTATO_PRICE+'동전에 살 수 있어요. 보유한 씨감자는 '+(context.potatoes?.seeds??0)+'알이에요.',
      '첫이랑에 한 알을 심고 골에 물을 주세요. 감자를 캘 때 한 알을 씨감자로 남기면 다음에 다시 심을 수 있어요.',
    ],startSite:{kind:'potato',regionId:'meadow',station:site.id,slot:0},walkLabel:'이슬골 '+site.name+'으로 걷기'};
  }
  if(cropId==='olive'){
    const price=OLIVE_LAND_PRICE,owed=Math.max(0,price-farm.coins);
    const land=context.oliveTerrace?.owned?'파도곶 과수원 옆 올리브밭에 미션올리브 한 그루가 자라고 있어요.':
      '파도곶 과수원 옆에서 부지를 '+price+'동전에 사면 미션올리브 한 그루를 옮겨 심어요.'+(owed?' 지금은 '+owed+'동전이 더 필요해요.':' 지금 매입할 수 있어요.');
    return {steps:[land,'초록 열매가 열리면 청과를 따거나 가지에서 완전히 익을 때까지 기다리세요. 어느 쪽이든 수확하면 미션올리브의 첫 수확으로 기록돼요.'],
      startSite:{kind:'garden-station',regionId:'coast',station:OLIVE_PLOT.id},walkLabel:'파도곶 '+OLIVE_PLOT.name+'으로 걷기'};
  }
  if(cropId==='rice'){
    return {steps:[
      `이슬골 다랑논에는 처음부터 품종별 씨나락이 하나씩 있어요. 지금 ${RICE_VARIETIES[varietyId].name} 씨나락은 ${context.paddy.seeds[varietyId]}개예요.`,
      `빈 아랫논이나 윗논에서 수위 ${percent(PADDY_WATER.plant)} 이상일 때 모내기하세요. 벼를 베면 같은 품종 씨나락 2개를 받아 다시 심을 수 있어요.`,
    ]};
  }
  const {home,entrance,name}=OUTDOOR_GATEWAYS[entry.origin],port=regionName(home)+' '+PLACES[entrance].name;
  if(entry.origin==='island'){
    return {steps:[
      `${port}에서 배를 타고 ${name}에 처음 도착하면 네 품종의 모종을 한 포기씩 받아요. 지금 보관 중인 ${entry.name} 모종은 ${context.volcanicGarden.saplings[cropId][varietyId]}포기예요.`,
      '빈 돌담밭에서 모종을 고르세요. 열매를 따면 같은 포기에서 다시 열려요. 심은 포기를 다른 모종으로 교체하면 원래 모종을 회수해요.',
    ]};
  }
  return {steps:[
    `${port}의 돌계단으로 ${name}에 처음 들어가면 네 품종의 씨뿌리를 하나씩 받아요. 지금 보관 중인 ${entry.name} 씨뿌리는 ${context.mistGarden.seeds[cropId][varietyId]}개예요.`,
    '숲의 빈 두둑에서 씨뿌리 하나를 심으세요. 다 자란 포기를 캐면 같은 품종의 씨뿌리 하나가 남아 다시 심을 수 있어요.',
  ]};
}
