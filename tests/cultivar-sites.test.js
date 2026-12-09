import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,harvest} from '../src/farm.js';
import {restoreRunners,runnerWork,syncRunnerMother} from '../src/strawberry-runners.js';
import {restoreTransplant} from '../src/transplant.js';
import {restoreOrchard} from '../src/orchard.js';
import {restorePotYard,placePot} from '../src/pot-yard.js';
import {restoreSeedTrays,sowTray,liftTray} from '../src/seed-trays.js';
import {restoreConservatory} from '../src/conservatory.js';
import {activeCultivarSites} from '../src/cultivar-sites.js';

const get=(ctx,crop='strawberry',v='early')=>activeCultivarSites(ctx,crop,v);
const find=(rows,kind)=>rows.find(r=>r.kind===kind);
const mapIds=rows=>rows.map(r=>r.id);
function freeze(obj) {
  if (obj && typeof obj==='object') {
    Object.freeze(obj);
    for (const x of Object.values(obj)) freeze(x);
  }
  return obj;
}

test('indexes the physical plant in a bed, pot, runner, tray and highland exhibition and leaves clocks and crops untouched',()=>{
  const farm=createFarm(),runners=restoreRunners(null,farm),potYard=restorePotYard(null,farm);
  const seedTrays=restoreSeedTrays(null,farm),conservatory=restoreConservatory(null,farm),transplant=restoreTransplant(null,farm);
  const context={farm,runners,potYard,seedTrays,conservatory,transplant};
  const b=3,c=2,mother=farm.regions.meadow.beds[b][c];mother.growth=.67;mother.moisture=.20;
  assert.ok(runnerWork(runners,{farm,transplant},'pin',b,c,runners.gardens.meadow[b].revision).ok);
  assert.ok(placePot(potYard,farm,4.5,12).ok);
  Object.assign(potYard.gardens.meadow[0],{cropId:'strawberry',varietyId:'early',growth:.70});
  assert.ok(sowTray(seedTrays,farm,2,'strawberry','early').ok);
  const spec={cropId:'strawberry',varietyId:'early',growth:1,recordedDay:11};
  conservatory.wings.coast.plots[1]={...spec};
  conservatory.catalog['unused-record']={...spec,wingId:'meadow'};
  farm.elapsed=8080;
  const initial=structuredClone(context), rows=get(freeze(context));
  assert.deepEqual(context,initial);
  assert.ok(rows.some(r=>r.id==='bed/meadow/3/2'&&r.status==='성장 67% · 물 필요'));
  assert.deepEqual(find(rows,'pot'),{id:'pot/meadow/0',kind:'pot',regionId:'meadow',label:'화분 마당 · 1번 토분',status:'성장 70%',harvestable:false,potId:0});
  assert.deepEqual([find(rows,'runner').bed,find(rows,'runner').cell],[b,c]);
  assert.equal(find(rows,'tray').station,'cottage-shelf');assert.equal(find(rows,'tray').slot,2);
  const hall=find(rows,'hall');assert.deepEqual([hall.regionId,hall.wing,hall.slot,hall.station],['highland','coast',1,'hall-coast']);
  assert.match(hall.status,/11일째 기록/);assert.equal(rows.filter(r=>r.kind==='hall').length,1);
  assert.equal(new Set(mapIds(rows)).size,rows.length);
  rows[0].label='바뀐 복사본';assert.notEqual(get(context)[0].label,rows[0].label);
});

test('a runner disconnected before rooting and a lifted tray are no longer active plant sites',()=>{
  const farm=createFarm(), runners=restoreRunners(null,farm),transplant=restoreTransplant(null,farm),seedTrays=restoreSeedTrays(null,farm);
  const ctx={farm,runners,transplant,seedTrays};const b=3,c=2;
  farm.regions.meadow.beds[b][c].growth=1;
  assert.ok(runnerWork(runners,ctx,'pin',b,c,runners.gardens.meadow[b].revision).ok);
  sowTray(seedTrays,farm,0,'strawberry','early');seedTrays.gardens.meadow.cells[0].growth=.14;
  assert.ok(liftTray(seedTrays,farm,transplant,0).ok);
  assert.equal(find(get(ctx),'tray'),undefined);assert.equal(transplant.held.cropId,'strawberry');
  assert.ok(harvest(farm,b,c).ok);syncRunnerMother(runners,farm,'meadow',b);
  assert.equal(runners.gardens.meadow[b].stage,'wilted');assert.equal(find(get(ctx),'runner'),undefined);
  assert.ok(!mapIds(get(ctx)).includes('bed/meadow/3/2'));
  Object.assign(runners.gardens.meadow[b],{stage:'rooted',roots:1});
  assert.equal(find(get(ctx),'runner').cell,c);
});

test('tree trunks and attached grafts have different addresses; prunings, sapling supplies and detached grafts do not appear',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm);
  orchard.gardens.coast=[{fruitId:'apple',varietyId:'standard',maturity:1,ripeness:1},null];
  orchard.gardens.highland=[{fruitId:'apple',varietyId:'early',maturity:.82,ripeness:0},null];
  const branch={fruitId:'apple',varietyId:'early',union:.56,ripeness:0};
  const grafts={version:1,held:{...branch},gardens:{coast:[branch,{...branch}],highland:[{...branch}]}};
  const context={farm,orchard,grafts},standard=get(context,'apple','standard'),early=get(context,'apple','early');
  assert.equal(find(standard,'tree').status,'수확 가능');assert.equal(find(standard,'graft'),undefined);
  assert.deepEqual(mapIds(early),['graft/coast/0','tree/highland/0']);
  assert.match(early[0].status,/56%/);assert.equal(early[0].station,'orchard');
  assert.deepEqual(get({orchard:{...orchard,version:2},grafts},'apple','early'),[]);
});

test('native rice, island and forest positions identify their own actual stations; a transported plant belongs to its host cottage',()=>{
  const farm=createFarm(), paddy={version:1,plots:[{varietyId:'yeoul',growth:.73,water:.27},{varietyId:null,stubble:true}]};
  const mistGarden={version:1,visited:true,plots:[null,{cropId:'ginger',varietyId:'early',growth:.32,moisture:.8},null]};
  const volcanicGarden={version:1,visited:true,plots:[null,null,{fruitId:'grape',varietyId:'standard',maturity:1,ripeness:.74,moisture:.25}]};
  const plant={origin:'mist',cropId:'ginger',varietyId:'early',maturity:1,ripeness:1};
  const travelPlants={version:1,hand:plant,cases:{coast:{lid:'closed',moisture:.4,plant}}};
  const ctx={farm,extensions:{paddy,mistGarden,volcanicGarden,travelPlants}};
  const rice=get(ctx,'rice','yeoul');assert.equal(rice.length,1);assert.equal(rice[0].regionId,'meadow');assert.equal(rice[0].station,'riceLower');assert.match(rice[0].status,/수위 27%/);
  const woods=get(ctx,'ginger','early');assert.equal(woods.length,2);
  assert.equal(find(woods,'case').regionId,'coast');assert.equal(find(woods,'case').station,'cottage-case');
  assert.deepEqual([find(woods,'mist').regionId,find(woods,'mist').slot,find(woods,'mist').station],['mist',1,'mist-bed-1']);
  const island=get(ctx,'grape','standard');assert.equal(island.length,1);assert.equal(island[0].regionId,'island');assert.equal(island[0].station,'isle-pit-2');
  mistGarden.visited=false;assert.equal(get(ctx,'ginger','early').length,1);volcanicGarden.visited=false;assert.equal(get(ctx,'grape','standard').length,0);
});

test('incompatible or missing extensions, invalid queries, empty inventories and ledger entries never create a site',()=>{
  const farm=createFarm(), crop={cropId:'lettuce',varietyId:'early',growth:.5,id:0,x:4.5,z:12};
  const ctx={farm,potYard:{version:2,gardens:{coast:[crop]}},seedTrays:{version:1,readOnly:true,gardens:{coast:{cells:[crop]}}},
    conservatory:{version:1,catalog:{entry:crop}},transplant:{held:crop},runners:{version:2},journal:{harvests:{lettuce:88}}};
  for(const [id,v] of [['lettuce','early'],['__proto__','early'],['rice','standard'],['carrot','unknown'],[null,'early']])
    assert.deepEqual(get(ctx,id,v),[]);
  assert.deepEqual(get(undefined,'rice','yeoul'),[]);assert.deepEqual(get({} , 'grape','early'),[]);
  assert.deepEqual(get({farm:{...farm,version:7}},'strawberry','early'),[]);
  ctx.potYard.version=1;ctx.potYard.gardens.coast=[{...crop,growth:NaN},{...crop,id:-1}];
  assert.deepEqual(get(ctx,'lettuce','early'),[]);
});

test('window herbs, their rooting jars and the annex ridge have separate real addresses; counters alone never create plants',()=>{
  const extensions={
    windowBasil:{version:1,gardens:{meadow:{slots:[{shoot:100,waterMl:4}],cutting:{rooted:45}},coast:{slots:[null],harvests:1}}},
    potatoes:{version:1,ownsAnnex:true,plots:[{planted:false},{planted:true,growth:12000,moisture:0,hilled:true}]}
  };
  const ctx=freeze({extensions});
  const herbs=get(ctx,'basil','standard'),ridge=get(ctx,'potato','standard');
  assert.deepEqual(herbs.map(r=>[r.id,r.harvestable]),[['basil/meadow/0',true],['basil/meadow/jar',false]]);
  assert.match(herbs[1].status,/50%/);assert.equal(herbs[1].station,'cottage-basil');
  assert.deepEqual(ridge.map(r=>[r.id,r.station,r.harvestable]),[['potato/meadow/1','potatoAnnex',true]]);
  assert.match(ridge[0].status,/4알/);assert.deepEqual(get(ctx,'basil','early'),[]);
});
