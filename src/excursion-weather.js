import {DAY_SECONDS,START_SECONDS} from './garden-weather.js';
import {getSeason} from './seasons.js';

const clock=x=>Number.isSafeInteger(x)&&x>=0&&Number.isSafeInteger(x+START_SECONDS);
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const weatherNames={clear:'맑음',mist:'안개',rain:'비'};
export const volcanicClimate={
  spring:{temperature:19,humidity:50,growth:1,cycle:['mist','clear','clear','mist','clear','clear','rain','clear']},
  summer:{temperature:27,humidity:38,growth:1.13,cycle:['clear','clear','mist','clear','clear','clear','clear','mist']},
  autumn:{temperature:22,humidity:46,growth:1.04,cycle:['clear','mist','clear','clear','rain','clear','mist','clear']},
  winter:{temperature:12,humidity:52,growth:.72,cycle:['mist','clear','clear','mist','clear','clear','mist','clear']},
};
function timePhase(hour){
  if(hour<5)return ['night',5];
  if(hour<9)return ['dawn',9];
  if(hour<18)return ['day',18];
  return hour<20?['dusk',20]:['night',24];
}

/** The island shares the season and clock with the three mainland gardens. */
export function getVolcanicConditions(farm) {
  const elapsed=clock(farm?.elapsed)?farm.elapsed:0;
  const time=elapsed+START_SECONDS,day=1+Math.floor(time/DAY_SECONDS);
  const minuteOfDay=Math.floor((time%DAY_SECONDS)*1440/DAY_SECONDS);
  const hour=Math.floor(minuteOfDay/60),minute=minuteOfDay%60;
  const season=getSeason(day),local=volcanicClimate[season.id],[phase,endHour]=timePhase(hour);
  const forecast=local.cycle[season.seasonDay-1];
  // Sea fog hugs the black sand overnight, then burns off in daytime heat.
  const weatherId=forecast==='mist'&&phase!=='dawn'&&phase!=='night'?'clear':forecast;
  const sun=Math.cos((minuteOfDay-840)*Math.PI/720);
  const temperature=Math.round(local.temperature+sun*6+(weatherId==='rain'?-4:weatherId==='mist'?-3:0));
  const humidity=clamp(Math.round(local.humidity-sun*15+(weatherId==='rain'?35:weatherId==='mist'?27:0)),16,97);
  return {day,year:season.year,seasonDay:season.seasonDay,seasonId:season.id,season:season.name,
    hour,minute,weatherId,weather:weatherNames[weatherId],temperature,humidity,phase,
    secondsToPhase:endHour*DAY_SECONDS/24-time%DAY_SECONDS};
}

const names={clear:'맑음',cloudy:'흐림',mist:'아침 안개',rain:'비'};
export const mistClimate={
  spring:{temp:23,humidity:81,tempo:1,days:['mist','rain','clear','cloudy','rain','mist','clear','cloudy']},
  summer:{temp:28,humidity:88,tempo:1.13,days:['rain','rain','mist','rain','clear','rain','rain','cloudy']},
  autumn:{temp:24,humidity:79,tempo:1.04,days:['clear','mist','rain','cloudy','clear','rain','mist','clear']},
  winter:{temp:17,humidity:70,tempo:.70,days:['mist','cloudy','rain','mist','cloudy','clear','clear','clear']},
};
export function getMistConditions(farm){
  const absolute=(clock(farm?.elapsed)?farm.elapsed:0)+START_SECONDS;
  const day=1+Math.floor(absolute/DAY_SECONDS),within=absolute%DAY_SECONDS,season=getSeason(day),local=mistClimate[season.id];
  const mins=Math.floor(within*1440/DAY_SECONDS),hour=Math.floor(mins/60),minute=mins%60;
  const phase=hour<5||hour>=20?'night':hour<9?'dawn':hour<17?'day':'dusk';
  const nextHour=hour<5?5:hour<9?9:hour<17?17:hour<20?20:24;
  const pattern=local.days[season.seasonDay-1];
  const weatherId=pattern==='mist'?(phase==='dawn'?'mist':phase==='day'?'clear':'cloudy'):pattern;
  const sun=Math.cos((mins-840)*Math.PI/720);
  const temperature=Math.round(local.temp+sun*4+(weatherId==='rain'?-3:weatherId==='mist'?-2:0));
  const humidity=Math.min(100,Math.round(local.humidity-sun*8+(weatherId==='rain'?15:weatherId==='mist'?16:0)));
  return {day,year:season.year,seasonDay:season.seasonDay,seasonId:season.id,season:season.name,hour,minute,phase,
    weatherId,weather:names[weatherId],temperature,humidity,wetness:({clear:.05,cloudy:.24,mist:.72,rain:1})[weatherId],
    snow:0,snowCover:0,secondsToPhase:nextHour*DAY_SECONDS/24-within};
}

