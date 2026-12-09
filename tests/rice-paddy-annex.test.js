import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Group} from 'three';
import {createFarm} from '../src/farm.js';
import {restorePaddy,serializePaddy,advancePaddy,workPaddyLand,plantRice,setPaddyGate,harvestRice,getPaddyPlots} from '../src/rice-paddy.js';
import {PADDY_PLOTS,PADDY_ANNEX,RICE_HILLS,riceHillPose} from '../src/rice-paddy-layout.js';
import {createRicePaddy} from '../src/rice-paddy-3d.js';
import {createWorld} from '../src/world.js';
import {SPAWN,insideBed,findPath} from '../src/navigation.js';
import {activeCultivarSites} from '../src/cultivar-sites.js';
import {inspectPlantCare,applyPlantCare} from '../src/plant-care.js';
import {riceParentKey} from '../src/care-address.js';
import {getQuickGardenWork} from '../src/quick-garden-work.js';
import {parseGameFile,exportGame} from '../src/save-game.js';

const oldFile=readFileSync(new URL('../src/gardens/spring-harvest.json',import.meta.url),'utf8');
const sign={id:'riceAnnex',paddyIndex:2};
test('buying real land, separately forming a dry paddy and replanting saved rice cost and pay only once',()=>{
  const farm=createFarm(),paddy=restorePaddy(null,farm),ctx={farm,paddy,scene:{place:sign}},land=(action,rev=paddy.annex.revision)=>workPaddyLand(paddy,farm,action,rev);
  const original=structuredClone(paddy.plots);farm.coins=39;
  assert.equal(land('prepare').ok,false);assert.equal(land('buy').ok,false);
  farm.regionId='coast';farm.coins=40;assert.equal(land('buy').ok,false);farm.regionId='meadow';
  assert.equal(land('buy').ok,true);assert.equal(farm.coins,0);assert.equal(paddy.annex.phase,'owned');
  assert.equal(land('buy',0).ok,false);assert.equal(land('buy').ok,false);
  assert.equal(setPaddyGate(paddy,farm,2,'fill').ok,false);assert.equal(plantRice(paddy,farm,2,'yeoul').ok,false);
  assert.equal(getQuickGardenWork(ctx,sign),null);assert.deepEqual(paddy.plots,original);
  assert.equal(land('prepare',0).ok,false);assert.ok(land('prepare').ok);assert.equal(land('prepare').ok,false);
  assert.deepEqual(paddy.plots.slice(0,2),original);assert.equal(paddy.plots.length,3);assert.equal(paddy.plots[2].water,0);
  assert.deepEqual(paddy.seeds,{yeoul:1,noeul:1});assert.equal(plantRice(paddy,farm,2,'yeoul').ok,false);
  assert.equal(getQuickGardenWork(ctx,sign).action,'fill');setPaddyGate(paddy,farm,2,'fill');
  farm.elapsed+=20;advancePaddy(paddy,farm);assert.ok(paddy.plots[2].water>.3);assert.equal(paddy.plots[0].gate,'hold');
  assert.ok(plantRice(paddy,farm,2,'yeoul').ok);assert.equal(paddy.seeds.yeoul,0);
  const [site]=activeCultivarSites(ctx,'rice','yeoul');assert.equal(site.station,'riceAnnex');assert.equal(site.slot,2);
  const key='rice/meadow/2/11';assert.equal(riceParentKey(key),'rice/meadow/2');
  assert.equal(inspectPlantCare(ctx,key).candidates.length,RICE_HILLS);
  const care=applyPlantCare(ctx,key,'loosen',1);assert.ok(care.ok,care.message);
  farm.elapsed+=150;advancePaddy(paddy,farm);setPaddyGate(paddy,farm,2,'drain');
  farm.elapsed+=260;advancePaddy(paddy,farm);
  const crop=harvestRice(paddy,farm,2,paddy.plots[2].revision);
  assert.ok(crop.ok);assert.equal(farm.coins,8);assert.equal(paddy.seeds.yeoul,2);assert.equal(paddy.plots[2].strawBundles,1);
  assert.equal(activeCultivarSites(ctx,'rice','yeoul').length,0);
});

test('old terraces and observations import unchanged, future and damaged records retain their original payload',()=>{
  const file=parseGameFile(oldFile);assert.ok(file.ok,file.message);
  const {farm}=file.data,raw=structuredClone(file.data.extensions.paddy),paddy=restorePaddy(raw,farm);
  assert.equal(paddy.plots.length,2);assert.equal(paddy.annex.phase,'available');
  for(let i=0;i<2;i++)for(const key of ['gate','water','growth','varietyId'])assert.equal(paddy.plots[i][key],raw.plots[i][key]);
  farm.coins=40;workPaddyLand(paddy,farm,'buy',0);file.data.extensions.paddy=serializePaddy(paddy);
  const one=exportGame(file.data);assert.ok(one.ok,one.message);
  const reopened=parseGameFile(one.text),owned=restorePaddy(reopened.data.extensions.paddy,reopened.data.farm);
  assert.deepEqual(owned,paddy);assert.equal(workPaddyLand(owned,reopened.data.farm,'buy',1).ok,false);
  workPaddyLand(owned,reopened.data.farm,'prepare',1);owned.plots[2].water=.88;plantRice(owned,reopened.data.farm,2,'yeoul');
  const second=restorePaddy(serializePaddy(owned),reopened.data.farm);assert.deepEqual(second,owned);
  const broken=structuredClone(owned);broken.annex.phase='owned';
  for(const unknown of [{version:3,land:{value:'next'},plots:[]},broken]){
    const locked=restorePaddy(unknown,farm);assert.equal(locked.annex.phase,'locked');
    assert.equal(workPaddyLand(locked,farm,'buy',0).ok,false);assert.equal(setPaddyGate(locked,farm,0,'fill').ok,false);
    file.data.extensions.paddy=serializePaddy(locked);
    const future=exportGame(file.data);assert.ok(future.ok,future.message);
    assert.deepEqual(parseGameFile(future.text).data.extensions.paddy,unknown);
  }
});

test('the eastern field changes from free grass to a staked parcel and a working level basin on a reachable branch',t=>{
  const farm=createFarm(),paddy=restorePaddy(null,farm),w=createWorld(new Group(),'meadow'),art=new Group();
  const rice=createRicePaddy(art,undefined,farm);t.after(()=>{rice.dispose();w.dispose();});
  const p=PADDY_ANNEX,walk=(x,z)=>w.canWalk(x,z)&&!insideBed(x,z,.18);
  const sync=()=>{w.syncPaddyAnnex(paddy.annex.phase,paddy.plots[2]?.gate);rice.sync(getPaddyPlots(paddy,farm));};
  const stakes=w.object.getObjectByName('매입한 땅의 네 모서리 말뚝');
  sync();assert.equal(walk(p.x,p.z),true);assert.equal(stakes.visible,false);
  assert.equal(art.getObjectByName(p.name+' 논물'),undefined);assert.ok(w.landmarks.some(m=>m.id===p.id&&m.paddyIndex===2));
  const height=w.groundHeight(p.x,p.z);farm.coins=40;workPaddyLand(paddy,farm,'buy',0);sync();assert.equal(stakes.visible,true);
  assert.equal(w.groundHeight(p.x,p.z),height);assert.equal(walk(p.x,p.z),true);
  workPaddyLand(paddy,farm,'prepare',1);sync();assert.equal(stakes.visible,false);assert.equal(walk(p.x,p.z),false);
  assert.ok(w.groundHeight(p.x,p.z)<p.bedY);assert.equal(w.groundHeight(p.pin.x,p.pin.z),p.bankY);
  assert.deepEqual(findPath(SPAWN,p.pin,walk,w.canCross).at(-1),p.pin);
  assert.ok(w.object.getObjectByName('취수정에서 곁논으로 이어지는 덮은 수로'));
  const inlet=w.object.getObjectByName('곁논 물꼬로 들어오는 물'),water=art.getObjectByName(p.name+' 논물');
  assert.equal(inlet.visible,false);assert.equal(water.visible,false);
  setPaddyGate(paddy,farm,2,'fill');farm.elapsed=32;advancePaddy(paddy,farm);plantRice(paddy,farm,2,'noeul');sync();
  assert.equal(inlet.visible,true);assert.equal(water.visible,true);assert.ok(water.position.y<p.bankY);
  const plant=art.getObjectByName(p.name+' noeul');assert.equal(plant.count,RICE_HILLS);
  const last=rice.inspectCultivar(p.id,27),at=last.anchor,pose=riceHillPose(2,27);
  assert.ok(Math.hypot(at.x-pose.x,at.z-pose.z)<.15);
  assert.notEqual(water.position.y,art.getObjectByName(PADDY_PLOTS[0].name+' 논물').position.y);
});
