import {CROPS,REGIONS} from './farm.js';
import {TRAIL_SPECS} from './trail-world-paths.js';
import {specimenImage} from './specimen-image.js';
import {LIFT_LIMIT,NURSERY_GROWTH,liftReason,liftSeedling,nurseryOffer,plantSeedling,receiveSeedling,transplantAt} from './transplant.js';

const name=p=>CROPS[p.cropId].varieties[p.varietyId].name;
const percent=value=>Math.floor(value*100+.0000001)+'%';
function button(command,id,text,disabled=false) {
  return `<button type="button" class="action alt" data-cmd="transplant-${command}" data-id="${id}" ${disabled?'disabled':''}>${text}</button>`;
}
function route(p) {
  const last=p.trails.length?' · 걸어온 길 '+p.trails.map(id=>TRAIL_SPECS[id].name).join(' → '):'';
  return REGIONS[p.originRegion].name+(p.source==='nursery'?' 나눔터':p.source==='tray'?' 오두막 육묘상자':p.source==='runner'?' 딸기 번식 화분':' 텃밭')+' 출신'+last;
}
function sample(p) {
  const id=p.cropId+(p.varietyId==='heirloom'?'-heirloom':'');
  return `<div class="entry"><img class="note-pic" alt="" width="48" height="48" src="${specimenImage(id)}">
    <div class="entry-body"><strong>${name(p)}</strong><small>성장 ${percent(p.growth)} · ${route(p)}</small></div></div>`;
}

export function transplantPanel(state,farm,borders) {
  function bed(b,c) {
    const cell=farm.regions[farm.regionId].beds[b]?.[c];
    if(!cell)return '';
    const key=b+':'+c,record=transplantAt(state,farm,b,c);
    const history=record?`<p>${route(record)}. 이 칸에 옮겨 심을 때 성장 ${percent(record.growth)}였어요.</p>`:'';
    if(!cell.cropId){
      if(!state.held)return '';
      return `<section class="specimen"><h3>운반 화분에서 옮겨 심기</h3>${sample(state.held)}
        <p>이 칸의 흙 수분 ${Math.round(cell.moisture*100)}%에서 성장을 이어갑니다.</p>
        ${button('plant',key,(b+1)+'번 밭 '+(c+1)+'번 칸에 심기')}</section>`;
    }
    const reason=liftReason(cell),busy=state.held?'먼저 운반 화분의 포기를 빈 칸에 심어 주세요.':'';
    if(!record&&cell.growth>=LIFT_LIMIT&&!cell.trained&&!cell.crossed)return '';
    return `<section class="specimen"><h3>분갈이</h3>${history}
      <p>${reason||busy||'어린 포기를 흙에서 떠서 다른 정원의 빈 칸에도 옮겨 심을 수 있어요. 화분을 들고 있는 동안 성장을 쉽니다.'}</p>
      ${!reason&&!busy?button('lift',key,name(cell)+' 포기 들어 올리기'):''}</section>`;
  }
  function nursery(placeId) {
    const offer=nurseryOffer(state,farm,placeId);
    if(!offer)return '';
    const crop=CROPS[offer.cropId];
    return `<section class="specimen"><h3>오늘의 나눔 모종</h3><p>${crop.varieties.standard.name} 어린 포기 · 성장 ${percent(NURSERY_GROWTH)}.
      세 정원을 통틀어 정원 날짜마다 한 포기를 받아 직접 옮겨 심을 수 있어요.</p>
      ${offer.reason?`<small class="sub">${offer.reason}</small>`:button('receive',placeId,'운반 화분에 한 포기 받기')}</section>`;
  }
  function summary() {
    return state.held?`<section class="specimen"><h3>운반 중인 포기</h3>${sample(state.held)}
      <p>성장이 잠시 멈췄어요. 심을 빈 칸 가까이에서 ‘살펴보기’를 여세요.</p></section>`:'';
  }
  function history() {
    const entries=Object.values(state.ledger).sort((a,b)=>b.lastDay-a.lastDay);
    if(!entries.length)return '';
    const rows=entries.map(r=>`<div class="entry"><div class="entry-body"><strong>${REGIONS[r.originRegion].name} → ${REGIONS[r.destinationRegion].name}</strong>
      <small>첫 수확 ${r.firstDay}일차 · 최근 ${r.lastDay}일차 ${name(r)}</small>
      ${r.trails.length?`<small>걸어온 길 · ${r.trails.map(id=>TRAIL_SPECS[id].name).join(' · ')}</small>`:''}</div><b>${r.count}회</b></div>`).join('');
    return `<section class="specimen"><h3>다른 기후에서 거둔 포기</h3>${rows}</section>`;
  }
  function handle(cmd,id,ctx) {
    if(!cmd?.startsWith('transplant-'))return false;
    let answer,ticket;
    if(cmd==='transplant-receive'&&ctx.placeId===id)answer=receiveSeedling(state,farm,id);
    if((cmd==='transplant-lift'||cmd==='transplant-plant')&&ctx.bed&&id===ctx.bed.b+':'+ctx.bed.c){
      const {b,c}=ctx.bed;
      if(cmd==='transplant-plant'&&ctx.blocked?.(b)){ctx.hint('풋거름을 흙에 돌려준 뒤 모종을 심어 주세요.');return true;}
      ticket=ctx.beforeWork?.(cmd==='transplant-lift'?'lift':'transplant',b,c);
      answer=cmd==='transplant-lift'?liftSeedling(state,farm,borders,b,c):plantSeedling(state,farm,borders,b,c);
    }
    if(!answer)return true;
    if(answer.ok){if(ticket)ctx.finishWork?.(ticket,answer);ctx.changed('transplant',cmd.slice(11));}
    ctx.refresh();
    if(answer.ok&&cmd!=='transplant-receive')ctx.worked?.(cmd.slice(11),ctx.bed.b,ctx.bed.c);
    ctx.hint(answer.message);return true;
  }
  return {bed,nursery,summary,history,handle};
}
