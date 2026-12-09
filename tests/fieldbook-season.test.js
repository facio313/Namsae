import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm} from '../src/farm.js';
import {seedLibrary} from '../src/fieldbook-pages.js';

test('seed pages show the best season for the cultivar in its native garden',()=>{
  const farm=createFarm();
  const entry=(cropId,varietyId)=>seedLibrary({farm,cropId,varietyId,pickerOpen:false,button:()=>''});
  assert.match(entry('pea','standard'),/원산지 제철<\/dt><dd>가을/);
  assert.match(entry('pea','heirloom'),/원산지 제철<\/dt><dd>봄/);
  assert.match(entry('pumpkin','standard'),/원산지 제철<\/dt><dd>여름/);
  assert.match(entry('pumpkin','heirloom'),/원산지 제철<\/dt><dd>가을/);
});
