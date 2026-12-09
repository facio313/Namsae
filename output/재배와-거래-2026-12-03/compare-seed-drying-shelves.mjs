import assert from 'node:assert/strict';
import {advanceFarm,buySeeds,createFarm,DAY_SECONDS,plant,SEEDS_PER_PACKET,travel} from '../../src/farm.js';
import {quoteStoredSale,restoreBasket,sellStored} from '../../src/harvest-basket.js';
import {collectDriedSeeds,dryingTrays,expandProduceStore,moveStoredProduce,restoreProduceStore,SHELVES,shelfCount,startDryingSeeds} from '../../src/produce-store.js';

const crops=['tomato','pumpkin'], stockPerCrop=5, startingWallet=60;
const cases=[{name:'작은 정원',batches:['tomato']},
  {name:'두 밭을 다시 심는 정원',batches:['tomato','pumpkin','tomato','pumpkin','tomato','pumpkin']}];
const take=result=>{assert.ok(result.ok,result.message);return result;};
const lots=list=>crops.map(c=>list.filter(id=>id===c).length);
const pair=values=>values.join(' / ');

function simulate({batches},level,buy=false){
  const farm=createFarm();farm.coins=startingWallet;
  const basket=restoreBasket({mode:'store',stock:{tomato:{standard:stockPerCrop},pumpkin:{standard:stockPerCrop}}});
  const store=restoreProduceStore(),region=farm.regionId,shelf=store.gardens[region];
  const initialSeeds=crops.map(id=>farm.seeds[id]),queue=buy?[]:[...batches],requested=lots(batches);
  const fruitsUsed=[0,0],newSeeds=[0,0],unitsSold=[0,0];
  let sales=0,seedCost=0,day=0,readyByTwo=0,unprotected=0;
  for(let i=0;i<level;i++)take(expandProduceStore(store,farm,region,shelf.revision));
  const cost=startingWallet-farm.coins;
  function reserve(cropId,amount){
    take(moveStoredProduce(store,basket,farm,{region,revision:shelf.revision,basketRevision:basket.revision,cropId,varietyId:'standard',amount,direction:'reserve'}));
  }
  for(const [i,id] of crops.entries()){
    reserve(id,1); // Keep one sound fruit of each species for later use.
    unitsSold[i]=stockPerCrop-1-(buy?0:requested[i]);
    const args=[basket,farm,id,'standard',unitsSold[i],basket.revision];
    const quote=take(quoteStoredSale(...args));sales+=take(sellStored(...args)).coins;assert.equal(quote.coins,unitsSold[i]*(id==='tomato'?6:8));
  }
  if(buy){
    const before=farm.coins;for(const id of batches)take(buySeeds(farm,id));seedCost=before-farm.coins;
    crops.forEach((id,i)=>{newSeeds[i]=farm.seeds[id]-initialSeeds[i];});
  }else{
    while(true){
      for(const tray of dryingTrays(shelf,farm.elapsed).filter(t=>t.ready)){
        const i=crops.indexOf(tray.job.cropId),before=farm.seeds[crops[i]];
        take(collectDriedSeeds(store,farm,region,shelf.revision,tray.slot));
        const delta=farm.seeds[crops[i]]-before;newSeeds[i]+=delta;if(day<=2)readyByTwo+=delta;
      }
      for(const tray of dryingTrays(shelf,farm.elapsed)){
        if(tray.job||!queue.length)continue;
        const id=queue.shift(),key=id+'/standard';
        if(shelf.stock[key]===1)reserve(id,1);
        take(startDryingSeeds(store,farm,region,shelf.revision,id,'standard'));fruitsUsed[crops.indexOf(id)]++;
      }
      // Reserve as many future drying lots as will fit, in the order of the next sowing.
      const already=crops.map(id=>shelf.stock[id+'/standard']-1);
      for(const id of queue){
        const i=crops.indexOf(id);
        if(already[i]>0){already[i]--;continue;}
        if(shelfCount(shelf)===SHELVES[level].capacity)break;
        reserve(id,1);
      }
      if(!day)unprotected=crops.reduce((n,id)=>n+basket.stock[id].standard,0);
      if(!dryingTrays(shelf,farm.elapsed).some(t=>t.job))break;
      advanceFarm(farm,DAY_SECONDS);day++;assert.ok(day<=batches.length);
    }
  }
  const planted=[0,0];
  for(const [i,id] of crops.entries()){
    assert.equal(newSeeds[i],requested[i]*SEEDS_PER_PACKET);
    take(travel(farm,id==='tomato'?'coast':'highland'));
    const beds=farm.regions[farm.regionId].beds;
    for(const [b,row] of beds.entries())for(const [c,cell] of row.entries()){
      if(cell.cropId||!farm.seeds[id])continue;
      take(plant(farm,b,c,id));planted[i]++;
    }
    assert.equal(planted[i],initialSeeds[i]+newSeeds[i]);assert.equal(farm.seeds[id],0);
    assert.equal(stockPerCrop,fruitsUsed[i]+unitsSold[i]+basket.stock[id].standard+shelf.stock[id+'/standard']);
    assert.equal(basket.stock[id].standard,0);assert.equal(shelf.stock[id+'/standard'],1);
  }
  assert.equal(farm.coins,startingWallet-cost+sales-seedCost);
  return {cost,sales,seedCost,unitsSold,fruitsUsed,newSeeds,planted,day,readyByTwo,unprotected,wallet:farm.coins};
}

console.log(`# 선반을 넓히면 다음 파종을 얼마나 앞당길까

같은 이슬골 정원의 지갑 60동전, 바구니의 익은 기본 토마토 5개와 기본 단호박 5개, 기존 씨앗 토마토 3알·단호박 2알에서 시작했다. 과실과 지갑은 비교를 위해 지정한 공통 시작 재고다. 방문은 첫날부터 정원 시간 하루(${DAY_SECONDS}초)마다 한 번이다. 첫 방문에 선반을 실제 가격으로 사고, 각 과실 한 개씩 선반에 남기고, 수요를 넘는 과실만 선택 판매했다. 채종할 과실도 선반에 미리 올리되 자리가 찼을 때는 다음 방문까지 바구니에 둔다. 모든 채반을 방문 때마다 비우고 채웠다.

‘2일 뒤 받은 씨’는 시작 후 ${2*DAY_SECONDS}초까지 실제로 꺼낸 추가 씨앗의 합이다. 종료 뒤에는 기존 씨앗과 새 씨앗을 전부 파도곶 토마토밭과 구름재 단호박밭의 빈자리에 심었다. 아래에서 과실·씨앗 쌍의 순서는 **토마토 / 단호박**이다.`);
for(const scenario of cases){
  const runs=SHELVES.map((_,i)=>simulate(scenario,i)),p=runs[0],shop=simulate(scenario,0,true);
  console.log('\n## '+scenario.name+'\n');
  console.log('채종에 쓴 과실은 '+pair(p.fruitsUsed)+'개, 꺼낸 씨앗은 '+pair(p.newSeeds)+'알, 다음 파종에 쓴 전체 씨앗은 '+pair(p.planted)+'알이다. 모든 선반에서 판매한 과실은 '+pair(p.unitsSold)+'개로 '+p.sales+'동전이 들어왔다. 마지막에는 과실이 선반에 1 / 1개, 바구니에 0 / 0개 남았고 두 씨앗 봉투는 비었다.\n');
  console.log('| 선반 / 채반 | 설비비 | 첫 방문 뒤 채종용 과실 중 바구니에 남은 수 | 2일 뒤 받은 씨 | 마지막 회수 | 최종 지갑 |\n| --- | ---: | ---: | ---: | ---: | ---: |');
  for(const [i,r] of runs.entries()){
    console.log('| '+SHELVES[i].capacity+'칸 / '+SHELVES[i].trays+'개 | '+r.cost+'동전 | '+r.unprotected+'개 | '+r.readyByTwo+'알 | '+r.day+'일 뒤 | '+r.wallet+'동전 |');
  }
  console.log('\n같은 씨앗을 첫날 상점에서 사는 경우에도 실제 판매·구매 함수를 따로 실행했다. 과실 '+pair(shop.unitsSold)+'개 판매로 '+shop.sales+'동전을 받고 씨앗 '+pair(shop.newSeeds)+'알에 '+shop.seedCost+'동전을 썼다. 선반에 1 / 1개를 지키고 같은 수를 심은 뒤 지갑은 '+shop.wallet+'동전이다.');
}
console.log('\n한 번에 토마토 씨 3알만 더 필요하면 어느 선반에서나 다음날 심는다. 여섯 과실의 씨 18알이 필요하면 두 번째 채반은 16동전으로 파종을 6일 뒤에서 3일 뒤로, 세 번째 채반은 추가 32동전으로 3일 뒤에서 2일 뒤로 앞당긴다. 이 수요에서는 12칸부터 채종용 과실도 모두 따로 보관할 수 있다. 이 조건에서 토마토 한 개를 팔면 6동전이고 씨앗 세 알을 사면 7동전이다. 단호박은 각각 8동전과 9동전이다. 따라서 작은 정원에서는 장비를 사지 않고 채종해 상점 경로보다 실제 지갑에 1동전, 바쁜 정원에서는 6동전이 더 남았다. 바쁜 정원이 한 번만 이만큼 심으면 상점에서 바로 사는 쪽의 68동전이 12칸의 58동전과 30칸의 26동전보다 많다. 확장비를 지불한 두 경로에는 다음 계절에도 쓸 선반이 남는다. 새 씨앗을 현금 수입으로 더하지 않았고, 이후 작물의 추가 수확은 측정하지 않았다.\n\n재현은 프로젝트 루트에서 `node output/재배와-거래-2026-12-03/compare-seed-drying-shelves.mjs`를 실행한다.');
