import test from 'node:test';
import assert from 'node:assert/strict';
import {createGardener} from '../src/models.js';
import {createGraftCarrier} from '../src/graft-carrier.js';

test('a collected scion sits in the backpack pocket and follows the gardener until used',()=>{
  const gardener=createGardener(),carrier=createGraftCarrier(gardener.object),locate=()=>gardener.object.getObjectByName('Carried orchard scion');
  assert.equal(locate(),undefined);
  for(const [fruitId,varietyId] of [['plum','early'],['apple','standard'],['satsuma','early']]){
    carrier.sync({fruitId,varietyId});const twig=locate();assert.ok(twig.isMesh);
    assert.equal(twig.parent.name,'Apron and shell');
    twig.geometry.computeBoundingSphere();assert.ok(Number.isFinite(twig.geometry.boundingSphere.radius));
    assert.ok(twig.geometry.boundingSphere.radius>.18);
    carrier.sync({fruitId,varietyId});assert.equal(locate(),twig);
  }
  carrier.sync(null);assert.equal(locate(),undefined);carrier.dispose();gardener.dispose();
});
