import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm} from '../src/farm.js';
import {createJournal} from '../src/journal.js';
import {restoreFieldwork} from '../src/fieldwork.js';
import {exportGame,parseGameFile} from '../src/save-game.js';

test('a portable garden stores a different ordinary view for each region and accepts a legacy view without orbit controls',()=>{
  const old={x:0,z:2,angle:.63,yaw:2.8},positions={
    meadow:{...old,pitch:.13,distance:5.5},coast:{...old,pitch:1.08,distance:21},highland:old,
  };
  const base={farm:createFarm(),journal:createJournal(),fieldwork:restoreFieldwork(),positions};
  const saved=exportGame(base);assert.ok(saved.ok);assert.deepEqual(parseGameFile(saved.text).data.positions,positions);
  const upward=JSON.parse(saved.text);upward.positions.highland={...old,pitch:-.53};
  assert.deepEqual(parseGameFile(JSON.stringify(upward)).data.positions.highland,upward.positions.highland);
  for(const edit of [{pitch:-.64},{pitch:'0.36'},{pitch:1.2},{distance:null},{distance:-2},{distance:26}]){
    const file=JSON.parse(saved.text);Object.assign(file.positions.coast,edit);
    assert.equal(parseGameFile(JSON.stringify(file)).status,'invalid');
  }
});
