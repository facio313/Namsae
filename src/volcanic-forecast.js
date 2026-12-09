import {DAY_SECONDS,START_SECONDS} from './farm.js';
import {YEAR_DAYS} from './seasons.js';
import {emptyPlantCare} from './plant-care-state.js';
import {advanceVolcanicGarden,collectVolcanicDew,enterVolcanicGarden,getVolcanicConditions,restoreVolcanicGarden,waterVolcanicPlot} from './volcanic-garden.js';

const maxClock=Number.MAX_SAFE_INTEGER-START_SECONDS;
const clockAt=elapsed=>({elapsed,regionId:'coast'});
const copy=state=>structuredClone(state);
const dateFields=c=>({day:c.day,year:c.year,season:c.season,seasonId:c.seasonId,seasonDay:c.seasonDay});

// Only the three pits, or the single pit being compared, can influence these
// fruit clocks. An irrigation branch owns a private copy of its soil and leaves.
function islandClock(farm,indices){
  const clock=clockAt(farm.elapsed),state=farm.plantCare;
  if(!state)return clock;
  for(const index of indices){
    const key='island/island/'+index,soil=state.soils[key],leaf=state.plants[key];
    if(!soil&&!leaf)continue;
    const local=clock.plantCare??=emptyPlantCare();
    if(soil)local.soils[key]=copy(soil);
    if(leaf)local.plants[key]=copy(leaf);
  }
  return clock;
}
function advanceTo(island,clock,elapsed){
  clock.elapsed=elapsed;advanceVolcanicGarden(island,clock);
}

function forecastMornings(base,now) {
  const collecting=copy(base),days=[];
  const midnight=Math.floor((now+START_SECONDS)/DAY_SECONDS)*DAY_SECONDS-START_SECONDS;
  const dawnLength=DAY_SECONDS*4/24;
  let morning=midnight+DAY_SECONDS*9/24;
  if(morning<=now)morning+=DAY_SECONDS;
  for(let i=0;i<4&&morning<=maxClock;i++,morning+=DAY_SECONDS){
    const begin=Math.max(now,morning-dawnLength),end=clockAt(morning);
    advanceVolcanicGarden(collecting,clockAt(begin));
    // Measure the remaining capture potential using the actual simulation with
    // an empty net; a full net on the player's island will collect less.
    const emptyNet=copy(collecting);emptyNet.dew=0;
    advanceVolcanicGarden(emptyNet,end);
    advanceVolcanicGarden(collecting,end);
    const received=collectVolcanicDew(collecting,end);
    const dawn=getVolcanicConditions(clockAt(morning-1));
    days.push({...dateFields(dawn),dawnWeatherId:dawn.weatherId,dawnWeather:dawn.weather,
      rain:dawn.weatherId==='rain',partial:begin>morning-dawnLength,
      potentialDew:emptyNet.dew,collected:received.water??0,tankAfter:collecting.tank,netAfter:collecting.dew});
  }
  return days;
}

function pickedAt(time,today){
  const c=getVolcanicConditions(clockAt(time));
  return {...dateFields(c),elapsed:time,hour:c.hour,minute:c.minute,daysFromNow:c.day-today};
}

function nextRipe(base,index,clock,today) {
  const now=clock.elapsed;
  if(base.plots[index].ripeness===1)return pickedAt(now,today);
  const horizon=Math.min(maxClock,now+YEAR_DAYS*DAY_SECONDS);
  const growing=copy(base);
  while(growing.elapsed<horizon){
    const start=copy(growing),end=Math.min(horizon,growing.elapsed+DAY_SECONDS);
    advanceTo(growing,clock,end);
    if(growing.plots[index].ripeness<1)continue;
    // Locate the first whole second with ripe fruit within the day where the
    // transition was observed. All probes begin from the same saved roots.
    let lo=start.elapsed,hi=end;
    while(hi-lo>1){
      const mid=lo+Math.floor((hi-lo)/2),probe=copy(start);
      advanceTo(probe,clock,mid);
      if(probe.plots[index].ripeness===1)hi=mid;else lo=mid;
    }
    return pickedAt(hi,today);
  }
  return null;
}

/** At 09:00 the net is emptied into spare tank capacity, with no scheduled
 * irrigation. Each plot comparison independently uses at most one current tank unit. */
export function getVolcanicForecast(island,farm) {
  const clock=islandClock(farm,[0,1,2]),baseline=restoreVolcanicGarden(island,clock);
  const now=baseline.elapsed,today=getVolcanicConditions(clock).day;
  if(baseline.visited&&!baseline.visiting)enterVolcanicGarden(baseline,clock);
  const days=forecastMornings(baseline,now);
  const plots=baseline.plots.map((p,index)=>{
    const withoutWater=p.fruitId?nextRipe(baseline,index,islandClock(clock,[index]),today):null,ripeNow=p.ripeness===1;
    let withWater=null;
    if(p.fruitId&&!ripeNow){
      const irrigated=copy(baseline),wateredClock=islandClock(clock,[index]);
      if(waterVolcanicPlot(irrigated,wateredClock,index).ok)withWater=nextRipe(irrigated,index,wateredClock,today);
    }
    const minutesSaved=withoutWater&&withWater?Math.round((withoutWater.elapsed-withWater.elapsed)*1440/DAY_SECONDS):null;
    return {index,fruitId:p.fruitId,varietyId:p.varietyId,moisture:p.moisture,ripeNow,withoutWater,withWater,minutesSaved};
  });
  return {days,plots};
}
