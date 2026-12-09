import {getSeason} from './seasons.js';

/** Local, deterministic garden simulation. Time is measured in seconds of play. */
export const DAY_SECONDS = 240;
export const START_SECONDS = 84; // 08:24 on day 1
export const GREENHOUSE_CLIMATE = {
  temperature: 20,
  humidity: 64,
  evaporation: 0.00075,
  growth: 1.08,
};
export const REGIONS = {
  meadow: {
    id: 'meadow', name: '이슬골 정원', english: 'Mistvale Garden', climate: '온대 숲',
    description: '아침 이슬이 오래 머무는 계곡. 당근과 완두가 잘 자란다.',
    baseTemperature: 19, baseHumidity: 62, evaporation: 0.0048,
    weatherCycle: ['clear', 'cloudy', 'rain', 'clear', 'mist', 'clear', 'rain', 'cloudy'],
  },
  coast: {
    id: 'coast', name: '파도곶 정원', english: 'Tidecape Garden', climate: '온난 해안',
    description: '따뜻한 바닷바람이 드나드는 곶. 토마토와 딸기가 잘 자란다.',
    baseTemperature: 23, baseHumidity: 73, evaporation: 0.0058,
    weatherCycle: ['cloudy', 'rain', 'clear', 'mist', 'clear', 'rain', 'clear', 'cloudy'],
  },
  highland: {
    id: 'highland', name: '구름재 정원', english: 'Cloudridge Garden', climate: '서늘한 고원',
    description: '낮볕과 서늘한 밤이 번갈아 드는 고원. 단호박과 라벤더가 잘 자란다.',
    baseTemperature: 14, baseHumidity: 52, evaporation: 0.0042,
    weatherCycle: ['mist', 'clear', 'cloudy', 'rain', 'clear', 'mist', 'clear', 'rain'],
  },
};

export const WEATHER = {
  clear: { name: '맑음', temperatureShift: 2, humidityShift: -6, moisture: -1, growth: 1 },
  cloudy: { name: '구름', temperatureShift: -1, humidityShift: 7, moisture: -0.65, growth: 0.96 },
  mist: { name: '안개', temperatureShift: -2, humidityShift: 14, moisture: -0.30, growth: 0.90 },
  snow:{name:'눈',temperatureShift:-2,humidityShift:12,moisture:1.15,growth:.71},
  rain: { name: '비', temperatureShift: -3, humidityShift: 24, moisture: 2.5, growth: 0.94 },
};

export function weatherForDay(region, day) {
  const base=region.weatherCycle[(day - 1) % region.weatherCycle.length];
  return getSeason(day).id==='winter' && region.id==='highland' && base==='rain'?'snow':base;
}

export function weatherNameOnDay(regionId,day) {
  return WEATHER[weatherForDay(REGIONS[regionId],day)].name;
}

export function getConditions(state, regionId = state.regionId) {
  const region = REGIONS[regionId];
  const clock = state.elapsed + START_SECONDS;
  const day = 1 + Math.floor(clock / DAY_SECONDS);
  const minuteOfDay = Math.floor((clock % DAY_SECONDS) * 1440 / DAY_SECONDS);
  const season=getSeason(day);
  const weatherId = weatherForDay(region, day);
  const weather = WEATHER[weatherId];
  const sunlight = Math.cos((minuteOfDay - 840) * Math.PI / 720);
  return {
    day, seasonId:season.id,season:season.name,seasonDay:season.seasonDay,year:season.year, hour: Math.floor(minuteOfDay / 60), minute: minuteOfDay % 60,
    weatherId, weather: weather.name,
    temperature: Math.round(region.baseTemperature + season.temperature + sunlight * 3 + weather.temperatureShift),
    humidity: Math.min(100, Math.round(region.baseHumidity + season.humidity - sunlight * 4 + weather.humidityShift)),
  };
}

