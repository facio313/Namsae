import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm} from '../src/farm.js';
import {restoreBorders} from '../src/flower-borders.js';
import {restoreTransplant,plantSeedling} from '../src/transplant.js';
import {advanceTrays,liftTray,restoreSeedTrays,sowTray,waterTray,TRAY_LIMIT} from '../src/seed-trays.js';
import {sampleLandscape} from '../src/sound-acoustics.js';

test('seed tray growth uses one shared reservoir, survives split time and stops before maturity',()=>{
  const farm=createFarm(),seed=restoreSeedTrays(null,farm),stock=farm.seeds.carrot;
  assert.ok(sowTray(seed,farm,0,'carrot','early').ok);
  assert.ok(sowTray(seed,farm,1,'carrot','standard').ok);
  assert.equal(sowTray(seed,farm,0,'carrot','standard').ok,false);
  assert.equal(sowTray(seed,farm,2,'tomato','heirloom').ok,false);
  assert.equal(farm.seeds.carrot,stock-2);
  seed.gardens.meadow.moisture=.32;
  const one=structuredClone(seed);
  farm.elapsed=20;advanceTrays(seed,farm);farm.elapsed=1000;advanceTrays(seed,farm);advanceTrays(one,farm);
  assert.ok(Math.abs(one.gardens.meadow.moisture-seed.gardens.meadow.moisture)<1e-10);
  assert.ok(Math.abs(one.gardens.meadow.cells[1].growth-seed.gardens.meadow.cells[1].growth)<1e-10);
  assert.ok(seed.gardens.meadow.cells[0].growth>seed.gardens.meadow.cells[1].growth);
  assert.ok(waterTray(seed,farm).ok);farm.elapsed+=240;advanceTrays(seed,farm);
  assert.equal(seed.gardens.meadow.cells[1].growth,TRAY_LIMIT);
  const stable=structuredClone(seed.gardens.meadow);farm.elapsed+=400;advanceTrays(seed,farm);
  assert.deepEqual(stable,seed.gardens.meadow);
});
test('nursery transfer preserves the exact cultivar, region and growth across saving and outdoor planting',()=>{
  const farm=createFarm(),seed=restoreSeedTrays(null,farm),transfer=restoreTransplant(null,farm);
  sowTray(seed,farm,0,'pea','early');assert.equal(liftTray(seed,farm,transfer,0).ok,false);
  farm.elapsed+=18;advanceTrays(seed,farm);
  const growth=seed.gardens.meadow.cells[0].growth;
  assert.ok(liftTray(seed,farm,transfer,0).ok);assert.equal(liftTray(seed,farm,transfer,0).ok,false);
  assert.equal(seed.gardens.meadow.cells[0],null);
  assert.deepEqual(restoreTransplant(transfer,farm).held,{source:'tray',originRegion:'meadow',cropId:'pea',varietyId:'early',trails:[],growth});
  farm.regionId='coast';assert.ok(plantSeedling(transfer,farm,restoreBorders(null,farm),3,0).ok);
  assert.equal(farm.regions.coast.beds[3][0].growth,growth);
  assert.equal(restoreTransplant(transfer,farm).placements.coast['3:0'].originRegion,'meadow');
});
test('cottage floor and rain on the roof stay audible apart from outdoor ecology',()=>{
  const sample=(indoors)=>sampleLandscape('highland','rain',{hour:12,temperature:8},{x:-1,z:0},5,null,indoors);
  assert.equal(sample(true).surface,'wood');assert.equal(sample(true).brook,0);
  assert.ok(sample(true).shower>0&&sample(true).shower<sample(false).shower);
  assert.ok(sample(true).windHz<sample(false).windHz);
});
