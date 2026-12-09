import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,advanceFarm,plant,water,harvest} from '../src/farm.js';
import {restoreBasket} from '../src/harvest-basket.js';
import {restoreHomestead,installFixture,collectCompost} from '../src/homestead.js';
import {restoreFieldwork} from '../src/fieldwork.js';
import {applyBedCare} from '../src/stewardship.js';
import {restorePotatoes,advancePotatoes,potatoView,workPotatoes} from '../src/potato-field.js';
import {potatoPanel} from '../src/potato-field-ui.js';
import {restoreOxField,advanceOxField,workOxField} from '../src/ox-field.js';
import {oxFieldPanel} from '../src/ox-field-ui.js';

function garden(regionId){
  const farm=createFarm(),home=restoreHomestead(),field=restoreFieldwork(),basket=restoreBasket();
  farm.coins=100;
  for(const id of ['meadow','highland']){
    farm.regionId=id;assert.ok(installFixture(home,farm,'west','bin').ok);
  }
  farm.regionId=regionId;
  let notice='',changes=0;
  const handlers={hint(s){notice=s;},changed(){changes++;},refresh(){},close(){}};
  return {farm,home,field,basket,handlers,scene:{place:{}},get notice(){return notice;},get changes(){return changes;}};
}

test('three real potato crops, including reserved seed and basket stock, supply compost to the local bed until its next harvest',()=>{
  const g=garden('meadow'),{farm,home,basket,field}=g,bin=home.sites.meadow.west;
  const potatoes=restorePotatoes(null,farm);g.scene.place.id='potatoHome';
  const ui=potatoPanel({...g,potatoes}),act=(action,rev=potatoes.revision)=>ui.handle('potato-'+action,String(rev),0,g.handlers);
  assert.ok(act('buy-seed'));assert.equal(bin.scraps,0);
  const tick=()=>{advanceFarm(farm,1);advancePotatoes(potatoes,farm);};
  for(let n=0;n<3;n++){
    act('plant');assert.equal(bin.scraps,n);
    for(let i=0;i<400&&potatoView(potatoes,0).stage!=='ripe';i++){
      const v=potatoView(potatoes,0);
      if(v.canHill)act('hill');
      if(v.canWater&&v.moisture<50)act('water');
      tick();
    }
    const ready=potatoView(potatoes,0);assert.equal(ready.stage,'ripe');assert.equal(ready.quantity,4);
    const rev=potatoes.revision;basket.mode=n===1?'store':'sell';const action=n===2?'harvest':'reserve';
    act(action);assert.match(g.notice,new RegExp('퇴비함에 잎·줄기 1몫 \\('+String(n+1)+'/9\\)'));
    assert.equal(bin.scraps,n+1);const coins=farm.coins,kept=potatoes.seeds;
    act(action,rev);assert.equal(bin.scraps,n+1);assert.equal(farm.coins,coins);assert.equal(potatoes.seeds,kept);
  }
  assert.equal(potatoes.harvested,12);assert.equal(basket.stock.potato.standard,3);
  assert.equal(home.sites.highland.west.scraps,0);assert.ok(collectCompost(home,farm,field,'west').ok);
  assert.equal(bin.scraps,0);assert.equal(field.supplies.compost,1);assert.ok(!collectCompost(home,farm,field,'west').ok);
  const beds=farm.regions.meadow.beds,b=beds.findIndex(cells=>cells.some(p=>!p.cropId)),c=beds[b].findIndex(p=>!p.cropId);
  assert.ok(applyBedCare(farm,b,'compost',field.supplies).ok);assert.equal(field.supplies.compost,0);
  assert.equal(farm.regions.meadow.care[b].compostHarvests,3);
  assert.ok(plant(farm,b,c,'carrot','early').ok);
  const untreated=structuredClone(farm);untreated.regions.meadow.care[b].compostHarvests=0;
  const plot=beds[b][c];
  for(let i=0;plot.growth<1&&i<300;i++){
    for(const f of [farm,untreated]){if(f.regions.meadow.beds[b][c].moisture<.55)water(f,b,c);advanceFarm(f,1);}
  }
  assert.equal(plot.growth,1);assert.ok(untreated.regions.meadow.beds[b][c].growth<1);
  assert.ok(harvest(farm,b,c).ok);assert.equal(farm.regions.meadow.care[b].compostHarvests,2);
});

test('hand ploughing, rejected payouts and duplicate clicks do not fill a bin; three roots add exactly one scrap in the correct garden',()=>{
  const g=garden('highland'),{farm,home,basket}=g,s=restoreOxField(null,farm);
  g.scene.place.id='oxField';const ui=oxFieldPanel({...g,oxField:s});
  const op=(cmd,slot,kind)=>ui.handle('ox-'+cmd,[s.revision,slot,kind].filter(i=>i!==undefined).join('/'),g.handlers);
  op('buy');for(let i=0;i<3;i++)op('hand',1);
  assert.equal(home.sites.highland.west.scraps,0);op('sow',1,'early');op('water',1);
  farm.elapsed+=100;advanceOxField(s,farm);
  const rev=s.revision,token=rev+'/1',before=farm.coins;basket.mode='store';basket.stock.carrot.early=Number.MAX_SAFE_INTEGER;
  op('harvest',1);assert.equal(s.revision,rev);assert.equal(home.sites.highland.west.scraps,0);
  basket.stock.carrot.early=0;
  for(const mode of ['sell','store'])for(const initial of [0,8,9]){
    const soil=structuredClone(s),f=structuredClone(farm),bas=structuredClone(basket),facilities=structuredClone(home);
    bas.mode=mode;facilities.sites.highland.west.scraps=initial;
    const res=workOxField(soil,f,bas,'harvest',1,rev,undefined,facilities);assert.ok(res.ok);assert.equal(soil.harvests.early,3);
    assert.equal(facilities.sites.highland.west.scraps,Math.min(9,initial+1));assert.equal(facilities.sites.meadow.west.scraps,0);
    assert.match(res.message,initial===9?/가득/:/퇴비함에 잎·줄기 1몫/);
    assert.equal(f.coins-before,mode==='sell'?6:0);assert.equal(bas.stock.carrot.early,mode==='store'?3:0);
  }
  const empty=restoreHomestead();assert.ok(workOxField(structuredClone(s),structuredClone(farm),structuredClone(basket),'harvest',1,rev,undefined,empty).ok);
  assert.equal(empty.sites.highland.west.scraps,0);
  farm.regionId='meadow';ui.handle('ox-harvest',token,g.handlers);assert.equal(s.revision,rev);assert.equal(home.sites.meadow.west.scraps,0);
  farm.regionId='highland';ui.handle('ox-harvest',token,g.handlers);assert.equal(home.sites.highland.west.scraps,1);assert.match(g.notice,/구름재 정원 퇴비함/);
  ui.handle('ox-harvest',token,g.handlers);assert.equal(home.sites.highland.west.scraps,1);assert.equal(basket.stock.carrot.early,3);assert.equal(farm.coins,before);
});
