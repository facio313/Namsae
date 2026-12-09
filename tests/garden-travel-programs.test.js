import test from 'node:test';
import assert from 'node:assert/strict';
import {MeshBasicMaterial,ShaderMaterial} from 'three';
import {createTravelPrograms} from '../src/garden-travel-programs.js';

function fixture(){
  const pool=new Map(),properties=new WeakMap();
  function link(material,keys){
    const programs=new Map();properties.set(material,{programs});
    for(const key of keys){
      const p=pool.get(key)??{usedTimes:0,key};
      pool.set(key,p);programs.set(key,p);p.usedTimes++;
    }
    function dispose(){
      material.removeEventListener('dispose',dispose);
      for(const p of programs.values())if(--p.usedTimes===0)pool.delete(p.key);
      properties.delete(material);
    }
    material.addEventListener('dispose',dispose);
  }
  const renderer={properties,compile(scene){link(scene.children[0].material,['holder']);}};
  return {renderer,link,pool};
}

test('travel preserves linked surface layouts and releases the departing material immediately',()=>{
  const handoff=createTravelPrograms(),{renderer,link,pool}=fixture();
  const old=new MeshBasicMaterial(),neighbour=new MeshBasicMaterial(),replacement=new MeshBasicMaterial();
  link(old,['bark','lit leaves','living']);link(neighbour,['living']);
  const bark=pool.get('bark'),unused=pool.get('lit leaves');let released=0;
  old.addEventListener('dispose',()=>released++);
  handoff.preserve(renderer,null,old);old.dispose();
  assert.equal(released,1);assert.equal(bark.usedTimes,1);assert.equal(unused.usedTimes,1);
  assert.equal(pool.get('living').usedTimes,1);
  link(replacement,['bark']);
  handoff.clear();handoff.clear();
  assert.equal(pool.get('bark'),bark);assert.equal(bark.usedTimes,1);assert.equal(unused.usedTimes,0);
  assert.deepEqual([...pool.keys()].sort(),['bark','living']);replacement.dispose();neighbour.dispose();
  assert.equal(pool.size,0);
});

test('program handoff is bounded, ignores unlinked or custom shader materials, and can switch renderers',()=>{
  const handoff=createTravelPrograms(),first=fixture(),second=fixture(),custom=new ShaderMaterial();
  handoff.preserve(first.renderer,null,new MeshBasicMaterial());first.link(custom,['custom']);
  handoff.preserve(first.renderer,null,custom);custom.dispose();assert.equal(handoff.active,false);
  const old=new MeshBasicMaterial();first.link(old,Array.from({length:90},(_,i)=>'surface'+i));
  handoff.preserve(first.renderer,null,old);old.dispose();assert.equal(first.pool.size,64);
  handoff.clear();assert.equal(first.pool.size,0);
  const restored=new MeshBasicMaterial();second.link(restored,['first in restored context']);
  handoff.preserve(second.renderer,null,restored);restored.dispose();handoff.clear();assert.equal(second.pool.size,0);
});
