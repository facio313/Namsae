// Run with node. The result goes to stdout and does not open or edit a saved garden.
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,DAY_SECONDS} from '../../src/farm.js';
import {restoreBasket} from '../../src/harvest-basket.js';
import {restorePotatoes,potatoView,workPotatoes,advancePotatoes,POTATO_LAND_PRICE} from '../../src/potato-field.js';
import {restoreWindowBasil,basilWindowView,tendWindowBasil,advanceWindowBasil} from '../../src/window-basil.js';

function potatoTrial(interval,mode,hill,startDay){
  const farm=createFarm();
  farm.elapsed=(startDay-1)*DAY_SECONDS;
  const basket=restoreBasket(),state=restorePotatoes(null,farm),start=farm.elapsed;
  const initial=farm.coins;
  let purchases=0,visits=0,dug=0,hilled=0,watered=0,landAffordableAt=null;
  function act(action){
    const result=workPotatoes(state,farm,basket,0,action,state.revision);
    assert.ok(result.ok,result.message);
  }
  while(dug<8 && farm.elapsed-start<DAY_SECONDS*150){
    const plot=potatoView(state,0);
    if(plot.stage==='ripe'){
      act(mode==='keep'?'reserve':'harvest');
      dug++;
      if(farm.coins>=POTATO_LAND_PRICE && landAffordableAt===null)landAffordableAt=farm.elapsed-start;
    }
    if(!state.plots[0].planted){
      if(!state.seeds){act('buy-seed');purchases++;}
      // Both players finish with the seed for their next planting.
      if(dug===8)break;
      act('plant');
    }else{
      if(plot.canHill&&hill){act('hill');hilled++;}
      if(plot.canWater){act('water');watered++;}
    }
    advanceFarm(farm,interval);advancePotatoes(state,farm);visits++;
  }
  assert.equal(dug,8);assert.equal(state.seeds,1);
  return {interval,startDay,mode,hill,elapsed:farm.elapsed-start,landAffordableAt,visits,purchases,hilled,watered,
    quantity:state.harvested,netCoins:farm.coins-initial};
}

function basilTrial(strategy,interval,days){
  const farm=createFarm(),state=restoreWindowBasil(null,farm),basket=restoreBasket();
  farm.coins=24;
  const window=()=>basilWindowView(state,farm);
  function act(action,slot){
    const result=tendWindowBasil(state,farm,basket,action,slot,window().revision);
    assert.ok(result.ok,result.message);
  }
  act('buy',0);
  if(strategy!=='single')act('extend',0);
  if(strategy==='buyTwo')act('buy',1);
  let harvests=0,waterings=0,cut=false,rootedAt=null,first=null;
  for(let t=0;t<=days*DAY_SECONDS;t+=interval){
    if(t){advanceFarm(farm,interval);advanceWindowBasil(state,farm);}
    if(strategy==='rootTwo'&&window().cutting?.rooted){act('transplant',1);rootedAt=t;}
    for(const [slot,plant] of window().slots.entries()){
      if(!plant)continue;
      if(plant.waterMl<80){act('water',slot);waterings++;}
      if(strategy==='rootTwo'&&slot===0&&!cut&&plant.growth>=.75){act('cut',slot);cut=true;}
      else if(plant.growth===1){act('harvest',slot);harvests++;first??=t;}
    }
  }
  return {strategy,interval,days,harvests,waterings,first,rootedAt,wallet:farm.coins,
    living:window().slots.filter(Boolean).length};
}

const potatoRuns=[],herbRuns=[];
for(const interval of [15,60,120,240]){
  for(const day of [1,9,17,25]){
    for(const mode of ['keep','buy']){
      for(const hill of [true,false])potatoRuns.push(potatoTrial(interval,mode,hill,day));
    }
  }
  for(const days of [1,3,8]){
    for(const strategy of ['single','buyTwo','rootTwo'])herbRuns.push(basilTrial(strategy,interval,days));
  }
}
console.log(JSON.stringify({potatoRuns,herbRuns},null,2));
