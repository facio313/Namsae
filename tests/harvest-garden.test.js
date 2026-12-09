import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseGameFile} from '../src/save-game.js';
import {getConditions} from '../src/farm.js';
import {restorePhotoAlbum} from '../src/garden-photo-album.js';

test('the bundled harvest garden opens with three harvests and four playable photo locations',()=>{
  const result=parseGameFile(readFileSync(new URL('../src/gardens/spring-harvest.json',import.meta.url),'utf8'));
  assert.ok(result.ok,result.message);
  const {farm,extensions}=result.data,weather=getConditions(farm);
  assert.equal(weather.seasonId,'spring');assert.equal(weather.hour,9);assert.equal(farm.regionId,'meadow');
  assert.deepEqual(Object.values(farm.regions).map(r=>r.beds.flat().filter(p=>p.cropId&&p.growth===1).length),[24,24,24]);
  assert.deepEqual(extensions.paddy.plots.map(p=>p.growth),[1,1]);
  const album=restorePhotoAlbum(extensions.photoAlbum);assert.equal(album.entries.length,4);
  assert.ok(album.entries.every(e=>e.note&&e.image.startsWith('data:image/')&&e.site.kind==='garden'));
  assert.ok(album.entries.some(e=>e.pose.focus?.kind==='gardener'));
  assert.deepEqual([...new Set(album.entries.map(e=>e.site.regionId))].sort(),['highland','meadow']);
});
