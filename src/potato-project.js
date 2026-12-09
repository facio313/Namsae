import {CROPS,REGIONS} from './farm.js';
import {POTATO,POTATO_LAND_PRICE,SEED_POTATO_PRICE,potatoView,restorePotatoes} from './potato-field.js';
import {POTATO_PLOTS} from './potato-field-layout.js';

const unit=POTATO.varieties.standard.unitValue;
const reply=(action,button,hint,details={})=>({action,button,hint,...details});
function ridge(slot,hint){
  const mark=POTATO_PLOTS[slot];
  return reply('project-site',mark.name+'으로 가기',hint,{site:{kind:'potato',regionId:'meadow',slot,station:mark.id}});
}
function shelf(region,hint){
  return reply('project-site','보관 선반으로 가기',hint,{site:{kind:'cottage-station',regionId:region,station:'cottage-shelf'},panel:'produce-store'});
}

// If the starting money was already spent, lead to an actual lot or plant that can pay for seed.
function recoverSeedMoney({farm,basket,produceStore},regions){
  const why='보유 '+farm.coins+'동전 · 씨감자 한 알까지 '+(SEED_POTATO_PRICE-farm.coins)+'동전 부족. ';
  if(Object.values(basket.stock).some(lot=>Object.values(lot).some(n=>n>0)))
    return reply('basket','수확 바구니 열기',why+'바구니에 있는 수확물을 팔아 씨감자 값을 마련하세요.');
  const stored=regions.find(id=>Object.values(produceStore?.gardens?.[id]?.stock??{}).some(n=>n>0));
  if(stored)return shelf(stored,why+REGIONS[stored].name+' 보관 선반의 수확물을 꺼내 바구니에서 파세요.');
  let growing;
  for(const id of regions)for(const bed of farm.regions[id].beds)for(const p of bed){
    if(!p.cropId)continue;
    const entry=p.cropId+'/'+p.varietyId,name=CROPS[p.cropId].varieties[p.varietyId].name;
    const goal=reply('cultivars','재배지 찾기',why+REGIONS[id].name+'의 '+name+
      (p.growth===1?'을 수확해 파세요.':'을 길러 수확한 뒤 파세요.'),{entry});
    if(p.growth===1)return goal;
    growing??=goal;
  }
  if(growing)return growing;
  const seed=Object.keys(CROPS).find(id=>farm.seeds[id]>0);
  if(seed)return reply('cultivars','보유 씨앗으로 기르기',why+'보유한 '+CROPS[seed].name+' 씨앗을 빈 밭에서 길러 수확물을 파세요.',{entry:seed+'/standard'});
  return reply('project-site','샘가 모종원으로 가기',why+'샘가 모종원에서 상추 품종을 배우거나 오늘의 무료 모종을 받아 길러 파세요.',
    {site:{kind:'garden-station',regionId:'meadow',station:'springNursery'}});
}

function advice(context,state){
  const {basket,farm,produceStore}=context;
  const plots=POTATO_PLOTS.map((_,i)=>potatoView(state,i));
  if(plots[0].locked)return ridge(0,'이 정원에서 읽을 수 있는 감자밭 저장 기록이 필요해요.');
  const firstDug=Boolean(state.dugPlots&1),annexDug=Boolean(state.dugPlots&2);
  const stock=basket.stock.potato?.standard??0,paid=basket.soldPotatoes;
  const saving=firstDug&&state.keptSeed&&paid&&!state.ownsAnnex;
  const gap=Math.max(0,POTATO_LAND_PRICE-farm.coins),balance='보유 '+farm.coins+'동전';
  const regions=[farm.regionId,...Object.keys(REGIONS).filter(id=>id!==farm.regionId)];
  const potatoesOnShelf=regions.find(id=>produceStore?.gardens?.[id]?.stock?.['potato/standard']>0);
  const sprouting=state.sproutReadyAt!=null;
  const plantingStock=state.seeds>0||sprouting||stock>0||potatoesOnShelf||plots.some(p=>!['empty','land'].includes(p.stage));
  if(saving&&!gap&&(plantingStock||farm.coins>=POTATO_LAND_PRICE+SEED_POTATO_PRICE))
    return ridge(1,balance+' · 곁이랑 매입 '+POTATO_LAND_PRICE+'동전. 두 번째 이랑을 사세요.');
  if(saving&&!gap&&!plantingStock)
    return ridge(0,balance+' · 곁이랑 '+POTATO_LAND_PRICE+'동전과 파종할 씨감자 '+SEED_POTATO_PRICE+'동전이 필요해요. 먼저 첫이랑에 심을 씨감자 한 알을 구입하세요.');
  if(!state.keptSeed&&stock>0&&!sprouting)
    return ridge(0,'보관한 수미감자 한 알을 싹틔움 상자에 놓으세요. 게임 하루 뒤 다음 씨감자가 돼요.');
  if((!paid||saving&&gap>0)&&stock>0){
    const sell=saving?Math.min(stock,Math.ceil(gap/unit)):1;
    return reply('basket','수확 바구니 열기',balance+' · '+(saving?'곁이랑까지 '+gap+'동전. ':'')+
      '수미감자 '+sell+'알을 팔아 '+(sell*unit)+'동전을 받으세요. 한 알씩 또는 모두 팔 수 있어요.');
  }
  if(potatoesOnShelf&&(!paid||!state.keptSeed||saving&&gap>0))
    return shelf(potatoesOnShelf,REGIONS[potatoesOnShelf].name+' 선반의 수미감자를 바구니로 꺼내'+(!state.keptSeed?' 다음 씨감자로 남기세요.':' 파세요.'));

  // Among the remaining ridges, use a planted one before asking for another seed.
  const needed=POTATO_PLOTS.map((_,i)=>i).filter(i=>plots[i].owned&&!(state.dugPlots&(1<<i)));
  const eligible=needed.length?needed:POTATO_PLOTS.map((_,i)=>i).filter(i=>plots[i].owned);
  const slot=eligible.find(i=>plots[i].stage==='ripe')??eligible.find(i=>plots[i].stage!=='empty')??eligible[0];
  const plot=plots[slot],name=POTATO_PLOTS[slot].name;
  const budget=saving&&gap?'곁이랑까지 '+gap+'동전 · 현재 '+farm.coins+'동전. ':'';
  if(plot.stage==='ripe'){
    const reserve=!state.keptSeed||!state.seeds&&!sprouting;
    const amount=plot.quantity-Number(reserve);
    const result=basket.mode==='store'?'바구니에 '+amount+'알 담기':amount+'알을 '+(amount*unit)+'동전에 판매';
    return ridge(slot,budget+name+'에서 '+(reserve?'다음 씨감자 한 알을 남기고 ':'')+result+'를 고르세요.');
  }
  if(plot.stage!=='empty'){
    const care=plot.dry?'흙이 말라 생장이 멈췄어요. 골에 물을 주세요.':
      plot.canHill?'잎이 퍼졌어요. 흙 북주기로 수확을 두 알에서 네 알로 늘리세요.':
      plot.canWater?'흙 수분이 '+plot.moisture+'%예요. 골에 물을 주세요.':'정원에서 시간을 보내세요. 잎이 누렇게 마르면 캘 수 있어요.';
    return ridge(slot,budget+name+' 생장 '+plot.growth+'% · '+care);
  }
  if(state.seeds>0)return ridge(slot,budget+name+'의 빈 흙에 보유한 씨감자 '+state.seeds+'알 중 한 알을 심으세요.');
  if(sprouting)return ridge(slot,budget+'싹틔움 상자에서 씨감자 한 알이 자라고 있어요. 정원에서 '+Math.max(0,state.sproutReadyAt-farm.elapsed)+'초를 더 보낸 뒤 '+name+'에 심으세요.');
  if(stock>0)return ridge(slot,budget+'바구니의 수미감자 한 알을 싹틔워 다음 파종에 쓰세요.');
  if(potatoesOnShelf)return shelf(potatoesOnShelf,'바구니에 씨감자로 쓸 알이 없어요. '+REGIONS[potatoesOnShelf].name+' 선반에서 수미감자를 한 알 꺼내 싹틔우세요.');
  if(farm.coins<SEED_POTATO_PRICE)return recoverSeedMoney(context,regions);
  return ridge(slot,budget+name+'에서 씨감자 한 알을 '+SEED_POTATO_PRICE+'동전에 구입한 뒤 심으세요.'+(budget?'':' '+balance+'.'));
}

export function potatoProjectAdvice(context){
  const state=context.potatoes??restorePotatoes(null,context.farm);
  const count=[Boolean(state.dugPlots&1),state.keptSeed,context.basket.soldPotatoes,state.ownsAnnex,Boolean(state.dugPlots&2)].filter(Boolean).length;
  if(count===5)return {count,...reply('done','두 이랑 수확 완료','씨감자를 이어 심고, 수미감자를 팔아 두 이랑을 가꿨어요. 첫이랑과 곁이랑 양쪽에서 직접 수확했어요.')};
  return {count,...advice(context,state)};
}
