import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm} from '../src/farm.js';
import {restorePotatoes} from '../src/potato-field.js';
import {restoreWindowBasil} from '../src/window-basil.js';
import {restoreOliveTerrace} from '../src/olive-terrace.js';
import {restoreBorders} from '../src/flower-borders.js';
import {restoreRainGarden,workRainGarden} from '../src/rain-garden.js';
import {restoreProduceStore} from '../src/produce-store.js';
import {restoreHomestead,installFixture} from '../src/homestead.js';
import {restoreIrrigation,connectDrip} from '../src/irrigation.js';
import {restoreArchive} from '../src/seed-archive.js';
import {harvestInvestments,investmentGuide} from '../src/harvest-investments.js';

test('harvest proceeds show current costs and navigable choices without charging, and owned sites drop out',()=>{
  const farm=createFarm(),context={farm,potatoes:restorePotatoes(null,farm),windowBasil:restoreWindowBasil(null,farm),
    rainGarden:restoreRainGarden(null,farm),oliveTerrace:restoreOliveTerrace(null,farm),archive:restoreArchive(null),
    home:restoreHomestead(),irrigation:restoreIrrigation(null,farm),oxField:{owned:false},paddy:{annex:{phase:'available'}},produceStore:restoreProduceStore()};
  const original=structuredClone(context);
  const plan=id=>harvestInvestments(context).find(row=>row.id===id);
  assert.equal(plan('irrigation').price,12);assert.equal(plan('irrigation').fixtureSite,'west');
  assert.equal(plan('potato').price,24);assert.equal(plan('potato').site.station,'potatoAnnex');
  assert.equal(plan('olive').site.regionId,'coast');
  assert.equal(plan('ox').price,36);assert.equal(plan('ox').site.regionId,'highland');
  assert.equal(plan('rice').price,40);assert.equal(plan('rice').site.station,'riceAnnex');
  assert.deepEqual(plan('greenhouse').beds,[0,1,2,3]);
  assert.match(investmentGuide(context),/48동전 · 36동전 더 필요/);
  assert.deepEqual(context,original);
  context.paddy.annex.phase='owned';assert.equal(plan('rice').price,0);
  context.paddy.annex.phase='ready';assert.equal(plan('rice'),undefined);
  farm.regionId='highland';farm.coins=48;context.potatoes.ownsAnnex=true;
  context.rainGarden.owned=true;context.oliveTerrace.owned=true;
  context.produceStore.gardens.highland.level=1;
  assert.equal(plan('shelf').price,32);assert.equal(plan('shelf').site.regionId,'highland');
  assert.equal(plan('basil').site.regionId,'highland');
  assert.equal(plan('rain').price,12);assert.equal(plan('rain').site.regionId,'meadow');
  farm.regionId='meadow';assert.ok(workRainGarden(context.rainGarden,farm,restoreBorders(null,farm),'expand',0,'',context.rainGarden.revision).ok);farm.regionId='highland';
  for(const id of ['potato','rain','olive'])assert.equal(plan(id),undefined);
  farm.coins=120;
  assert.ok(installFixture(context.home,farm,'east','barrel').ok);
  assert.equal(plan('irrigation').price,26);assert.equal(plan('irrigation').fixtureSite,'east');
  assert.ok(connectDrip(context.irrigation,context.home,farm,'east',2).ok);
  assert.equal(plan('irrigation').price,18);
  assert.ok(connectDrip(context.irrigation,context.home,farm,'east',0,true).ok);
  assert.equal(plan('irrigation'),undefined);
  context.archive.gardens.highland.greenhousePurchased=true;
  assert.equal(plan('greenhouse').price,0);
  farm.regions.highland.greenhouseBed=0;assert.equal(plan('greenhouse'),undefined);
});
