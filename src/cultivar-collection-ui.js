import {CROPS} from './farm.js';
import {getCultivarCollection} from './cultivar-collection.js';
import {activeCultivarSites} from './cultivar-sites.js';
import {compareCultivarSites} from './cultivar-walk.js';
import {cultivarStart} from './cultivar-start.js';
import {trackGardenProject} from './garden-projects.js';
import {escapeText as esc} from './panel-text.js';
import './cultivar-collection.css';

const climates={
  meadow:'온대 숲과 다랑논',coast:'온난한 바닷가',highland:'서늘한 고원',
  island:'건조한 화산섬',mist:'습윤한 대숲 골짜기',
};
const shortName=name=>name.replace(/ 정원$/,'');

function regionButton(region,selected){
  return `<button type="button" data-cmd="cultivar-origin" data-id="${esc(region.id)}" aria-pressed="${selected}" aria-label="${esc(region.name)} · ${region.total}품종 가운데 ${region.grown}품종 수확">
    <strong>${esc(shortName(region.name))}</strong><small>${region.grown} / ${region.total}</small></button>`;
}

function plantingList(sites,context,regions){
  if(!sites.length)return '<h4>현재 재배지</h4><p>지금 심어 둔 포기가 없어요.</p>';
  const names=Object.fromEntries(regions.map(r=>[r.id,shortName(r.name)]));
  const ordered=sites.sort((a,b)=>compareCultivarSites(a,b,context.scene,context.farm?.regionId));
  const buttons=ordered.map(site=>`<button type="button" class="cultivar-site" data-cmd="cultivar-visit" data-id="${esc(site.id)}">
    <span><strong>${esc(names[site.regionId])} · ${esc(site.label)}</strong><small>${esc(site.status)}</small></span><b>걷기</b></button>`);
  const remaining=buttons.length>3?`<details><summary>다른 재배지 ${buttons.length-3}곳</summary>${buttons.slice(3).join('')}</details>`:'';
  return `<h4>현재 재배지 · ${sites.length}곳</h4><div class="cultivar-sites">${buttons.slice(0,3).join('')}${remaining}</div>`;
}

function startGuide(entry,context,hasSite){
  const {steps,seedBook,startSite,walkLabel}=cultivarStart(entry,context);
  const content=steps.map(step=>`<p>${esc(step)}</p>`).join('')+(seedBook?
    `<button type="button" class="action alt" data-cmd="cultivar-seeds" data-id="${esc(entry.id)}">씨앗 수첩에서 이 품종 보기</button>`:'')+(startSite?
    `<button type="button" class="action alt" data-cmd="cultivar-start-walk" data-id="${esc(entry.id)}">${esc(walkLabel)}</button>`:'');
  return hasSite?`<details class="cultivar-start"><summary role="button" tabindex="0">처음 기르는 법</summary>${content}</details>`:
    `<div class="cultivar-start"><h4>처음 기르는 법</h4>${content}</div>`;
}

function specimenChoice(entry,open){
  return `<li class="cultivar-item"><button type="button" class="cultivar-choice" data-cmd="cultivar-detail" data-id="${esc(entry.id)}"
    aria-expanded="${open}" ${open?'aria-controls="cultivar-details"':''}>
    <span class="cultivar-sample"><img src="${esc(entry.art)}" alt="" width="138" height="138"></span>
    <span class="cultivar-caption"><strong>${esc(entry.name)}</strong><small>${esc(entry.kind)} · ${entry.grown?'수확함':'미수확'}</small></span>
  </button></li>`;
}

function specimenPage(entry,context,regions,fromList){
  const sites=activeCultivarSites(context,entry.cropId,entry.varietyId);
  const home=regions.find(r=>r.id===entry.origin);
  const followed=context.prefs?.project==='collection'&&context.prefs?.followCultivar===entry.id;
  return `<article class="cultivar-details" id="cultivar-details" aria-labelledby="cultivar-current">
    ${fromList?'':`<button type="button" class="cultivar-index-back" data-cmd="cultivar-index" data-id="${esc(entry.id)}"><span aria-hidden="true">‹</span> ${esc(shortName(home.name))} 품종 목록</button>`}
    <header class="cultivar-ident"><p>${esc(shortName(home.name))} · ${esc(entry.cropName)} · ${esc(entry.kind)}</p>
      <h3 tabindex="-1" id="cultivar-current">${esc(entry.name)}</h3>
      <button type="button" class="cultivar-follow" data-cmd="cultivar-follow" data-id="${esc(entry.id)}" aria-pressed="${followed}">${followed?'이 품종 추적 해제':'이 품종 추적'}</button>
    </header>
    <div class="cultivar-portrait"><img src="${esc(entry.art)}" alt="" width="240" height="204"></div>
    <section class="cultivar-notes"><h4>돌보는 법</h4><p>${esc(entry.care)}</p>${(Object.hasOwn(CROPS,entry.cropId)||['basil','olive'].includes(entry.cropId))?`<a class="action alt" href="#/plant/${esc(entry.cropId)}?tab=pot">실제 ${esc(entry.cropName)} 화분 기록 열기</a>`:''}</section>
    <section class="cultivar-notes">${plantingList(sites,context,regions)}</section>
    <section class="cultivar-notes"><h4>수확 기록</h4><dl>${entry.records.map(record=>
      `<div><dt>${esc(record.label)}</dt><dd>${record.count}${esc(record.unit)}</dd></div>`).join('')}</dl></section>
    ${startGuide(entry,context,sites.length>0)}</article>`;
}

export function cultivarCollectionPanel(context){
  let origin=null,selected=null,onlyHarvested=false,fromList=false;
  function currentOrigin(regions){
    const native=context.scene?.outdoorKind;
    return regions.find(r=>r.id===native)??regions.find(r=>r.id===context.farm?.regionId)??regions[0];
  }
  function snapshot(){return {origin,selected,onlyHarvested,fromList};}
  function focus(id,saved){
    if(saved){
      ({origin,selected,onlyHarvested,fromList}=saved);return;
    }
    const {regions}=getCultivarCollection(context);
    const entryOrigin=regions.find(r=>r.entries.some(e=>e.id===id));
    origin=(entryOrigin??regions.find(r=>r.id===id)??currentOrigin(regions)).id;
    selected=entryOrigin?id:null;onlyHarvested=false;fromList=false;
  }
  function render(){
    const {regions,total,grown}=getCultivarCollection(context);
    const region=regions.find(r=>r.id===origin)??currentOrigin(regions);
    const entries=region.entries.filter(entry=>!onlyHarvested||entry.grown);
    const trackingAll=context.prefs?.project==='collection'&&!context.prefs.followCultivar;
    const current=entries.find(entry=>entry.id===selected);
    return `<section class="cultivar-collection" data-open="${Boolean(current)}" aria-label="원산지별 품종과 나의 수확 기록">
      <div class="cultivar-total"><span>수확한 품종</span><strong>${grown}<small> / ${total}품종</small></strong>
      <button type="button" class="cultivar-filter cultivar-track" data-cmd="cultivar-track" aria-pressed="${trackingAll}">${trackingAll?'수확 일지 추적 중':'수확 일지 추적'}</button>
      </div>
      <div class="cultivar-origins" role="group" aria-label="품종 원산지">${regions.map(r=>regionButton(r,r.id===region.id)).join('')}</div>
      <div class="cultivar-local"><div><h3>${esc(region.name)}</h3><p>${esc(climates[region.id])}</p></div>
      <button type="button" class="cultivar-filter" data-cmd="cultivar-filter" aria-pressed="${onlyHarvested}">수확한 품종만</button></div>
      ${entries.length?`<div class="cultivar-spread"><ul class="cultivar-list" aria-label="${esc(shortName(region.name))} 품종 목록">${entries.map(entry=>specimenChoice(entry,entry.id===selected)).join('')}</ul>${current?specimenPage(current,context,regions,fromList):''}</div>`:
        '<p class="cultivar-empty" role="status">이 원산지의 품종은 아직 수확 기록이 없어요.</p>'}
      <div class="actions"><button type="button" class="action alt" data-cmd="open-herbarium">수확 표본첩 펼치기</button></div></section>`;
  }
  function handle(cmd,id,{render:refresh,close,showSeeds}){
    if(!['cultivar-origin','cultivar-filter','cultivar-detail','cultivar-index','cultivar-visit','cultivar-start-walk','cultivar-seeds','cultivar-track','cultivar-follow'].includes(cmd))return false;
    if(cmd==='cultivar-track'){
      const trackingAll=context.prefs.project==='collection'&&!context.prefs.followCultivar;
      trackGardenProject(context.prefs,trackingAll?null:'collection');
      context.changed();refresh();return true;
    }
    const {regions}=getCultivarCollection(context);
    const region=regions.find(r=>r.id===origin)??currentOrigin(regions);
    if(cmd==='cultivar-follow'){
      if(id!==selected||!region.entries.some(e=>e.id===id))return true;
      const alreadyFollowing=context.prefs.project==='collection'&&context.prefs.followCultivar===id;
      trackGardenProject(context.prefs,alreadyFollowing?null:'collection',id);
      context.changed();refresh();return true;
    }else if(cmd==='cultivar-seeds'){
      const entry=region.entries.find(e=>e.id===selected&&e.id===id);
      if(entry&&cultivarStart(entry,context).seedBook)showSeeds(entry.cropId,entry.varietyId);
      return true;
    }else if(cmd==='cultivar-start-walk'){
      const entry=region.entries.find(e=>e.id===selected&&e.id===id);
      const site=entry&&cultivarStart(entry,context).startSite;
      if(site){close();context.visitCultivarSite(site,()=>true);}
      return true;
    }else if(cmd==='cultivar-visit'){
      const entry=region.entries.find(e=>e.id===selected);
      if(!entry)return true;
      const locate=()=>activeCultivarSites(context,entry.cropId,entry.varietyId).find(s=>s.id===id);
      const site=locate();
      if(!site){refresh();return true;}
      close();context.visitCultivarSite(site,locate);return true;
    }else if(cmd==='cultivar-origin'){
      if(!regions.some(r=>r.id===id))return true;
      origin=id;selected=null;
    }else if(cmd==='cultivar-filter'){
      onlyHarvested=!onlyHarvested;
      if(onlyHarvested&&!region.entries.some(e=>e.id===selected&&e.grown))selected=null;
    }else{
      if(!region.entries.some(e=>e.id===id&&(!onlyHarvested||e.grown)))return true;
      selected=cmd==='cultivar-index'||selected===id?null:id;fromList=Boolean(selected);
      refresh();
      const target=selected?document.getElementById('cultivar-current'):
        document.querySelector('.cultivar-choice[data-id="'+CSS.escape(id)+'"]');
      target?.focus({preventScroll:true});
      const list=document.querySelector('.cultivar-list');
      if(selected&&list&&getComputedStyle(list).display==='none')target.closest('dialog').scrollTop=0;
      else target?.scrollIntoView({block:'nearest'});
      return true;
    }
    refresh();return true;
  }
  function backStep(){return selected&&fromList?{cmd:'cultivar-index',id:selected,label:'품종 목록으로 돌아가기'}:null;}
  return {focus,snapshot,render,handle,backStep};
}
