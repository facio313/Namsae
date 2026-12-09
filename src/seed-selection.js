// These are fictional garden cultivars. A marked parent retains its seed
// selection when the donor is picked or the gardener travels to another region.
export const HEIRLOOMS = {
  pea:{regionId:'meadow',name:'자주꼬투리완두',english:'Amethyst Pod',season:'spring',seasonName:'봄',growSeconds:88,value:7},
  tomato:{regionId:'coast',name:'금빛방울토마토',english:'Golden Lantern',season:'summer',seasonName:'여름',growSeconds:118,value:9},
  pumpkin:{regionId:'highland',name:'푸른별단호박',english:'Blue Ridge',season:'autumn',seasonName:'가을',growSeconds:137,value:12},
};
export const CROSS_FROM = .30;
export const CROSS_UNTIL = .85;
export const LOCAL_SEASON_BONUS = 1.4;
export function cultivarSeasonFactor(cropId,varietyId,regionId,seasonId) {
  const entry=HEIRLOOMS[cropId];
  return varietyId==='heirloom' && entry?.regionId===regionId && entry.season===seasonId ? LOCAL_SEASON_BONUS : 1;
}
const parentKind = v => v === 'standard' || v === 'early';
const flowering = c => c.growth >= CROSS_FROM && c.growth < CROSS_UNTIL;

export function selectionAt(farm,b,c) {
  const bed=farm.regions[farm.regionId].beds[b];
  const cell=bed?.[c];
  const entry=cell && HEIRLOOMS[cell.cropId];
  if (!entry) return null;
  const base={entry,donors:[]};
  if (farm.bred?.[cell.cropId]) return {...base,stage:'collected'};
  if (cell.crossed) return {...base,stage:'marked'};
  if (entry.regionId!==farm.regionId) return {...base,stage:'away'};
  if (!parentKind(cell.varietyId) || !flowering(cell)) return {...base,stage:cell.growth<CROSS_FROM?'young':'late'};
  const donors=bed.flatMap((d,i)=>d.cropId===cell.cropId && parentKind(d.varietyId) &&
    d.varietyId!==cell.varietyId && flowering(d) ? [i] : []);
  return {entry,donors,stage:donors.length?'ready':'waiting'};
}

export function crossFlowers(farm,b,c,donor) {
  const view=selectionAt(farm,b,c);
  if (view?.stage!=='ready' || !view.donors.includes(donor))
    return {ok:false,message:'같은 상자에서 꽃이 피는 다른 품종을 골라 주세요.'};
  farm.regions[farm.regionId].beds[b][c].crossed=true;
  return {ok:true,message:(donor+1)+'번 칸의 꽃가루를 나누고 이 포기에 표식을 달았어요. 다 익으면 수확하세요.'};
}

export function collectSelection(farm,cell) {
  if (!cell.crossed) return false;
  delete cell.crossed;
  if (farm.bred?.[cell.cropId]) return false;
  (farm.bred??={})[cell.cropId]=true;
  return true;
}

export function varietyLabel(id) {
  return id==='heirloom'?'육성 품종':id==='early'?'조생 품종':'기본 품종';
}
