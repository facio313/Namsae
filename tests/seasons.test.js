import test from 'node:test';
import assert from 'node:assert/strict';
import {getSeason,YEAR_DAYS} from '../src/seasons.js';
import {createFarm,getConditions,getForecast,advanceFarm,plant,water,DAY_SECONDS} from '../src/farm.js';
const atDay=d=>(d-1)*DAY_SECONDS;
test('gardens share an eight-day calendar and a year wraps after 32 days',()=>{
  for(const [day,name,ordinal,year] of [[1,'봄',1,1],[8,'봄',8,1],[9,'여름',1,1],[17,'가을',1,1],[25,'겨울',1,1],[33,'봄',1,2]]){
    const s=getSeason(day);assert.deepEqual([s.name,s.seasonDay,s.year],[name,ordinal,year]);
  }
});
test('actual seasonal temperatures, precipitation and plant rates affect decisions',()=>{
  const spring=createFarm(),summer=createFarm();summer.elapsed=atDay(9);
  const winter=createFarm();winter.elapsed=atDay(25);
  assert.equal(getConditions(summer).temperature-getConditions(spring).temperature,6);
  assert.ok(getForecast(winter,'highland',8).some(x=>x.weatherId==='snow'));
  assert.ok(getForecast(winter,'coast',8).every(x=>x.weatherId!=='snow'));
  for(const f of [spring,summer]){
    plant(f,2,5,'tomato');water(f,2,5);advanceFarm(f,10);
  }
  assert.ok(summer.regions.meadow.beds[2][5].growth>spring.regions.meadow.beds[2][5].growth);
  assert.ok(summer.regions.meadow.beds[2][5].moisture<spring.regions.meadow.beds[2][5].moisture);
});
test('an extended sleep across years matches stepping from winter through different seasonal rates',()=>{
  const a=createFarm(),b=createFarm();a.elapsed=b.elapsed=atDay(27);
  const duration=YEAR_DAYS*DAY_SECONDS*4+129;
  advanceFarm(a,duration);
  for(let n=0;n<duration;n+=7)advanceFarm(b,Math.min(7,duration-n));
  assert.deepEqual(getConditions(a),getConditions(b));
  for(const region of Object.keys(a.regions))for(let bed=0;bed<4;bed++)for(let cell=0;cell<6;cell++){
    const x=a.regions[region].beds[bed][cell],y=b.regions[region].beds[bed][cell];
    assert.ok(Math.abs(x.moisture-y.moisture)<1e-9);
    assert.ok(Math.abs(x.growth-y.growth)<1e-9);
  }
});
