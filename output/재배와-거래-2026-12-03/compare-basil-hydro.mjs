// Run with Node. Counterfactuals start from copies of one cutting rooted on the same mother.
import assert from 'node:assert/strict';
import {createFarm,DAY_SECONDS} from '../../src/farm.js';
import {restoreBasket} from '../../src/harvest-basket.js';
import {BASIL,restoreWindowBasil,advanceWindowBasil,basilWindowView,tendWindowBasil} from '../../src/window-basil.js';

const farm=createFarm(),state=restoreWindowBasil(null,farm),basket=restoreBasket({mode:'sell'});
const work=(act,slot=0)=>tendWindowBasil(state,farm,basket,act,slot,state.gardens.meadow.revision);
const wait=s=>{farm.elapsed+=s;advanceWindowBasil(state,farm);};
assert.ok(work('buy').ok);assert.ok(work('water').ok);
for(const time of [76,55]){wait(time);assert.ok(work('harvest').ok);}
assert.ok(work('water').ok);wait(30);assert.ok(work('cut').ok);wait(90);
assert.equal(farm.coins,14);assert.equal(state.gardens.meadow.cutting.rooted,90);

function simulate(method,days,interval){
  const f=structuredClone(farm),s=structuredClone(state),b=structuredClone(basket),win=s.gardens.meadow;
  const act=(job,slot)=>{const result=tendWindowBasil(s,f,b,job,slot,win.revision);assert.ok(result.ok,result.message);return result;};
  const start=f.coins,tank=method==='물재배 병',slot=tank?'jar':1;
  if(tank)act('hydro-grow',slot);
  else{act('extend',0);act('transplant',slot);}
  const setup=start-f.coins,total=days*DAY_SECONDS;
  let leaves=0,water=0,feed=0;
  for(let elapsed=0;elapsed<=total;){
    const view=()=>basilWindowView(s,f),plant=()=>tank?view().hydro.plant:view().slots[slot];
    if(plant().growth===1){act(tank?'hydro-harvest':'harvest',slot);leaves++;}
    const next=Math.min(interval,total-elapsed);if(next===0)break;
    const reading=tank?view().hydro:view().slots[slot];
    if(reading.waterMl-(tank?BASIL.hydro.minWaterMl:BASIL.dryMl)<next&&reading.waterMl<(tank?BASIL.hydro.maxWaterMl:BASIL.potMl)){
      act(tank?'hydro-water':'water',slot);water++;
    }
    const usefulGrowth=Math.min(100-Math.round(plant().growth*100),next);
    if(tank&&reading.feed<usefulGrowth){act('hydro-feed',slot);feed++;}
    elapsed+=next;f.elapsed+=next;advanceWindowBasil(s,f);
  }
  assert.equal(win.harvests-state.gardens.meadow.harvests,leaves);
  assert.equal(f.coins-start,leaves*BASIL.varieties.standard.unitValue-setup-feed*BASIL.hydro.feedPrice);
  return {방식:method,일수:days,방문간격초:interval,설치비:setup,수확묶음:leaves,판매수입:leaves*4,양분비:feed,물보충횟수:water,양분보충횟수:feed,손질횟수:water+feed,순수입:f.coins-start,병에서새곁순받기:win.cutting===null&&!win.reservoir?.plant};
}
const comparisons=[];
for(const day of [1,4,8])for(const interval of [20,55,120,240])for(const method of ['토분 하나 확장','물재배 병'])comparisons.push(simulate(method,day,interval));
console.log(JSON.stringify({
  조건:'식물·시간·뿌리가 같은 복제 저장을 두 경로에 투입했다. 시작 시 어미가 첫 토분을 사용하고 지갑에는 어미의 두 번 실제 수확을 포함해 14동전이 있다. 정원 1일은 240초. 딸포기만 관리하고 장날에 즉시 판매했다.',
  돌봄:'방문 즉시 다 자란 잎을 딴다. 다음 방문 전 수위가 생장 하한을 지나면 물을 보충한다. 물재배 병은 같은 기간 필요한 새잎만큼 양분이 남지 않았을 때 보충한다. 수확·설치 횟수는 손질횟수에 포함하지 않았다.',
  범위:'새 토분 12동전을 비교했다. 이미 빈 토분이 있으면 이식비는 0동전이다. 신규 물재배 뚜껑 8동전에는 첫 물과 양분이 포함되며, 뚜껑은 현지에서 재사용한다. 환불이나 뚜껑의 남은 자산 가치는 순수입에서 제외했다.',
  comparisons},null,2));
