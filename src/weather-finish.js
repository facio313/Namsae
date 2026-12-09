// The existing painted surfaces supply paintNoise and world-space positions.
const declarations=`
uniform float weatherWet;
uniform float weatherSnow;
uniform float weatherRain;
uniform float weatherTime;
uniform vec3 weatherSky;
varying float weatherUp;
`;
const common=`
  float weatherLevel=smoothstep(.30,.91,weatherUp);
  float weatherGrain=paintNoise(vPaintWorld.xz*.64+vec2(7.3,2.8));
  float weatherFrost=smoothstep(1.06-weatherSnow*1.12,1.17-weatherSnow*1.12,weatherGrain)*weatherLevel;
  float weatherSheen=weatherWet*(.22+.78*weatherLevel);
`;
const pools=`
  float slope=sqrt(max(0.,1.-weatherUp*weatherUp))/max(.1,weatherUp);
  float holding=1.-smoothstep(.027,.16,slope);
  #ifdef SURVEYED_SOIL
    holding*=groundRetention;
  #endif
  float pool=smoothstep(.94-weatherWet*.43,1.04-weatherWet*.43,weatherGrain)*holding*weatherWet;
  vec3 weatherEye=normalize(cameraPosition-vPaintWorld);
  float skyReflection=.021+.979*pow(1.-clamp(weatherEye.y,0.,1.),5.);
  vec2 rainGrid=vPaintWorld.xz*1.4;vec2 rainCell=floor(rainGrid);
  vec2 raindrop=fract(rainGrid)-vec2(.18+.64*paintHash(rainCell),.18+.64*paintHash(rainCell.yx+.73));
  float phase=fract(weatherTime*.91+paintHash(rainCell+.29));
  float ripple=(1.-smoothstep(.014,.037,abs(length(raindrop)-phase*.43)))*(1.-phase)*weatherRain;
`;
export function addWeatherFinish(shader,material,kind) {
  const ground=kind==='ground';
  if(!ground&&!['shingle','rock','plank'].includes(kind))return;
  const u=material.userData.weather;
  Object.assign(shader.uniforms,u);
  shader.vertexShader='varying float weatherUp;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
    weatherUp=inverseTransformDirection(normalize(transformedNormal),viewMatrix).y;`);
  const pigment=common+`
    diffuseColor.rgb*=1.-weatherSheen*${ground?'.27':'.19'};
    ${ground?pools:''}
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.77,.80)*(.80+.16*weatherGrain),weatherFrost*.83);
  `;
  shader.fragmentShader=declarations+shader.fragmentShader
    .replace('#include <alphamap_fragment>',pigment+'\n#include <alphamap_fragment>')
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.25,weatherSheen*.6*(1.-weatherFrost));');
  if(ground)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    float film=pool*(1.-weatherFrost);
    outgoingLight=mix(outgoingLight,weatherSky*.85,skyReflection*film);
    outgoingLight+=vec3(.050,.058,.060)*ripple*film;
    #include <opaque_fragment>`);
}

export function sceneWeather(world) {
  const materials=new Set();
  world.traverse(mesh=>{
    if(mesh.material?.userData.weather)materials.add(mesh.material.userData.weather);
  });
  return (conditions,sky,time)=>{
    for(const u of materials){
      u.weatherWet.value=conditions.wetness??0;
      u.weatherSnow.value=conditions.snowCover??0;
      u.weatherRain.value=conditions.weatherId==='rain'?1:0;
      u.weatherTime.value=time;
      u.weatherSky.value=sky;
    }
  };
}
