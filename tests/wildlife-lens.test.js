import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFarm, DAY_SECONDS, getConditions } from '../src/farm.js';
import { createJournal } from '../src/journal.js';
import { exportGame, parseGameFile } from '../src/save-game.js';
import { createEcology } from '../src/ecology.js';
import { candidatesFor, createWildlifeSight } from '../src/wildlife-sight.js';
import { restoreWildlifeAlbum, recordWildlife, wildlifeKey, hostLabel } from '../src/wildlife-album.js';

const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const flowering={flowerId:'daisy'};
const visiting={id:'bee-1',speciesId:'bee',behavior:'visiting',regionId:'meadow',host:flowering};

test('the lens requires a nearby point in front of the camera and inside its aiming circle',()=>{
  const camera=new THREE.PerspectiveCamera(42,1,.1,65);
  camera.position.z=4;camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const observations=[['center',v()],['distant',v(0,0,-9)],['side',v(1.1)],['behind',v(0,0,6)]].map(([id,position])=>({id,position,behavior:'flying'}));
  const items=candidatesFor(observations,camera,v(),500,500,'coast');
  assert.deepEqual(items.map(s=>s.id),['center']);
  assert.equal(items[0].regionId,'coast');
  assert.deepEqual(candidatesFor(observations,camera,v(),0,500,'coast'),[]);
});

test('names the actual visited variety, dropping its name when the plant has disappeared or changed',()=>{
  const camera=new THREE.PerspectiveCamera(52,1,.1,50);camera.position.z=3;camera.updateMatrixWorld();
  const current={x:0,y:0.03,z:0,cropId:'tomato',varietyId:'early'};
  const observation={...visiting,position:v(),flowerPosition:v(),flowerHost:{cropId:'tomato',varietyId:'early'}};
  const scan=(o,flower)=>candidatesFor([o],camera,v(),400,400,'meadow',flower?[flower]:[])[0].host;
  assert.deepEqual(scan(observation,current),observation.flowerHost);
  assert.equal(scan(observation,null),null);
  assert.equal(scan(observation,{...current,varietyId:'standard'}),null);
  assert.equal(scan({...observation,behavior:'flying'},current),null);
  assert.deepEqual(scan({...observation,flowerHost:flowering},{x:0,y:0,z:0,...flowering}),flowering);
});

test('repeated same-day entries are idempotent, next day extends the original note and the exported file restores it',()=>{
  const farm=createFarm(),journal=createJournal(),album=restoreWildlifeAlbum(null,farm),coins=farm.coins;
  assert.equal(recordWildlife(album,farm,visiting).ok,true);
  farm.elapsed+=15;
  assert.equal(recordWildlife(album,farm,visiting).ok,false);
  farm.elapsed+=DAY_SECONDS;
  assert.equal(recordWildlife(album,farm,visiting).ok,true);
  const entry=album.entries[wildlifeKey(visiting)];
  assert.deepEqual([entry.days,entry.firstAt,entry.lastAt],[2,0,farm.elapsed]);
  assert.equal(farm.coins,coins);assert.equal(hostLabel(entry.host),'구절초');
  const file=exportGame({farm,journal,extensions:{wildlifeAlbum:album}});assert.ok(file.ok);
  const parsed=parseGameFile(file.text).data;
  assert.deepEqual(restoreWildlifeAlbum(parsed.extensions.wildlifeAlbum,parsed.farm),album);
});

test('rejects foreign regions, impossible life/behavior pairs, invented hosts and malformed imported records',()=>{
  const farm=createFarm(),album=restoreWildlifeAlbum(null,farm);
  const invalid=[{regionId:'coast'},{speciesId:'ringlet'},{speciesId:'firefly'},{behavior:'glowing'},{behavior:'flying'},
    {host:{flowerId:'unknown'}},{host:{cropId:'carrot',varietyId:'standard'}},{host:{cropId:'pea',varietyId:'__proto__'}}];
  for(const override of invalid)assert.equal(recordWildlife(album,farm,{...visiting,...override}).ok,false);
  assert.equal(recordWildlife(album,farm,visiting).ok,true);
  const key=wildlifeKey(visiting),n=album.entries[key];
  for(const [k,x] of [[key,{...n,lastAt:2}],['wrong-key',n],[key,{...n,days:2}],[key,{...n,firstAt:-1}]]){
    assert.deepEqual(restoreWildlifeAlbum({version:1,entries:{[k]:x}},farm).entries,{});
  }
});

test('field ecology exposes the same body and wing instance the player sees and only active night lights',()=>{
  for(const region of ['meadow','coast','highland']){
    const scene=new THREE.Scene(),eco=createEcology(scene,region),p=v(0,0,2),farm=createFarm();
    farm.regionId=region;const flowers=[{x:1,y:.7,z:2,cropId:'tomato',varietyId:'standard'}];
    const advance=(c,base)=>{for(let i=1;i<=80;i++)eco.update(.1,base+i*.1,p,c,flowers);};
    advance(getConditions(farm),0);
    const day=eco.getObservations();assert.ok(day.length>0);
    for(const o of day){
      assert.notEqual(o.speciesId,'firefly');
      const {index,meshes}=eco.observationParts(o.id);
      assert.equal(meshes.length,3);assert.ok(meshes.every(m=>m.visible&&m.count>index&&m.isInstancedMesh));
    }
    farm.elapsed=124;advance(getConditions(farm),12);
    const night=eco.getObservations();assert.ok(night.length>0);assert.ok(night.every(o=>o.speciesId==='firefly'&&o.behavior==='glowing'));
    eco.dispose();assert.equal(scene.children.length,0);
  }
});

test('opening a lens without a positive depth sample cannot record, and leaving outdoors cancels it',async()=>{
  const sight=createWildlifeSight();
  assert.equal(await sight.confirm(),null);sight.open();assert.equal(await sight.confirm(),null);
  sight.frame(null,null,null,null,[],'coast',false);assert.equal(sight.active,false);
  sight.dispose();assert.equal(await sight.confirm(),null);
});

test('visibility checks reuse one completed GPU query and closing a pending confirmation releases it',async t=>{
  let now=0,ready=false,created=0,deleted=0,begun=0,inFlight=false;
  t.mock.method(performance,'now',()=>now);
  const gl={ANY_SAMPLES_PASSED:1,QUERY_RESULT_AVAILABLE:2,QUERY_RESULT:3,isContextLost:()=>false,
    createQuery:()=>({id:++created}),deleteQuery(){deleted++;inFlight=false;},
    beginQuery(){assert.equal(inFlight,false);inFlight=true;ready=false;begun++;},endQuery(){},
    getQueryParameter(_query,what){
      if(what===this.QUERY_RESULT_AVAILABLE)return ready;
      assert.ok(ready);inFlight=false;return true;
    }};
  const renderer={getContext:()=>gl,domElement:{clientWidth:500,clientHeight:500},autoClear:true,info:{autoReset:true},shadowMap:{autoUpdate:true},render(){}};
  const camera=new THREE.PerspectiveCamera(42,1,.1,65);camera.position.z=4;camera.updateMatrixWorld(true);
  const animal={id:'glow-1',speciesId:'firefly',behavior:'glowing',position:v()};
  const ecology={getObservations:()=>[animal]},sight=createWildlifeSight();
  const frame=()=>sight.frame(renderer,camera,v(),ecology,[],'meadow',true);
  try{
    sight.open();frame();now=10;ready=true;frame();assert.equal(sight.focus.id,animal.id);
    now=140;frame();now=160;ready=true;frame();assert.equal(begun,2);assert.equal(created,1);
    const record=sight.confirm();frame();assert.equal(begun,3);sight.close();assert.equal(await record,null);assert.equal(deleted,1);
    sight.open();frame();assert.equal(created,2);sight.close();assert.equal(deleted,2);
  }finally{sight.dispose();}
});

test('forest and lava sightings retain their native site and weather when the journal travels home',async()=>{
  const {wildlifeConditions}=await import('../src/wildlife-album.js');
  const {getMistConditions}=await import('../src/mist-garden.js'),{getVolcanicConditions}=await import('../src/volcanic-garden.js');
  const farm=createFarm(),album=restoreWildlifeAlbum(null,farm);
  for(const [site,reg,species,behavior,weather] of [
    ['mist','meadow','mist-frog','calling',getMistConditions],['island','coast','island-lizard','basking',getVolcanicConditions]
  ]){
    farm.regionId=reg;
    const seen={speciesId:species,regionId:reg,habitatId:site,behavior,host:null};
    assert.equal(recordWildlife(album,farm,seen).ok,false);
    assert.equal(recordWildlife(album,farm,{...seen,habitatId:null},site).ok,false);
    assert.equal(recordWildlife(album,farm,{...seen,behavior:'flying'},site).ok,false);
    assert.equal(recordWildlife(album,farm,{...visiting,behavior:'basking',host:null}).ok,false);
    assert.equal(recordWildlife(album,farm,seen,site).ok,true);
    assert.equal(recordWildlife(album,farm,seen,site).ok,false);
    const row=album.entries[wildlifeKey(seen)];assert.equal(row.habitatId,site);
    const c=wildlifeConditions(row,row.lastAt);assert.equal(c.humidity,weather(farm).humidity);assert.equal(c.weather,weather(farm).weather);
    farm.elapsed+=DAY_SECONDS;
  }
  farm.regionId='highland';assert.deepEqual(restoreWildlifeAlbum(structuredClone(album),farm),album);
});
