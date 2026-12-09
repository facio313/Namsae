import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm} from '../src/farm.js';
import {restoreBasket,sellStored} from '../src/harvest-basket.js';
import {advancePotatoes,potatoView,restorePotatoes,serializePotatoes,workPotatoes} from '../src/potato-field.js';
import {restoreProduceStore,moveStoredProduce} from '../src/produce-store.js';
import {projectAdvice} from '../src/garden-projects.js';
import {potatoPanel} from '../src/potato-field-ui.js';
import {projectPanel} from '../src/project-ui.js';
import {cultivarWalkSteps,walkCultivarLeg} from '../src/cultivar-walk.js';

function garden(mode='sell'){
  const farm=createFarm(),basket=restoreBasket({mode}),potatoes=restorePotatoes(null,farm),produceStore=restoreProduceStore();
  const ctx={farm,basket,potatoes,produceStore,prefs:{project:'potato'}};
  const step=()=>projectAdvice('potato',ctx);
  const work=(slot,action)=>workPotatoes(potatoes,farm,basket,slot,action,potatoes.revision,basket.revision);
  function ripen(slot){
    for(let i=0;i<500;i++){
      const view=potatoView(potatoes,slot);
      if(view.stage==='ripe')return;
      assert.notEqual(view.stage,'empty');
      if(view.canHill){assert.match(step().hint,/북주기|물/);assert.ok(work(slot,'hill').ok);}
      if(view.canWater)assert.ok(work(slot,'water').ok);
      farm.elapsed++;advancePotatoes(potatoes,farm);
    }
    assert.fail('crop never ripened');
  }
  return {...ctx,ctx,step,work,ripen};
}
for(const mode of ['sell','store'])test('the two-ridge project follows a first-time grower and their actual potato sales in '+mode+' mode',()=>{
  const g=garden(mode),{basket,farm,step,work,ripen}=g;
  assert.equal(step().count,0);assert.equal(step().site.station,'potatoHome');assert.match(step().hint,/5동전.*12동전/);
  assert.ok(work(0,'buy-seed').ok);assert.match(step().hint,/보유한 씨감자 1알 중 한 알/);
  function harvestHome(){
    assert.ok(work(0,'plant').ok);ripen(0);
    assert.match(step().hint,/씨감자 한 알을 남기고/);
    assert.match(step().hint,mode==='sell'?/9동전/:/3알 담기/);
    return work(0,'reserve');
  }
  function sellLot(){
    assert.equal(step().action,'basket');assert.match(step().hint,/수미감자/);
    assert.ok(sellStored(basket,farm,'potato','standard',basket.stock.potato.standard,basket.revision).ok);
  }
  assert.ok(harvestHome().ok);
  if(mode==='store'){assert.equal(step().count,2);sellLot();}
  assert.equal(step().count,3);assert.match(step().hint,/곁이랑까지 8동전/);
  assert.ok(harvestHome().ok);if(mode==='store')sellLot();
  assert.equal(step().site.station,'potatoAnnex');assert.match(step().hint,/보유 25동전.*24동전/);
  const land=potatoPanel({...g.ctx,scene:{place:{id:'potatoAnnex'}}}).render(1);
  assert.match(land,/곁이랑 매입 · 24동전/);assert.match(land,/보유 25동전 · 파종용 씨감자 1알/);
  assert.ok(work(1,'buy-land').ok);assert.equal(step().count,4);
  assert.ok(work(1,'plant').ok);ripen(1);assert.ok(work(1,'reserve').ok);
  assert.equal(step().count,5);assert.equal(step().action,'done');
  const completedCard=projectPanel({...g.ctx,scene:{outdoorKind:'mist'}}).render();
  assert.match(completedCard,/<small>완료<\/small>/);assert.match(completedCard,/양쪽에서 직접 수확했어요/);
  assert.doesNotMatch(completedCard,/그곳에서도 직접 감자를 캐세요/);
  const copy={...g.ctx,potatoes:restorePotatoes(JSON.parse(JSON.stringify(serializePotatoes(g.potatoes))),farm),basket:restoreBasket(JSON.parse(JSON.stringify(basket)))};
  assert.equal(projectAdvice('potato',copy).count,5);
});

test('buying land early or owning old harvests does not invent a saved seed, a sale or an annex harvest',()=>{
  const {farm,potatoes,basket,work,step}=garden('store');
  farm.coins=50;assert.ok(work(1,'buy-land').ok);assert.equal(step().count,1);
  potatoes.harvested=4;potatoes.dugPlots=1;
  assert.equal(step().count,2);
  const {dugPlots,keptSeed,...legacy}=potatoes;
  assert.equal(restorePotatoes(legacy,farm).dugPlots,0);
  assert.equal(restorePotatoes({...legacy,ownsAnnex:false},farm).dugPlots,1);
  assert.equal(restorePotatoes(legacy,farm).keptSeed,false);
  const oldBasket={...basket};delete oldBasket.soldPotatoes;assert.equal(restoreBasket(oldBasket).soldPotatoes,false);
  assert.equal(sellStored(basket,farm,'potato','standard',1,basket.revision).ok,false);assert.equal(step().count,2);
  basket.stock.potato.standard=2;
  assert.match(step().hint,/싹틔움 상자/);assert.ok(work(0,'sprout').ok);
  assert.equal(step().action,'basket');assert.ok(sellStored(basket,farm,'potato','standard',1,basket.revision).ok);
  assert.equal(step().count,3);assert.match(step().hint,/싹틔움 상자/);
  farm.elapsed=potatoes.sproutReadyAt;advancePotatoes(potatoes,farm);
  assert.equal(step().count,4);assert.equal(step().site.station,'potatoAnnex');
});

test('when seed money is gone the plan offers a real harvest, stored lot or the free nursery',()=>{
  const {farm,basket,ctx,step,produceStore}=garden('store');
  farm.coins=0;
  assert.equal(step().action,'cultivars');assert.match(step().hint,/5동전 부족.*수확해 파세요/);
  basket.stock.carrot.standard=1;assert.equal(step().action,'basket');
  assert.ok(moveStoredProduce(produceStore,basket,farm,{region:'meadow',cropId:'carrot',varietyId:'standard',amount:1,direction:'reserve',revision:0,basketRevision:basket.revision}).ok);
  assert.equal(step().site.station,'cottage-shelf');assert.equal(step().panel,'produce-store');
  for(const region of Object.values(farm.regions))for(const bed of region.beds)for(const cell of bed)cell.cropId=null;
  ctx.produceStore=restoreProduceStore();assert.match(step().hint,/보유한 .* 씨앗/);
  for(const id of Object.keys(farm.seeds))farm.seeds[id]=0;
  assert.equal(step().site.station,'springNursery');
  farm.regionId='coast';ctx.scene={outdoorKind:'island',building:'island'};
  assert.match(projectPanel(ctx).render(),/씨감자 한 알로 두 이랑 가꾸기/);
  const site=step().site;
  assert.deepEqual(cultivarWalkSteps('island','island',site).map(s=>s.kind),['leave','trail','find-plant']);
});

test('a potato withdrawn from a regional shelf is useful for seed or sale and every destination is physically reachable',async()=>{
  const {farm,basket,potatoes,ctx,step,produceStore}=garden('store');
  potatoes.dugPlots=1;potatoes.harvested=4;potatoes.keptSeed=true;
  basket.stock.potato.standard=3;
  farm.regionId='highland';
  assert.ok(moveStoredProduce(produceStore,basket,farm,{region:'highland',cropId:'potato',varietyId:'standard',amount:3,direction:'reserve',revision:0,basketRevision:basket.revision}).ok);
  farm.regionId='meadow';const plan=step();assert.equal(plan.site.regionId,'highland');assert.match(plan.hint,/구름재.*꺼내 파세요/);
  const legs=cultivarWalkSteps('meadow',null,plan.site);
  assert.deepEqual(legs.map(s=>s.kind),['trail','room-enter','find-plant']);
  const signal=new AbortController().signal;
  const shelf={id:'cottage-shelf'};
  assert.ok(await walkCultivarLeg(legs.at(-1),signal,{building:'cottage',walkRoom(id,done){assert.equal(id,shelf.id);this.place=shelf;done();return true;}}));
  ctx.produceStore=restoreProduceStore();
  for(const region of Object.values(farm.regions))for(const bed of region.beds)for(const cell of bed)cell.cropId=null;
  for(const id of Object.keys(farm.seeds))farm.seeds[id]=0;
  farm.coins=0;const mark={id:'springNursery'};
  assert.ok(await walkCultivarLeg({kind:'find-plant',site:step().site},signal,{landmarks:[mark],navigate(p,done){this.place=p;done();return true;}}));
});


test('explicitly switching the HUD goal pauses the first-plant walk while retaining its exact spot and stage',()=>{
  const g=garden();g.ctx.firstWalk={active:true,phase:'plant',b:2,c:1};
  g.ctx.prefs={project:null};projectPanel(g.ctx).choose('potato');
  assert.deepEqual(g.ctx.firstWalk,{active:false,phase:'plant',b:2,c:1});
  assert.equal(g.ctx.prefs.project,'potato');
});
