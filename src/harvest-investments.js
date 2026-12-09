import {PRODUCE,produceValue,quoteStoredSale,sellStored} from './harvest-basket.js';
import {CROPS,REGIONS} from './farm.js';
import {BASIL,basilWindowView} from './window-basil.js';
import {POTATO_LAND_PRICE,potatoView} from './potato-field.js';
import {POTATO_PLOTS} from './potato-field-layout.js';
import {PADDY_ANNEX_PRICE} from './rice-paddy.js';
import {RAIN_GARDEN_PRICE,rainGardenView} from './rain-garden.js';
import {OX_LAND_PRICE,OX_HIRE_PER_ROW} from './ox-field.js';
import {OLIVE_LAND_PRICE} from './olive-terrace.js';
import {SHELVES} from './produce-store.js';
import {FIXTURES,SITES} from './homestead.js';
import {DRIP_PRICE,DRIP_BRANCH_PRICE} from './irrigation.js';
import {GREENHOUSE_PRICE,greenhouseStatus} from './greenhouse.js';
import {coverBlocksPlanting} from './cover-crops.js';
import {bedTitle} from './field-signs.js';
import {escapeText} from './panel-text.js';

function irrigationInvestment(context,regionId){
  const sites=context.home?.sites[regionId],network=context.irrigation?.gardens[regionId];
  if(!sites||!network)return null;
  const barrels=SITES.filter(s=>sites[s.id]?.fixture==='barrel');
  const target=barrels.find(s=>s.id===network.siteId)??barrels[0];
  if(!target){
    const empty=SITES.find(s=>sites[s.id]?.fixture===null);
    if(!empty)return null;
    return {id:'irrigation',name:'빗물통',price:FIXTURES.barrel.price,fixtureSite:empty.id,
      description:'비와 눈을 모아 재배상자에 줄 물을 저장해요.',button:'빗물통 놓을 자리 고르기'};
  }
  if(!network.owned||network.siteId!==target.id)return {
    id:'irrigation',name:network.owned?'기본 점적관 다시 연결':'빗물통 기본 점적관',price:network.owned?0:DRIP_PRICE,fixtureSite:target.id,
    description:target.name+'의 빗물통에서 한 밭의 뿌리로 물을 보내요.',button:'빗물통 연결 보기'};
  if(!network.branch?.owned)return {id:'irrigation',name:'점적 분기관',price:DRIP_BRANCH_PRICE,fixtureSite:target.id,
    description:target.name+'의 빗물통을 두 밭이 함께 쓰고, 밭마다 밸브를 따로 조절해요.',button:'분기관 연결 보기'};
  return null;
}

export function harvestInvestments(context){
  const {farm,windowBasil,potatoes,rainGarden,oliveTerrace,produceStore,archive,cover}=context;
  const regionId=farm.regionId;
  const rows=[{id:'seeds',name:'다음 파종용 씨앗',price:CROPS.carrot.price,description:'당근 씨앗 한 봉투 가격이에요. 씨앗 수첩에서 작물을 골라요.',button:'씨앗 수첩 열기'}];
  const window=basilWindowView(windowBasil,farm),empty=window.slots.indexOf(null);
  const extension=window.extensionPrice;
  if(!window.locked&&(empty>=0||extension!==null))rows.push({
    id:'basil',name:empty>=0?'바질 모종 한 포기':'바질 창가 확장',price:empty>=0?BASIL.seedlingPrice:extension,
    description:empty>=0?'잎을 여러 번 수확하거나 곁순을 물꽂이할 수 있어요.':'화분을 하나 더 놓아 물꽂이 모종도 심을 수 있어요.',
    site:{kind:'cottage-station',regionId,station:'cottage-basil'},button:'창가로 걷기'
  });
  if(!window.locked&&window.cutting?.rooted&&!window.hydro)rows.push({
    id:'hydro',name:'창가 바질 물재배 병',price:BASIL.hydro.lidPrice,description:'물꽂이 뿌리를 병 안에 남겨 잎을 여러 번 거둬요. 뚜껑과 첫 양액이 포함돼요.',
    site:{kind:'cottage-station',regionId,station:'cottage-basil'},button:'물꽂이 병으로 걷기'
  });
  const nextShelf=SHELVES[produceStore.gardens[regionId].level+1];
  if(!produceStore.readOnly&&nextShelf)rows.push({
    id:'shelf',name:'보관 선반 '+nextShelf.capacity+'칸',price:nextShelf.price,description:REGIONS[regionId].name+' 오두막에 수확물 '+nextShelf.capacity+'개를 남기고 씨앗 채반 '+nextShelf.trays+'칸을 함께 써요.',
    site:{kind:'cottage-station',regionId,station:'cottage-shelf'},button:'선반으로 걷기'
  });
  const irrigation=irrigationInvestment(context,regionId);
  if(irrigation)rows.push(irrigation);
  const annex=potatoView(potatoes,1);
  if(!annex.locked&&!annex.owned)rows.push({
    id:'potato',name:'씨감자밭 곁이랑',price:POTATO_LAND_PRICE,description:'이슬골에서 두 이랑의 감자를 동시에 기를 수 있어요.',
    site:{kind:'potato',regionId:'meadow',slot:1,station:POTATO_PLOTS[1].id},button:'곁이랑 보러 가기'
  });
  const rain=rainGardenView(rainGarden,farm);
  if(!rain.locked&&(!rainGarden.owned||rain.extensionPrice!==null))rows.push({
    id:'rain',name:rainGarden.owned?'빗물정원 반그늘 돌단':'빗물정원',price:rainGarden.owned?rain.extensionPrice:RAIN_GARDEN_PRICE,
    description:rainGarden.owned?'두 포기를 살려 두고 나눈 포기를 셋째 화단에 심을 수 있어요.':'이슬골에 촉촉한 물받이와 볕 드는 둑을 만들어 꽃을 길러요.',
    site:{kind:'garden-station',regionId:'meadow',station:'rainGarden'},button:'화단 자리 보러 가기'
  });
  if(!oliveTerrace.owned&&!oliveTerrace.readOnly)rows.push({
    id:'olive',name:'해풍 올리브밭',price:OLIVE_LAND_PRICE,description:'파도곶에 한 그루를 들여 청과나 완숙과로 거둬요.',
    site:{kind:'garden-station',regionId:'coast',station:'oliveTerrace'},button:'올리브밭 보러 가기'
  });
  if(context.oxField&&!context.oxField.owned&&!context.oxField.readOnly)rows.push({
    id:'ox',name:'구름재 공동 경작지',price:OX_LAND_PRICE,
    description:'당근 세 고랑을 손으로 갈거나 이웃 일소에 두 고랑 이상을 맡겨요. 한 고랑에 '+OX_HIRE_PER_ROW+'동전이에요.',
    site:{kind:'garden-station',regionId:'highland',station:'oxField'},button:'경작지 보러 가기'
  });
  const paddyPhase=context.paddy?.annex?.phase;
  if(paddyPhase==='available'||paddyPhase==='owned')rows.push({
    id:'rice',name:paddyPhase==='owned'?'곁논 바닥 고르기':'다랑논 동쪽 곁논',price:paddyPhase==='owned'?0:PADDY_ANNEX_PRICE,
    description:'빈 땅의 바닥을 고르고 둑을 쌓은 뒤, 물을 대고 남겨 둔 씨나락으로 모내기해요.',
    site:{kind:'garden-station',regionId:'meadow',station:'riceAnnex'},button:'곁논 터 보러 가기'
  });
  const house=greenhouseStatus(farm,archive);
  const beds=farm.regions[regionId].beds.flatMap((_,i)=>coverBlocksPlanting(cover,regionId,i)?[]:[i]);
  if(house.bedIndex===null&&beds.length)rows.push({
    id:'greenhouse',name:'재배 온실',price:house.unlocked?0:GREENHOUSE_PRICE,
    description:'재배상자 하나를 20°C로 유지해요. 비가 들지 않아 따로 물을 대야 해요.'+(house.unlocked?' 이미 설치할 수 있어요.':' 지역 품종 여섯 가지를 기증해도 지을 수 있어요.'),
    beds,button:'고른 밭으로 걷기'
  });
  return rows;
}

const goalKey=(region,row)=>[region,row.id,row.name,row.price,row.fixtureSite??''].join(':');
const unavailable=()=>({ok:false,message:'목표나 지갑, 바구니가 바뀌었어요. 현재 판매 수량을 다시 확인해 주세요.'});

export function quoteInvestmentSale(context,id,lot){
  const {farm,basket}=context,row=harvestInvestments(context).find(r=>r.id===id);
  if(!row||!Number.isSafeInteger(farm.coins)||farm.coins<0||typeof lot!=='string')return unavailable();
  const [crop,variety]=lot.split('/');
  if(lot!==crop+'/'+variety||!Object.hasOwn(PRODUCE,crop)||!Object.hasOwn(PRODUCE[crop].varieties,variety))return unavailable();
  const gap=row.price-farm.coins,unit=produceValue(crop,variety),held=basket.stock[crop]?.[variety];
  if(gap<=0||!Number.isSafeInteger(held)||held<=0||unit<=0)return unavailable();
  const amount=Math.min(held,Math.ceil(gap/unit)),revision=basket.revision;
  const sale=quoteStoredSale(basket,farm,crop,variety,amount,revision);
  if(!sale.ok)return sale;
  const balance=farm.coins+sale.coins;
  const ticket=[goalKey(farm.regionId,row),lot,farm.coins,revision,held,unit].join('|');
  return {...sale,id,lot,crop,variety,amount,unit,gap,balance,afterPurchase:balance-row.price,revision,ticket};
}
export function sellForInvestment(context,offer){
  if(!offer?.ok)return unavailable();
  const now=quoteInvestmentSale(context,offer.id,offer.lot);
  if(!now.ok||now.ticket!==offer.ticket)return unavailable();
  return sellStored(context.basket,context.farm,now.crop,now.variety,now.amount,now.revision);
}

function fundingChoices(context,row,lot,offer){
  const {farm,basket}=context,gap=row.price-farm.coins;
  if(row.price===0)return '<p role="status">수확물을 판매할 필요 없이 현장에서 진행할 수 있어요.</p>';
  if(gap<=0)return '<p role="status">지금 가진 동전으로 마련할 수 있어요. 구입 뒤 '+(-gap)+'동전이 남아요.</p>';
  const options=[];
  for(const crop of Object.values(PRODUCE))for(const [id,v] of Object.entries(crop.varieties)){
    const held=basket.stock[crop.id]?.[id],key=crop.id+'/'+id;
    if(held>0)options.push('<option value="'+key+'"'+(key===lot?' selected':'')+'>'+v.name+' · '+held+'개 ('+produceValue(crop.id,id)+'동전씩)</option>');
  }
  if(!options.length)return '<p role="status">바구니에 팔 수확물이 없어요. 다음 수확을 바구니에 담아 보세요.</p>';
  let sale='';
  if(offer?.ok){
    const after=offer.afterPurchase<0?'목표까지 '+(-offer.afterPurchase)+'동전 더 필요해요.':'구입 뒤 '+offer.afterPurchase+'동전이 남아요.';
    sale='<p role="status">'+offer.amount+'개를 팔면 '+offer.coins+'동전을 받아요. 바구니에 이 품종 '+offer.remaining+'개, 지갑에 '+offer.balance+'동전. '+after+'</p>'+
      '<button type="button" class="action alt" data-cmd="investment-sell" data-id="'+escapeText(offer.ticket)+'">'+PRODUCE[offer.crop].varieties[offer.variety].name+' '+offer.amount+'개 판매</button>';
  }else if(offer)sale='<p role="status">'+escapeText(offer.message)+'</p>';
  return '<div class="investment-sale"><label>목표 대금을 마련할 품종 <select data-investment-lot><option value="">바구니에서 고르기</option>'+options.join('')+'</select></label>'+sale+'</div>';
}

export function investmentGuide(context,{rows=harvestInvestments(context),target=null,lot='',offer=null}={}){
  const {farm,fieldSigns}=context;
  const items=rows.map(row=>{
    const gap=row.price-farm.coins,active=target===goalKey(farm.regionId,row);
    const price=row.price===0?'비용 없음':row.price+'동전'+(gap>0?' · '+gap+'동전 더 필요':' · 구입 가능');
    const picker=row.beds?'<label>온실을 놓을 밭 <select data-house-bed>'+row.beds.map(i=>'<option value="'+i+'">'+escapeText(bedTitle(fieldSigns,farm.regionId,i))+'</option>').join('')+'</select></label>':'';
    return '<li><label class="investment-target"><input type="radio" name="basket-investment" data-investment-target value="'+row.id+'" aria-describedby="investment-cost-'+row.id+'"'+(active?' checked':'')+'><strong>'+row.name+'</strong></label>'+
      '<small id="investment-cost-'+row.id+'">'+price+'</small><p>'+row.description+'</p>'+(active?fundingChoices(context,row,lot,offer):'')+picker+
      '<button type="button" class="action alt" data-cmd="investment-visit" data-id="'+row.id+'">'+row.button+'</button></li>';
  }).join('');
  return '<details class="investment-guide" data-book-fold="investments"><summary>수확 대금으로 할 일 · 보유 '+farm.coins+'동전</summary>'+
    '<fieldset><legend>구입 목표를 고르면 필요한 판매 수량을 계산해요.</legend><ul>'+items+'</ul></fieldset></details>';
}

export function investmentPlanner(context){
  let target=null,lot='',offer=null;
  function reset(){target=null;lot='';offer=null;}
  function chooseGoal(id){
    reset();
    const row=harvestInvestments(context).find(r=>r.id===id);
    if(row)target=goalKey(context.farm.regionId,row);
  }
  function chooseLot(value){lot=value;offer=null;}
  function render(){
    const rows=harvestInvestments(context),row=rows.find(r=>goalKey(context.farm.regionId,r)===target);
    if(!row)reset();
    if(lot&&row){
      const [crop,variety]=lot.split('/');
      if(!context.basket.stock[crop]?.[variety]||context.farm.coins>=row.price)chooseLot('');
      else offer=quoteInvestmentSale(context,row.id,lot);
    }
    return investmentGuide(context,{rows,target,lot,offer});
  }
  function sell(ticket){
    if(!offer?.ok||ticket!==offer.ticket)return unavailable();
    const result=sellForInvestment(context,offer);
    offer=null;
    return result;
  }
  return {reset,chooseGoal,chooseLot,render,sell};
}
