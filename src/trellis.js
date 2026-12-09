// Training is per crop. The reusable wooden frame belongs to its raised bed.
export const TRELLIS_PRICE = 9;
export const TRAIN_FROM = .15;
export const TRAIN_UNTIL = .85;

export function climbsTrellis(cropId) {
  return cropId === 'tomato' || cropId === 'pea';
}

export function trellisState(farm, bedIndex, cellIndex) {
  const garden = farm.regions[farm.regionId];
  const cell = garden.beds[bedIndex]?.[cellIndex];
  if (!cell) return null;
  const frame = garden.care?.[bedIndex]?.trellis ?? 'none';
  let next = 'train';
  if (!climbsTrellis(cell.cropId)) next = 'other';
  else if (cell.trained) next = 'tied';
  else if (cell.growth < TRAIN_FROM) next = 'young';
  else if (cell.growth >= TRAIN_UNTIL) next = 'late';
  return {frame,next,tiedCount:garden.beds[bedIndex].filter(c=>c.trained).length};
}

export function tendTrellis(farm, bedIndex, cellIndex, action) {
  const view = trellisState(farm,bedIndex,cellIndex);
  if (!view) return {ok:false,message:'지지대를 놓을 재배상자를 골라 주세요.'};
  const care = farm.regions[farm.regionId].care[bedIndex];
  if (action === 'install' && view.frame === 'none') {
    if (farm.coins < TRELLIS_PRICE) return {ok:false,message:'지지대를 만들 동전이 부족해요.'};
    farm.coins -= TRELLIS_PRICE;
    care.trellis = 'up';
    return {ok:true,message:(bedIndex+1)+'번 재배상자에 덩굴 지지대를 세웠어요.'};
  }
  if (action === 'fold' && view.frame === 'up') {
    if (view.tiedCount) return {ok:false,message:'묶은 작물을 수확한 뒤 지지대를 접을 수 있어요.'};
    care.trellis = 'folded';
    return {ok:true,message:'지지대를 접어서 상자 뒤에 두었어요.'};
  }
  if (action === 'raise' && view.frame === 'folded') {
    care.trellis = 'up';
    return {ok:true,message:'보관한 지지대를 다시 세웠어요.'};
  }
  if (action === 'train' && view.frame === 'up' && view.next === 'train') {
    farm.regions[farm.regionId].beds[bedIndex][cellIndex].trained = true;
    return {ok:true,message:'자라는 줄기를 삼끈으로 묶었어요. 수확물이 하나 더 맺힙니다.'};
  }
  return {ok:false,message:'지지대와 이 칸의 작물 상태를 확인해 주세요.'};
}
