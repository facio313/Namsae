export const outdoorSuns=new WeakMap();

// Sample the directional light's existing shadow map along the camera ray.
// The third and fourth channels of the half-resolution lighting target hold
// direct in-scatter and the traversed optical depth. No geometry is redrawn.
export const airAlongView=`
  uniform sampler2DShadow canopyShadow;
  uniform mat4 viewToShadow;
  uniform vec3 sunFromEye;
  uniform float airDensity,airLimit,airSun;
  vec2 scatteredAir(vec3 eyePoint){
    if(airDensity<=0.)return vec2(0.);
    float span=min(length(eyePoint),airLimit);
    vec3 ray=normalize(eyePoint);
    vec3 start=(viewToShadow*vec4(0.,0.,0.,1.)).xyz;
    vec3 travel=(viewToShadow*vec4(ray*span,0.)).xyz;
    float jitter=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
    float lit=0.;
    for(int j=0;j<12;j++){
      vec3 sampleAt=start+travel*((float(j)+.14+.72*jitter)/12.);
      bool inside=all(greaterThan(sampleAt,vec3(.001)))&&all(lessThan(sampleAt,vec3(.999)));
      lit+=inside?texture(canopyShadow,sampleAt):1.;
    }
    float cosine=max(0.,dot(ray,sunFromEye));
    float optical=1.-exp(-airDensity*span);
    float phase=.30+1.74*cosine*cosine*cosine;
    return vec2(optical*lit/12.*airSun*phase,optical);
  }
`;

export function sunlightInAir(sky){
  if(!sky||sky.solar.value.y<=.018||sky.sunlight.value<=.035)return 0;
  const haze=sky.clouds.value;
  const moisture=Math.max(0,1-Math.abs(haze-.55)*3.6);
  const lowSun=Math.max(0,1-sky.solar.value.y/.76);
  return (.0015+.0038*lowSun+.014*moisture+.008*sky.warmth.value)*sky.sunlight.value;
}
