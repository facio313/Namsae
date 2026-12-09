import {CROPS,REGIONS} from './farm.js';
import {SEASONS} from './seasons.js';
import {PRODUCE,produceValue,quoteStoredSale,sellStored,seasonalBasket,deliverBasket} from './harvest-basket.js';
import {specimenImage} from './specimen-image.js';
import {KEEPERS} from './keepers.js';

const button=(text,cmd,id,disabled=false)=>`<button type="button" class="action alt" data-cmd="basket-${cmd}" data-id="${id}" ${disabled?'disabled':''}>${text}</button>`;
export const produceArt=(id,v)=>Object.hasOwn(CROPS,id)?specimenImage(id,v):specimenImage(id+'-'+v);
const localBooks={island:'검은모래섬 수첩',mist:'비안개숲 수첩'};

export function harvestLabel(basket,action,coins){
  if(basket?.mode==='store')return action+' 바구니에 담기';
  return action+' 팔기'+(Number.isFinite(coins)?' · '+coins+'동전':'');
}
export function basketPanel(basket,farm,exchangeLink=()=> '') {
  function orderCard(atKeeper) {
    const r=farm.regionId,order=seasonalBasket(basket,farm),keeper=KEEPERS[r];
    const ingredients=order.ingredients.map(row=>{
      const name=row.variety?PRODUCE[row.id].varieties[row.variety].name:PRODUCE[row.id].name;
      const have=row.target-row.missing;
      return `<div class="basket-ingredient"><span>${name}</span><strong>${have} / ${row.target}개</strong></div>`;
    }).join('');
    const allocation=order.ready?order.ingredients.flatMap(row=>row.take.map(item=>PRODUCE[row.id].varieties[item.v].name+' '+item.quantity+'개')).join(' · '):'';
    const action=atKeeper?button('꾸러미 건네기','deliver',[r,order.serial,basket.revision].join(':'),!order.ready)
      :'<button class="action alt" data-cmd="walk-keeper">'+keeper.name+' 만나러 가기</button>';
    return `<section class="specimen seasonal-basket"><small class="sub">${REGIONS[r].name} · ${SEASONS[order.season].name} 꾸러미</small><h3>${order.title}</h3>
      ${order.delivered?'<p>이번 계절의 꾸러미를 전했어요. 다음 계절에 새로운 부탁이 도착합니다.</p>':
      '<p>'+keeper.name+'에게 바구니에 담아 둔 수확물을 건네세요. 수확물 값에 사례금 '+order.premium+'동전을 더해 받습니다.</p>'+ingredients+
      (allocation?'<small class="sub">건넬 품종 · '+allocation+' · 합계 '+order.coins+'동전</small>':'')+'<div class="actions">'+action+(atKeeper?'<button class="action alt" data-cmd="open-basket">내 수확 바구니 열기</button>':'')+'</div>'}</section>`;
  }
  function saleText(quote){
    return quote.ok?quote.coins+'동전 받기 · 판매 후 '+quote.remaining+'개 남음':quote.message;
  }
  function portion(id,variety,quantity){
    if(quantity<3)return '';
    const ticket=[id,variety,basket.revision].join(':'),offer=quoteStoredSale(basket,farm,id,variety,2,basket.revision);
    return '<details class="basket-quantity"><summary>팔 수량 고르기</summary><div>'+
      '<label>팔 수량 <input data-sale-quantity="'+ticket+'" type="number" min="1" max="'+quantity+'" step="1" value="2" inputmode="numeric"></label>'+
      '<output aria-live="polite">'+saleText(offer)+'</output>'+button('이 수량 판매','sell',ticket+':2',!offer.ok)+'</div></details>';
  }
  function updateQuantity(input){
    const [id,variety,revision]=input.dataset.saleQuantity.split(':'),amount=input.valueAsNumber;
    const offer=quoteStoredSale(basket,farm,id,variety,amount,Number(revision));
    const box=input.closest('.basket-quantity'),control=box.querySelector('button');
    box.querySelector('output').textContent=saleText(offer);
    control.disabled=!offer.ok;control.dataset.id=offer.ok?input.dataset.saleQuantity+':'+amount:'';
  }
  function render(location,shelfLink=''){
    const items=[];
    let stored=0;
    for(const p of Object.values(PRODUCE))for(const v of Object.keys(p.varieties)){
      const qty=basket.stock[p.id][v];if(!qty)continue;
      stored+=qty;
      const prefix=[p.id,v,basket.revision].join(':')+':';
      const unit=produceValue(p.id,v);
      items.push(`<li class="basket-lot"><img src="${produceArt(p.id,v)}" width="62" height="62" alt=""><div class="basket-lot-title">
        <strong>${p.varieties[v].name}</strong><small>보유 ${qty}개 · 한 개에 ${unit}동전</small></div>
        <div class="basket-sales" role="group" aria-label="${p.varieties[v].name} 판매">${button('1개 판매','sell',prefix+'1')}${qty>1?button(qty+'개 모두 판매','sell',prefix+qty):''}</div>${portion(p.id,v,qty)}</li>`);
    }
    const modes=[['sell','바로 판매'],['store','바구니에 담기']].map(([id,name])=>
      `<button class="chip ${basket.mode===id?'active':''}" aria-pressed="${basket.mode===id}" data-cmd="basket-mode" data-id="${id}">${name}</button>`).join('');
    const seals=Object.entries(basket.deliveries).map(([id,d])=>{
      const seasons=SEASONS.filter((_,index)=>d.seasons&(1<<index)).map(s=>s.name).join(' · ');
      return `<div class="basket-ingredient"><span>${REGIONS[id].name}</span><strong>${seasons||'첫 꾸러미를 기다립니다'}</strong></div>`;
    }).join('');
    const back=Object.hasOwn(localBooks,location)?'<button type="button" class="action alt" data-cmd="'+location+'-book">'+localBooks[location]+'으로 돌아가기</button>':'';
    return back+`<section class="basket-page"><header class="basket-heading"><i class="item item-2" aria-hidden="true"></i>
      <div><strong>${stored}<small>개</small></strong><span>${items.length?items.length+'가지 수확물을 담았어요':'바구니가 비어 있어요'}</span></div></header>
      <div class="basket-method"><div><h4>다음 수확을 하면</h4><p>모든 정원과 오두막에 적용됩니다.</p></div>
      <div class="basket-switch" role="group" aria-label="다음 수확 방법">${modes}</div></div>
      ${shelfLink}
      ${items.length?'<ul class="basket-ledger" aria-label="보관 중인 수확물">'+items.join('')+'</ul>':''}
      <div class="basket-deliveries">${exchangeLink()}${back?'':orderCard(false)+'<details class="basket-seals"><summary>이웃의 계절 인장</summary>'+seals+'</details>'}</div></section>`;
  }
  function handle(cmd,id,{atKeeper,changed,refresh,hint}){
    if(!cmd.startsWith('basket-'))return false;
    let answer;
    if(cmd==='basket-mode'&&(id==='sell'||id==='store')){
      basket.mode=id;answer={ok:true,message:id==='store'?'다음 수확부터 바구니에 담습니다.':'다음 수확부터 바로 판매합니다.'};
    }
    const [a,b,c,d]=(id??'').split(':');
    if(cmd==='basket-sell')answer=sellStored(basket,farm,a,b,Number(d),Number(c));
    if(cmd==='basket-deliver'){
      answer=atKeeper?deliverBasket(basket,farm,a,Number(b),Number(c)):{ok:false,message:'정원지기에게 꾸러미를 직접 건네 주세요.'};
    }
    if(answer?.ok)changed();
    refresh();if(answer)hint(answer.message);return true;
  }
  return {render,orderCard,handle,updateQuantity};
}
