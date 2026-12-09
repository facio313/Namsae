import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DAY_SECONDS,getConditions} from '../src/farm.js';
import {groundWeather} from '../src/ground-weather.js';

const first=getConditions({elapsed:0},'highland');
const offset=(first.hour*60+first.minute)*DAY_SECONDS/1440;
const at=(day,part=0)=>({elapsed:Math.max(0,(day-1+part)*DAY_SECONDS-offset)});
test('puddles form gradually in rain and recede after the storm',()=>{
  let rain=2;
  while(getConditions(at(rain,.5),'meadow').weatherId!=='rain')rain++;
  const start=groundWeather(at(rain),'meadow').wetness;
  const full=groundWeather(at(rain,.9),'meadow').wetness;
  assert.ok(full>start+.25);
  assert.ok(groundWeather(at(rain+1,.9),'meadow').wetness<full);
});
test('snow accumulation is local to the cold highland and survives ending the storm',()=>{
  let day=25;
  while(getConditions(at(day,.5),'highland').weatherId!=='snow')day++;
  assert.equal(groundWeather(at(day,.7),'coast').snowCover,0);
  const peak=groundWeather(at(day,.95),'highland').snowCover;
  assert.ok(peak>.8);
  assert.ok(groundWeather(at(day+1,.02),'highland').snowCover>.7);
  assert.equal(groundWeather(at(36,.5),'highland').snowCover,0);
});
