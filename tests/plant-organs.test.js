import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,harvest,plant,DAY_SECONDS} from '../src/farm.js';
import {resolveCareSite} from '../src/care-sites.js';
import {readOrganCare,applyPlantCare} from '../src/plant-care.js';
import {readPlantOrgans,cutPlantOrgan} from '../src/plant-organs.js';
import {createJournal} from '../src/journal.js';
import {allCareKeys} from './helpers/care-capacity.js';
import {MAX_SAVE_BYTES,exportGame,parseGameFile} from '../src/save-game.js';
import {restoreOrchard,pruneTree} from '../src/orchard.js';
import {restoreBorders} from '../src/flower-borders.js';
import {restoreTransplant,liftSeedling,plantSeedling} from '../src/transplant.js';

const bed='bed/meadow/1/0';
function specimen(key=bed,seed=3378561) {
  const farm=createFarm(),ctx={farm},site=resolveCareSite(ctx,key);
  farm.specimens={[key]:{seed,cropId:site.cropId,varietyId:site.varietyId,identity:''}};
  return ctx;
}
function cut(ctx,key,model,organ,at) {
  return cutPlantOrgan(ctx,key,{seed:model.seed,id:organ.id,at});
}
function reopen(farm) {
  const saved=exportGame({farm,journal:createJournal()});
  assert.ok(saved.ok,saved.message);
  const parsed=parseGameFile(saved.text);
  assert.ok(parsed.ok,parsed.message);
  return parsed.data.farm;
}

test('an individual seed reconstructs its organs; buds independently emerge and expand without rerolling',()=>{
  const ctx=specimen(),plant=ctx.farm.regions.meadow.beds[1][0];
  plant.growth=.18;
  const young=readPlantOrgans(ctx,bed),seedTip=young.organs.find(n=>n.kind==='leaf' && n.maturity<.95);
  plant.growth=.74;
  const older=readPlantOrgans(ctx,bed),same=older.organs.find(n=>n.id===seedTip.id);
  assert.equal(same.seed,seedTip.seed);
  assert.ok(same.length>seedTip.length);
  assert.ok(older.organs.length>young.organs.length);
  const wet=readPlantOrgans({farm:reopen(ctx.farm)},bed);
  assert.deepEqual(wet,older);
  const separate=readPlantOrgans(ctx,'bed/meadow/1/1');
  assert.notEqual(separate.seed,older.seed);
  assert.notDeepEqual(separate.organs.map(n=>n.angle),older.organs.map(n=>n.angle));
});

test('a partial leaf keeps its own wound, shortening a branch removes only distal children, new shoots retain distinct identities',()=>{
  const ctx=specimen(),farm=ctx.farm;
  farm.regions.meadow.beds[1][0].growth=1;
  const before=readPlantOrgans(ctx,bed);
  const branch=before.organs.find(n=>n.kind==='branch' && n.cuttable && before.organs.some(c=>c.parentId===n.id&&c.attach>.58));
  const distal=before.organs.find(n=>n.parentId===branch.id&&n.attach>.58);
  const leaf=before.organs.find(n=>n.kind==='leaf'&&n.parentId!==branch.id);
  assert.ok(cut(ctx,bed,before,leaf,.49).ok);
  assert.ok(cut(ctx,bed,before,branch,.58).ok);
  const current=readPlantOrgans(ctx,bed),stump=current.organs.find(n=>n.id===branch.id);
  assert.equal(stump.retained,.58);
  assert.deepEqual(current.bearingShoots,before.bearingShoots);
  assert.equal(current.organs.find(n=>n.id===leaf.id).retained,.49);
  assert.equal(current.organs.some(n=>n.id===distal.id),false);
  assert.ok(!cut(ctx,bed,current,distal,0).ok);
  assert.ok(!cut(ctx,bed,current,leaf,.49).ok);
  assert.deepEqual(readPlantOrgans({farm:reopen(farm)},bed),current);
  assert.ok(readPlantOrgans(ctx,bed,undefined,{uncut:true}).organs.some(n=>n.id===distal.id));
  farm.elapsed+=2*DAY_SECONDS;
  const later=readPlantOrgans(ctx,bed);
  assert.deepEqual(later.bearingShoots,before.bearingShoots);
  const newShoot=later.organs.find(n=>n.id.startsWith(branch.id+'r0-'));
  assert.equal(newShoot.parentId,branch.id);
  assert.ok(newShoot.attach < stump.retained);
  const shootLeaf=later.organs.find(n=>n.parentId===newShoot.id);
  assert.ok(cut(ctx,bed,later,shootLeaf,0).ok);
  assert.ok(cut(ctx,bed,later,branch,.55).ok);
  const retainedShoot=readPlantOrgans(ctx,bed).organs.find(n=>n.id===newShoot.id);
  assert.equal(retainedShoot.maturity,newShoot.maturity);
  assert.equal(retainedShoot.attach,newShoot.attach);
  assert.equal(readPlantOrgans(ctx,bed).organs.find(n=>n.id===shootLeaf.id).retained,0);
  assert.ok(cut(ctx,bed,later,branch,.27).ok);
  assert.ok(!readPlantOrgans(ctx,bed).organs.some(n=>n.id===newShoot.id));
  assert.ok(reopen(farm).specimens[bed].cuts);
});

test('a moved seedling carries its own morphology and a newly planted occupant rejects old scissor selections',()=>{
  const source='bed/meadow/3/2',target='bed/meadow/1/5',ctx=specimen(source);
  const {farm}=ctx,from=farm.regions.meadow.beds[3][2],transplant=restoreTransplant(null,farm),borders=restoreBorders(null,farm);
  from.growth=.34;
  const model=readPlantOrgans(ctx,source),leaf=model.organs.find(n=>n.kind==='leaf');
  assert.ok(cut(ctx,source,model,leaf,.39).ok);
  assert.ok(liftSeedling(transplant,farm,borders,3,2).ok);
  assert.equal(farm.specimens['carry/transplant'].seed,model.seed);
  assert.ok(plantSeedling(transplant,farm,borders,1,5).ok);
  assert.equal(readPlantOrgans(ctx,target).organs.find(n=>n.id===leaf.id).retained,.39);
  farm.regions.meadow.beds[1][5].growth=1;
  assert.ok(harvest(farm,1,5).ok);
  assert.equal(farm.specimens[target],undefined);
  assert.ok(plant(farm,1,5,'strawberry',model.varietyId).ok);
  const replacement=readPlantOrgans(ctx,target);
  assert.notEqual(replacement.seed,model.seed);
  assert.ok(!cut(ctx,target,model,leaf,0).ok);
  assert.equal(farm.specimens[target].cuts,undefined);
});

test('yellowing, rot and wilt respond to measured conditions per leaf; pruning diseased tissue lowers disease',()=>{
  const ctx=specimen(),site=resolveCareSite(ctx,bed),study=readOrganCare(ctx,site);
  const withSigns=signs=>readPlantOrgans(ctx,bed,{...study,signs}).organs.filter(n=>n.kind==='leaf');
  const clean=withSigns({spots:0,pallor:0}),yellow=withSigns({spots:0,pallor:.8}),sick=withSigns({spots:.52,pallor:0});
  assert.ok(yellow.filter(n=>n.condition==='yellow').length>clean.filter(n=>n.condition==='yellow').length);
  assert.ok(sick.some(n=>n.condition==='rot') && sick.some(n=>n.condition!=='rot'));
  site.plant.moisture=0;
  const dry=readOrganCare(ctx,resolveCareSite(ctx,bed));
  const wilted=readPlantOrgans(ctx,bed,{...dry,signs:{spots:0,pallor:0}}).organs.find(n=>n.id===clean[0].id);
  assert.ok(wilted.bend>clean[0].bend);
  assert.ok(applyPlantCare(ctx,bed,'pruneSick',1).ok);
  assert.ok(Object.values(ctx.farm.specimens[bed].cuts).some(n=>n.at===0));
  ctx.farm.plantCare.plants[bed].disease=75;
  const m=readPlantOrgans(ctx,bed),rotten=m.organs.find(n=>n.kind==='leaf'&&n.condition==='rot'&&n.cuttable);
  assert.ok(cut(ctx,bed,m,rotten,0).ok);
  assert.ok(ctx.farm.plantCare.plants[bed].disease<75);
});

test('orchard and graft are separate living crowns; seasonal dormancy and native pruning use the same organ model',()=>{
  const farm=createFarm(),orchard=restoreOrchard(null,farm),key='tree/meadow/0';
  const tree=orchard.gardens.meadow[0];
  Object.assign(tree,{maturity:1,ripeness:0,pruned:false});
  const grafts={version:1,gardens:{meadow:[{fruitId:tree.fruitId,varietyId:'early',attachedAt:0,union:1,ripeness:.8}]}};
  const ctx={farm,orchard,grafts},graft=readPlantOrgans(ctx,'graft/meadow/0');
  assert.ok(graft && graft.fruitProgress===.8 && graft.development.stage==='fruit');
  const m=readPlantOrgans(ctx,key);
  assert.notEqual(m.seed,graft.seed);
  assert.ok(pruneTree(orchard,farm,0).ok);
  assert.ok(readPlantOrgans(ctx,key).organs.some(n=>n.kind==='branch' && n.cut));
  assert.equal(readPlantOrgans(ctx,key).fruitCount,m.fruitCount+1);
  assert.ok(!readPlantOrgans(ctx,'graft/meadow/0').organs.some(n=>n.cut));
  tree.ripeness=0;farm.elapsed=24*DAY_SECONDS;
  const winter=readPlantOrgans(ctx,key);
  assert.equal(winter.development.stage,'dormant');
  assert.ok(winter.organs.every(n=>n.kind==='branch'));
});

test('a garden with many individually pruned organs fits the portable envelope and corrupt cuts are rejected',()=>{
  const farm=createFarm(),key='bed/meadow/0/0';
  const cuts=Object.fromEntries(Array.from({length:44},(_,i)=>['l'+(i+1),{at:(i+1)/50,time:0,maturity:1}]));
  farm.specimens=Object.fromEntries(allCareKeys().map((address,i)=>[address,
    {seed:i+1,cropId:'tomato',varietyId:'standard',identity:'',cuts}]));
  assert.ok(Buffer.byteLength(JSON.stringify(farm))>MAX_SAVE_BYTES);
  const saved=exportGame({farm,journal:createJournal()});
  assert.ok(saved.ok,saved.message);
  assert.equal(JSON.parse(saved.text).farm.specimens.encoding,'zlib-v1');
  assert.deepEqual(parseGameFile(saved.text).data.farm.specimens[key],farm.specimens[key]);
  const small=specimen().farm;
  small.specimens[bed].cuts={l1:{at:-.2,time:0,maturity:.8}};
  assert.equal(exportGame({farm:small,journal:createJournal()}).status,'invalid');
});
