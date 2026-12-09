import test from 'node:test';
import assert from 'node:assert/strict';
import {potWaterBalance,readPotNotes} from '../src/botanical/pot-note-store.js';

test('container water balance uses a measured zero and leaves unknown or larger outflow unestimated',()=>{
  assert.equal(potWaterBalance(180,30),150);
  assert.equal(potWaterBalance(180,0),180);
  for(const [poured,drained] of [[180,null],[180,200],[0,0],[20,-4]])assert.equal(potWaterBalance(poured,drained),null);
});

test('separate observation keys survive same-time entries and an unreadable record in the same notebook',()=>{
  const prefix='namsae.pot-note.v1.',note={at:12345,soil:'moist',poured:0,drained:null,pot:'창가'};
  const data=new Map([
    [prefix+'basil.b',JSON.stringify({...note,key:'unrelated'})],[prefix+'basil.a',JSON.stringify(note)],
    [prefix+'basil.bad','{'],[prefix+'basil.invalid',JSON.stringify({...note,at:Number.MAX_SAFE_INTEGER})],
    [prefix+'basil.array',JSON.stringify({...note,soil:['dry']})],
    [prefix+'basil.object',JSON.stringify({...note,soil:{toString:null,valueOf:null}})],
    [prefix+'mint.a',JSON.stringify(note)],['namsae.garden.v1','garden'],
  ]);
  const store={length:data.size,key:i=>[...data.keys()][i],getItem:k=>data.get(k)};
  const {entries,unreadable}=readPotNotes(store,'basil');
  assert.deepEqual(entries.map(n=>n.key),[prefix+'basil.a',prefix+'basil.b']);
  assert.equal(unreadable,4);
});
