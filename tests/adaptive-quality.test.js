import test from 'node:test';
import assert from 'node:assert/strict';
import {createAdaptiveQuality,createFramePacer} from '../src/adaptive-quality.js';

test('garden and care frames reach their target cadence on a 60 Hz screen without double-counting elapsed time',()=>{
  for(const rate of [20,24,30,40]){
    const tick=createFramePacer();let frames=0,elapsed=0,previous=0;
    for(let i=1;i<=600;i++){
      const now=Math.round(i*1000/60),step=tick((now-previous)/1000,rate);previous=now;
      if(step!==null){frames++;elapsed+=step;}
    }
    assert.equal(frames,10*rate);
    assert.ok(Math.abs(elapsed-10)<1e-8);
  }
});

test('a forced resize flushes a partial interval and a stall does not queue catch-up frames',()=>{
  const tick=createFramePacer();
  assert.equal(tick(.010,24),null);
  assert.equal(tick(.005,24,true),.015);
  assert.equal(tick(1,24),1);
  assert.equal(tick(.010,24),null);
  assert.equal(tick(.010,0),.020);
  assert.equal(tick(.010,40),null);
  assert.equal(tick(.015,40),.025);
});

function run(q,rate,seconds){
  const changes=[];for(let i=1;i<=Math.round(rate*seconds);i++){
    const state=q.sample(1/rate);if(state)changes.push({time:i/rate,...state});
  }
  return changes;
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' differs from '+b);
const durations=changes=>changes.slice(1).map((s,i)=>s.time-changes[i].time);

test('repeated foreground stalls accumulate bounded pressure after an isolated pause',()=>{
  const q=createAdaptiveQuality();q.reset(1.7);
  assert.equal(q.sample(12),null);
  assert.deepEqual(run(q,60,5),[]);
  const changes=[];
  for(let i=0;i<32;i++){
    const next=q.sample(i%2?.42:.38);
    if(next)changes.push(next);
  }
  assert.equal(changes.length,1);close(changes[0].pixelRatio,1.7*.85);
  q.sample(0);
  assert.deepEqual(run(q,60,10),[]);
});

test('regular 30, 40, 60, 120 and 144 Hz and a variable 30 Hz refresh keep native resolution',()=>{
  for(const hz of [30,40,60,120,144]){
    const q=createAdaptiveQuality(),start=q.reset(1.7);
    assert.deepEqual(run(q,hz,60),[]);assert.equal(q.state,start);
  }
  const q=createAdaptiveQuality();
  for(let i=0;i<1800;i++)assert.equal(q.sample(i%2?1/30+.005:1/30-.005),null);
});

test('persistent 24 and 15 Hz lower one step at a time; scenery changes only after a full slow interval at the floor',()=>{
  for(const hz of [24,15]){
    const q=createAdaptiveQuality();q.reset(2);
    const changes=run(q,hz,42);assert.equal(changes.length,4);
    assert.ok(changes[0].time>=7&&changes[0].time<=8.3);
    for(const s of durations(changes))assert.ok(s>=4.7&&s<5.8);
    for(let i=0;i<4;i++){close(changes[i].pixelRatio,[1.7,1.42,1.2,1.2][i]);assert.equal(changes[i].lightScenery,i===3);}
    assert.equal(run(q,hz,30).length,0);
  }
});

test('low-resolution screens and nearly identical lower levels respect their base and 0.75 floor',()=>{
  let q=createAdaptiveQuality();q.reset(1);
  assert.deepEqual(run(q,24,38).map(x=>[x.pixelRatio,x.lightScenery]),[[.85,false],[.75,false],[.75,true]]);
  for(const base of [.75,.67,.5]){
    q=createAdaptiveQuality();q.reset(base);assert.deepEqual(run(q,15,30).map(x=>[x.pixelRatio,x.lightScenery]),[[base,true]]);
    assert.deepEqual(run(q,60,24).map(x=>[x.pixelRatio,x.lightScenery]),[[base,false]]);
  }
  q.reset(NaN);assert.deepEqual(q.state,{pixelRatio:1,lightScenery:false});q.reset(0);assert.equal(q.state.pixelRatio,1);
});

test('long stable 50+ fps restores a single step per interval, while a steady 30 or 45 fps holds the last setting',()=>{
  for(const hz of [50,60,120,144]){
    const q=createAdaptiveQuality();q.reset(2);run(q,24,37);const bottom=q.state;
    assert.deepEqual(run(q,30,35),[]);assert.deepEqual(run(q,45,25),[]);assert.equal(q.state,bottom);
    const changes=run(q,hz,95);assert.equal(changes.length,4);
    assert.deepEqual(changes.map(s=>[s.pixelRatio,s.lightScenery]),[[1.2,false],[1.42,false],[1.7,false],[2,false]]);
    assert.ok(changes[0].time>=18&&changes[0].time<=25);
    for(const seconds of durations(changes))assert.ok(seconds>=18&&seconds<=25);
  }
});

test('a hidden-tab gap, reset signal and first frames after returning never count towards a downgrade',()=>{
  const q=createAdaptiveQuality();q.reset(1.7);run(q,15,6.7);assert.equal(q.sample(12),null);assert.equal(run(q,15,6.7).length,0);
  const first=run(q,15,1.5);assert.equal(first.length,1);const base=q.state;
  for(const gap of [0,NaN,-1,.35,Infinity]){
    run(q,15,1.5);assert.equal(q.sample(gap),null);assert.equal(q.state,base);
  }
  assert.equal(run(q,60,17).length,0);assert.equal(q.state,base);assert.equal(run(q,60,7).length,1);
});

test('isolated big frames, alternating short heavy scenes and near-threshold VSync do not flicker',()=>{
  const q=createAdaptiveQuality();q.reset(2.5);
  for(let i=0;i<8;i++){run(q,60,2);assert.equal(q.sample(.26),null);assert.deepEqual(run(q,24,2.5),[]);assert.deepEqual(run(q,60,2),[]);}
  assert.equal(q.state.pixelRatio,2.5);
  for(let i=0;i<20;i++)for(const dt of [.034,.032,.037,.031,.033,.036])assert.equal(q.sample(dt),null);
  const changed=run(q,15,10);assert.ok(changed.length>0);const drop=q.state;
  assert.deepEqual(run(q,60,15),[]);assert.deepEqual(run(q,30,1.8),[]);assert.deepEqual(run(q,60,15),[]);assert.equal(q.state,drop);
  q.reset(1.25);assert.deepEqual(q.state,{pixelRatio:1.25,lightScenery:false});
});
