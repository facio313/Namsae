// Compass bearings are measured clockwise from garden north (-Z) and name
// the side the air comes from. A streamer points away from this bearing.
export const WIND_SIDES=Object.freeze({
  auto:{label:'바람 따라',bearing:null},north:{label:'북',bearing:0},east:{label:'동',bearing:90},
  south:{label:'남',bearing:180},west:{label:'서',bearing:270},
});
const names=['북','북동','동','남동','남','남서','서','북서'];
const turn=Math.PI*2;
const wrap=degrees=>(degrees%360+360)%360;

// Authored prevailing winds for the five game climates. Open coastal sites
// turn farther between morning and afternoon than the sheltered forest floor.
const profiles={
  meadow:{bearing:195,diurnal:42,seasonal:39,cycle:17},
  coast:{bearing:122,diurnal:78,seasonal:31,cycle:28},
  highland:{bearing:284,diurnal:33,seasonal:56,cycle:26},
  mist:{bearing:154,diurnal:24,seasonal:25,cycle:13},
  island:{bearing:90,diurnal:69,seasonal:42,cycle:24},
};
export function careWindBearing(site,conditions){
  const kind=site.address?.kind??site.kind,habitat=site.habitat??site.address?.regionId;
  const {bearing,diurnal,seasonal,cycle}=profiles[habitat]??profiles.meadow;
  const hour=conditions.hour+conditions.minute/60,seasonClock=(conditions.day-1)%32+hour/24;
  const dayTurn=Math.sin(turn*(hour-9)/24);
  const annual=Math.sin(turn*(seasonClock-3)/32);
  const fronts=Math.sin(turn*(seasonClock+1)/8);
  if(kind==='tray')return wrap(14+dayTurn*12+fronts*5);
  if(kind==='case')return wrap(184+dayTurn*11+fronts*7);
  const exposure=site.indoor ? .30 : site.covered ? .63 : 1;
  return wrap(bearing+exposure*(diurnal*dayTurn+seasonal*annual+cycle*fronts));
}
export function windFlowVector(bearing){
  const rad=bearing*Math.PI/180;
  return {x:-Math.sin(rad),z:Math.cos(rad)};
}
export function windDirectionName(bearing){
  return Number.isFinite(bearing)?names[Math.round(wrap(bearing)/45)%8]:'';
}
export function shelterFraction(bearing,facing='auto'){
  if(facing==='auto'||!Object.hasOwn(WIND_SIDES,facing)||!Number.isFinite(bearing))return 1;
  const angle=(bearing-WIND_SIDES[facing].bearing)*Math.PI/180,front=(1+Math.cos(angle))*.5;
  return .12+.88*front*front;
}
