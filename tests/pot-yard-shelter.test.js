import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {addPotYardShelter} from '../src/pot-yard-shelter.js';
import {terrainHeight} from '../src/world-terrain.js';
import {potSpot,POT_YARD} from '../src/pot-yard-layout.js';
import {seeded,disposeGroup} from '../src/world-geometry.js';

test('sun-warmed stones and reed poles keep legal pots and the gardener approach clear in every mainland garden',()=>{
  for(const region of ['meadow','coast','highland']){
    const parent=new THREE.Group(),h=(x,z)=>terrainHeight(region,x,z);
    const shelter=addPotYardShelter(parent,{beam(){},part(){}},region,h,seeded(27));
    try{
      const roof=parent.getObjectByName('토분 마당 북쪽의 갈대발');
      const pos=roof.geometry.attributes.position;assert.ok(pos.count>200&&pos.count<2500);
      for(let x=3;x<=9.5;x+=.25)for(let z=9.5;z<=14.75;z+=.25){
        if(!potSpot([],x,z))continue;
        assert.ok(shelter.obstacles.every(o=>Math.hypot(o.x-x,o.z-z)>.37+o.r));
      }
      const focus={x:POT_YARD.x,y:h(POT_YARD.x,10.6)+1.1,z:10.6};
      shelter.cutaway({...focus,y:focus.y+6},focus);assert.equal(roof.visible,false);
      shelter.cutaway({...focus,y:focus.y+.05,z:13},focus);assert.equal(roof.visible,true);
      shelter.cutaway(null,null,true);assert.equal(roof.visible,false);
      shelter.cutaway(null,null);assert.equal(roof.visible,true);
      shelter.cutaway({...focus,z:15,y:focus.y+6},{...focus,z:15});assert.equal(roof.visible,true);
    }finally{disposeGroup(parent);}
  }
});
