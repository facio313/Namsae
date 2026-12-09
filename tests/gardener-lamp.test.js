import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Scene,Vector3} from 'three';
import {createGardener} from '../src/models.js';
import {createGardenerLamp} from '../src/gardener-lamp.js';

const climate=(hour,minute=0,seasonId='spring',weatherId='clear')=>({hour,minute,seasonId,weatherId});
function lights(scene){
  const result=[];scene.traverseVisible(o=>{if(o.isLight)result.push(o);});return result;
}

test('preparing the next automatic lamp state preserves the current beam and daylight visibility',()=>{
  const avatar=new Group(),lamp=createGardenerLamp(avatar);
  const morning=climate(6,12,'spring','rain'),afternoon=climate(17,0);
  try{
    lamp.update(1,morning);
    const [spot]=lights(avatar),level=spot.intensity;
    assert.equal(lamp.nextVisibility(morning),false);
    assert.throws(()=>lamp.compileWithVisibility(false,()=>{
      assert.equal(lights(avatar).length,0);throw new Error('interrupted compile');
    }),/interrupted compile/);
    assert.deepEqual(lights(avatar),[spot]);assert.equal(spot.intensity,level);
    lamp.update(8,afternoon);
    assert.equal(lamp.nextVisibility(afternoon),true);
    lamp.compileWithVisibility(true,()=>assert.deepEqual(lights(avatar),[spot]));
    assert.equal(lights(avatar).length,0);
    lamp.setMode('off');assert.equal(lamp.nextVisibility(afternoon),null);
  }finally{lamp.dispose();}
});

test('daytime auto removes the lens and spot from the visible scene in each season and weather',()=>{
  const avatar=new Group(),lamp=createGardenerLamp(avatar);
  for(const season of ['spring','summer','autumn','winter'])for(const weather of ['clear','rain','mist','snow']){
    lamp.update(1,climate(12,0,season,weather));assert.equal(lights(avatar).length,0);
  }
  lamp.update(1,climate(0));const [light]=lights(avatar);
  assert.ok(light.isSpotLight);assert.equal(light.castShadow,false);assert.ok(light.distance>3&&light.distance<7);
  assert.equal(lights(avatar).length,1);lamp.dispose();
});

test('the season shifts dusk, and the day/night transition fades in both directions',()=>{
  const avatar=new Group(),lamp=createGardenerLamp(avatar),spot=avatar.getObjectByName('Gardener task light');
  lamp.update(1,climate(18,0,'summer'));const summer=spot.intensity;
  lamp.update(.02,climate(18,0,'winter'));const partial=spot.intensity;
  lamp.update(3,climate(18,0,'winter'));const winter=spot.intensity;
  assert.ok(winter>partial&&partial>summer);assert.ok(winter>12);
  lamp.update(.05,climate(6,0));const dawn=spot.intensity;
  lamp.update(.05,climate(8,0));assert.ok(winter>dawn&&dawn>spot.intensity&&spot.intensity>0);
  lamp.update(3,climate(8,0));assert.deepEqual(lights(avatar),[]);lamp.dispose();
});

test('the lamp follows the original animated brass lens, its wearer and indoor scene',()=>{
  const outdoor=new Scene(),indoor=new Scene(),gardener=createGardener(),avatar=gardener.object;
  outdoor.add(avatar);const lamp=createGardenerLamp(avatar);
  try {
    const torso=avatar.getObjectByName('Apron and shell'),glass=avatar.getObjectByName('Lit chest lens'),spot=avatar.getObjectByName('Gardener task light');
    lamp.setMode('on');lamp.update(1,climate(12));const strength=spot.intensity;
    for(let i=0;i<20;i++)gardener.update(1/30,true,'water',2.2);
    avatar.rotation.y=Math.PI*.45;outdoor.updateMatrixWorld(true);
    const mount=torso.localToWorld(new Vector3(0,.341,.197)),lens=glass.getWorldPosition(new Vector3());
    assert.ok(mount.distanceTo(lens)<.012);
    const aim=spot.target.getWorldPosition(new Vector3()).sub(spot.getWorldPosition(new Vector3()));
    assert.ok(aim.x>1&&aim.y<0);
    indoor.add(avatar);lamp.update(.1,climate(12),{inside:true});assert.deepEqual(lights(outdoor),[]);
    assert.deepEqual(lights(indoor),[spot]);assert.ok(spot.intensity>0&&spot.intensity<strength);
    avatar.visible=false;assert.deepEqual(lights(indoor),[]);avatar.visible=true;
    lamp.setMode('off');assert.deepEqual(lights(indoor),[]);lamp.update(1,climate(0));assert.deepEqual(lights(indoor),[]);
    lamp.setMode('auto');assert.equal(lights(indoor).length,1);
  }finally{lamp.dispose();gardener.dispose();}
});

test('disposing twice releases only the lamp geometry and material once',()=>{
  const rig=new Group(),lamp=createGardenerLamp(rig),glass=rig.getObjectByName('Lit chest lens');
  let geometries=0,materials=0;glass.geometry.addEventListener('dispose',()=>geometries++);glass.material.addEventListener('dispose',()=>materials++);
  lamp.dispose();lamp.dispose();lamp.setMode('on');lamp.update(1,climate(0));
  assert.equal(geometries,1);assert.equal(materials,1);assert.deepEqual(rig.children,[]);
});

test('macro inspection carries the same enabled work lamp, preserves off and restores its chest mount',()=>{
  const avatar=new Group(),scene=new Scene(),lamp=createGardenerLamp(avatar),spot=avatar.getObjectByName('Gardener task light');
  const mount=spot.parent,aim=spot.target,camera=new Group(),root=new Vector3(.1,.2,-.1);scene.add(avatar,camera);
  try{
    lamp.update(1,climate(23));lamp.inspect(scene);avatar.visible=false;
    camera.position.set(0,.8,.60);lamp.frameInspection(camera,root);
    assert.deepEqual(lights(scene),[spot]);assert.deepEqual(aim.position.toArray(),root.toArray());
    const first=spot.intensity/spot.position.distanceToSquared(root);
    camera.position.set(0,.30,.05);lamp.frameInspection(camera,root);
    assert(Math.abs(first-spot.intensity/spot.position.distanceToSquared(root))<1e-7);
    lamp.setMode('off');lamp.frameInspection(camera,root);assert.equal(lights(scene).length,0);
    lamp.inspect(null);avatar.visible=true;assert.equal(lights(scene).length,0);assert.equal(spot.parent,mount);
    assert.deepEqual(aim.position.toArray(),[0,-.81,2.62]);assert.equal(spot.angle,.69);
    lamp.setMode('on');assert.deepEqual(lights(scene),[spot]);
  }finally{lamp.dispose();}
});

test('through an interior window the garden retains only an unlit spot while the actual work lamp is indoors',()=>{
  const garden=new Scene(),room=new Scene(),avatar=new Group(),lamp=createGardenerLamp(avatar);
  const work=avatar.getObjectByName('Gardener task light');
  garden.add(avatar);lamp.setMode('on');assert.deepEqual(lights(garden),[work]);
  room.add(avatar);lamp.setWindowGarden(garden);
  const [windowLight]=lights(garden);
  assert.ok(windowLight.isSpotLight);assert.notEqual(windowLight,work);
  assert.equal(windowLight.intensity,0);assert.equal(windowLight.castShadow,false);
  assert.deepEqual(lights(room),[work]);assert.ok(work.intensity>0);
  lamp.setMode('off');assert.deepEqual(lights(garden),[]);assert.deepEqual(lights(room),[]);
  lamp.setWindowGarden(null);garden.add(avatar);lamp.setMode('on');assert.deepEqual(lights(garden),[work]);
  room.add(avatar);lamp.setWindowGarden(garden);lamp.dispose();assert.deepEqual(lights(garden),[]);
});
