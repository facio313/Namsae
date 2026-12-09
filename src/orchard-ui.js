import {orchardGraftPanel} from './orchard-graft-ui.js';
import {advanceGrafts,waterOrchardSite} from './orchard-grafts.js';
import {wateringAdvice} from './watering-dose.js';
import {gatherTree} from './harvest-basket.js';
import {REGIONS,getConditions} from './farm.js';
import {SEASONS} from './seasons.js';
import {specimenImage} from './specimen-image.js';
import {FRUIT_TREES, getOrchardTrees, buySapling, plantTree, orchardWateringPlan, pruneTree} from './orchard.js';

function button(text, command, id, disabled=false, secondary=false) {
  return `<button type="button" class="action${secondary?' alt':''}" data-cmd="orchard-${command}" data-id="${id}" ${disabled?'disabled':''}>${text}</button>`;
}

export function orchardPanel(orchard, farm, scene, basket, grafts) {
  const graftPanel=orchardGraftPanel({grafts,orchard,farm,scene,basket});
  let fruitId='plum', varietyId='standard', view='trees';
  function siteCard(tree, index) {
    const nearby = scene.place?.id==='orchard' && scene.place.treeIndex===index;
    const variety = tree ? FRUIT_TREES[tree.fruitId].varieties[tree.varietyId] : null;
    const branch=grafts?.gardens[farm.regionId]?.[index];
    const plan=orchardWateringPlan(farm,farm.regionId,index,orchard.gardens[farm.regionId][index],branch);
    const soil=plan?`<p>${branch?'원줄기·접가지 공동 뿌리':'뿌리 흙'} 적정 ${Math.round(plan.low*100)}~${Math.round(plan.high*100)}% · ${wateringAdvice(plan)}</p>`:'';
    const stats = tree
      ? `<p>${tree.stageName} · 흙 수분 ${Math.round(tree.moisture*100)}% · ${tree.maturity<1?'나무 성장 '+Math.round(tree.maturity*100)+'%':'열매 성장 '+Math.round(tree.ripeness*100)+'%'}</p>`
      : '<p>묘목 한 그루가 뿌리내릴 자리입니다.</p>';
    let actions;
    if (!nearby) {
      actions = button('이 자리로 걷기','walk',index,false,true);
    } else if (tree) {
      const harvest=tree.ripeness<1?'익으면 수확':basket.mode==='store'
        ?'열매 '+tree.fruitCount+'개 바구니에 담기'
        :'열매 '+tree.fruitCount+'개 수확해 판매 · '+tree.fruitCount*tree.unitValue+'동전';
      actions = button(plan.recommendedMl?'권장량 물 주기':'이번 물 건너뛰기','water',index,!plan.recommendedMl,true)
        + button('흠뻑 물 주기','soak',index,tree.moisture>=.98,true)
        + button(tree.pruned?'가지치기 완료':'가지치기','prune',index,!tree.canPrune,true)
        + button(harvest,'harvest',index,tree.ripeness<1);
    } else {
      actions = button(FRUIT_TREES[fruitId].varieties[varietyId].name+' 심기','plant',index,orchard.saplings[fruitId]===0);
    }
    const art=tree?`<img src="${specimenImage(tree.fruitId+'-'+tree.varietyId)}" width="74" height="74" alt="">`:'';
    return `<article class="orchard-site"><header>${art}<div><small>${index+1}번 과수 자리${nearby?' · 현재 위치':''}</small><h4>${variety?.name??'빈 자리'}</h4></div></header>${stats}${soil}<div class="actions">${actions}${nearby&&!tree?button('묘목 고르기','view','saplings',false,true):''}</div>${graftPanel.card(tree,index,nearby)}</article>`;
  }
  function render() {
    const species = FRUIT_TREES[fruitId], variety = species.varieties[varietyId];
    const season = SEASONS.find(s=>s.id===species.peakSeason).name;
    const today = getConditions(farm);
    if(grafts)advanceGrafts(grafts,orchard,farm);
    const trees = getOrchardTrees(orchard,farm);
    const planted=trees.filter(Boolean).length;
    const plots=trees.map(tree=>tree
      ? `<i class="orchard-profile" data-stage="${tree.stage}" style="--tree-scale:${(.56+.44*tree.maturity).toFixed(2)}"></i>`
      : '<i class="orchard-empty"></i>').join('');
    const stock = Object.values(FRUIT_TREES).map(s=>
      `<button class="chip ${s.id===fruitId?'active':''}" aria-pressed="${s.id===fruitId}" data-cmd="orchard-species" data-id="${s.id}">${s.name} · ${orchard.saplings[s.id]}그루</button>`).join('');
    const varieties = Object.values(species.varieties).map(v=>
      `<button type="button" class="orchard-variety"
        aria-pressed="${v.id===varietyId}" data-cmd="orchard-variety" data-id="${v.id}">
        <img class="specimen-art" src="${specimenImage(fruitId+'-'+v.id)}" alt="" width="77" height="77"><strong>${v.name}</strong></button>`).join('');
    const switcher=[['trees','과수 자리'],['saplings','묘목 고르기']].map(([id,label])=>
      `<button type="button" data-cmd="orchard-view" data-id="${id}" aria-pressed="${view===id}">${label}</button>`).join('');
    return `<section class="orchard-ledger" data-view="${view}" data-season="${today.seasonId}">
      <header class="orchard-cover"><div><h3>${REGIONS[farm.regionId].name} 과수원</h3>
        <p>${today.season} · 자라는 나무 ${planted}그루 · 빈 자리 ${trees.length-planted}곳</p></div>
        <span class="orchard-profile-row" aria-hidden="true">${plots}</span></header>
      <div class="orchard-switch" role="group" aria-label="과수원에서 할 일">${switcher}</div>
      <div class="orchard-spread"><section class="orchard-trees"><h3>과수 자리</h3>
      ${graftPanel.top()}${trees.map(siteCard).join('')}
      <details class="orchard-guide"><summary>가지치기와 접붙이기</summary><p>열매를 딴 나무에는 새 꽃이 핍니다. 열매가 맺히기 전에 가지를 다듬으면 다음 수확이 한 개 늘어요.
      같은 과일의 다른 품종에서 눈가지를 받아 붙이면 한 나무에서 두 품종을 딸 수 있습니다.</p></details></section>
      <section class="orchard-stock"><h3>묘목 고르기</h3><div class="orchard-species" role="group" aria-label="묘목 종류">${stock}</div>
      <div class="orchard-varieties" role="group" aria-label="묘목 품종">${varieties}</div>
      <dl class="orchard-facts"><div><dt>어울리는 기후</dt><dd>${REGIONS[species.regionId].name}</dd></div><div><dt>제철</dt><dd>${season}</dd></div>
      <div><dt>한 번 수확</dt><dd>${variety.fruitCount}개</dd></div><div><dt>열매 한 개</dt><dd>${variety.unitValue}동전</dd></div></dl>
      <div class="orchard-purchase"><strong>${species.name} 묘목 ${orchard.saplings[fruitId]}그루</strong><small>이 품종 누적 수확 ${orchard.harvests[fruitId][varietyId]}개</small>
      ${button(species.saplingPrice+'동전 · 묘목 받기','buy',fruitId+'-'+orchard.purchaseRevision,farm.coins<species.saplingPrice)}
      ${orchard.saplings[fruitId]>0?button('심을 자리 보기','view','trees',false,true):''}</div></section></div></section>`;
  }
  function handle(cmd,id,{walk,changed,refresh,hint}) {
    if(graftPanel.handle(cmd,id,{changed,refresh,hint}))return true;
    if (!cmd?.startsWith('orchard-')) return false;
    const action = cmd.slice(8);
    let result;
    if(action==='view'&&['trees','saplings'].includes(id))view=id;
    else if (action==='species' && Object.hasOwn(FRUIT_TREES,id)) { fruitId=id; varietyId='standard'; }
    else if (action==='variety' && Object.hasOwn(FRUIT_TREES[fruitId].varieties,id)) varietyId=id;
    else if (action==='buy') {
      const [species,revision]=id.split('-');
      result=buySapling(orchard,farm,species,Number(revision));
    } else {
      const slot=Number(id);
      if (slot!==0 && slot!==1) return true;
      if (action==='walk') {walk(scene.orchardSpots[slot]);return true;}
      if (scene.place?.id!=='orchard'||scene.place.treeIndex!==slot) {
        hint('먼저 이 과수 자리 가까이로 걸어가 주세요.');return true;
      }
      if (action==='plant') result=plantTree(orchard,farm,slot,fruitId,varietyId);
      if (action==='water'||action==='soak') result=waterOrchardSite(grafts,orchard,farm,slot,action==='soak'?'full':'recommended');
      if (action==='prune') result=pruneTree(orchard,farm,slot);
      if (action==='harvest') result=gatherTree(basket,orchard,farm,slot);
      if (result?.ok) scene.chore('orchard-'+(action==='soak'?'water':action),{slot});
    }
    if (result?.ok) changed('orchard',action==='soak'?'water':action);
    refresh();
    if (result) hint(result.message);
    return true;
  }
  return {render,handle,reset(){graftPanel.reset();view='trees';}};
}
