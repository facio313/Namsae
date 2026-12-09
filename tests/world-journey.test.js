import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorldJourney,worldJourneySteps,waitForWorldWalk} from '../src/world-journey.js';

test('remote departures walk out to the connected mainland, cross its trail, then enter the destination',()=>{
  assert.deepEqual(worldJourneySteps('mist','island'),[
    {kind:'leave',site:'mist'},{kind:'trail',from:'meadow',to:'coast'},{kind:'enter',site:'island'}
  ]);
  assert.deepEqual(worldJourneySteps('island','mist'),[
    {kind:'leave',site:'island'},{kind:'trail',from:'coast',to:'meadow'},{kind:'enter',site:'mist'}
  ]);
  assert.deepEqual(worldJourneySteps('island','coast'),[{kind:'leave',site:'island'}]);
  assert.deepEqual(worldJourneySteps('mist','highland'),[{kind:'leave',site:'mist'},{kind:'trail',from:'meadow',to:'highland'}]);
  assert.deepEqual(worldJourneySteps('meadow','coast'),[{kind:'trail',from:'meadow',to:'coast'}]);
  assert.deepEqual(worldJourneySteps('coast','mist'),[{kind:'trail',from:'coast',to:'meadow'},{kind:'enter',site:'mist'}]);
  for(const [a,b] of [['mist','mist'],['island','unknown'],['__proto__','island']])assert.deepEqual(worldJourneySteps(a,b),[]);
});

test('resolving an old arrival after manual cancellation or another route cannot advance the itinerary',async()=>{
  let stop=0;
  const legs=[],arrivals=[],shown=[];
  const journey=createWorldJourney({
    perform(step,signal){
      legs.push(step);return waitForWorldWalk(signal,callback=>{arrivals.push(callback);return true;});
    },stop(){stop++;},show:id=>shown.push(id)
  });
  const first=journey.start('mist','island');const stale=arrivals[0];
  const second=journey.start('mist','highland');
  stale();assert.equal(await first,false);assert.ok(journey.active);assert.deepEqual(shown,['island',null,'highland']);
  arrivals[1]();await Promise.resolve();await Promise.resolve();assert.equal(legs[2].kind,'trail');
  assert.ok(journey.cancel());arrivals[2]();assert.equal(await second,false);assert.equal(stop,2);
  assert.equal(journey.active,false);assert.deepEqual(legs.map(x=>x.kind),['leave','leave','trail']);assert.equal(shown.at(-1),null);
});

test('failed pathfinding ends in place; successful physical arrivals are applied once',async()=>{
  const legs=[];
  const journey=createWorldJourney({perform(step,signal){
    legs.push(step);return waitForWorldWalk(signal,done=>{if(step.kind==='trail')return false;done();return true;});
  },stop(){},show(){}});
  assert.equal(await journey.start('island','mist'),false);assert.deepEqual(legs.map(x=>x.kind),['leave','trail']);
  assert.equal(await journey.start('mist','meadow'),true);assert.equal(journey.active,false);
});

test('cancelling during a lazy-loaded trail stops subsequent walking and arrival',async()=>{
  let loaded,loading,walks=0;
  const pending=new Promise(resolve=>{loaded=resolve;});
  const entered=new Promise(resolve=>{loading=resolve;});
  const steps=[];
  const journey=createWorldJourney({async perform(step,signal){
    steps.push(step.kind);
    if(step.kind!=='trail')return true;
    loading();await pending;
    return waitForWorldWalk(signal,()=>{walks++;return true;});
  },stop(){},show(){}});
  const travel=journey.start('island','mist');
  await entered;journey.cancel();loaded();
  assert.equal(await travel,false);assert.equal(walks,0);
  assert.deepEqual(steps,['leave','trail']);
});
