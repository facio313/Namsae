import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,REGIONS} from '../src/farm.js';
import {collectPigment,PIGMENTS,restoreFieldSigns} from '../src/field-signs.js';
import {trailSampleCard} from '../src/field-signs-ui.js';
import {trailAtlasContent} from '../src/trail-atlas.js';
import {describeTrail,TRAIL_SPECS} from '../src/trail-world-paths.js';

const text=markup=>markup.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();

test('six directions keep their physical bridge and report each distance from the walker',()=>{
  for(const spec of Object.values(TRAIL_SPECS)){
    for(const [from,to] of [spec.regions,spec.regions.toReversed()]){
      const trip=describeTrail(from,to),start=trailAtlasContent(trip,trip.start);
      assert.ok(start.includes('현재 '+REGIONS[from].name+' 곁'));
      assert.ok(start.includes((from===spec.regions[0]?'북쪽':'남쪽')+' 출구는 '+REGIONS[to].name));
      assert.ok(text(start).includes('도착까지 '+Math.ceil(trip.length)+' m'));
      const middle=trailAtlasContent(trip,spec.middle);
      assert.ok(middle.includes('현재 '+spec.middle.name+' 곁'));
      const walkButton=middle.match(/<button[^>]*data-cmd="trail-sample-walk"[^>]*>[\s\S]*?<\/button>/)[0];
      assert.equal(text(walkButton),'표본함 '+spec.middle.name+' 0 m');
      const end=trailAtlasContent(trip,trip.end);
      assert.ok(text(end).includes('도착까지 0 m'));
      assert.ok(end.includes('현재 '+REGIONS[to].name+' 곁'));
    }
  }
});

test('each collected pigment keeps its original swatch, sign finish and actual departure in the weather table',()=>{
  const farm=createFarm(),signs=restoreFieldSigns();
  for(const spec of Object.values(TRAIL_SPECS)){
    const [to,from]=spec.regions,trip={from,to,world:{id:spec.id}},pigment=PIGMENTS[spec.id];
    const before=trailSampleCard(farm,signs,trip);
    assert.ok(before.includes('--sample:'+pigment.sample));
    assert.ok(before.includes('--sample:'+pigment.color));
    assert.ok(before.includes('<small>출발</small>'+REGIONS[from].name));
    assert.ok(before.includes('<small>도착</small>'+REGIONS[to].name));
    assert.ok(before.includes('data-cmd="take-pigment"'));
    assert.ok(collectPigment(signs,spec.id,3).ok);
    const after=trailSampleCard(farm,signs,trip);
    assert.ok(after.includes('3일째 채집'));assert.ok(!after.includes('data-cmd="take-pigment"'));
  }
});
