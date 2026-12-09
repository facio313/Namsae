import { Color, Group, IcosahedronGeometry, MathUtils, Mesh, MeshBasicMaterial, Object3D, SpotLight, Vector3 } from 'three';

import {gardenSunrise} from './sky-orbit.js';

function duskLevel(weather,hoursAhead=0){
  if(!Number.isFinite(weather?.hour))return 0;
  const hour=(weather.hour+(weather.minute??0)/60+hoursAhead)%24;
  const dawn=gardenSunrise[weather.seasonId]??gardenSunrise.spring;
  const daylight=Math.min(hour-dawn,24-dawn-hour);
  const overcast=weather.weatherId==='rain'||weather.weatherId==='mist'||weather.weatherId==='snow';
  return 1-MathUtils.smoothstep(daylight,-.55,overcast?1.05:.82);
}

export function createGardenerLamp(avatar){
  const torso=avatar.getObjectByName('Apron and shell');
  const lamp=new Group();
  lamp.name='Gardener work lamp';
  lamp.position.set(0,torso ? .341 : .931,.202);
  (torso??avatar).add(lamp);

  const tint=new Color(0xffc77e);
  const material=new MeshBasicMaterial({color:tint});
  const geometry=new IcosahedronGeometry(1,1);
  const glass=new Mesh(geometry,material);
  glass.name='Lit chest lens';
  glass.scale.set(.030,.034,.010);
  lamp.add(glass);

  // Same moving frame for the emitter and its target. The beam meets the soil
  // ahead of an upright gardener and follows the torso down when they kneel.
  const light=new SpotLight(0xffdfaf,0,5.8,.69,.70,2);
  const aim=new Object3D();
  light.name='Gardener task light';
  light.position.z=.018;
  aim.position.set(0,-.81,2.62);
  light.target=aim;
  light.castShadow=false;
  lamp.add(light,aim);
  lamp.visible=false;
  // Keep the exterior's lighting program when the real lamp moves indoors.
  // A light with zero intensity contributes no light to the window view.
  const windowLight=new SpotLight(0,0);
  windowLight.visible=false;

  let mode='auto',automatic=0,inside=false,level=0,photoLevel=null,initialized=false,disposed=false;
  const desired=()=>mode==='on'?1:mode==='off'?0:automatic;
  function apply(){
    // Exclude the light from Three's lighting pass altogether in full day.
    const shown=photoLevel??level;
    lamp.visible=shown>.008;windowLight.visible=lamp.visible;
    light.intensity=lamp.visible?shown*(inside?7.5:14):0;
    if(lamp.visible)material.color.copy(tint).multiplyScalar(.36+shown*2.25);
  }
  function setMode(value){
    if(disposed||!['auto','on','off'].includes(value)||value===mode)return;
    mode=value;level=desired();apply();
  }
  function update(dt,conditions,location={}){
    if(disposed)return;
    const wasInside=inside;
    automatic=duskLevel(conditions);
    inside=location.inside===true;
    const target=desired();
    if(initialized&&level===target&&wasInside===inside)return;
    level=initialized?MathUtils.damp(level,target,7,Math.max(0,dt||0)):target;
    if(Math.abs(target-level)<.0002)level=target;
    initialized=true;apply();
  }
  let inspectionScene=null;
  const offset=new Vector3();
  function inspect(scene){
    if(scene===inspectionScene)return;
    inspectionScene=scene;
    if(scene){scene.add(light,aim);light.visible=level>.008;return;}
    lamp.add(light,aim);light.position.set(0,0,.018);aim.position.set(0,-.81,2.62);
    light.visible=true;light.distance=5.8;light.angle=.69;apply();
  }
  function frameInspection(camera,center){
    if(!inspectionScene||!center)return;
    const shown=photoLevel??level;light.visible=shown>.008;
    if(!light.visible)return;
    const range=MathUtils.clamp(camera.position.distanceTo(center),.10,7);
    // Carry the existing selected work lamp to the view. Keep the subject's
    // exposure stable as the working distance changes from a tree to a seed.
    offset.set(-.23*range,.16*range,.040*range).applyQuaternion(camera.quaternion);
    light.position.copy(camera.position).add(offset);aim.position.copy(center);
    const distance=light.position.distanceTo(center);
    light.distance=distance*2.85+.22;light.angle=.80;
    light.intensity=shown*Math.min(14,distance*distance*(inside?1.65:2.32));
  }
  function nextVisibility(conditions){
    if(mode!=='auto'||inspectionScene||photoLevel!==null)return null;
    const next=duskLevel(conditions,1.5)>.008;
    return next===lamp.visible?null:next;
  }
  function compileWithVisibility(visible,compile){
    const shown=lamp.visible;lamp.visible=visible;
    try{return compile();}finally{lamp.visible=shown;}
  }
  return {setMode,update,inspect,frameInspection,nextVisibility,compileWithVisibility,get level(){return photoLevel??level;},
    get visible(){return lamp.visible;},
    setWindowGarden(garden){if(garden)garden.add(windowLight);else windowLight.removeFromParent();},
    setPhotoLevel(value){photoLevel=value;apply();},dispose(){
    if(disposed)return;disposed=true;
    windowLight.removeFromParent();windowLight.dispose();
    if(inspectionScene)inspect(null);lamp.removeFromParent();light.dispose();geometry.dispose();material.dispose();
  }};
}
