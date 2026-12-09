import * as THREE from 'three';

// Remove frequencies that one pixel can no longer resolve at this view angle.
// Wave packets and their amplitudes travel in world metres along different
// bearings. A flat mean normal at the horizon prevents rows of lit crests.
export const seaWaveField=`
  float seaHash(vec2 cell){
    vec3 h=fract(cell.xyx*vec3(.1031,.1030,.0973));
    h+=dot(h,h.yzx+33.33);return fract((h.x+h.y)*h.z);
  }
  float seaNoise(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(seaHash(i),seaHash(i+vec2(1,0)),f.x),mix(seaHash(i+vec2(0,1)),seaHash(i+1.),f.x),f.y);
  }
  float filteredCrest(float phase,float range,float hold,float cutoff){
    return cos(phase)*(1.-smoothstep(.37,2.0,fwidth(phase)))*(1.-smoothstep(hold,cutoff,range));
  }
  vec4 seaSlope(vec2 p,float t,float range,float rain){
    float shoal=seaNoise(p*.115+vec2(-.037*t,.023*t));
    float gust=seaNoise(p*.303+vec2(.047*t,-.018*t));
    float A=dot(p,vec2(.48,.66))-.63*t+shoal*3.8;
    float B=dot(p,vec2(-.82,.36))-.77*t+2.30*gust+.82*sin(A*.63);
    float C=dot(p,vec2(1.22,2.14))-1.32*t+4.13*shoal+1.31*sin(B*.74);
    float D=dot(p,vec2(4.10,-2.81))-2.10*t+4.0*gust+1.5*sin(C*.64);
    float E=dot(p,vec2(5.11,9.72))-3.12*t+4.7*gust+1.48*sin(D*.58);
    float longA=filteredCrest(A,range,12.,57.)*(.42+.58*gust);
    float longB=filteredCrest(B,range,10.,47.)*(.28+.72*shoal);
    float shortC=filteredCrest(C,range,5.,31.)*(.44+.50*shoal);
    float shortD=filteredCrest(D,range,3.,24.)*(.16+.84*gust);
    float cap=filteredCrest(E,range,2.,15.)*smoothstep(.28,.81,gust);
    float shortWind=dot(p,vec2(-11.5,13.7))-3.66*t+2.8*sin(D*.73)+1.1*sin(B)+gust*5.6;
    float catspaw=filteredCrest(shortWind,range,3.,13.)*(.22+.78*smoothstep(.36,.76,shoal));
    vec2 slope=longA*vec2(.047,.068)+longB*vec2(-.050,.022)+shortC*vec2(.039,.067)
      +shortD*vec2(.048,-.035)+cap*vec2(.042,.059)+catspaw*vec2(-.026,.029);
    return vec4(slope*(1.+rain*.38),gust,cap);
  }
`;

// The same cloud field, orbital direction and real weather colours used by the
// sky dome also illuminate open water. The reflected angle, not the observer's
// screen position, places each cloud. A wider mip footprint softens rough water.
export const marineSky=`
  uniform sampler2D waterClouds;uniform vec3 waterZenith,waterSolar,waterLunar;
  uniform float skyAvailable,skySeconds,skyCloudiness,skyDay,skyWarmth,skyMoonlight;
  vec3 openSky(vec3 ray,float range,float rough){
    vec3 col=mix(waterHorizon,waterZenith,smoothstep(-.05,.78,ray.y));
    float sunDot=max(0.,dot(ray,waterSolar)),moonDot=max(0.,dot(ray,waterLunar));
    col+=vec3(1.,.61,.28)*pow(sunDot,16.)*.21*skyWarmth;
    float nearWater=1.-smoothstep(14.,51.,range);
    if(ray.y>.008&&nearWater>.002){
      vec2 uv=vec2(atan(ray.z,ray.x)/6.2831853+.57+skySeconds*.000073,asin(clamp(ray.y,0.,1.))*.63661977);
      vec3 measured=texture2D(waterClouds,uv,2.15+rough*2.33).rgb;
      float overcast=smoothstep(.37,.90,skyCloudiness);
      float cover=clamp(smoothstep(.08,.84,measured.r)*(.76+.24*skyCloudiness)+.13*measured.b,0.,1.);
      cover=mix(cover,.81+.17*measured.g,overcast*.88)*smoothstep(.004,.10,ray.y)*nearWater;
      float lit=smoothstep(.027,.43,measured.g);
      vec3 cloud=mix(vec3(.49,.57,.62),vec3(.93,.93,.88),lit);
      cloud=mix(cloud,vec3(1.,.67,.43)*(.62+.46*lit),skyWarmth*.66);
      cloud=mix(vec3(.083,.107,.15)*(.72+.40*lit),cloud,skyDay);
      col=mix(col,cloud,cover*.92);
    }
    float spec=mix(61.,205.,1.-rough);
    col+=vec3(.91,.76,.49)*pow(sunDot,spec)*(.36+skyDay*.67)*(1.-skyCloudiness*.76)*skyDay;
    col+=vec3(.32,.47,.61)*pow(moonDot,110.)*skyMoonlight*(1.-skyDay)*(.70-.42*skyCloudiness);
    return col;
  }
`;

export const reefOptics=`
  float image=0.;
  vec2 seaward=normalize(-viewdir.xz+vec2(.000001,0.));
  for(int j=0;j<5;j++){
    vec4 reef=coastReefs[j];vec2 toReef=reef.xy-waterPoint.xz;
    float dist=length(toReef),radius=reef.z;
    float crest=radius*(1.+.095*sin(toReef.x*4.1+toReef.y*2.17));
    float lip=dist-crest;
    contact=max(contact,(1.-smoothstep(-.14,1.12*radius,lip))*.34);
    float surge=.092+.17*(1.+sin(t*1.12+toReef.y*.76+reef.x));
    spume=max(spume,(1.-smoothstep(.035,.15+fwidth(dist)*.33,abs(lip-surge)))*smoothstep(.39,.68,ocean.z+.13*sin(dist*3.2-t))*smoothstep(.17,.63,radius));
    float along=dot(toReef,seaward),across=abs(toReef.x*seaward.y-toReef.y*seaward.x);
    float rise=along*max(0.,viewdir.y-1.6*dot(ocean.xy,seaward))/max(.15,length(viewdir.xz));
    float mask=(1.-smoothstep(radius*.65,radius*1.05,across+.21*sin(along*2.50-t*.81)))*
      (1.-smoothstep(reef.w*.59,reef.w*1.09,rise))*smoothstep(0.,.27,along)*(1.-smoothstep(3.,12.,along));
    image=max(image,mask);
  }
  reflected=mix(reflected,mix(vec3(.047,.069,.073),vec3(.123,.153,.135),waterDay),image*.83);
`;

export function createMarineSky(){
  const uniforms={
    skyAvailable:{value:0},waterClouds:{value:null},waterZenith:{value:new THREE.Color()},
    waterSolar:{value:new THREE.Vector3()},waterLunar:{value:new THREE.Vector3()},skyMoonlight:{value:0},skySeconds:{value:0},skyCloudiness:{value:.18},skyDay:{value:1},skyWarmth:{value:0}
  };
  return {uniforms,bind(scene,horizon){
    const sky=scene.userData.gardenSky;
    if(!sky?.cloudField.value){uniforms.skyAvailable.value=0;return;}
    uniforms.skyAvailable.value=1;uniforms.waterClouds.value=sky.cloudField.value;
    uniforms.waterZenith.value=sky.zenith.value;uniforms.waterSolar.value=sky.solar.value;
    uniforms.waterLunar.value=sky.lunar.value;uniforms.skyMoonlight.value=sky.moonlight.value;
    uniforms.skySeconds.value=sky.seconds.value;uniforms.skyCloudiness.value=sky.clouds.value;
    uniforms.skyDay.value=sky.sunlight.value;uniforms.skyWarmth.value=sky.warmth.value;
    if(scene.fog)horizon.copy(scene.fog.color);
  }};
}
