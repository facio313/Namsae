import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,plant,travel} from '../src/farm.js';
import {bedPlan} from '../src/bed-plan.js';
import {createWorkQueue} from '../src/work-orders.js';

function planner(){
  const farm=createFarm();travel(farm,'coast');
  const prefs={cropId:'carrot',varietyId:'standard',tool:'plant'};
  const plan=bedPlan(farm,prefs),sent=[],hints=[];
  const ctx={refresh(){},hint:m=>hints.push(m),start:(b,cells,kind)=>sent.push({b,cells,kind})};
  const click=(cmd,id)=>plan.handle('plan-'+cmd,id,ctx);
  const choose=(id,variety)=>{click('seeds');click('crop',id);click('variety',variety);};
  plan.enter(0);
  return {farm,prefs,plan,sent,hints,click,choose,cells:farm.regions.coast.beds[0]};
}

test('mixed sowing shares the two cultivar stocks, transfers seed assignments and retains their order',()=>{
  const {farm,prefs,plan,sent,hints,click,choose}=planner();
  farm.seeds.carrot=1;farm.seeds.tomato=2;
  click('cell','4');
  choose('carrot','early');click('cell','4'); // Reuse the only carrot seed.
  choose('tomato','early');click('cell','0');
  choose('tomato','standard');click('cell','4'); // Release the carrot; order stays 4, 0.
  click('cell','3');assert.match(hints.at(-1),/토마토 씨앗이 부족/);
  choose('carrot','early');click('cell','2');
  click('tool','plant'); // The selected work tool is harmless to tap again.
  assert.match(plan.render(),/심기 3칸/);assert.match(plan.render(),/토마토 2알 · 당근 1알/);
  const inventory=structuredClone(farm.seeds);
  click('start');
  assert.deepEqual(sent,[{b:0,kind:'plant',cells:[
    {c:4,cropId:'tomato',varietyId:'standard'},{c:0,cropId:'tomato',varietyId:'early'},{c:2,cropId:'carrot',varietyId:'early'}]}]);
  assert.deepEqual(farm.seeds,inventory);assert.equal(prefs.varietyId,'standard');assert.equal(prefs.cropId,'carrot');
});

test('auto-selection fills only spare slots and seeds, preferring a rotated family; unavailable discoveries cannot be assigned',()=>{
  const {farm,plan,sent,click,choose,cells}=planner();
  farm.seeds.tomato=2;cells[3].lastCropId='pea'; // 12% rotation bonus, outside the default traversal order.
  click('cell','1');choose('tomato','standard');click('suggest');click('start');
  assert.deepEqual(sent[0].cells.map(t=>[t.c,t.cropId]),[[1,'carrot'],[3,'tomato'],[0,'tomato']]);
  click('seeds');assert.doesNotMatch(plan.render(),/data-cmd="plan-crop" data-id="lettuce"/);
  click('crop','lettuce');click('variety','early');click('cell','0');click('start');
  assert.equal(sent[1].cells[2].cropId,'tomato');assert.equal(sent[1].cells[2].varietyId,'early');
  click('cell','0');click('start');assert.deepEqual(sent[2].cells.map(t=>t.c),[1,3]);
});

test('changed inventory or occupied soil prevents a stale plan from dispatching and can be corrected',()=>{
  const {farm,sent,hints,click,cells}=planner();
  click('cell','1');click('cell','2');farm.seeds.carrot=1;
  click('start');assert.equal(sent.length,0);assert.match(hints.at(-1),/씨앗이 부족/);
  click('cell','2');Object.assign(cells[1],{cropId:'pea',varietyId:'standard'});
  click('start');assert.equal(sent.length,0);assert.match(hints.at(-1),/이미 작물/);
  click('cell','1');click('cell','3');click('start');assert.equal(sent[0].cells[0].c,3);
});

test('batch water and harvest retain numeric targets and inspection continues to select a single cell',()=>{
  const {click,sent,cells}=planner();
  Object.assign(cells[1],{cropId:'carrot',growth:.5,moisture:.3});Object.assign(cells[4],{cropId:'pea',growth:1,moisture:.2});
  click('tool','water');click('suggest');click('start');assert.deepEqual(sent.at(-1).cells,[1,4]);
  click('tool','harvest');click('suggest');click('start');assert.deepEqual(sent.at(-1).cells,[4]);
  click('tool','inspect');click('cell','0');click('cell','4');click('start');assert.deepEqual(sent.at(-1).cells,[4]);
});

test('the queue copies cultivar choices; cancelling or failing in flight leaves unvisited seeds in the bag',()=>{
  for(const stop of ['cancel','failure']){
    const {farm}=planner();farm.seeds.carrot=2;farm.seeds.tomato=1;
    let walking=null;const ends=[],reports=[];
    const queue=createWorkQueue({go(t,arrived){walking={t,arrived};return true;},cancelPath(){walking=null;},onEnd:m=>ends.push(m),onUpdate:s=>reports.push(s)});
    const targets=[{c:1,cropId:'carrot',varietyId:'early'},{c:0,cropId:'tomato',varietyId:'standard'},{c:1,cropId:'tomato',varietyId:'early'},{c:4,cropId:'carrot',varietyId:'standard'}];
    assert.equal(queue.start(0,targets,'plant'),true);targets[0].cropId='tomato';
    queue.tick(.01);const first=walking;const p=first.t;
    first.arrived(plant(farm,p.b,p.c,p.cropId,p.varietyId));first.arrived({ok:true});
    assert.equal(farm.seeds.carrot,1);assert.equal(farm.regions.coast.beds[0][1].varietyId,'early');
    queue.tick(1);assert.deepEqual(walking.t,{b:0,c:0,cropId:'tomato',varietyId:'standard'});
    if(stop==='cancel'){const late=walking.arrived;queue.cancel();late({ok:true});}
    else {
      Object.assign(farm.regions.coast.beds[0][0],{cropId:'pea',varietyId:'standard'});
      const {t,arrived}=walking;arrived(plant(farm,t.b,t.c,t.cropId,t.varietyId));
      assert.match(ends.at(-1),/이미 작물/);
    }
    queue.tick(3);assert.equal(queue.running,false);assert.equal(walking,null);
    assert.equal(farm.seeds.carrot,1);assert.equal(farm.seeds.tomato,1);
    assert.equal(farm.regions.coast.beds[0][4].cropId,null);
    assert.equal(reports[0].total,3);assert.equal(reports.at(-1),null);
    if(stop==='cancel')assert.deepEqual(ends,[]);
  }
});

test('older numeric planting orders still use the equipped seed and all other jobs omit cultivar metadata',()=>{
  const visits=[];const q=createWorkQueue({go(t,done){visits.push(t);done({ok:true});return true;},cancelPath(){},onUpdate(){},onEnd(){}});
  q.start(0,[1,{c:2,cropId:'alien',varietyId:'early'},{c:3,cropId:'pea',varietyId:'early'},1],'plant');
  q.tick(.01);q.tick(.8);assert.deepEqual(visits,[{b:0,c:1},{b:0,c:3,cropId:'pea',varietyId:'early'}]);
  q.start(1,[{c:1,cropId:'carrot',varietyId:'early'}],'water');q.tick(.01);assert.deepEqual(visits.at(-1),{b:1,c:1});
});
