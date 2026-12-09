import {CROPS,REGIONS} from './farm.js';
import {selectionAt} from './seed-selection.js';

export function selectionCard(farm,b,c) {
  const info=selectionAt(farm,b,c);
  if (!info) return '';
  const {entry,stage,donors}=info, region=REGIONS[entry.regionId].name;
  if (stage==='collected')return '<section class="specimen"><strong>육성 기록 · '+entry.name+'</strong><p>씨앗 수첩에서 이 품종을 골라 심을 수 있습니다.</p></section>';
  const states={
    marked:'이 포기에 꽃가루를 나누고 표식을 달아 두었습니다. 익은 뒤 수확하면 새 품종이 씨앗 수첩에 등록됩니다.',
    away:region+'에서 기본·조생 품종을 한 상자에 길러 보세요.',
    young:'이 포기는 아직 어려요. 성장 30%부터 85% 전까지 다른 품종과 꽃가루를 나눌 수 있습니다.',
    late:'꽃가루를 나눌 시기가 지났어요. 다음에 기본·조생 두 품종을 같은 상자에 함께 심어 보세요.',
    waiting:'같은 상자에 다른 품종의 꽃이 필요해요. 기본·조생 두 포기의 성장이 모두 30% 이상 85% 미만일 때 꽃가루를 나눌 수 있습니다.',
    ready:'이 포기에 받을 꽃가루를 고르세요. 표식을 단 포기를 다 익혀 수확하면 새 품종을 기를 수 있습니다.',
  };
  const buttons=donors.map(d=>{
    const donor=farm.regions[farm.regionId].beds[b][d];
    return '<button class="action alt" data-cmd="cross-flowers" data-id="'+d+'">'+(d+1)+'번 '+CROPS[donor.cropId].varieties[donor.varietyId].name+' 꽃가루 나누기</button>';
  }).join('');
  return '<section class="specimen"><h3>'+entry.name+' 육성</h3><p>'+states[stage]+'</p>'+(buttons?'<div class="actions">'+buttons+'</div>':'')+'</section>';
}
