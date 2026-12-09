import {DAY_SECONDS,START_SECONDS,getConditions} from './garden-weather.js';

export const CASE_PHASE_SECONDS=DAY_SECONDS/4;
const open={drying:.00265,warming:0,humidity:0,airflow:1};
const closed={drying:.00069,warming:3.5,humidity:8,airflow:.56};
export const caseLidClimate=sealed=>sealed?closed:open;

// The cottage samples incoming air at the start of each six-hour window.
export function caseWindowClimate(region,elapsed){
  const start=elapsed-(elapsed+START_SECONDS)%CASE_PHASE_SECONDS;
  return getConditions({elapsed:start},region);
}

export const caseDryingRatio=sealed=>caseLidClimate(sealed).drying/open.drying;

export function caseOriginGrowth(origin,sealed){
  return origin==='mist'?(sealed?1.13:.75):(sealed?.78:1.12);
}
