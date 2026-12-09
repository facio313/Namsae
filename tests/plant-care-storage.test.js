import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm} from '../src/farm.js';
import {createJournal} from '../src/journal.js';
import {emptyPlantCare,creditCareWork,validPlantCare} from '../src/plant-care-state.js';
import {CARE_ENCODING,packCareState} from '../src/plant-care-storage.js';
import {PHOTO_LIMIT,restorePhotoAlbum} from '../src/garden-photo-album.js';
import {SAVE_KEY,MAX_SAVE_BYTES,exportGame,parseGameFile,createSaveSlot} from '../src/save-game.js';
import {richCareGarden,memoryStorage} from './helpers/large-care-garden.js';

test('small plain JSON gardens and old per-tool daily credits retain their values and evolve without a duplicate reward',()=>{
  const farm=createFarm(),state=farm.plantCare=emptyPlantCare(),key='bed/meadow/0/0';
  state.credits={[key+'/water']:0,[key+'/feedP']:3};state.creditDay=1;
  const plain=exportGame({farm,journal:createJournal()});assert.equal(plain.status,'exported');
  assert.equal(JSON.parse(plain.text).farm.plantCare.encoding,undefined);
  const read=parseGameFile(plain.text).data.farm.plantCare;
  assert.deepEqual(read.credits,state.credits);assert.equal(creditCareWork(read,1,key,'water'),0);
  assert.equal(creditCareWork(read,1,key,'feedP'),0);assert.equal(creditCareWork(read,1,key,'feedK'),1);
  assert.equal(creditCareWork(read,1,key,'feedK'),0);assert.ok(validPlantCare(read,0));
  read.credits[key+'/feedK']=0;assert.equal(validPlantCare(read,0),false);delete read.credits[key+'/feedK'];
  assert.equal(creditCareWork(read,2,key,'water'),1);assert.equal(Object.keys(read.credits).length,1);
});
test('684 full garden sites, 16 group harvests, 20 distinct maximum photographs and map positions survive portable, local, backup and undo saves',async()=>{
  const game=richCareGarden(),care=game.farm.plantCare,album=game.extensions.photoAlbum;
  assert.ok(validPlantCare(care,game.farm.elapsed));
  assert.equal(Object.keys(care.soils).length,684);assert.equal(Object.keys(care.plants).length,552);
  assert.equal(care.harvests.length,16);assert.equal(restorePhotoAlbum(album).entries.length,PHOTO_LIMIT);
  assert.equal(new Set(album.entries.map(p=>p.image)).size,20);assert.ok(Buffer.byteLength(JSON.stringify(game))>MAX_SAVE_BYTES);
  const portable=exportGame(game);assert.equal(portable.status,'exported');assert.ok(Buffer.byteLength(portable.text)<MAX_SAVE_BYTES);
  const raw=JSON.parse(portable.text);assert.equal(raw.farm.plantCare.encoding,CARE_ENCODING);
  const decoded=parseGameFile(portable.text);assert.equal(decoded.status,'loaded');assert.deepEqual(decoded.data.farm.plantCare,care);
  assert.deepEqual(decoded.data.extensions,game.extensions);assert.deepEqual(decoded.data.positions,game.positions);
  const storage=memoryStorage(),slot=()=>createSaveSlot({storage,withLock:job=>Promise.resolve(job()),now:()=>123});
  const current=slot();assert.equal((await current.save(game)).status,'saved');
  const primary=JSON.parse(storage.getItem(SAVE_KEY));assert.equal(primary.version,3);assert.equal(primary.farm.plantCare.encoding,CARE_ENCODING);
  const second=slot();assert.equal(second.load().data.extensions.photoAlbum.entries.length,20);
  const originalCoins=game.farm.coins;game.farm.coins++;
  assert.equal((await second.save(game)).status,'saved');
  const keepPrimary=storage.getItem(SAVE_KEY),keepBackup=storage.getItem(SAVE_KEY+'.backup'),damaged=JSON.parse(portable.text);
  damaged.farm.plantCare.data=damaged.farm.plantCare.data.slice(0,-8);
  assert.equal((await second.importFile(JSON.stringify(damaged),game)).status,'invalid');
  assert.equal(storage.getItem(SAVE_KEY),keepPrimary);assert.equal(storage.getItem(SAVE_KEY+'.backup'),keepBackup);
  const brokenHead=JSON.parse(keepPrimary);brokenHead.farm.plantCare.bytes++;
  storage.setItem(SAVE_KEY,JSON.stringify(brokenHead));
  const next=slot(),recovered=next.load();assert.equal(recovered.status,'recovered');assert.equal(recovered.data.farm.coins,originalCoins);
  assert.deepEqual(recovered.data.extensions.photoAlbum,album);assert.deepEqual(recovered.data.farm.plantCare,care);
  const before={farm:createFarm(),journal:createJournal()};
  assert.equal((await next.importFile(portable.text,before)).status,'imported');
  const undid=await next.restoreBeforeImport(recovered.data);assert.equal(undid.status,'imported');
  assert.equal(undid.data.farm.plantCare,undefined);assert.deepEqual(next.readBeforeImport().data.farm.plantCare,care);
});
test('packed records verify output bounds, checksum, version and the complete original care schema before restoration',()=>{
  const farm=createFarm(),care=farm.plantCare=emptyPlantCare();
  const raw=JSON.parse(exportGame({farm,journal:createJournal()}).text);
  const packed=packCareState(care);
  for(const [patch,status] of [[{bytes:packed.bytes+1},'invalid'],[{bytes:4*1024*1024+1},'invalid'],
    [{encoding:'future-v2'},'unsupported'],[{data:packed.data.slice(0,-8)},'invalid'],[{surprise:true},'invalid']]){
    raw.farm.plantCare={...packed,...patch};assert.equal(parseGameFile(JSON.stringify(raw)).status,status);
  }
  const corrupt=Buffer.from(packed.data,'base64');corrupt[corrupt.length-1]^=1;
  raw.farm.plantCare={...packed,data:corrupt.toString('base64')};assert.equal(parseGameFile(JSON.stringify(raw)).status,'invalid');
  raw.farm.plantCare=packCareState({...care,xp:-1});assert.equal(parseGameFile(JSON.stringify(raw)).status,'invalid');
});
