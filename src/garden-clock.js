import {advanceFarmWithBorders} from './flower-borders.js';
import {advanceCoverCrops} from './cover-crops.js';
import {fillBarrels} from './homestead.js';
import {applyDrip,DRIP_INTERVAL,hasGrowingDripBed} from './irrigation.js';

/** Advance plants and rainfall to each scheduled drip, including during sleep. */
export function advanceGarden(farm,borders,home,irrigation,seconds,cover){
  if(!Number.isFinite(seconds)||seconds<=0||!Number.isSafeInteger(farm.elapsed+Math.ceil(seconds)))return;
  let left=seconds;
  while(left>0){
    const running=hasGrowingDripBed(irrigation,home,farm,cover);
    const untilDrip=DRIP_INTERVAL-farm.elapsed%DRIP_INTERVAL-farm.fraction;
    const step=running?Math.min(left,untilDrip):left;
    const before=farm.elapsed,beforeFraction=farm.fraction;
    advanceFarmWithBorders(borders,farm,step);
    if(step<=0||(farm.elapsed===before&&farm.fraction===beforeFraction))return;
    if(cover?.version===1&&!cover.readOnly&&cover.elapsed!==farm.elapsed)advanceCoverCrops(cover,farm);
    fillBarrels(home,before,farm.elapsed);
    if(running&&farm.elapsed>before&&farm.elapsed%DRIP_INTERVAL===0)applyDrip(irrigation,home,farm,cover);
    left-=step;
  }
}
