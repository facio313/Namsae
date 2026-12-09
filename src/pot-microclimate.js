export const POT_EXPOSURES = Object.freeze({
  shade: Object.freeze({
    id: 'shade', name: '갈대발 아래',
    description: '흙이 천천히 마르고 빗물도 일부만 들어와요. 상추와 완두는 반그늘에서 잘 자라요.'
  }),
  open: Object.freeze({
    id: 'open', name: '탁 트인 마당',
    description: '토분에 그날 정원의 볕과 비가 그대로 닿아요.'
  }),
  sun: Object.freeze({
    id: 'sun', name: '볕돌 곁',
    description: '흙이 빨리 말라요. 물기가 충분하면 맑은 날 열매작물이 더 빨리 자라요.'
  })
});

export const POT_SHADE_EDGE=11, POT_SUN_EDGE=13.25;

export function potExposure(x, z) {
  if (z <= POT_SHADE_EDGE) return POT_EXPOSURES.shade;
  if (z >= POT_SUN_EDGE) return POT_EXPOSURES.sun;
  return POT_EXPOSURES.open;
}

const potWater={shade:{rain:.68,drying:.66},open:{rain:1,drying:1},sun:{rain:1,drying:1.25}};
export const potWaterExposure=exposure=>potWater[exposure]??potWater.open;

const shadeCrops = new Set(['lettuce', 'pea']);
const fruitCrops = new Set(['tomato', 'strawberry', 'pumpkin', 'eggplant', 'corn']);

export function potClimateFactors(pot, weatherId) {
  const {id} = potExposure(pot.x, pot.z);
  const precipitation = weatherId === 'rain' || weatherId === 'snow';
  const water=potWaterExposure(id),moisture=precipitation?water.rain:water.drying;
  let growth = 1;
  if (id === 'shade') {
    if (shadeCrops.has(pot.cropId)) growth = 1.12;
    if (fruitCrops.has(pot.cropId)) growth = 0.86;
  } else if (id === 'sun') {
    if (weatherId === 'clear') {
      if (shadeCrops.has(pot.cropId)) growth = 0.92;
      if (fruitCrops.has(pot.cropId)) growth = 1.16;
    }
  }
  return {moisture, growth};
}
