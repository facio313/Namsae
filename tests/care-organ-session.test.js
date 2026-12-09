import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm} from '../src/farm.js';
import {setupCareSession} from '../src/plant-care-session.js';

test('macro work stays on the open plant and persists its identity and successful cuts',()=>{
  const ctx={farm:createFarm()},a='bed/meadow/0/0',other='bed/meadow/0/1';
  let handlers,seedSaves=0,changes=0;
  const session=setupCareSession({
    ctx,scene:{openCareLens:()=>true,updateCareLens(){},closeCareLens(){}},
    available:()=>true,enter(){},leave(){},changed(){changes++;},persist(){seedSaves++;},
    createUI(h){handlers=h;return {open:()=>true,close:h.close,refresh(){}};},
  });
  assert.ok(session.open(a));
  const study=handlers.readOrgans(a),leaf=study.organs.find(o=>o.kind==='leaf');
  assert.ok(leaf);
  assert.equal(handlers.readOrgans(a).seed,study.seed);
  assert.equal(seedSaves,1);
  assert.equal(handlers.readOrgans(other),null);
  const cut={seed:study.seed,id:leaf.id,at:.48};
  assert.equal(handlers.cutOrgan(other,cut).ok,false);
  assert.equal(handlers.cutOrgan(a,cut).ok,true);
  assert.equal(handlers.readOrgans(a).organs.find(o=>o.id===leaf.id).retained,.48);
  assert.equal(handlers.cutOrgan(a,cut).ok,false);
  assert.equal(changes,1);
  session.close();
  assert.equal(handlers.readOrgans(a),null);
  assert.equal(handlers.cutOrgan(a,{...cut,at:0}).ok,false);
  assert.equal(changes,1);
});
