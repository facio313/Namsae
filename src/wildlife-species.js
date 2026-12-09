export const INSECTS={
  meadow:['bee','bee','butterfly','butterfly'],
  coast:['dragonfly','dragonfly','bee','butterfly'],
  highland:['ringlet','ringlet','ringlet','bee'],
};
const names={bee:'꽃벌',butterfly:'흰나비',ringlet:'산그늘나비',dragonfly:'물잠자리',firefly:'반딧불이'};
export const WILDLIFE=Object.fromEntries(Object.entries(names).map(([id,name])=>[id,{
  name,regions:Object.keys(INSECTS).filter(region=>id==='firefly'||INSECTS[region].includes(id)),
}]));
Object.assign(WILDLIFE,{
  'mist-frog':{name:'청개구리',regions:['meadow'],habitatId:'mist',behaviors:['calling','resting']},
  'island-lizard':{name:'바위도마뱀',regions:['coast'],habitatId:'island',behaviors:['basking','resting']},
});
export const WILDLIFE_HABITATS={
  mist:{name:'비안개숲',climate:'습한 대숲 골짜기',tip:'비가 오거나 안개가 낀 날, 샘안 두둑 곁 물가에서 청개구리를 찾아보세요.'},
  island:{name:'검은모래섬',climate:'건조한 화산섬',tip:'맑은 낮에 남쪽 돌담밭 곁 햇볕이 드는 바위를 살펴보세요.'}
};
