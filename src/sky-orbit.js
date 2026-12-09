import {SEASONS,SEASON_DAYS,YEAR_DAYS} from './seasons.js';

const tau=2*Math.PI,rad=Math.PI/180;
const tilt=23.44*rad,synodicDays=29.53059;
const latitude={meadow:36,coast:34.3,highland:38.2};
export const gardenSunrise={spring:6,summer:5,autumn:6.5,winter:7.3};

function rightAscension(angle){return Math.atan2(Math.cos(tilt)*Math.sin(angle),Math.cos(angle));}

function horizontal(dir,lat,declination,hourAngle){
  const c=Math.cos(declination),s=Math.sin(declination),meridian=c*Math.cos(hourAngle);
  dir.x=-c*Math.sin(hourAngle);
  dir.y=Math.sin(lat)*s+Math.cos(lat)*meridian;
  dir.z=Math.sin(lat)*meridian-Math.cos(lat)*s;
}

// World axes are east, up, south. The fictional 32-day year follows axial
// tilt while sunrise still agrees with the gardening calendar and its lamps.
export function gardenOrbit(region,conditions,solar,lunar){
  const clock=(conditions.hour??12)+(conditions.minute??0)/60;
  const season=Math.max(0,SEASONS.findIndex(s=>s.id===conditions.seasonId));
  const calendarDay=conditions.day??(season*SEASON_DAYS+(conditions.seasonDay??1));
  const elapsed=calendarDay-1+clock/24;
  const lat=(latitude[region]??latitude.meadow)*rad;
  const longitude=tau*(elapsed-.5)/YEAR_DAYS;
  const declination=Math.asin(Math.sin(tilt)*Math.sin(longitude));
  const horizon=Math.acos(-Math.tan(lat)*Math.tan(declination));
  const dawn=gardenSunrise[conditions.seasonId]??gardenSunrise.spring,dusk=24-dawn;
  const h=clock>=dawn&&clock<=dusk?(clock-12)*horizon/(12-dawn):
    horizon+((clock-dusk+24)%24)*(tau-2*horizon)/(2*dawn);
  horizontal(solar,lat,declination,h);
  if(!lunar)return;

  const elongation=elapsed*tau/synodicDays,moonLongitude=longitude+elongation;
  const moonDeclination=Math.asin(Math.sin(tilt)*Math.sin(moonLongitude));
  horizontal(lunar,lat,moonDeclination,h+rightAscension(longitude)-rightAscension(moonLongitude));
  return (1-Math.cos(elongation))*.5;
}

export function daylightAtHeight(height){
  const t=Math.max(0,Math.min(1,(height+.115)/.410));
  return t*t*(3-2*t);
}

const daylightSample={};
export function gardenDaylight(conditions={},region='meadow'){
  if(Number.isFinite(conditions.daylight))return conditions.daylight;
  gardenOrbit(region,conditions,daylightSample);
  return daylightAtHeight(daylightSample.y);
}

// A resolved lunar disc shades a sphere in the same space as the sky and the
// direct light. Derivatives keep the half-degree discs readable at native DPI.
export const skyDiscs=`
  float angularDisc(vec3 ray,vec3 centre,float radius){
    float dist=length(ray-centre),edge=clamp(fwidth(dist)*.65,.00010,.0022);
    return 1.-smoothstep(radius-edge,radius+edge,dist);
  }
  float lunarDisc(vec3 ray,vec3 centre,vec3 solar){
    const float radius=.00452;
    float disc=angularDisc(ray,centre,radius);
    vec3 surface=(ray-centre*dot(ray,centre))/radius;
    vec3 normal=surface-centre*sqrt(max(0.,1.-dot(surface,surface)));
    float incidence=dot(normal,solar);
    return disc*smoothstep(-.035,.10,incidence)*(.61+.39*max(0.,incidence));
  }
`;
