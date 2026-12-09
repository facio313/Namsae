import test from 'node:test';
import assert from 'node:assert/strict';
import {careWindBearing,shelterFraction,windDirectionName} from '../src/garden-wind.js';
import {getConditions} from '../src/garden-weather.js';
import {getVolcanicConditions,getMistConditions} from '../src/excursion-weather.js';

test('wind is continuous across midnight, repeats with the game year and turns further on an exposed coast',()=>{
  const site={habitat:'coast'},read=t=>careWindBearing(site,getConditions({elapsed:t},'coast'));
  const ring=(a,b)=>Math.min(Math.abs(a-b),360-Math.abs(a-b));
  for(let t=0;t<240*32;t+=43){
    assert.ok(read(t)>=0&&read(t)<360);assert.ok(ring(read(t),read(t+240*32))<1e-9);
    assert.ok(ring(read(t),read(t+1))<4);
  }
  for(const [area,conditions] of [['island',getVolcanicConditions],['mist',getMistConditions]]){
    assert.ok(Number.isFinite(careWindBearing({habitat:area},conditions({elapsed:640}))));
  }
  const morning={day:7,hour:3,minute:0},afternoon={...morning,hour:15};
  const turn=kind=>ring(careWindBearing(kind,morning),careWindBearing(kind,afternoon));
  assert.ok(turn(site)>turn({habitat:'mist'}));assert.ok(turn(site)>turn({...site,kind:'tray',indoor:true}));
});
test('a screen shelters the incoming side and the automatic setting retains the full historical effect',()=>{
  assert.equal(windDirectionName(0),'북');assert.equal(windDirectionName(360),'북');assert.equal(windDirectionName(-45),'북서');
  assert.equal(windDirectionName(135),'남동');assert.equal(shelterFraction(170,'auto'),1);
  assert.equal(shelterFraction(90,'east'),1);assert.equal(shelterFraction(90,'west'),.12);
  const broadside=shelterFraction(90,'north');assert.ok(broadside>.12&&broadside<1);
  assert.ok(Math.abs(shelterFraction(359,'north')-shelterFraction(1,'north'))<1e-12);
});
