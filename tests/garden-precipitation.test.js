import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Mesh,Raycaster,Scene,Vector3} from 'three';
import {careWindBearing,windFlowVector} from '../src/garden-wind.js';
import {createPrecipitation} from '../src/garden-precipitation.js';
import {createWorld} from '../src/world.js';
import {createGreenhouse} from '../src/greenhouse-3d.js';
import {disposeGroup} from '../src/world-geometry.js';
import {HOME,BRIDGE_X,RIVER_Y,riverZ,bridgeLift} from '../src/world-terrain.js';
import {COTTAGE_YAW} from '../src/cottage-steps.js';

test('rain stays in world space, strikes each landing and clears rings when turning to snow',()=>{
  const scene=new Scene(),player=new Vector3(.2,2,.2),weather={weatherId:'rain',daylight:.67};
  const sample=(x,z,out)=>{out.water=x>0;out.y=out.water?2:.4+.02*z;};
  const update=createPrecipitation(scene,sample),rain=scene.getObjectByName('내리는 빗줄기'),rings=scene.getObjectByName('빗방울이 만든 물결'),spray=scene.getObjectByName('빗방울이 튀는 자리'),snow=scene.getObjectByName('바람에 흩날리는 눈');
  update(0,2,player,weather);
  const pos=rain.geometry.attributes.position,initial=pos.array.slice();player.set(.82,4,.79);
  update(0,2,player,weather);assert.deepEqual(pos.array,initial);
  for(let k=0;k<42;k++)update(.020,k*.020,player,weather);
  assert.ok(rings.visible&&rings.geometry.drawRange.count>0&&spray.visible);
  for(const splash of [rings,spray]){
    assert.deepEqual(splash.geometry.attributes.position.updateRanges,[{start:0,count:splash.geometry.drawRange.count*3}]);
  }
  const rp=rings.geometry.attributes.position;
  for(let i=0;i<rings.geometry.drawRange.count;i++)assert.ok(Math.abs(rp.getY(i)-2.014)<1e-5);
  update(.016,3,player,{weatherId:'snow',daylight:0});assert.ok(snow.visible&&!rain.visible&&!rings.visible&&!spray.visible);
  let disposed=0;snow.material.map.addEventListener('dispose',()=>disposed++);
  update.reset();assert.ok(scene.children.every(o=>!o.visible));disposeGroup(scene);assert.equal(disposed,1);
});

test('the rain lands on the same regional roof slopes as rendered tiles, and on bridge decks above the stream',()=>{
  const ray=new Raycaster(),down=new Vector3(0,-1,0),p=new Vector3(),sample={};
  for(const region of ['meadow','coast','highland']){
    const world=createWorld(new Scene(),region);
    try{
      const roof=world.object.getObjectByName('겹쳐 구운 기와와 용마루');assert.ok(roof instanceof Mesh);world.object.updateMatrixWorld(true);
      for(const [lx,lz] of [[.5,.7],[-.8,-.5],[1.58,-.62],[.82,1.23]]){
        const x=HOME[0]+lx*Math.cos(COTTAGE_YAW)+lz*Math.sin(COTTAGE_YAW),z=HOME[1]-lx*Math.sin(COTTAGE_YAW)+lz*Math.cos(COTTAGE_YAW);
        ray.set(p.set(x,14,z),down);const hit=ray.intersectObject(roof)[0];assert.ok(hit);
        world.rainSurface(x,z,sample);assert.equal(sample.water,false);assert.ok(Math.abs(hit.point.y-sample.y)<.001,region);
      }
      world.rainSurface(BRIDGE_X,riverZ(BRIDGE_X),sample);assert.equal(sample.water,false);assert.equal(sample.y,bridgeLift(riverZ(BRIDGE_X)));
      world.rainSurface(2+BRIDGE_X,riverZ(2+BRIDGE_X),sample);assert.equal(sample.water,true);assert.equal(sample.y,RIVER_Y);
    }finally{world.dispose();}
  }
  const house=createGreenhouse();house.position.set(3,0,3.8);house.updateMatrixWorld(true);
  try{for(const [x,z] of [[3.32,3.37],[4.18,4.35],[1.55,3.28]]){
    ray.set(p.set(x,7,z),down);const roof=ray.intersectObject(house,true)[0];
    assert.ok(Math.abs(roof.point.y-house.userData.rainHeight(x,z))<.055);
  }assert.equal(house.userData.rainHeight(6,3),-Infinity);}finally{disposeGroup(house);}
});

test('the falling end of a raindrop points downwind in each of the five garden climates',()=>{
  const scene=new Scene(),player=new Vector3(),weather={day:12,hour:16,minute:42,weatherId:'rain',daylight:.87};
  const update=createPrecipitation(scene,(_x,_z,out)=>Object.assign(out,{height:0,kind:'soil'}));
  try{
    for(const region of ['meadow','highland','coast','mist','island']){
      update(.016,4,player,weather,region);
      const p=scene.getObjectByName('내리는 빗줄기').geometry.attributes.position;
      const dx=p.getX(0)-p.getX(1),dz=p.getZ(0)-p.getZ(1),direction=windFlowVector(careWindBearing({habitat:region},weather));
      assert.ok(p.getY(0)<p.getY(1));assert.ok(Math.abs((dx*direction.x+dz*direction.z)/Math.hypot(dx,dz)-1)<1e-7);
    }
  }finally{disposeGroup(scene);}
});
