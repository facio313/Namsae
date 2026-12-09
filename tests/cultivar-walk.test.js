import assert from 'node:assert/strict';
import test from 'node:test';
import {cultivarSitePriority,cultivarWalkSteps,walkCultivarLeg} from '../src/cultivar-walk.js';

test('the plot at the gardener’s feet comes before other beds and nearby indoor or distant outdoor plants',()=>{
  const sites=[
    {kind:'bed',regionId:'coast',bed:1,cell:0},{kind:'tray',regionId:'meadow',station:'cottage-shelf'},
    {kind:'bed',regionId:'meadow',bed:1,cell:0},{kind:'pot',regionId:'meadow',potId:0}
  ];
  const scene={building:null,place:{potId:0}};
  assert.deepEqual(sites.map(s=>cultivarSitePriority(s,scene,'meadow')),[3,2,1,0]);
  scene.building='cottage';scene.place={id:'cottage-shelf'};
  assert.deepEqual(sites.map(s=>cultivarSitePriority(s,scene,'meadow')),[3,0,2,2]);
});

test('a cultivar walk leaves the actual building, follows the connecting trail and enters the destination building',()=>{
  const site={kind:'hall',regionId:'highland',station:'hall-meadow'};
  assert.deepEqual(cultivarWalkSteps('coast','cottage',site),[
    {kind:'room-exit',building:'cottage'},{kind:'trail',from:'coast',to:'highland'},
    {kind:'room-enter',building:'conservatory'},{kind:'find-plant',site}
  ]);
  assert.deepEqual(cultivarWalkSteps('highland','conservatory',site),[{kind:'find-plant',site}]);
  const root={kind:'mist',regionId:'mist',station:'mist-bed-2'};
  assert.deepEqual(cultivarWalkSteps('meadow','cottage',root),[
    {kind:'room-exit',building:'cottage'},{kind:'enter',site:'mist'},{kind:'find-plant',site:root}
  ]);
});

test('walking to a plant only approaches the named cell and verifies proximity',async()=>{
  const controller=new AbortController(),route={kind:'find-plant',site:{kind:'bed',regionId:'coast',bed:2,cell:5}};
  let near=false,arrive;
  const scene={walkBedCell(b,c,done){assert.deepEqual([b,c],[2,5]);arrive=done;return true;},nearBedCell:()=>near};
  const first=walkCultivarLeg(route,controller.signal,scene);arrive();assert.equal(await first,false);
  const second=walkCultivarLeg(route,controller.signal,scene);near=true;arrive();assert.ok(await second);
  const cancelled=walkCultivarLeg(route,controller.signal,scene);controller.abort();arrive();assert.equal(await cancelled,false);
});

test('a cancelled or obstructed walk to a cottage cannot enter the building',async()=>{
  const controller=new AbortController(),door={id:'cottage'};let arrive,entries=0;
  const scene={landmarks:[door],navigate(mark,done){assert.equal(mark,door);arrive=done;return true;},place:null};
  const step={kind:'room-enter',building:'cottage'},enter=()=>{entries++;return true;};
  const missed=walkCultivarLeg(step,controller.signal,scene,enter);arrive();assert.equal(await missed,false);
  const cancelled=walkCultivarLeg(step,controller.signal,scene,enter);
  scene.place=door;controller.abort();arrive();assert.equal(await cancelled,false);assert.equal(entries,0);
});

test('a visitor already at the correct sluice or nursery bench can use it without starting a zero-length route',async()=>{
  const signal=new AbortController().signal,unexpected=()=>{throw Error('already at this station');};
  const rice={kind:'find-plant',site:{kind:'rice',regionId:'meadow',slot:0,hill:7}};
  assert.ok(await walkCultivarLeg(rice,signal,{place:{id:'riceLower'},navigate:unexpected}));
  const bench={kind:'find-plant',site:{kind:'tray',regionId:'meadow',slot:2,station:'cottage-shelf'}};
  assert.ok(await walkCultivarLeg(bench,signal,{building:'cottage',place:{id:'cottage-shelf'},walkRoom:unexpected}));
  assert.equal(await walkCultivarLeg(bench,signal,{building:'conservatory',place:{id:'cottage-shelf'},walkRoom:unexpected}),false);
  const stop=new AbortController();stop.abort();
  assert.equal(await walkCultivarLeg(rice,stop.signal,{place:{id:'riceLower'},navigate:unexpected}),false);
});

test('a window cultivar follows the cottage route and an annex potato uses the exact landmark and checks arrival',async()=>{
  const basil={kind:'basil',regionId:'coast',slot:'jar',station:'cottage-basil'};
  assert.deepEqual(cultivarWalkSteps('meadow','cottage',basil).map(s=>s.kind),['room-exit','trail','room-enter','find-plant']);
  const signal=new AbortController().signal;
  assert.ok(await walkCultivarLeg({kind:'find-plant',site:basil},signal,{building:'cottage',place:{id:'cottage-basil'}}));
  const potato={kind:'find-plant',site:{kind:'potato',regionId:'meadow',slot:1,station:'potatoAnnex'}};
  const mark={id:'potatoAnnex',potatoIndex:1,x:10.73,z:12.05};
  const scene={landmarks:[{id:'potatoHome'},mark],navigate(m,done){assert.equal(m,mark);this.place=mark;done();return true;}};
  assert.ok(await walkCultivarLeg(potato,signal,scene));
  scene.place=null;scene.navigate=(_m,done)=>{done();return true;};
  assert.equal(await walkCultivarLeg(potato,signal,scene),false);
});
