import {DAY_SECONDS,START_SECONDS,getConditions} from './garden-weather.js';
import {recordGardenHarvest} from './homestead.js';
import {receiveProduce,payoutNote} from './produce-payout.js';
import {POTATO_PLOTS} from './potato-field-layout.js';

export const POTATO = {id:'potato',name:'감자',english:'Potato',botanical:'Solanum tuberosum L.',varieties:{standard:{id:'standard',name:'수미감자',english:'Superior',unitValue:3}}};
export const SEED_POTATO_PRICE=5, POTATO_LAND_PRICE=24;
const mature=12000, hillStart=3000, hillEnd=9000, growMoisture=180;
const waterPerSecond={clear:-6,cloudy:-3,mist:-1,rain:7,snow:2};
const growthPerSecond={spring:100,summer:85,autumn:100,winter:45};
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const validClock=n=>integer(n)&&Number.isSafeInteger(n+START_SECONDS);
const failed=message=>({ok:false,message});
const success=(message,more={})=>({ok:true,message,...more});
const unreadable=new WeakMap();
const empty=()=>({planted:false,growth:0,moisture:0,hilled:false});
function validPlot(p){
  if(typeof p?.planted!=='boolean'||typeof p.hilled!=='boolean'||!integer(p.growth)||p.growth>mature||
    !integer(p.moisture)||p.moisture>1000)return false;
  return p.planted?(!p.hilled||p.growth>=hillStart):p.growth===0&&p.moisture===0&&!p.hilled;
}

export function restorePotatoes(raw,farm){
  const state={version:1,elapsed:farm.elapsed,seeds:0,sproutReadyAt:null,harvested:0,dugPlots:0,keptSeed:false,ownsAnnex:false,revision:0,plots:POTATO_PLOTS.map(empty)};
  if(raw==null)return state;
  if(raw.version!==1||!validClock(raw.elapsed)||raw.elapsed>farm.elapsed||!integer(raw.seeds)||!integer(raw.harvested)||
    (raw.dugPlots!==undefined&&(!integer(raw.dugPlots)||raw.dugPlots>3||!raw.ownsAnnex&&(raw.dugPlots&2)||raw.harvested===0&&raw.dugPlots!==0))||
    (raw.keptSeed!==undefined&&typeof raw.keptSeed!=='boolean')||
    (raw.sproutReadyAt!=null&&(!validClock(raw.sproutReadyAt)||raw.sproutReadyAt<=raw.elapsed||
    raw.sproutReadyAt-raw.elapsed>DAY_SECONDS||!integer(raw.seeds+1)))||
    !integer(raw.revision)||typeof raw.ownsAnnex!=='boolean'||!Array.isArray(raw.plots)||raw.plots.length!==2||
    ![0,1].every(i=>validPlot(raw.plots[i]))||(!raw.ownsAnnex&&raw.plots[1].planted)){
    unreadable.set(state,structuredClone(raw));
    return state;
  }
  Object.assign(state,structuredClone(raw));
  // Before the annex belonged to this garden, every recorded potato came from the home ridge.
  if(raw.dugPlots===undefined&&raw.harvested>0&&!raw.ownsAnnex)state.dugPlots=1;
  advancePotatoes(state,farm);
  return state;
}
export function serializePotatoes(state){
  return unreadable.has(state)?structuredClone(unreadable.get(state)):state;
}

function grow(plot,span,change,rate){
  // Count whole seconds whose ending moisture permits growth. Integer units
  // keep a long rest equivalent to watering and walking one second at a time.
  const before=plot.moisture;
  const growingSeconds=change<0?Math.floor((before-growMoisture)/-change):
    span-Math.max(0,Math.ceil((growMoisture-before)/change)-1);
  plot.growth=Math.min(mature,plot.growth+rate*Math.max(0,Math.min(span,growingSeconds)));
  plot.moisture=Math.max(0,Math.min(1000,before+span*change));
  if(plot.growth===mature)plot.moisture=0;
}
export function advancePotatoes(state,farm){
  if(!validClock(farm.elapsed)||unreadable.has(state)||farm.elapsed<=state.elapsed)return;
  if(state.sproutReadyAt!==null&&farm.elapsed>=state.sproutReadyAt){
    state.sproutReadyAt=null;state.seeds++;state.keptSeed=true;
  }
  while(state.elapsed<farm.elapsed){
    const growing=state.plots.filter(p=>p.planted&&p.growth<mature);
    if(!growing.length){state.elapsed=farm.elapsed;return;}
    const span=Math.min(farm.elapsed-state.elapsed,DAY_SECONDS-(state.elapsed+START_SECONDS)%DAY_SECONDS);
    const {weatherId,seasonId}=getConditions(state,'meadow');
    for(const p of growing)grow(p,span,waterPerSecond[weatherId],growthPerSecond[seasonId]);
    state.elapsed+=span;
  }
}

export function potatoView(state,index){
  const plot=state.plots[index];
  if(!plot||!POTATO_PLOTS[index])return null;
  const owned=index===0||state.ownsAnnex;
  const {growth,hilled,planted,moisture}=plot;
  const stage=!owned?'land':!planted?'empty':growth===mature?'ripe':growth<1200?'buried':growth<hillStart?'sprout':growth<hillEnd?'leaves':'filling';
  return {stage,owned,hilled,moisture:Math.round(moisture/10),growth:Math.floor(growth*100/mature),quantity:hilled?4:2,
    canHill:planted&&!hilled&&growth>=hillStart&&growth<hillEnd,canWater:planted&&growth<mature&&moisture<=550,
    dry:planted&&growth<mature&&moisture<growMoisture,locked:unreadable.has(state)};
}

export function workPotatoes(state,farm,basket,index,action,revision,basketRevision,home){
  if(farm.regionId!=='meadow'||!Number.isInteger(index)||!POTATO_PLOTS[index])return failed('이슬골 씨감자밭으로 걸어가세요.');
  if(unreadable.has(state))return failed('이 씨감자밭의 저장 기록을 현재 판에서 읽을 수 없어요.');
  if(revision!==state.revision||!integer(revision)||!integer(revision+1))return failed('밭의 상태가 바뀌었어요. 다시 확인해 주세요.');
  advancePotatoes(state,farm);
  const plot=state.plots[index],view=potatoView(state,index);
  const debit=price=>integer(farm.coins)&&farm.coins>=price;
  // A tuber waiting for its eyes to sprout already occupies one seed-stock slot.
  const roomForSeeds=amount=>integer(state.seeds+Number(state.sproutReadyAt!==null)+amount);
  let reply;
  if(action==='buy-land'){
    if(index!==1||view.owned)return failed('이미 가꿀 수 있는 이랑이에요.');
    if(!debit(POTATO_LAND_PRICE))return failed('곁이랑 매입에는 '+POTATO_LAND_PRICE+'동전이 필요해요.');
    farm.coins-=POTATO_LAND_PRICE;state.ownsAnnex=true;
    reply=success('곁이랑을 샀어요. 이제 두 이랑에서 감자를 따로 기를 수 있어요.');
  }else if(!view.owned)return failed('먼저 이 땅을 매입해 주세요.');
  else if(action==='buy-seed'){
    if(!debit(SEED_POTATO_PRICE)||!roomForSeeds(1))return failed('씨감자를 살 동전과 보관 수량을 확인해 주세요.');
    farm.coins-=SEED_POTATO_PRICE;state.seeds++;
    reply=success('싹눈이 있는 수미 씨감자 한 알을 샀어요.');
  }else if(action==='sprout'){
    if(state.sproutReadyAt!==null)return failed('이랑 곁 상자에서 이미 한 알이 싹을 틔우고 있어요.');
    const stock=basket?.stock?.potato;
    if(!integer(basketRevision)||basket?.revision!==basketRevision||!integer(basketRevision+1)||
      !integer(stock?.standard)||stock.standard===0||!roomForSeeds(1)||!validClock(farm.elapsed+DAY_SECONDS))
      return failed('바구니의 수미감자 남은 수량과 씨감자 자리를 확인해 주세요.');
    stock.standard--;basket.revision++;
    state.sproutReadyAt=farm.elapsed+DAY_SECONDS;
    reply=success('바구니에서 수미감자 한 알을 꺼내 싹틔움 상자에 놓았어요. 게임 하루 뒤 씨감자가 돼요.');
  }else if(action==='plant'){
    if(plot.planted||state.seeds<1)return failed('빈 이랑과 씨감자 한 알이 필요해요.');
    state.seeds--;Object.assign(plot,{planted:true,growth:0,moisture:580,hilled:false});
    reply=success('씨감자 한 알을 싹눈 따라 나누어 심었어요.');
  }else if(action==='water'){
    if(!view.canWater)return failed('자라는 이랑의 흙이 마르면 물을 줄 수 있어요.');
    plot.moisture=Math.min(1000,plot.moisture+480);
    reply=success('감자 골을 따라 물을 주었어요.');
  }else if(action==='hill'){
    if(!view.canHill)return failed('잎이 퍼진 뒤 알 굵기 전까지 한 번 북을 줄 수 있어요.');
    plot.hilled=true;
    reply=success('줄기 밑동에 흙을 모아 햇빛이 감자에 닿지 않게 덮었어요.');
  }else if(action==='harvest'||action==='reserve'){
    if(view.stage!=='ripe')return failed('잎이 누렇게 마르면 감자를 캘 수 있어요.');
    const reserve=Number(action==='reserve'),quantity=view.quantity-reserve;
    if(!integer(state.harvested+view.quantity)||!roomForSeeds(reserve))return failed('씨감자 보관 수량과 수확 기록을 확인해 주세요.');
    const payout=receiveProduce(basket,farm,'potato','standard',quantity,POTATO.varieties.standard.unitValue);
    if(!payout)return failed('수확물을 담을 자리와 지갑을 확인해 주세요.');
    state.seeds+=reserve;state.harvested+=view.quantity;state.dugPlots|=1<<index;
    if(reserve)state.keptSeed=true;
    if(payout.coins&&basket)basket.soldPotatoes=true;
    Object.assign(plot,empty());
    const scraps=recordGardenHarvest(home,farm.regionId);
    reply=success('수미감자 '+view.quantity+'알 수확'+(reserve?' · 다음 파종용 1알 남김':'')+payoutNote(payout)+scraps,{...payout,reserved:reserve,quantity:view.quantity});
  }else return failed('감자밭에서 할 일을 골라 주세요.');
  state.revision++;
  return reply;
}
