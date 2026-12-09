import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {sharedSeedling} from '../src/shared-seedling-3d.js';
import {HABITATS} from '../src/world-habitats.js';
import {DISCOVERY_CROPS} from '../src/farm.js';
import {disposeGroup} from '../src/world-geometry.js';

test('the local giving pot holds the carried cultivar and shows its root hole until the next day',()=>{
  for(const [region,site] of Object.entries(HABITATS)){
    const local=new Group(),timers=[],gift=sharedSeedling({site,local,height:()=>1,block(){},timers});
    const crop=local.getObjectByName('나눔 모종 '+DISCOVERY_CROPS[site.id]),pot=local.getObjectByName('오늘의 나눔 모종 화분');
    assert.ok(crop?.visible&&crop.position.y>1,region);
    const g=pot.geometry.attributes,index=Array.from(g.isPotSoil.array).findIndex(v=>v>0),before=g.position.getY(index);
    for(const t of timers)t(0,{day:7});gift.sync(7);
    assert.equal(crop.visible,false);assert.ok(g.position.getY(index)<before-.05);
    for(const t of timers)t(1,{day:8});assert.equal(crop.visible,true);assert.equal(g.position.getY(index),before);
    gift.dispose();assert.equal(crop.parent,null);disposeGroup(local);
  }
});
