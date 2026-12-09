// Waterlogging accumulates in the forest beds over time. The native root
// growth equation and the gardener's measurements share these same rates.
export const MIST_DRAINS={'soft-drain':'살살 흘려보내기',hold:'물 가두기'};
const rootLoss={taro:.36,ginger:.81};
const openSky={rain:.0069,mist:.0021,drying:1};
const reedMat={rain:.00335,mist:.00155,drying:.56};
export const mistCanopyWater=shaded=>shaded?reedMat:openSky;
export const MIST_ROOT_WATCH=90;
export function mistWaterloggingRate(moisture,shade,drain){
  if(moisture>=.89)return shade?.013:.009;
  if(moisture>=.78)return -.002;
  return drain==='soft-drain'?-.014:shade?-.006:-.009;
}
export function mistRootFactor(cropId,waterlogging){
  return 1-(rootLoss[cropId]??0)*waterlogging;
}
export function mistWaterloggingBand(cropId){
  const loss=rootLoss[cropId];
  // The field notebook calls attention to a ten-percent growth loss. The
  // simulation itself continues to change smoothly on both sides of it.
  return [0,loss?Math.floor(10*(100-MIST_ROOT_WATCH)/loss)/10:100];
}
export function readMistRoots(plot,drain,moisture=plot.moisture){
  const current=plot.waterlogging,rate=mistWaterloggingRate(moisture,plot.shade,drain);
  const trend=rate>0&&current<1?'rising':rate<0&&current>0?'recovering':'steady';
  return {waterlogging:100*current,rootGrowth:100*mistRootFactor(plot.cropId,current),drain,drainLabel:MIST_DRAINS[drain],
    trend,trendLabel:trend==='rising'?'늘어나는 중':trend==='recovering'?'회복 중':'유지'};
}
