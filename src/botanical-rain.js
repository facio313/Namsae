import {MathUtils} from 'three';

export const gardenRain={value:0};

// Root-zone watering does not wet the outer leaf. The regional weather
// carries recent rainfall, mist and drying independently of soil moisture.
export function foliageWetness(conditions){
  const w=conditions?.weatherId;
  if(w==='snow'||(conditions?.temperature??8)<=0)return 0;
  const residual=MathUtils.clamp(conditions?.wetness??0,0,1);
  if(w==='rain'||w==='storm')return .78+.22*residual;
  if(w==='mist'||w==='fog')return .28+.47*residual;
  return .74*residual;
}

// This tile shares the existing tissue texture. An overhead roof changes
// only the uniform exposure; a recorded specimen has no wet-weather shader.
export const rainShader=`
  float rainRelief=0.;
  float film=plantRain*plantRainExposure*step(.5,tissueTile);
  if(film>.014){
    float upFacing=dot(normal,normalize(viewMatrix[1].xyz));
    film*=.16+.84*smoothstep(-.14,.78,upFacing);
    vec2 localUv=fract(vMapUv*vec2(4.,7.));
    vec2 beadUv=(vec2(2.,6.)+clamp(localUv,.026,.974))/vec2(4.,7.);
    float droplet=texture2D(map,beadUv).r;
    // Taro and the waxier cuticles bead up. The rougher divided blades
    // retain more of their diffuse colour beneath a thin water film.
    float wax=1.-smoothstep(.57,.91,sampledDiffuseColor.a);
    rainRelief=film*droplet*(.00030+.00062*wax);
    float coating=clamp(film*(.38+.19*wax+.68*droplet),0.,1.);
    roughnessFactor=mix(roughnessFactor,max(.14,roughnessFactor*.40),coating);
    diffuseColor.rgb*=mix(1.,.938,film);
  }
`;
