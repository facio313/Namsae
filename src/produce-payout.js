const count=value=>Number.isSafeInteger(value)&&value>=0;

export function canReceiveProduce(basket,farm,cropId,varietyId,quantity,unitValue){
  if(!count(farm?.coins)||!count(quantity)||!quantity||!count(unitValue))return false;
  if(basket?.mode==='store'){
    const entry=basket.stock?.[cropId];
    const held=entry?.[varietyId]??(entry&&varietyId==='heirloom'?0:undefined);
    return count(held)&&count(held+quantity)&&count(basket.revision)&&count(basket.revision+1);
  }
  return (!basket||basket.mode==='sell')&&count(quantity*unitValue)&&count(farm.coins+quantity*unitValue);
}

// Each crop validates its own seed, plot, and harvest counters before paying out.
// Settlement and the remaining crop mutations happen synchronously in the same action.
export function receiveProduce(basket,farm,cropId,varietyId,quantity,unitValue){
  if(!canReceiveProduce(basket,farm,cropId,varietyId,quantity,unitValue))return null;
  if(basket?.mode==='store'){
    const stock=basket.stock[cropId];stock[varietyId]=(stock[varietyId]??0)+quantity;basket.revision++;
    return {coins:0,stored:quantity};
  }
  const coins=quantity*unitValue;farm.coins+=coins;return {coins};
}

export function payoutNote(payout){
  return payout.stored?' · 바구니에 '+payout.stored+'개 보관':' · 동전 +'+payout.coins;
}
