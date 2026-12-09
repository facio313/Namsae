import {TRELLIS_PRICE,trellisState} from './trellis.js';

const reasons = {
  other:'토마토나 완두를 심고 줄기가 자라면 삼끈으로 묶어 주세요.',
  young:'줄기가 아직 여려요. 성장 15%부터 묶을 수 있습니다.',
  late:'이 작물은 줄기를 묶는 시기가 지났어요. 다음에 심은 모종이 자랄 때 묶어 주세요.',
  tied:'삼끈으로 받친 줄기에서 수확물이 하나 더 맺힙니다.',
  train:'줄기를 느슨하게 묶으면 이 작물의 수확물이 하나 늘어납니다.'
};

export function trellisCard(farm,b,c) {
  const state = trellisState(farm,b,c);
  const button = (id,label,disabled=false)=>'<button class="action alt" data-cmd="trellis" data-id="'+id+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
  let note,actions;
  if (state.frame === 'none') {
    note = '상자에 나무 지지대를 세워 토마토와 완두를 기르세요. 성장 15%부터 85% 전에 줄기를 묶으면 이 칸에서 수확물이 하나 더 나옵니다.';
    actions = button('install',TRELLIS_PRICE+'동전 · 지지대 만들기',farm.coins<TRELLIS_PRICE);
  } else if (state.frame === 'folded') {
    note = '접어 둔 나무 지지대를 언제든 다시 세울 수 있어요.';
    actions = button('raise','다시 세우기');
  } else {
    note = reasons[state.next]+' 이 상자에 묶은 작물 '+state.tiedCount+'주.';
    actions = (state.next==='train'?button('train','이 줄기 묶기'):'')+
      button('fold','지지대 접기',state.tiedCount>0);
  }
  return '<section class="specimen"><h3>덩굴 지지대</h3><p>'+note+'</p><div class="actions">'+actions+'</div></section>';
}
