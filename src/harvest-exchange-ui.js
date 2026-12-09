import {REGIONS} from './farm.js';
import {KEEPERS} from './keepers.js';
import {exchangeView,deliverHarvestExchange,donatedCultivars} from './harvest-exchange.js';
import {produceArt} from './basket-ui.js';
import {escapeText as esc} from './panel-text.js';
import './harvest-exchange.css';

const names={meadow:'이슬골',coast:'파도곶',highland:'구름재',island:'검은모래섬',mist:'비안개숲'};

export function harvestExchangePanel(context){
  const {harvestExchange:state,basket,farm,scene}=context;
  let choices={},offer=null,draftYear=null;
  const view=()=>exchangeView(state,basket,farm,choices);
  function reset(){
    const year=view().year;
    if(draftYear!==year)choices={};
    draftYear=year;offer=null;
  }
  function nearby(){
    if(scene.building||scene.trail||!scene.nearbyKeeper)return null;
    return {regionId:farm.regionId,id:'keeper',personId:farm.regionId};
  }
  function link(){
    const v=view();
    if(v.locked)return '';
    const stock=v.rows.filter(row=>row.options.length>0).length;
    return `<article class="entry"><div class="entry-body"><strong>다섯 정원 나눔상</strong>
      <small>${v.year}년차 · ${v.claimed?'올해 나눔 완료':'원산지 '+stock+' / 5곳 준비'}</small></div>
      <button type="button" class="action alt" data-cmd="open-exchange">${v.claimed?'기록 열기':'나눔상 준비'}</button></article>`;
  }
  function rowCard(row){
    const item=row.options.find(item=>item.id===row.selected);
    const [crop,v]=item?.id.split('/')??[];
    const image=item?`<img src="${esc(produceArt(crop,v))}" alt="" width="44" height="44">`:'';
    const label=`<strong>${esc(names[row.origin])}</strong>`;
    if(!item&&!row.options.length)return `<li class="exchange-row exchange-empty">${label}<span>바구니에 없음</span>
      <button type="button" class="chip" data-cmd="exchange-catalog" data-id="${row.origin}">품종 보기</button></li>`;
    const options=row.options.map(o=>`<option value="${esc(o.id)}"${o.id===row.selected?' selected':''}>${esc(o.name)} · 보유 ${o.count}개 · ${o.value}동전</option>`).join('');
    return `<li class="exchange-row">${label}<div class="exchange-choice">${image}<select data-cmd="exchange-choice" data-id="${row.origin}" aria-label="${esc(names[row.origin])}에서 나눌 품종">
      ${!item?'<option selected value="">나눌 품종 선택</option>':''}${options}</select></div></li>`;
  }
  function keepsakes(){
    const items=Object.keys(REGIONS).map(id=>[id,state.awards?.[id]]).filter(([,a])=>a);
    if(!items.length)return '';
    return '<section class="specimen exchange-awards"><h3>오두막의 화환</h3>'+items.map(([r,a])=>{
      const specimens=donatedCultivars(a);
      return `<div><strong>${esc(REGIONS[r].name)} · ${a.year}년차</strong><small>${specimens.map(esc).join(' · ')}</small></div>`;
    }).join('')+'</section>';
  }
  function render(){
    const v=view(),host=nearby();
    if(v.locked)return '<p>이 나눔 기록은 더 새로운 남새에서 열 수 있어요.</p>';
    if(v.claimed){
      offer=null;
      return `<section class="specimen"><h3>${v.year}년차의 나눔을 마쳤어요</h3>
        <p>지금까지 ${state.total}번 나눴습니다. 다음 해에 다시 다섯 원산지의 수확물을 모을 수 있어요.</p></section>${keepsakes()}`;
    }
    offer={year:v.year,revision:v.basketRevision,choices:Object.fromEntries(v.rows.map(r=>[r.origin,r.selected]))};
    const count=v.rows.filter(r=>r.selected).length;
    const receiver=host?KEEPERS[farm.regionId].name:'본토 정원지기';
    const action=host?`<button type="button" class="action" data-cmd="exchange-give" data-id="${v.year}/${v.basketRevision}" ${v.ready?'':'disabled'}>${receiver}에게 5개 건네기</button>`:
      '<button type="button" class="action alt" data-cmd="exchange-walk">정원지기 만나러 가기</button>';
    return `<section class="exchange-sheet"><header class="exchange-intro"><p class="exchange-season">${v.year}년차 나눔</p>
      <div class="exchange-count"><strong>${count}<small> / 5곳</small></strong><span>준비한 원산지</span></div>
      <p>각 지역에서 기른 수확물을 한 개씩 골라 정원지기에게 건네세요.</p>
      <details class="exchange-terms"><summary>나눔 보상</summary>
        <p>한 해에 한 번 수확물 값과 사례금 ${v.premium}동전을 받습니다. 그 정원에서 처음 나누면 오두막에 다섯 작물 화환이 걸려요.</p></details></header>
      <div class="exchange-order"><ul class="exchange-rows" aria-label="원산지별로 나눌 수확물">${v.rows.map(rowCard).join('')}</ul>
      ${v.ready?`<div class="exchange-total"><span>수확물 값 + 사례금</span><strong>${v.coins-v.premium} + ${v.premium} = ${v.coins}동전</strong></div>`:''}
      <div class="actions">${action}</div></div>${keepsakes()}</section>`;
  }
  function choose(origin,id){
    const row=view().rows.find(row=>row.origin===origin);
    if(!row?.options.some(option=>option.id===id))return false;
    choices={...choices,[origin]:id};return true;
  }
  function give(id){
    const host=nearby();
    if(!offer||id!==offer.year+'/'+offer.revision||!host){context.hint('현재 정원지기와 나눌 품종을 확인해 주세요.');return;}
    const receipt=deliverHarvestExchange(state,basket,farm,offer.choices,offer.year,offer.revision,host);
    if(receipt.ok){offer=null;context.changed();}
    context.hint(receipt.message);
  }
  return {reset,link,render,choose,give};
}
