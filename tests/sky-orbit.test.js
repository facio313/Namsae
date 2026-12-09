import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Scene,Fog,DirectionalLight,HemisphereLight,PerspectiveCamera,Color} from 'three';
import {gardenOrbit,gardenSunrise} from '../src/sky-orbit.js';
import {getSeason} from '../src/seasons.js';
import {createSky} from '../src/sky.js';
import {createMarineSky} from '../src/ocean-waves.js';
import {createCottageRoom} from '../src/cottage-room.js';
import {COTTAGE_YAW} from '../src/cottage-steps.js';
import {createConservatory} from '../src/conservatory-3d.js';
import {HALL_OUTLOOK_YAW} from '../src/conservatory-outlook.js';

function weather(day,hour,minute=0){
  const season=getSeason(day);return {day,hour,minute,weatherId:'clear',seasonId:season.id,seasonDay:season.seasonDay};
}
function orbit(region,day,hour,minute=0){
  const sun=new Vector3(),moon=new Vector3(),phase=gardenOrbit(region,weather(day,hour,minute),sun,moon);
  return {sun,moon,phase};
}

test('latitude and axial tilt change the length and bearing of actual garden shadows',()=>{
  const altitude=dir=>Math.asin(dir.y)*180/Math.PI;
  for(const [region,latitude] of [['highland',38.2],['meadow',36],['coast',34.3]]){
    for(const [day,tilt] of [[1,0],[9,23.44],[17,0],[25,-23.44]]){
      const noon=orbit(region,day,12).sun;
      assert.ok(Math.abs(altitude(noon)-(90-latitude+tilt))<.0001);
      assert.ok(Math.abs(noon.x)<1e-8&&noon.z>0);
      const dawn=gardenSunrise[getSeason(day).id];
      for(const [time,east] of [[dawn,1],[24-dawn,-1]]){
        const sun=orbit(region,day,Math.floor(time),(time%1)*60).sun;
        assert.ok(Math.abs(sun.y)<1e-10);assert.equal(Math.sign(sun.x),east);
        if(day===9)assert.ok(sun.z<-.40);
        if(day===25)assert.ok(sun.z>.40);
      }
    }
  }
});

test('the illuminated hemisphere, lunar direction and phase agree across multiple game years',()=>{
  for(let day=1;day<=97;day++)for(const clock of [0,5,12,19]){
    const {sun,moon,phase}=orbit('coast',day,clock);
    assert.ok(Math.abs(sun.length()-1)<1e-12&&Math.abs(moon.length()-1)<1e-12);
    assert.ok(Math.abs((1-sun.dot(moon))/2-phase)<1e-12);
  }
  const nearNew=orbit('coast',1,12),quarter=orbit('coast',8,18),full=orbit('coast',16,0);
  assert.ok(nearNew.phase<.004&&nearNew.moon.y>0);
  assert.ok(quarter.phase>.50&&quarter.phase<.55&&quarter.moon.y>.5);
  assert.ok(full.phase>.995&&full.sun.y<-.45&&full.moon.y>.45);
  assert.ok(orbit('coast',33,12).phase>.06);
});

test('changing the date at the same time immediately updates the shadow caster and water reflection',()=>{
  const scene=new Scene(),sun=new DirectionalLight(),sky=createSky(scene,new HemisphereLight(),sun),camera=new PerspectiveCamera();
  scene.fog=new Fog(0xbfd1dc,12,85);
  sky.update('coast',weather(1,0),0);sky.follow(camera,new Vector3());
  assert.equal(sun.intensity,0);
  sky.update('coast',weather(16,0),.02);sky.follow(camera,new Vector3());
  const water=createMarineSky(),uniforms=scene.userData.gardenSky;
  // Node has no image decoder; the field only needs to be present for binding.
  uniforms.cloudField.value={};water.bind(scene,new Color());
  const expected=orbit('coast',16,0);
  assert.ok(sun.intensity>.20&&sun.position.clone().normalize().angleTo(expected.moon)<1e-6);
  assert.ok(water.uniforms.waterLunar.value.angleTo(expected.moon)<1e-6);
  assert.ok(water.uniforms.skyMoonlight.value>.995);
});

test('the same exterior sun passes through cottage windows and the rotated conservatory roof',()=>{
  for(const [room,yaw] of [[createCottageRoom('highland'),COTTAGE_YAW],[createConservatory('highland'),HALL_OUTLOOK_YAW]]){
    try{
      const light=room.scene.children.find(o=>o.isDirectionalLight&&o.castShadow);
      for(const [day,hour] of [[9,7],[25,14],[16,0]]){
        room.update(.02,day,weather(day,hour));
        const {sun,moon}=orbit('highland',day,hour),direction=sun.y>0?sun:moon;
        const world=light.position.clone().normalize().applyAxisAngle(new Vector3(0,1,0),yaw);
        assert.ok(world.angleTo(direction)<1e-6);assert.ok(light.intensity>0);
      }
    }finally{room.dispose();}
  }
});
