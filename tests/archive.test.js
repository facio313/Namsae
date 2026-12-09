import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,DAY_SECONDS} from '../src/farm.js';
import {createJournal,recordGardenAction} from '../src/journal.js';
import {restoreArchive,donateSeed,withdrawSeeds,recordObservation,archiveTotal} from '../src/seed-archive.js';
test('donating requires exact local harvest history, keeps a sample, and allows one regional withdrawal a day',()=>{
  const f=createFarm(),j=createJournal(),a=restoreArchive();
  recordGardenAction(j,{type:'harvest',cropId:'carrot',regionId:'coast',varietyId:'early'});
  assert.equal(donateSeed(a,f,j,'carrot','early').ok,false);
  recordGardenAction(j,{type:'harvest',cropId:'carrot',regionId:'meadow',varietyId:'early'});
  assert.equal(donateSeed(a,f,j,'carrot','standard').ok,false);
  assert.ok(donateSeed(a,f,j,'carrot','early').ok);assert.equal(f.seeds.carrot,4);assert.equal(archiveTotal(a,'meadow'),1);
  assert.equal(donateSeed(a,f,j,'carrot','early').ok,false);
  assert.ok(withdrawSeeds(a,f,'carrot','early').ok);assert.equal(f.seeds.carrot,6);
  assert.equal(withdrawSeeds(restoreArchive(a),f,'carrot','early').ok,false);
  f.elapsed+=DAY_SECONDS;assert.ok(withdrawSeeds(a,f,'carrot','early').ok);
});
test('observation book remembers the first plant seen per variety, region and stage',()=>{
  const a=restoreArchive(),n={regionId:'meadow',cropId:'lettuce',varietyId:'early',b:1,c:2,day:8,hour:14,minute:24,growth:.6,moisture:.7};
  assert.ok(recordObservation(a,n).ok);assert.equal(recordObservation(a,{...n,day:9,growth:.8}).ok,false);
  assert.ok(recordObservation(a,{...n,growth:1}).ok);assert.deepEqual(restoreArchive(a),a);
});
