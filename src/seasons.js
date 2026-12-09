// One season spans a full local weather cycle. The calendar runs continuously
// across all gardens, including when the player sleeps in a cottage.
export const SEASON_DAYS=8;
export const YEAR_DAYS=4*SEASON_DAYS;
export const SEASONS=[
  {id:'spring',name:'봄',english:'Spring',temperature:0,evaporation:1,humidity:0},
  {id:'summer',name:'여름',english:'Summer',temperature:6,evaporation:1.19,humidity:5},
  {id:'autumn',name:'가을',english:'Autumn',temperature:-3,evaporation:.89,humidity:-3},
  {id:'winter',name:'겨울',english:'Winter',temperature:-13,evaporation:.64,humidity:-7}
];
const seasonRates={
  carrot:[1,.87,1.19,.80],pea:[1,.83,1.11,.68],lettuce:[1,.82,1.22,.77],
  tomato:[1,1.23,.91,.65],strawberry:[1,1.12,.93,.73],eggplant:[1,1.25,.91,.62],
  lavender:[1,1.08,1.15,.78],pumpkin:[1,1.18,1.12,.69],corn:[1,1.23,1.04,.65]
};
export function getSeason(day){
  const dayIndex=day-1,index=Math.floor((dayIndex%YEAR_DAYS)/SEASON_DAYS);
  return {...SEASONS[index],index,year:1+Math.floor(dayIndex/YEAR_DAYS),seasonDay:1+dayIndex%SEASON_DAYS};
}
export function seasonalRate(cropId,season){return seasonRates[cropId][season.index];}
