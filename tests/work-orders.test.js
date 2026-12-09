import assert from 'node:assert/strict';
import test from 'node:test';
import {createFarm,water} from '../src/farm.js';
import {availableWork,createWorkQueue} from '../src/work-orders.js';
test('a tending order waits for arrival, skips duplicate selections and stops when the player takes control',()=>{
  const visits=[],ends=[];let callback;
  const q=createWorkQueue({go(t,fn){visits.push(t);callback=fn;return true;},cancelPath(){},onUpdate(){},onEnd(m){ends.push(m);}});
  q.start(2,[3,3,4,5],'water');q.tick(.1);q.tick(1);assert.deepEqual(visits,[{b:2,c:3}]);
  callback({ok:true});q.tick(.3);assert.equal(visits.length,1);q.tick(.5);assert.equal(visits[1].c,4);
  q.cancel();callback({ok:true});q.tick(9);assert.equal(visits.length,2);assert.equal(q.running,false);assert.deepEqual(ends,[]);
});
test('a failed action interrupts the remaining order and presents the cause',()=>{
  const msgs=[];const q=createWorkQueue({go(t,done){done({ok:false,message:'흙이 이미 젖어 있어요.'});return true;},onUpdate(){},cancelPath(){},onEnd(m){msgs.push(m);}});
  q.start(0,[0,1],'water');q.tick(.1);assert.equal(q.running,false);assert.deepEqual(msgs,['흙이 이미 젖어 있어요.']);
});


test('batch watering selects exactly the soil where a recommended pour will be accepted',()=>{
  const farm=createFarm(),cell=farm.regions.meadow.beds[0][0],key='bed/meadow/0/0';
  for(const [cropId,threshold] of [[null,.43],['carrot',.40],['lavender',.24],['lettuce',.53]]){
    for(const moisture of [.19,.24,.4,.45,.53,.98,1]){
      Object.assign(cell,{cropId,moisture});
      assert.equal(availableWork(cell,'water',farm,key),moisture<threshold);
      const worked=water(farm,0,0,'recommended');
      assert.equal(worked.ok,moisture<threshold);
      assert.equal(cell.moisture>moisture,worked.ok);
      if(worked.ok)assert.ok(cell.moisture<1);
    }
  }
});
