import {CROPS,REGIONS,getConditions,harvestCell} from './farm.js';
import {FRUIT_TREES,getOrchardTrees,harvestTree} from './orchard.js';
import {harvestWithBorder,pollinatedHarvest} from './flower-borders.js';

import {BASIL} from './window-basil.js';
import {canReceiveProduce} from './produce-payout.js';
import {VOLCANIC_FRUITS} from './volcanic-garden.js';
import {MIST_CROPS} from './mist-garden.js';
import {OLIVE} from './olive-terrace.js';
import {POTATO} from './potato-field.js';
import {RICE_VARIETIES} from './rice-paddy.js';

const rice={id:'rice',name:'벼',varieties:Object.fromEntries(Object.entries(RICE_VARIETIES).map(([id,v])=>[id,{...v,unitValue:v.coins}]))};
export const PRODUCE={...CROPS,...FRUIT_TREES,...VOLCANIC_FRUITS,...MIST_CROPS,potato:POTATO,rice,basil:BASIL,olive:OLIVE};
const safeCount=n=>Number.isSafeInteger(n)&&n>=0;
const known=(table,id)=>typeof id==='string'&&Object.hasOwn(table,id);
const result=(ok,message,extra={})=>({ok,message,...extra});
export function produceValue(id,v){
  const item=PRODUCE[id]?.varieties?.[v];
  return item?.unitValue??item?.value??0;
}

export function restoreBasket(raw){
  const stock={},deliveries={};
  for(const id of Object.keys(PRODUCE)){
    stock[id]={};
    for(const v of Object.keys(PRODUCE[id].varieties)){
      if(v==='heirloom' && !Object.hasOwn(raw?.stock?.[id]??{},v))continue;
      stock[id][v]=safeCount(raw?.stock?.[id]?.[v])?raw.stock[id][v]:0;
    }
  }
  for(const r of Object.keys(REGIONS)){
    const d=raw?.deliveries?.[r];
    deliveries[r]={
      last:safeCount(d?.last)?d.last:0,
      seasons:safeCount(d?.seasons)&&d.seasons<16?d.seasons:0,
      total:safeCount(d?.total)?d.total:0
    };
  }
  return {mode:raw?.mode==='store'?'store':'sell',stock,deliveries,soldPotatoes:raw?.soldPotatoes===true,revision:safeCount(raw?.revision)?raw.revision:0};
}

export function finishHarvest(basket,farm,before,id,v,count,harvested,returnsSeed) {
  if(!harvested.ok||basket.mode!=='store')return harvested;
  const quantity=(basket.stock[id][v]??0)+count;
  if(!safeCount(quantity))return harvested;
  // Both harvest paths paid the exact variety price, including any pollination
  // bonus. A stored harvest moves that entire payout back out of the wallet.
  farm.coins=before;basket.stock[id][v]=quantity;basket.revision++;
  const name=PRODUCE[id].varieties[v].name;
  const bonus=harvested.bonusFruit?' 꽃가루받이 덤열매 1개 포함.':harvested.trainedBonus?' 지지대 수확 1개 포함.':'';
  const selected=harvested.selection?' · 새 품종 '+harvested.selection+' 등록!':'';
  return {...harvested,coins:0,bonusCoins:0,stored:count,message:name+' '+count+'개를 바구니에 담았어요.'+bonus+(returnsSeed?' 씨앗 +1':'')+selected};
}
function canGatherCell(basket,farm,id,v,quantity){
  return canReceiveProduce(basket,farm,id,v,quantity,produceValue(id,v))&&safeCount(farm.seeds[id]+1)&&safeCount(farm.harvests[id]+1);
}
const full=()=>result(false,'수확물을 받을 바구니와 보관 수량을 확인해 주세요.');
export function gatherBed(basket,borders,farm,b,c) {
  const cell=farm.regions[farm.regionId].beds[b]?.[c];
  const id=cell?.cropId,v=cell?.varietyId,before=farm.coins;
  if(id&&cell.growth===1){
    const bonus=pollinatedHarvest(borders,farm,b,c);
    if(!canGatherCell(basket,farm,id,v,1+Number(cell.trained===true)+Number(bonus))||
      (bonus&&!safeCount(borders.bonusHarvests[farm.regionId][id]+1)))return full();
  }
  const harvested=harvestWithBorder(borders,farm,b,c);
  return finishHarvest(basket,farm,before,id,v,harvested.quantity,harvested,true);
}
export function gatherContainer(basket,farm,cell) {
  const id=cell?.cropId,v=cell?.varietyId,before=farm.coins;
  if(id&&cell.growth===1&&!canGatherCell(basket,farm,id,v,1))return full();
  const harvested=harvestCell(farm,cell);
  return finishHarvest(basket,farm,before,id,v,harvested.quantity,harvested,true);
}
export function gatherTree(basket,orchard,farm,slot) {
  const tree=getOrchardTrees(orchard,farm)[slot];
  if(tree?.ripeness===1&&(!canReceiveProduce(basket,farm,tree.fruitId,tree.varietyId,tree.fruitCount,tree.unitValue)||
    !safeCount(orchard.harvests[tree.fruitId][tree.varietyId]+tree.fruitCount)))return full();
  const before=farm.coins,harvested=harvestTree(orchard,farm,slot);
  return finishHarvest(basket,farm,before,tree?.fruitId,tree?.varietyId,harvested.quantity,harvested,false);
}
export function quoteStoredSale(basket,farm,id,v,amount,revision){
  if(revision!==basket.revision||!safeCount(revision+1))return result(false,'바구니가 바뀌었어요. 수량을 확인해 주세요.');
  if(!known(PRODUCE,id)||!known(PRODUCE[id].varieties,v)||!safeCount(amount)||amount===0||(basket.stock[id][v]??0)<amount)
    return result(false,'팔 수확물과 수량을 골라 주세요.');
  const coins=amount*produceValue(id,v);
  if(!safeCount(farm.coins+coins))return result(false,'지갑에 동전을 더 담을 수 없어요.');
  return result(true,'',{coins,remaining:basket.stock[id][v]-amount});
}
export function sellStored(basket,farm,id,v,amount,revision){
  const offer=quoteStoredSale(basket,farm,id,v,amount,revision);
  if(!offer.ok)return offer;
  const {coins,remaining}=offer;
  basket.stock[id][v]=remaining;farm.coins+=coins;basket.revision++;
  if(id==='potato')basket.soldPotatoes=true;
  return result(true,PRODUCE[id].varieties[v].name+' '+amount+'개 판매 · 동전 +'+coins,{coins});
}

// A garden requests one basket each season. Later seasons invite a grower to
// mix annual crops, early cultivars and the orchard's perennial harvest.
const menus={
  meadow:[
    ['봄나들이 채소', [['carrot',2],['pea',1]]],
    ['양봉가의 여름 간식', [['plum',2],['strawberry',1]]],
    ['가을 쌈 한 상', [['lettuce',2],['carrot',1,'early']]],
    ['겨울 오두막 식탁', [['pumpkin',1],['carrot',2]]]
  ],
  coast:[
    ['갯마을 봄 소풍', [['strawberry',2],['tomato',1]]],
    ['나루터의 여름 장', [['eggplant',2],['tomato',1,'early']]],
    ['가을 뱃길 간식', [['corn',1],['strawberry',2]]],
    ['밀감 나눔 날', [['satsuma',3],['tomato',1]]]
  ],
  highland:[
    ['고갯길 첫 장', [['pumpkin',1],['lavender',2]]],
    ['산중 여름 부엌', [['corn',2],['pea',1]]],
    ['사과 따는 저녁', [['apple',2],['pumpkin',1,'early']]],
    ['눈길의 씨앗 모임', [['lavender',2],['corn',1,'early']]]
  ]
};
const orderOfSeasons=['spring','summer','autumn','winter'];
export function seasonalBasket(basket,farm,regionId=farm.regionId) {
  if(!known(REGIONS,regionId))return null;
  const climate=getConditions(farm,regionId),season=orderOfSeasons.indexOf(climate.seasonId);
  const serial=(climate.year-1)*4+season+1;
  const [title,menu]=menus[regionId][season];
  const ingredients=menu.map(([id,target,variety])=>{
    const suitable=variety?[variety]:Object.keys(PRODUCE[id].varieties).sort((a,b)=>produceValue(id,a)-produceValue(id,b));
    let remaining=target,coins=0;const take=[];
    for(const v of suitable){
      const n=Math.min(remaining,basket.stock[id][v]??0);
      if(n){take.push({v,quantity:n});coins+=n*produceValue(id,v);remaining-=n;}
    }
    return {id,target,variety,missing:remaining,take,coins};
  });
  const delivered=basket.deliveries[regionId].last>=serial;
  const premium=5+season;
  return {regionId,title,serial,season,ingredients,premium,
    ready:!delivered&&ingredients.every(i=>i.missing===0),delivered,
    coins:ingredients.reduce((sum,i)=>sum+i.coins,premium)};
}
export function deliverBasket(basket,farm,regionId,serial,revision){
  if(regionId!==farm.regionId||revision!==basket.revision||!safeCount(revision+1))return result(false,'현재 정원과 바구니를 다시 확인해 주세요.');
  const order=seasonalBasket(basket,farm,regionId);
  if(!order||order.serial!==serial||!order.ready)return result(false,'이번 계절의 꾸러미 재료를 확인해 주세요.');
  if(!safeCount(farm.coins+order.coins)||!safeCount(basket.deliveries[regionId].total+1))return result(false,'지갑에 보상을 담을 수 없어요.');
  for(const row of order.ingredients)for(const item of row.take)basket.stock[row.id][item.v]-=item.quantity;
  const d=basket.deliveries[regionId];d.last=serial;d.total++;d.seasons|=1<<order.season;
  farm.coins+=order.coins;basket.revision++;
  return result(true,order.title+' 꾸러미를 전했어요. 동전 +'+order.coins,{coins:order.coins});
}
