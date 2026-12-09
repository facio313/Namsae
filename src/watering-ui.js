import {escapeText} from './panel-text.js';

const roomMl=plan=>Math.round((1-plan.current)*plan.capacityMl);

export function manualWaterDetails(plan,command,id){
  const max=roomMl(plan);
  return '<details class="manual-water" data-manual-water><summary>직접 급수</summary>'+
    '<label>줄 물 (mL) <input type="number" min="1" max="'+max+'" step="1" inputmode="numeric" required value="'+max+'"></label>'+
    '<p>가득 채우는 양 약 '+max.toLocaleString('ko-KR')+' mL</p>'+
    '<button class="action alt" type="button" data-cmd="'+command+'" data-id="'+id+'">입력한 양 주기</button></details>';
}

export function readManualWater(body,plan){
  const input=body.querySelector('[data-manual-water] input');
  if(!input?.reportValidity())return null;
  const ml=input.valueAsNumber;
  // At the nearest whole mL, fill the final fraction of the reservoir, too.
  return ml===roomMl(plan)?plan.capacityMl:ml;
}

export function waterVisitDetails(key){
  return '<details data-water-visit="'+escapeText(key)+'"><summary>언제 다시 볼까요?</summary><p role="status"></p></details>';
}

export function bindWaterVisits(body,context){
  body.addEventListener('toggle',async event=>{
    const detail=event.target;
    if(!detail.open||!detail.matches('details[data-water-visit]'))return;
    const status=detail.querySelector('[role=status]');
    status.textContent='날씨와 뿌리 수분을 살펴보는 중이에요.';
    try{
      const {forecastWaterVisit}=await import('./water-visit.js');
      if(!detail.isConnected||!detail.open)return;
      const next=forecastWaterVisit(context,detail.dataset.waterVisit);
      if(!next){status.textContent='이 자리에 자라는 작물을 먼저 골라 주세요.';return;}
      const clock=next.day+'일 '+String(next.hour).padStart(2,'0')+':'+String(next.minute).padStart(2,'0');
      const when=next.hours?next.hours+'게임시간 뒤 ('+clock+')':'지금';
      const advice=next.reason==='water'?when+' 뿌리를 확인하세요. 예상 권장량은 '+next.ml.toLocaleString('ko-KR')+' mL예요.':
        next.reason==='harvest'?when+' 수확할 수 있어요.':'앞으로 한 게임일 동안 매시간 확인한 뿌리에는 물이 충분해요.';
      status.textContent=advice+(next.hours?' 지금 상태에서 게임 시간으로 한 시간마다 확인한 예상이에요.':'');
    }catch{status.textContent='예상을 불러오지 못했어요. 닫았다 다시 펼쳐 주세요.';}
  },true);
}
