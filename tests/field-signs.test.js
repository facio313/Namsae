import test from 'node:test';
import assert from 'node:assert/strict';
import {collectPigment,paintSign,signName,restoreFieldSigns,bedTitle} from '../src/field-signs.js';
import {escapeText} from '../src/panel-text.js';

test('each physically visited sample opens a permanent paint available across gardens',()=>{
  const signs=restoreFieldSigns();
  assert.equal(paintSign(signs,'coast',0,'갯돌','pass').ok,false);
  assert.ok(collectPigment(signs,'pass',4).ok);
  assert.equal(collectPigment(signs,'pass',5).ok,false);
  assert.equal(signs.pigments.pass,4);
  assert.ok(paintSign(signs,'coast',0,'갯돌','pass').ok);
  assert.equal(bedTitle(signs,'coast',0),'1번 · 갯돌');
  assert.ok(paintSign(signs,'highland',2,'솔숲','pass').ok);
  assert.deepEqual(restoreFieldSigns(structuredClone(signs)),signs);
  assert.equal(bedTitle(signs,'meadow',0),'1번 재배상자');
});

test('field labels preserve actual text when HTML is escaped and invalid dyes restore to default',()=>{
  assert.equal(signName('  하늘\n새싹  '),'하늘 새싹');
  assert.equal(signName('하나둘셋넷다섯여섯일곱여덟').length,10);
  const signs=restoreFieldSigns({gardens:{meadow:[{name:'봄<밭>&"',pigment:'estuary'}]}});
  assert.equal(signs.gardens.meadow[0].pigment,'original');
  assert.equal(escapeText(signs.gardens.meadow[0].name),'봄&lt;밭&gt;&amp;&quot;');
  assert.equal(collectPigment(signs,'constructor',1).ok,false);
  assert.equal(paintSign(signs,'meadow',99,'가','original').ok,false);
});
