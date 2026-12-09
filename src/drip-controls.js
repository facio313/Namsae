import {DRIP_PRICE,DRIP_BRANCH_PRICE,DRIP_INTERVAL} from './irrigation.js';
import {SITES} from './homestead.js';
import {CROPS} from './farm.js';
import {COVER_SPECIES,coverBlocksPlanting} from './cover-crops.js';

function bedName(farm,cover,b){
  if(coverBlocksPlanting(cover,farm.regionId,b))return COVER_SPECIES[cover.gardens[farm.regionId][b].species].name+' 풋거름';
  const names=[...new Set(farm.regions[farm.regionId].beds[b].map(cell=>CROPS[cell.cropId]?.name).filter(Boolean))];
  if(!names.length)return '빈 상자';
  return names.length===1?names[0]:names[0]+' 외 '+(names.length-1)+'종';
}

export function dripControls(irrigation,farm,siteId,cover){
  const network=irrigation.gardens[farm.regionId],here=network.siteId===siteId;
  const source=SITES.find(s=>s.id===network.siteId);
  function outletRow(branch){
    const line=branch?network.branch:network,other=branch?network:network.branch;
    const label=branch?'분기 점적관':'기본 점적관',price=branch?DRIP_BRANCH_PRICE:DRIP_PRICE;
    const cmd=branch?'fixture-drip-branch':'fixture-drip';
    const purchase=!line?.owned;
    let status=purchase?'설치할 상자를 고르세요.':line.bed===null?'연결할 상자를 고르세요.':
      (line.bed+1)+'번 상자 · '+bedName(farm,cover,line.bed)+' · 밸브 '+(line.enabled?'열림':'잠김');
    if(line?.lastPulse!=null){
      const ago=farm.elapsed-line.lastPulse;
      status+=' · '+(ago===0?'방금':ago+'게임초 전')+' '+(line.lastMl==null?'급수':line.lastMl===0?'1 mL 미만 공급':line.lastMl.toLocaleString('ko-KR')+' mL 공급');
    }
    if(line?.pulses)status+=' · 누적 '+line.pulses.toLocaleString('ko-KR')+'회';
    const choices=[0,1,2,3].map(b=>{
      const active=here&&line?.enabled&&line.bed===b;
      const disabled=active||other?.bed===b||purchase&&farm.coins<price;
      const bed=(b+1)+'번',verb=active?'연결 중':purchase?'설치':'연결';
      return `<button type="button" class="action alt" data-cmd="${cmd}" data-id="${b}" aria-label="${label} ${bed} 상자에 ${verb} · ${bedName(farm,cover,b)}" ${disabled?'disabled':''}>${bed} ${verb}</button>`;
    }).join('');
    const valve=here&&line?.enabled?`<button type="button" class="action alt" data-cmd="${cmd}-pause">${branch?'분기':'기본'} 밸브 잠그기</button>`:'';
    return `<h4>${label}${purchase?' · '+price+'동전':''}</h4><small class="sub">${status}</small><div class="actions">${choices}${valve}</div>`;
  }
  const location=source&&!here?`<p>지금은 ${source.name} 빗물통에 연결되어 있어요. 이곳에서 상자를 고르면 연결한 점적관을 함께 옮깁니다.</p>`:'';
  return `<section class="specimen"><h3>빗물 점적관</h3><p>${DRIP_INTERVAL}게임초마다 마른 뿌리에 물을 보냅니다. 두 상자를 연결하면 부족한 물의 양에 따라 같은 통의 빗물을 나눕니다.</p>${location}${outletRow(false)}${here?outletRow(true):''}</section>`;
}
