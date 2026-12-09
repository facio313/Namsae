import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Vector3,Raycaster} from 'three';
import {createCottageRoom} from '../src/cottage-room.js';
import {restoreRainGarden} from '../src/rain-garden.js';
import {restoreSeedlingPost,packBasil,packPottedBasil,parcelFor,receiveBasil} from '../src/seedling-post.js';
import {createFarm} from '../src/farm.js';
import {createJournal} from '../src/journal.js';
import {restoreBasket,sellStored} from '../src/harvest-basket.js';
import {advanceWindowBasil as advance,basilWindowView,BASIL,firstBasilHarvests,restoreWindowBasil as restore,serializeWindowBasil as serialize,takeRootedBasil,tendWindowBasil as tend} from '../src/window-basil.js';
import {createWindowBasilDisplay} from '../src/window-basil-3d.js';
import {activeCultivarSites} from '../src/cultivar-sites.js';
import {getCultivarCollection} from '../src/cultivar-collection.js';
import {windowBasilPanel} from '../src/window-basil-ui.js';
import {exportGame,parseGameFile} from '../src/save-game.js';

function rooted(mode='sell'){
  const farm=createFarm(),basket=restoreBasket({mode}),state=restore(null,farm);
  const win=state.gardens.meadow;
  const act=(action,slot=0,revision=win.revision)=>tend(state,farm,basket,action,slot,revision);
  const tick=s=>{farm.elapsed+=s;advance(state,farm);};
  act('buy');act('water');tick(76);act('harvest');
  if(mode==='store')sellStored(basket,farm,'basil','standard',1,basket.revision);
  tick(55);act('harvest');if(mode==='store')sellStored(basket,farm,'basil','standard',1,basket.revision);
  act('water');tick(30);act('cut');tick(90);
  assert.equal(win.cutting.rooted,90);assert.equal(farm.coins,14);
  return {farm,basket,state,win,act,tick,view:()=>basilWindowView(state,farm)};
}
test('a rooted cutting stays in the one bottle for repeated leaves, preserving the mother, packets and soil capacity',()=>{
  const g=rooted('store'),{act,win,farm,state,basket,tick}=g,source=structuredClone(win.slots[0]),revision=win.revision;
  assert.ok(act('hydro-grow','jar').ok);assert.equal(state.version,2);assert.deepEqual(win.slots,[source]);assert.equal(win.cutting,null);assert.equal(farm.coins,6);
  assert.ok(!takeRootedBasil(state,farm,win.revision).ok);assert.ok(!act('cut').ok);
  assert.ok(!act('hydro-grow','jar',revision).ok);assert.ok(!act('transplant').ok);
  tick(76);const stale=win.revision;assert.equal(g.view().hydro.plant.growth,1);
  assert.equal(act('hydro-harvest','jar').stored,1);assert.ok(!act('hydro-harvest','jar',stale).ok);
  assert.equal(farm.coins,6);assert.equal(basket.stock.basil.standard,1);
  basket.mode='sell';tick(55);assert.equal(act('hydro-harvest','jar').coins,4);assert.equal(farm.coins,10);
  assert.equal(win.harvests,4);assert.deepEqual(firstBasilHarvests(state),[]);
  const ctx={farm,windowBasil:state},sites=activeCultivarSites(ctx,'basil','standard');
  assert.equal(sites.filter(s=>s.slot==='jar').length,1);assert.match(sites.find(s=>s.slot==='jar').label,/물재배 병/);
  assert.equal(getCultivarCollection(ctx).total,40);assert.ok(getCultivarCollection(ctx).regions[0].entries.find(e=>e.id==='basil/standard').grown);
});
test('water and nutrients independently limit a living shoot, and taking off the reusable lid does not replenish either',()=>{
  const {act,win,farm,tick,view}=rooted();act('hydro-grow','jar');
  tick(76);act('hydro-harvest','jar');tick(55);act('hydro-harvest','jar');tick(55);
  assert.equal(win.reservoir.feed,0);assert.equal(win.reservoir.plant.shoot,79);assert.equal(win.reservoir.waterMl,54);
  assert.ok(act('hydro-water','jar').ok);tick(24);assert.equal(win.reservoir.plant.shoot,79);
  const qty=win.reservoir.waterMl,coin=farm.coins,old=win.revision;
  assert.ok(act('hydro-feed','jar').ok);assert.equal(farm.coins,coin-1);assert.equal(win.reservoir.waterMl,qty);
  assert.ok(!act('hydro-feed','jar',old).ok);
  tick(500);assert.equal(win.reservoir.waterMl,0);assert.equal(win.reservoir.plant.shoot,100);
  act('hydro-harvest','jar');tick(70);assert.equal(win.reservoir.plant.shoot,45);
  assert.ok(act('hydro-release','jar').ok);const savedCoins=farm.coins;
  assert.deepEqual(win.cutting,{rooted:90,shoot:45});assert.ok(act('hydro-grow','jar').ok);
  assert.equal(farm.coins,savedCoins);assert.equal(win.reservoir.waterMl,0);assert.equal(view().hydro.plant.growth,.45);
  assert.ok(act('hydro-release','jar').ok);assert.ok(act('extend').ok);assert.ok(act('transplant',1).ok);
  assert.equal(win.slots[1].shoot,45);assert.equal(win.reservoir.plant,null);assert.ok(act('cut').ok);
});
test('portable storage, incompatible versions, region isolation and funds preserve the live hydroponic plant and the gift records',()=>{
  const g=rooted(),{act,win,state,farm,basket}=g;
  farm.coins=7;const before=structuredClone(win);assert.ok(!act('hydro-grow','jar').ok);assert.deepEqual(win,before);assert.equal(state.version,1);
  farm.coins=8;act('hydro-grow','jar');g.tick(17);assert.ok(!act('hydro-feed','jar').ok);
  const payload=exportGame({farm,journal:createJournal(),extensions:{windowBasil:serialize(state)}});
  assert.equal(payload.ok,true);const restored=parseGameFile(payload.text);assert.equal(restored.ok,true);
  const again=restore(restored.data.extensions.windowBasil,restored.data.farm);
  const ahead=structuredClone(farm);ahead.regionId='coast';ahead.elapsed+=7000;
  advance(again,ahead);for(let i=0;i<7000;i++)g.tick(1);
  assert.deepEqual(again,state);assert.equal(basilWindowView(again,ahead).hydro,null);
  const frozen=structuredClone(state);frozen.gardens.meadow.cutting={rooted:90};
  for(const invalid of [frozen,{...frozen,version:3},{...frozen,version:1}]){
    const blocked=restore(invalid,ahead);assert.ok(basilWindowView(blocked,ahead).locked);
    assert.ok(!tend(blocked,ahead,basket,'hydro-grow','jar',0).ok);assert.deepEqual(serialize(blocked),invalid);
  }
  const overflowing=structuredClone(state);overflowing.gardens.meadow.harvests=Number.MAX_SAFE_INTEGER;
  const wallet=ahead.coins;ahead.regionId='meadow';assert.ok(!tend(overflowing,ahead,basket,'hydro-harvest','jar',win.revision).ok);assert.equal(ahead.coins,wallet);
});
test('the cottage bottle has a changing visible water line, roots under its lid, and actionable water and feed readings',()=>{
  const g=rooted(),{act,state,farm,basket,tick}=g,ui=windowBasilPanel({farm,basket,windowBasil:state});
  const display=createWindowBasilDisplay(new Group(),state,'meadow',{}),mesh=()=>display.object.getObjectByName('바질 토분, 잎과 새 뿌리').geometry;
  try{
    const plants=mesh().attributes.position.count;
    const cmd=ui.render().match(/data-cmd="basil-hydro-grow" data-id="([^"]+)"/)[1];assert.ok(ui.act('basil-hydro-grow',cmd).ok);display.sync();
    const water=display.object.getObjectByName('바질 병의 수면'),full=water.position.y+water.geometry.parameters.height*water.scale.y/2;
    assert.ok(mesh().attributes.position.count>plants);assert.match(ui.render(),/남은 물/);
    tick(1);display.sync();const wet=mesh();tick(1);display.sync();assert.ok(wet===mesh());assert.ok(water.position.y+water.geometry.parameters.height*water.scale.y/2<full);
    tick(239);display.sync();assert.equal(water.visible,false);assert.match(ui.render(),/0 \/ 240 mL/);
    act('hydro-water','jar');display.sync();assert.equal(water.visible,true);
  }finally{display.dispose();}
});

test('rooting a received mother and growing the daughter in water preserves the original postcard and both actual gift envelopes',()=>{
  const sending=rooted(),sender=restoreSeedlingPost(null),donor=()=> '11111111-1111-4111-8111-111111111111';
  const first=packBasil(sender,sending.state,sending.farm,'meadow',sending.win.revision,donor);
  assert.ok(first.ok);const parcel=parcelFor(sender,first.number);
  const farm=createFarm();farm.regionId='coast';
  const basil=restore(null,farm),win=basil.gardens.coast,post=restoreSeedlingPost(null),basket=restoreBasket({mode:'sell'});
  assert.ok(receiveBasil(post,basil,farm,parcel,'coast',0,win.revision).ok);
  const act=(id,slot=0)=>tend(basil,farm,basket,id,slot,win.revision);
  const t=n=>{farm.elapsed+=n;advance(basil,farm);};
  act('water');t(76);assert.ok(act('harvest').ok);
  const cards=firstBasilHarvests(basil);assert.equal(cards.length,1);assert.equal(cards[0].originRegion,'meadow');
  t(30);assert.ok(act('cut').ok);t(90);act('hydro-grow','jar');act('water');
  const rebundle=()=> '22222222-2222-4222-8222-222222222222';
  assert.equal(packBasil(post,basil,farm,'coast',win.revision,rebundle).ok,false);
  t(76);assert.ok(act('hydro-harvest','jar').ok);assert.deepEqual(firstBasilHarvests(basil),cards);
  assert.ok(packPottedBasil(post,basil,farm,'coast',0,win.revision,rebundle).ok);
  assert.deepEqual(firstBasilHarvests(basil),cards);assert.equal(post.outgoing.length,1);
  assert.ok(act('hydro-release','jar').ok);assert.ok(packBasil(post,basil,farm,'coast',win.revision,rebundle).ok);
  assert.equal(post.outgoing.length,2);assert.ok(!packBasil(post,basil,farm,'coast',win.revision,rebundle).ok);
  assert.deepEqual(firstBasilHarvests(restore(serialize(basil),farm)),cards);assert.equal(win.reservoir.plant,null);
  assert.ok(!receiveBasil(post,basil,farm,parcel,'coast',0,win.revision).ok);
});

test('the actual cottage examines the water line and root tips on wide and portrait screens, then releases the view on movement',()=>{
  const g=rooted();g.act('hydro-grow','jar');g.farm.coins=64;
  for(const i of [1,2]){assert.ok(g.act('extend').ok);assert.ok(g.act('buy',i).ok);}
  const flowers=restoreRainGarden(null,g.farm);flowers.vaseStem={species:'iris',bed:0,cutAt:g.farm.elapsed};
  const room=createCottageRoom('meadow',{farm:g.farm,windowBasil:g.state,rainGarden:flowers});
  const here=new Vector3(-1.90,0,-2.46),water=room.object.getObjectByName('바질 병의 수면');
  try{
    const flower=room.object.getObjectByName('화병의 꽃창포 한 줄기');assert.ok(flower);
    assert.equal(g.win.slots.length,3);assert.equal(g.act('extend').ok,false);
    assert.equal(room.inspectBasilBottle(new Vector3(0,0,0)),false);
    for(const [aspect,fov] of [[1000/710,44],[390/844,56]]){
      const cam=new PerspectiveCamera(fov,aspect,.12,190);
      room.scene.updateMatrixWorld(true);assert.ok(room.inspectBasilBottle(here));room.camera(cam,here,0,.5,8);
      const centre=water.getWorldPosition(new Vector3()),distance=cam.position.distanceTo(centre);
      assert.ok(distance<1.55);
      for(const height of [-.065,0,.25,.45]){
        const target=centre.clone();target.y+=height;
        const projected=target.clone().project(cam);assert.ok(Math.abs(projected.x)<.88&&Math.abs(projected.y)<.92);
      }
      const ray=new Raycaster(cam.position,centre.clone().sub(cam.position).normalize(),0,distance+.01);
      const hit=ray.intersectObject(water);assert.ok(hit.length);
      const shelf=room.object.getObjectByName('Seed drawers and display shelves');
      assert.equal(ray.intersectObject(shelf,true).filter(h=>h.distance<hit[0].distance).length,0);
      room.camera(cam,here.clone().add(new Vector3(.11,0,0)),0,.5,8);
      assert.ok(cam.position.distanceTo(centre)>3);assert.equal(room.object.getObjectByName('화병의 꽃창포 한 줄기'),flower);
      assert.ok(room.inspectBasilBottle(here));room.closeBasilView();room.camera(cam,here,0,.5,8);
      assert.ok(cam.position.distanceTo(centre)>3);
    }
  }finally{room.dispose();}
});
