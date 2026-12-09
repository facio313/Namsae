import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,SOIL_RULES} from '../src/farm.js';
import {restoreOrchard} from '../src/orchard.js';
import {restoreSeedTrays} from '../src/seed-trays.js';
import {gardenRound,gardenRoundPanel} from '../src/garden-rounds.js';
import {restorePotYard} from '../src/pot-yard.js';
import {restorePaddy,PADDY_WATER} from '../src/rice-paddy.js';
import {restoreFieldSigns} from '../src/field-signs.js';
import {PADDY_PLOTS} from '../src/rice-paddy-layout.js';

import {travelRoundJobs} from '../src/travel-rounds.js';
import {enterMistGarden,restoreMistGarden} from '../src/mist-garden.js';
import {enterVolcanicGarden,restoreVolcanicGarden} from '../src/volcanic-garden.js';
import {restoreTravelPlants} from '../src/travel-plants.js';

test('remote rounds distinguish ripe plants, dry growing plants and empty cells',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm),seedTrays=restoreSeedTrays(null,farm);
  const bed=farm.regions.coast.beds[3];
  for(const cell of bed)Object.assign(cell,{cropId:null,growth:0,moisture:0});
  Object.assign(bed[0],{cropId:'tomato',growth:1});
  Object.assign(bed[1],{cropId:'pea',growth:.23,moisture:SOIL_RULES.minGrowingMoisture});
  Object.assign(bed[2],{cropId:'lavender',growth:.21,moisture:SOIL_RULES.minGrowingMoisture+.01});
  seedTrays.gardens.coast.cells=[{cropId:'carrot',varietyId:'early',growth:.11},null,{cropId:'tomato',varietyId:'standard',growth:.12}];
  const row=gardenRound({farm,orchard,seedTrays},'coast');
  assert.deepEqual(row.beds[3],{b:3,ripe:[0],dry:[1]});assert.equal(row.seedlings.length,1);
  assert.equal(farm.regionId,'meadow');
});

function roundContext(){
  const farm=createFarm();
  return {farm,orchard:restoreOrchard(null,farm),seedTrays:restoreSeedTrays(null,farm),fieldSigns:restoreFieldSigns(),
    potYard:restorePotYard(null,farm),paddy:restorePaddy(null,farm)};
}
const pot=(id,cropId,growth,moisture)=>({id,x:4.5+1.5*id,z:12,cropId,varietyId:'early',growth,moisture});

test('pots are identified by permanent ID across regions; ripe, empty or sufficiently moist pots do not repeat in watering jobs',()=>{
  const c=roundContext(),coast=c.potYard.gardens.coast,highland=c.potYard.gardens.highland;
  coast.push(pot(2,'tomato',1,0),pot(0,null,0,0),pot(1,'carrot',.67,SOIL_RULES.minGrowingMoisture));
  highland.push(pot(1,'lavender',.47,SOIL_RULES.minGrowingMoisture+.01));
  const r=gardenRound(c,'coast');assert.deepEqual(r.pots.ripe,[coast[0]]);assert.deepEqual(r.pots.dry,[coast[2]]);
  const ui=gardenRoundPanel(c);assert.match(ui.summary('coast'),/익은 토분 1개 · 마른 토분 1개/);assert.doesNotMatch(ui.summary('highland'),/토분/);
  assert.match(ui.render(),/coast\/pot-ripe\/2/);assert.doesNotMatch(ui.render(),/pot-dry/);
  ui.select('water');assert.match(ui.render(),/coast\/pot-dry\/1/);assert.doesNotMatch(ui.render(),/pot-ripe|highland\/pot/);
  ui.select('tray');assert.doesNotMatch(ui.render(),/pot-dry|pot-ripe/);
});

test('only planted rice with stalled water levels and a gate requiring intervention appears',()=>{
  const c=roundContext(),plot=c.paddy.plots[0],gate=()=>gardenRound(c,'meadow').rice.gate;
  Object.assign(plot,{varietyId:'noeul',growth:.20,water:PADDY_WATER.vegetative-.01,gate:'hold'});
  assert.equal(gate()[0].target,'fill');plot.gate='fill';assert.deepEqual(gate(),[]);
  plot.gate='hold';plot.water=PADDY_WATER.vegetative;assert.deepEqual(gate(),[]);
  Object.assign(plot,{growth:.58,water:PADDY_WATER.ripening+.01,gate:'fill'});
  assert.equal(gate()[0].target,'drain');plot.gate='drain';assert.deepEqual(gate(),[]);
  plot.gate='hold';plot.water=PADDY_WATER.ripening;assert.deepEqual(gate(),[]);
  Object.assign(plot,{growth:1,water:1});assert.deepEqual(gate(),[]);
  const ui=gardenRoundPanel(c);assert.match(ui.summary('meadow'),/익은 논 1곳/);assert.doesNotMatch(ui.summary('coast'),/익은 논|수문/);
  assert.match(ui.render(),/meadow\/rice-ripe\/0/);
  plot.varietyId=null;assert.deepEqual(gardenRound(c,'meadow').rice,{ripe:[],gate:[],straw:[]});
});

test('chores travel to the live pot or gate, stop at actual arrival, and drop stale or diverted work',()=>{
  const c=roundContext(),calls=[];let arrive;
  const dry=pot(2,'tomato',.58,.08);c.potYard.gardens.highland.push(dry);
  Object.assign(c.paddy.plots[1],{varietyId:'yeoul',growth:.74,water:.82,gate:'hold'});
  c.scene={indoor:true,trail:null,place:null,leaveRoom(){calls.push('outside');this.indoor=false;},
    walkToPot(id){calls.push('pot '+id);},navigate(pin,done){calls.push(pin);arrive=done;},interact(){calls.push('interact');}};
  c.hint=message=>calls.push(message);
  const ui=gardenRoundPanel(c),ctx={render:()=>calls.push('refresh'),close:()=>calls.push('close'),travel:r=>{calls.push(r);c.farm.regionId=r;}};
  ui.work('highland/pot-dry/2',ctx);assert.deepEqual(calls,['close','highland','outside','pot 2']);calls.length=0;
  dry.moisture=1;ui.work('highland/pot-dry/2',ctx);assert.deepEqual(calls,['refresh']);calls.length=0;
  ui.work('meadow/rice-gate/1',ctx);assert.deepEqual(calls,['close','meadow',PADDY_PLOTS[1].pin]);
  c.scene.place={id:PADDY_PLOTS[0].id};arrive();assert.equal(calls.includes('interact'),false);
  c.scene.place={id:PADDY_PLOTS[1].id};arrive();assert.equal(calls.at(-1),'interact');calls.length=0;
  c.paddy.plots[1].gate='drain';ui.work('meadow/rice-gate/1',ctx);assert.deepEqual(calls,['refresh']);
});

function travelContext(){
  const c=roundContext();
  c.mistGarden=restoreMistGarden(null,c.farm);
  c.volcanicGarden=restoreVolcanicGarden(null,c.farm);
  c.travelPlants=restoreTravelPlants(null,c.farm);
  return c;
}

test('remote landings only show planted work and route to one shared physical device',()=>{
  const c=travelContext(),{farm,mistGarden,volcanicGarden}=c;
  assert.deepEqual(travelRoundJobs(c,'water'),[]);
  enterMistGarden(mistGarden,farm);farm.regionId='coast';enterVolcanicGarden(volcanicGarden,farm);
  const [taro,ginger]=mistGarden.plots;
  Object.assign(taro,{cropId:'taro',moisture:.11});
  Object.assign(ginger,{cropId:'ginger',moisture:.95,waterlogging:.45});
  for(const p of volcanicGarden.plots)Object.assign(p,{fruitId:'grape',maturity:.5,moisture:.1});
  volcanicGarden.tank=0;volcanicGarden.dew=.97;
  const ids=()=>travelRoundJobs(c,'water').map(j=>j.id);
  assert.deepEqual(ids(),['mist/mist-drain']);
  volcanicGarden.dew=2.3;assert.deepEqual(ids(),['mist/mist-drain','island/isle-net']);
  mistGarden.drain='soft-drain';assert.deepEqual(ids(),['island/isle-net']);
  ginger.moisture=.5;ginger.waterlogging=0;
  assert.match(travelRoundJobs(c,'water')[0].detail,/토란 흙 수분 11%/);
  volcanicGarden.tank=1;volcanicGarden.plots[0].maturity=volcanicGarden.plots[0].ripeness=1;
  assert.deepEqual(ids(),['mist/mist-drain','island/isle-pit-1','island/isle-pit-2']);
  taro.growth=1;assert.deepEqual(travelRoundJobs(c,'harvest').map(j=>j.id),['mist/mist-bed-0','island/isle-pit-0']);
  assert.deepEqual(travelRoundJobs(c,'tray'),[]);
  assert.equal(volcanicGarden.tank,1);assert.equal(taro.growth,1);
});

test('rounds offer the actual cottage, recheck stale jobs, and preserve the harvest until arrival',()=>{
  const c=travelContext(),{farm,travelPlants:g}=c,calls=[];
  const plant={cropId:'ginger',varietyId:'early',origin:'mist',maturity:1,ripeness:1,harvests:0,id:1};
  g.cases.highland.plant=plant;g.cases.highland.moisture=.1;
  c.scene={};c.goTravelCase=id=>calls.push('cottage '+id);c.walkToNativeWork=(place,station)=>calls.push(place+' '+station);
  const ui=gardenRoundPanel(c),ctx={close:()=>calls.push('close'),render:()=>calls.push('refresh')};
  assert.match(ui.render(),/highland\/cottage-case/);assert.deepEqual(travelRoundJobs(c,'water'),[]);
  ui.journey('highland/cottage-case',ctx);assert.deepEqual(calls,['close','cottage highland']);
  assert.equal(plant.ripeness,1);assert.equal(farm.regionId,'meadow');calls.length=0;
  plant.ripeness=.2;ui.journey('highland/cottage-case',ctx);assert.deepEqual(calls,['refresh']);
  assert.deepEqual(travelRoundJobs(c,'water').map(j=>j.place),['highland']);
  g.cases.highland.moisture=.45;
  assert.match(travelRoundJobs(c,'water')[0].detail,/권장 420 mL/);
  g.cases.highland.moisture=.50;assert.deepEqual(travelRoundJobs(c,'water'),[]);
  g.hand={...plant,id:2};assert.deepEqual(travelRoundJobs(c,'tray').map(j=>j.place).sort(),['coast','meadow']);
  enterMistGarden(c.mistGarden,farm);Object.assign(c.mistGarden.plots[2],{cropId:'taro',growth:1});
  calls.length=0;ui.journey('mist/mist-bed-2',ctx);assert.deepEqual(calls,['close','mist mist-bed-2']);
  assert.equal(c.mistGarden.plots[2].growth,1);
  calls.length=0;c.scene.trail={};ui.journey('mist/mist-bed-2',ctx);assert.deepEqual(calls,[]);
});

test('a single orchard stop reports ripe trunk and graft separately, and a dry growing tree only needs watering',async()=>{
  const {restoreGrafts}=await import('../src/orchard-grafts.js'),c=roundContext(),tree=c.orchard.gardens.meadow[0];
  const branch={fruitId:'plum',varietyId:'early',fromRegion:'coast',fromSlot:1,cutAt:0,attachedAt:0,union:1,ripeness:1,moisture:.72,batches:0};
  c.grafts=restoreGrafts(null,c.orchard,c.farm);c.grafts.gardens.meadow[0]=branch;
  tree.maturity=1;tree.ripeness=0;
  const ui=gardenRoundPanel(c);
  assert.equal(gardenRound(c,'meadow').fruit,1);assert.match(ui.render(),/접가지 아침자두 1개/);
  tree.ripeness=1;assert.equal(gardenRound(c,'meadow').fruit,4);
  const together=ui.render();assert.match(together,/원줄기 반달자두 3개 · 접가지 아침자두 1개/);
  assert.equal(together.split('meadow/tree/0').length,2);
  branch.ripeness=.2;tree.ripeness=.3;tree.moisture=.19;ui.select('water');
  assert.match(ui.render(),/meadow\/tree-dry\/0/);
  tree.moisture=.8;assert.doesNotMatch(ui.render(),/meadow\/tree-dry\/0/);
});
