// Replays 36 starting conditions. Time is the simulation's growing time, excluding walks and menus.
import assert from 'node:assert/strict';
import * as F from '../../src/farm.js';
import * as P from '../../src/potato-field.js';
import * as H from '../../src/window-basil.js';
import * as S from '../../src/produce-store.js';
import * as R from '../../src/rain-garden.js';
import * as Olive from '../../src/olive-terrace.js';
import * as Ox from '../../src/ox-field.js';
import * as Rice from '../../src/rice-paddy.js';
import * as Fixtures from '../../src/homestead.js';
import * as Drip from '../../src/irrigation.js';
import {restoreBasket} from '../../src/harvest-basket.js';
import {restoreBorders} from '../../src/flower-borders.js';
import {restoreRunners} from '../../src/strawberry-runners.js';
import {restoreArchive} from '../../src/seed-archive.js';
import {GREENHOUSE_PRICE,setGreenhouseBed} from '../../src/greenhouse.js';
const modes=['한 이랑만 돌봄','두 이랑을 돌봄','두 이랑과 바질을 돌봄'];
function play(startDay,interval,mode){
  const f=F.createFarm();F.advanceFarm(f,startDay*F.DAY_SECONDS);
  const basket=restoreBasket(),p=P.restorePotatoes(null,f),basil=H.restoreWindowBasil(null,f),store=S.restoreProduceStore(),
    flowers=R.restoreRainGarden(null,f),olive=Olive.restoreOliveTerrace(null,f),ox=Ox.restoreOxField(null,f),paddy=Rice.restorePaddy(null,f),
    home=Fixtures.restoreHomestead(),irrigation=Drip.restoreIrrigation(null,f),borders=restoreBorders(null,f),runners=restoreRunners(null,f),archive=restoreArchive();
  const start=f.elapsed,events=[];let crops=0,herbs=0,inputs=0;
  function potato(action,slot){
    const res=P.workPotatoes(p,f,basket,slot,action,p.revision);assert.ok(res.ok,res.message);return res;
  }
  function herb(action){
    const res=H.tendWindowBasil(basil,f,basket,action,0,basil.gardens.meadow.revision);assert.ok(res.ok,res.message);return res;
  }
  function installGreenhouse(){return setGreenhouseBed(f,archive,1,runners,borders,{purchase:true});}
  const item=(id,price,work,region='meadow')=>({id,price,work,region});
  const investments=[
    item('감자 곁이랑',P.POTATO_LAND_PRICE,()=>potato('buy-land',1)),
    item('보관 선반 12칸',S.SHELVES[1].price,()=>S.expandProduceStore(store,f,'meadow',store.gardens.meadow.revision)),
    item('빗물통',Fixtures.FIXTURES.barrel.price,()=>Fixtures.installFixture(home,f,'west','barrel')),
    item('기본 점적관',Drip.DRIP_PRICE,()=>Drip.connectDrip(irrigation,home,f,'west',0)),
    item('분기 점적관',Drip.DRIP_BRANCH_PRICE,()=>Drip.connectDrip(irrigation,home,f,'west',1,true)),
    item('빗물정원',R.RAIN_GARDEN_PRICE,()=>R.workRainGarden(flowers,f,borders,'build',0,'',flowers.revision)),
    item('반그늘 돌단',R.RAIN_GARDEN_EXPANSION_PRICE,()=>R.workRainGarden(flowers,f,borders,'expand',0,'',flowers.revision)),
    item('미션올리브밭',Olive.OLIVE_LAND_PRICE,()=>Olive.workOliveTerrace(olive,f,basket,'buy',olive.revision),'coast'),
    item('구름재 세 고랑',Ox.OX_LAND_PRICE,()=>Ox.workOxField(ox,f,basket,'buy',0,ox.revision),'highland'),
    item('다랑논 곁논',Rice.PADDY_ANNEX_PRICE,()=>Rice.workPaddyLand(paddy,f,'buy',paddy.annex.revision)),
    item('보관 선반 30칸',S.SHELVES[2].price,()=>S.expandProduceStore(store,f,'meadow',store.gardens.meadow.revision)),
    item('재배 온실',GREENHOUSE_PRICE,installGreenhouse)
  ];
  for(let t=0;t<=32*F.DAY_SECONDS;){
    F.travel(f,'meadow');P.advancePotatoes(p,f);H.advanceWindowBasil(basil,f);
    for(let slot=0;slot<(mode>0?2:1);slot++){
      const v=P.potatoView(p,slot);if(!v.owned)continue;
      if(v.stage==='empty'){
        if(!p.seeds&&f.coins>=P.SEED_POTATO_PRICE){potato('buy-seed',slot);inputs+=P.SEED_POTATO_PRICE;}
        if(p.seeds)potato('plant',slot);
      }else if(v.stage==='ripe'){potato('reserve',slot);crops+=v.quantity-1;}
      else{
        if(v.canHill)potato('hill',slot);
        if(v.canWater)potato('water',slot);
      }
    }
    if(mode===2){
      const w=H.basilWindowView(basil,f).slots[0];
      if(!w&&f.coins>=H.BASIL.seedlingPrice){herb('buy');inputs+=H.BASIL.seedlingPrice;}
      else if(w){if(w.waterMl<80)herb('water');if(w.growth===1){herb('harvest');herbs++;}}
    }
    let next=investments[events.length];
    while(next&&f.coins>=next.price){
      F.travel(f,next.region);const previous=f.coins,result=next.work();assert.ok(result.ok,result.message);assert.equal(f.coins,previous-next.price);
      events.push({item:next.id,price:next.price,elapsed:f.elapsed-start,visitDay:Math.floor((f.elapsed-start)/F.DAY_SECONDS)+1,balance:f.coins});
      if(next.id==='다랑논 곁논')assert.ok(Rice.workPaddyLand(paddy,f,'prepare',paddy.annex.revision).ok);
      next=investments[events.length];
    }
    const span=Math.min(interval,32*F.DAY_SECONDS-t);if(!span)break;
    F.advanceFarm(f,span);t+=span;
  }
  const spent=events.reduce((n,e)=>n+e.price,0);
  assert.equal(f.coins,12+crops*P.POTATO.varieties.standard.unitValue+herbs*H.BASIL.varieties.standard.unitValue-inputs-spent);
  return {startDay:startDay+1,interval,mode:modes[mode],totalPrice:investments.reduce((n,i)=>n+i.price,0),bought:events.length,events,inputs,spent,potatoesSold:crops,basilSold:herbs,wallet:f.coins};
}
const results=[];
for(const day of [0,8,16,24])for(const interval of [30,90,240])for(const mode of [0,1,2])results.push(play(day,interval,mode));
console.log(JSON.stringify({assumptions:'새 정원 12동전, 시작할 때 심겨 있는 작물·무상 선물은 사용하지 않음. 실제 도메인에서 구매와 차감. 이슬골 한 정원 기준의 시설, 세 지역의 지정 토지, 위 순서로 각 한 번. 다른 땅에서 수입을 더 올리지 않음. 보행 시간 제외. 시간·가격은 게임 수치.',results},null,2));
