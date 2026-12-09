import * as THREE from 'three';
import {daylightThroughClouds} from './cloud-daylight.js';
import {surfaceMap} from './surface-maps.js';
import {outdoorSuns} from './garden-air.js';
import {daylightAtHeight,gardenOrbit,skyDiscs} from './sky-orbit.js';

const topColors={meadow:0x73aed5,coast:0x6aaac9,highland:0x80afd7};
const horizonColors={meadow:0xc9d9d8,coast:0xc0d8de,highland:0xc7d5e1};
const nightTop=new THREE.Color(0x27394e),nightLow=new THREE.Color(0x70818a);
const cloudGrey=new THREE.Color(0x9baaaa),warm=new THREE.Color(0xe0b598);
const saturate=n=>Math.min(1,Math.max(0,n));

export function createSky(scene,hemi,sun){
  const cloudField=surfaceMap('high-cloud','surface');
  if(cloudField)cloudField.wrapT=THREE.ClampToEdgeWrapping;
  const u={
    cloudField:{value:cloudField},
    zenith:{value:new THREE.Color()},horizon:{value:new THREE.Color()},solar:{value:new THREE.Vector3()},lunar:{value:new THREE.Vector3()},moonlight:{value:0},
    sunlight:{value:1},clouds:{value:.19},seconds:{value:0},warmth:{value:0}
  };
  scene.userData.gardenSky=u;outdoorSuns.set(scene,sun);
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(142,36,22),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,uniforms:u,
    vertexShader:'varying vec3 viewDirection;void main(){viewDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 viewDirection;
    uniform vec3 zenith,horizon,solar,lunar;
    uniform float sunlight,clouds,seconds,warmth,moonlight;
    ${skyDiscs}
    uniform sampler2D cloudField;
    float hsh(vec2 st){return fract(sin(dot(st,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 st){
      vec2 p=floor(st),f=fract(st);f=f*f*(3.-2.*f);
      return mix(mix(hsh(p),hsh(p+vec2(1,0)),f.x),mix(hsh(p+vec2(0,1)),hsh(p+vec2(1,1)),f.x),f.y);
    }
    void main(){
      vec3 d=normalize(viewDirection);
      vec3 col=mix(horizon,zenith,smoothstep(-.05,.78,d.y));
      float sunDot=max(0.,dot(d,solar));
      col+=vec3(1.,.57,.24)*pow(sunDot,16.)*.21*warmth;
      col+=vec3(1.,.88,.62)*(.30*pow(sunDot,95.)+angularDisc(d,solar,.00466)*3.0)*sunlight;
      float moonDot=max(0.,dot(d,lunar));
      col+=vec3(.67,.78,.90)*(lunarDisc(d,lunar,solar)*mix(1.2,.23,sunlight)+pow(moonDot,480.)*.10*moonlight*(1.-sunlight));
      if(d.y>.008){
        vec2 skyUV=vec2(atan(d.z,d.x)/6.2831853+.57+seconds*.000073,asin(clamp(d.y,0.,1.))*.63661977);
        vec3 measured=texture2D(cloudField,skyUV).rgb;
        float overcast=smoothstep(.37,.90,clouds);
        float cover=clamp(smoothstep(.08,.84,measured.r)*(.76+.24*clouds)+measured.b*.13,0.,1.);
        cover=mix(cover,.81+.17*measured.g,overcast*.88)*smoothstep(.003,.091,d.y);
        float thickness=smoothstep(.027,.43,measured.g);
        vec3 shadow=mix(vec3(.47,.57,.65),vec3(.58,.58,.61),overcast);
        vec3 clearCloud=mix(shadow,vec3(.99,.98,.94),thickness);
        clearCloud=mix(clearCloud,vec3(1.,.67,.43)*(.62+.46*thickness),warmth*.67);
        vec3 cloudLight=mix(vec3(.078,.107,.15)*(.72+.40*thickness),clearCloud,sunlight);
        col=mix(col,cloudLight,cover);
        col+=vec3(1.,.83,.56)*sunlight*pow(sunDot,210.)*(1.-cover)*.24;
        vec2 stars=vec2(atan(d.z,d.x),asin(d.y))*145.;
        float dotStar=(1.-smoothstep(.025,.13,length(fract(stars)-.5)))*step(.985,hsh(floor(stars)));
        col+=vec3(.55,.69,.75)*dotStar*(1.-sunlight)*(1.-cover);
      }
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  }));
  mesh.renderOrder=-10;scene.add(mesh);
  const skyBlue=new THREE.Color(),fog=new THREE.Color(),gold=new THREE.Color(0xffefd0),blue=new THREE.Color(0xb6d1ff);
  const solarTarget=new THREE.Vector3(),lunarTarget=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3(),direction=new THREE.Vector3();
  const worldUp=new THREE.Vector3(0,1,0);
  let current='',calendar='',lastTime=null,clockMinutes=null,direct=1,fill=1,transmission=1,lastSample=-Infinity,targetLight=1;
  function outdoorLight(time,dt,reset=false){
    if(reset||time-lastSample>.24||time<lastSample){
      targetLight=u.solar.value.y>0?daylightThroughClouds(cloudField,u.solar.value,time,u.clouds.value):1;
      lastSample=time;
    }
    transmission=reset?targetLight:THREE.MathUtils.lerp(transmission,targetLight,1-Math.exp(-Math.max(0,dt)*3.2));
    const shade=1-transmission;
    sun.intensity=direct*transmission;hemi.intensity=fill+shade*.18*u.sunlight.value;
  }
  function update(region,conditions,time){
    const {hour,minute,weatherId}=conditions;
    u.seconds.value=time;
    const minutes=hour*60+minute,dt=lastTime===null?0:Math.max(0,time-lastTime);
    const date=[region,conditions.day,conditions.seasonId,conditions.seasonDay].join('/');
    const jump=calendar!==date||clockMinutes===null||Math.abs(minutes-clockMinutes)>12;
    lastTime=time;clockMinutes=minutes;calendar=date;
    const key=[region,conditions.day,conditions.seasonId,conditions.seasonDay,hour,minute,weatherId].join('/');
    if(current===key){
      const blend=1-Math.exp(-dt*5);
      u.solar.value.lerp(solarTarget,blend).normalize();u.lunar.value.lerp(lunarTarget,blend).normalize();
      outdoorLight(time,dt);return;
    }
    current=key;
    const phase=gardenOrbit(region,conditions,solarTarget,lunarTarget);
    const height=solarTarget.y;
    // The diffuse sky is already bright while the sun is above the treeline.
    // Its fill rolls off through civil twilight once the disc crosses the rim.
    const day=daylightAtHeight(height);
    const sunWarm=saturate(1-Math.abs(height-.11)*2.05)*day;
    const cloudiness={clear:.18,cloudy:.68,mist:.55,rain:.91,snow:.78}[weatherId]??.25;
    const blend=jump?1:1-Math.exp(-dt*5);
    u.solar.value.lerp(solarTarget,blend).normalize();u.lunar.value.lerp(lunarTarget,blend).normalize();
    u.moonlight.value=phase*THREE.MathUtils.smoothstep(lunarTarget.y,-.008,.19);
    u.sunlight.value=day;u.warmth.value=sunWarm;u.clouds.value=cloudiness;
    skyBlue.set(topColors[region]).lerp(cloudGrey,cloudiness*.48).lerp(nightTop,1-day);
    fog.set(horizonColors[region]).lerp(warm,sunWarm*.52).lerp(cloudGrey,cloudiness*.43).lerp(nightLow,1-day);
    u.zenith.value.copy(skyBlue);u.horizon.value.copy(fog);
    scene.fog.color.copy(fog);
    scene.fog.near=weatherId==='mist'?8:weatherId==='rain'?13:19;
    scene.fog.far=weatherId==='mist'?44:weatherId==='rain'?58:82;
    // The skylight fills shadow with blue while soil contributes a subdued,
    // warm bounce on the underside of foliage and the gardener's armour.
    hemi.intensity=.20+day*.23+cloudiness*.22+Math.max(0,cloudiness-.43)*.39;
    hemi.color.set(0xadc6eb).lerp(skyBlue,.38);
    const moor=region==='highland';
    hemi.intensity+=moor?day*.17:0;hemi.groundColor.set(moor?0xb09a70:0x88765e);
    scene.environmentIntensity=.065+day*(.26+cloudiness*.29);
    direct=(height>0?(.31+day*3.16)*THREE.MathUtils.smoothstep(height,0,.052):.31*u.moonlight.value)*(1-cloudiness*.68);fill=hemi.intensity;outdoorLight(time,dt,jump);
    sun.color.copy(blue).lerp(gold,day).lerp(new THREE.Color(0xffc28b),sunWarm*.61);
  }
  function follow(camera,position){
    camera.getWorldPosition(mesh.position);
    direction.copy(u.solar.value.y>0?u.solar.value:u.lunar.value);
    // At low sun the shadow now points at the disc that is actually drawn.
    // A small positive lift only applies to the last sliver at the horizon.
    direction.y=Math.max(.075,direction.y);direction.normalize();
    right.crossVectors(worldUp,direction).normalize();up.crossVectors(direction,right);
    const texel=(sun.shadow.camera.right-sun.shadow.camera.left)/sun.shadow.mapSize.x;
    const x=position.dot(right),y=position.dot(up);
    sun.target.position.copy(position)
      .addScaledVector(right,Math.round(x/texel)*texel-x)
      .addScaledVector(up,Math.round(y/texel)*texel-y);
    sun.position.copy(sun.target.position).addScaledVector(direction,25);
  }
  return {update,follow};
}
