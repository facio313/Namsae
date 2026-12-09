import {
  ArrowLeft,ArrowRight,ArrowUp,BookOpen,Brush,Bug,Check,ChevronDown,ChevronLeft,ChevronRight,ChevronUp,ClipboardList,
  CloudRain,Coins,Crosshair,Droplet,Droplets,Fan,FlaskConical,Flower2,Focus,Grid2X2,Hand,
  Layers,Leaf,Minus,MousePointer2,Pipette,Plus,RotateCcw,Scissors,Shovel,Sprout,
  Sun,Waves,Wind,X,createIcons,
} from 'lucide';
import {escapeText as safe} from './panel-text.js';
import {CARE_TIERS} from './plant-care-catalog.js';
import {localSurfaceMoisture,readingAtSoilDepth} from './plant-care-water.js';
import {BED_SURFACE_POINTS} from './soil-water-spots.js';
import {bedOffsetLabel} from './care-soil-position.js';
import {CARE_TABS,careGroup,changeRow,changedReadings,doseOptions,firstMetric,gauge,glyph,matchesSite,
  measure,measureRange,readingLabel,soilLayers,waterTransit,readStatus,targetTitle,targetUnit,toolGlyph} from './plant-care-display.js';
import {applicationFootprint,climateContext,diagnosis,groundPrecipitation,islandWaterContext,mistRootContext,nativeAmendment,nutrientResponse,perPlantResult,rankedReadings,scopeControl,sharedChanges,sharedWaterLabel,travelCaseContext} from './plant-care-inspection.js';
import {specimenImage} from './specimen-image.js';
import {careOverview,careSpecimenKey,overviewGrowthLabel} from './plant-care-overview.js';
import {windControl} from './plant-care-wind-ui.js';
import {bloomLabel,flowerObservation} from './plant-care-pollination-ui.js';
import {propagationObservation} from './plant-care-propagation-ui.js';
import {WIND_SIDES} from './garden-wind.js';
import {readingPlantKey} from './care-observations.js';
import {createFieldSampler,surfaceMap,syncSurfaceMap,surfaceReceiptMap} from './plant-care-sampling.js';
import {candidatePanel,nextGridCell,plantingGrid} from './plant-care-selection-ui.js';
import {createForecastPanel} from './plant-care-forecast-ui.js';
import {acceptsToolHit,bindCareControlHold,bindCareStage,gestureHint,guardClosingKey,toolPartHint} from './plant-care-input.js';
import {createOrganWorkbench} from './plant-organ-workbench.js';
import './plant-care-ui.css';

const icons={ArrowLeft,ArrowRight,ArrowUp,BookOpen,Brush,Bug,Check,ChevronDown,ChevronLeft,ChevronRight,ChevronUp,ClipboardList,
  CloudRain,Coins,Crosshair,Droplet,Droplets,Fan,FlaskConical,Flower2,Focus,Grid2X2,Hand,Layers,Leaf,
  Minus,MousePointer2,Pipette,Plus,RotateCcw,Scissors,Shovel,Sprout,Sun,Waves,Wind,X};
const makeIcons=root=>createIcons({root,icons,nameAttr:'data-care-icon'});
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const rectOf=el=>{const r=el.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};};
const actionButton=(cmd,label,icon,attrs='')=>`<button type="button" data-care="${cmd}" aria-label="${safe(label)}" title="${safe(label)}" ${attrs}>${glyph(icon)}</button>`;

let instance=0;

function bindCareSheetGrip(book,grip,options){
  let drag=null,lastDragEnd=-Infinity;
  function clearDrag(){
    drag=null;book.removeAttribute('data-dragging');book.style.removeProperty('--care-drag-height');
  }
  function setTall(tall){
    clearDrag();book.dataset.tall=String(tall);grip.setAttribute('aria-pressed',String(tall));
    grip.title=(tall?'기본 높이로 줄이기':'도구판 넓게 보기')+' · 위아래로 끌어서도 조절할 수 있습니다.';
  }
  grip.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    drag={id:e.pointerId,y:e.clientY,height:book.getBoundingClientRect().height};
    grip.setPointerCapture(e.pointerId);
  },options);
  grip.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId||Math.abs(e.clientY-drag.y)<5)return;
    const height=clamp(drag.height+drag.y-e.clientY,130,book.closest('dialog').clientHeight-130);
    book.style.setProperty('--care-drag-height',height+'px');book.setAttribute('data-dragging','');
  },options);
  grip.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    const distance=drag.y-e.clientY;
    if(Math.abs(distance)>=18){lastDragEnd=e.timeStamp;setTall(distance>0);}else clearDrag();
  },options);
  for(const event of ['pointercancel','lostpointercapture']){
    grip.addEventListener(event,e=>{if(drag?.id===e.pointerId)clearDrag();},options);
  }
  grip.addEventListener('click',e=>{
    e.stopPropagation();
    if(!e.detail||e.timeStamp-lastDragEnd>450)setTall(book.dataset.tall!=='true');
  },options);
  return setTall;
}

export function setupPlantCareUI(handlers){
  const id='plant-care-'+(++instance),dialog=document.createElement('dialog');
  dialog.className='plant-care';dialog.setAttribute('aria-labelledby',id+'-title');
  dialog.innerHTML=`<section class="care-stage-column" aria-label="확대한 재배지">
    <div class="care-stage-top">
      <button class="care-back" data-care="close" type="button" title="정원으로 돌아가기 (Esc)">${glyph('arrow-left')}<span>정원으로</span></button>
      <button class="care-macro-launch" data-care="organs" type="button" title="잎과 가지를 확대해 살피고 손질하기">${glyph('scissors')}<span>잎·가지 확대</span></button>
      <button class="care-scope-toggle" data-care="scope" type="button" aria-expanded="false" aria-controls="${id}-scope">${glyph('grid-2-x-2')}<span></span>${glyph('chevron-down')}</button>
    </div>
    <div class="care-scope" id="${id}-scope" role="region" aria-label="관리할 식물 선택" hidden></div>
    <div class="care-stage" tabindex="0" role="group" aria-label="확대한 식물. 누르면 선택하고 드래그로 회전합니다. 방향키로 회전, 더하기와 빼기로 확대와 축소가 가능합니다." aria-describedby="${id}-gesture" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home Enter Space">
      <span class="care-north" role="img" hidden>${glyph('arrow-up')}<span aria-hidden="true">북</span></span>
      <div class="care-drag-box" hidden></div><div class="care-field-tip" aria-hidden="true" hidden></div>
    </div>
    <div class="care-stage-bottom"><button type="button" class="care-gesture-toggle" data-care="gesture-help" aria-label="재배지 조작 안내" aria-expanded="false" aria-controls="${id}-gesture">${glyph('hand')} 조작</button><p class="care-gesture" id="${id}-gesture"></p><div class="care-camera" role="group" aria-label="카메라">
      ${actionButton('far','축소','minus')}${actionButton('near','확대','plus')}${actionButton('center','선택한 식물 전체 보기','focus')}
    </div></div>
  </section>
  <section class="care-book" aria-label="재배 관찰과 관리 도구">
    <header class="care-heading">
      <button type="button" class="care-sheet-grip" data-care="resize-book" aria-label="도구판 넓게 보기" aria-pressed="false" aria-controls="${id}-readings"><span aria-hidden="true"></span></button>
      <img class="care-heading-specimen" alt="" width="64" height="64" hidden>
      <div class="care-heading-identity"><p class="care-place"></p><div class="care-title-line"><h2 id="${id}-title"></h2><span class="care-overview-growth" hidden></span></div></div>
      ${handlers.notebook?'<button class="care-notebook" data-care="notebook" type="button" title="식물 기록 열기" aria-label="식물 기록 열기">'+glyph('book-open')+'</button>':''}
      <button type="button" data-care="fold" class="care-fold" aria-label="도구판 접기" aria-expanded="true">${glyph('chevron-down')}</button>
    </header>
    <div class="care-tabs" role="tablist" aria-label="관찰 항목">
      ${CARE_TABS.map(g=>`<button id="${id}-tab-${g.id}" type="button" role="tab" aria-controls="${id}-readings" data-care="group" data-id="${g.id}">${glyph(g.icon)}<span>${g.label}</span></button>`).join('')}
    </div>
    <div class="care-book-body" id="${id}-readings" role="tabpanel">
      <div class="care-observation"></div><div class="care-tools"></div><div class="care-quote"></div>
    </div>
    <footer class="care-book-foot"></footer>
  </section>
  <div class="care-message" role="status" aria-live="polite" aria-atomic="true"></div>`;
  (document.getElementById('game')??document.body).append(dialog);makeIcons(dialog);
  const q=selector=>dialog.querySelector(selector),stage=q('.care-stage'),scopePanel=q('.care-scope'),scopeButton=q('.care-scope-toggle'),
    book=q('.care-book'),bookBody=q('.care-book-body'),tabStrip=q('.care-tabs'),tabs=Array.from(tabStrip.children),toggle=q('.care-fold'),title=q('h2'),returnButton=q('.care-back'),growthLabel=q('.care-overview-growth'),specimen=q('.care-heading-specimen'),
    observation=q('.care-observation'),toolbox=q('.care-tools'),quoteBox=q('.care-quote'),footer=q('.care-book-foot'),message=q('.care-message'),gesture=q('.care-gesture'),gestureToggle=q('.care-gesture-toggle');
  const cleanup=new AbortController(),options={signal:cleanup.signal};
  const organButton=q('.care-macro-launch');
  organButton.hidden=!handlers.readOrgans;
  const organWorkbench=createOrganWorkbench(dialog,handlers);
  const setTall=bindCareSheetGrip(book,q('.care-sheet-grip'),options);
  const consumeClosingKey=guardClosingKey(dialog,document,window,options);
  const markupCache=new WeakMap();
  const north=q('.care-north'),screenSides=['위','오른쪽 위','오른쪽','오른쪽 아래','아래','왼쪽 아래','왼쪽','왼쪽 위'];
  let showingNorth=false,watchingGround=false,aimX=.5,aimY=.5,aimActive=false,aimFrame=0;
  function drawNorth(degrees){
    north.hidden=degrees===null;
    if(north.hidden)return;
    north.style.setProperty('--care-north',degrees+'deg');
    const label='화면 '+screenSides[Math.round(degrees/45)%8]+' 방향이 북쪽입니다.';
    north.setAttribute('aria-label',label);
  }
  function showNorth(enabled){
    if(enabled===showingNorth)return;
    showingNorth=enabled;north.hidden=true;handlers.northIndicator?.(enabled?drawNorth:null);
  }
  let pendingRefresh=false;
  const heldControl=bindCareControlHold(dialog,window,options,()=>{
    if(pendingRefresh)requestAnimationFrame(()=>{if(pendingRefresh)refresh();});
  });
  let active=false,applying=false,selecting=false,brush=null,scopeOpen=false,folded=false,view=null,groupId='overview',metricId='',actionId='',dose=null;
  let quote=null,receipt=null,announceTimer=0,frameRequest=0,lastRect=null,session=0,previousFocus=null;
  let brushShape='stroke',wideScope=false,rankOrder=null,locatedKey='',lastMetric='',treatmentScope='all',screenFacing;
  let scopeListOpen=false,allCandidates=false,focusedPosition=null,scopeMode='single',quoteDetailsOpen=false,soilLayerId='surface',soilSpot=null,waterSpot=null,pickingGround='';
  let lastSpecimen='';
  const ownsTarget=site=>view.targets.some(t=>matchesSite(t,site,handlers.key));
  function markup(el,html){
    if(markupCache.get(el)===html)return;
    const current=document.activeElement,field=el.contains(current)?{cmd:current.dataset.care,id:current.dataset.id,value:current.value,name:current.name,radio:current.type==='radio'||current.type==='checkbox',disclosure:current.tagName==='SUMMARY'?current.parentElement.dataset.careDisclosure:null}:null;
    const overviewControl=el.contains(current)?current.closest('.care-overview-cta,.care-overview-row'):null;
    const disclosures=[...el.querySelectorAll('details[open][data-care-disclosure]')].map(d=>d.dataset.careDisclosure);
    markupCache.set(el,html);el.innerHTML=html;makeIcons(el);
    el.querySelectorAll('details[data-care-disclosure]').forEach(d=>{if(disclosures.includes(d.dataset.careDisclosure))d.open=true;});
    if(field){
      if(overviewControl){
        const group=overviewControl.dataset.group;
        const selector=group?'.care-overview-row[data-group="'+CSS.escape(group)+'"]':'.care-overview-cta';
        const next=el.querySelector(selector)??el.querySelector('.care-overview-row');
        next?.focus({preventScroll:true});
        return;
      }
      const same=[...el.querySelectorAll('button,input,summary,select')].find(node=>field.cmd?node.dataset.care===field.cmd&&node.dataset.id===field.id:field.disclosure?node.tagName==='SUMMARY'&&node.parentElement.dataset.careDisclosure===field.disclosure:field.name&&node.name===field.name&&(!field.radio||node.value===field.value));
      if(el===scopePanel&&same?.disabled&&(field.cmd==='more'||field.cmd==='fewer')){
        const reverse=field.cmd==='more'?'fewer':'more';
        const next=el.querySelector('[data-care="'+reverse+'"]:not(:disabled)')??el.querySelector('[data-care="scope-close"]');
        next.focus({preventScroll:true});
      }else same?.focus({preventScroll:true});
    }
  }
  function showGestureHelp(open){
    gestureToggle.setAttribute('aria-expanded',String(open));
  }
  function announce(text,visual=true){
    clearTimeout(announceTimer);message.textContent=text??'';message.classList.toggle('is-visible',Boolean(text)&&visual);
    if(text)announceTimer=setTimeout(()=>{message.classList.remove('is-visible');message.textContent='';},4200);
  }
  function syncFraming(){
    if(!active)return;
    const next=rectOf(stage);
    if(next.width>1&&next.height>1&&(!lastRect||Object.keys(next).some(k=>Math.abs(next[k]-lastRect[k])>.5))){
      tabStrip.setAttribute('aria-orientation',getComputedStyle(tabStrip).flexDirection==='column'?'vertical':'horizontal');
      lastRect=next;handlers.framing?.(next);
    }
  }
  function scheduleFraming(){
    if(!active||frameRequest)return;
    frameRequest=requestAnimationFrame(()=>{frameRequest=0;syncFraming();});
  }
  const observer=new ResizeObserver(scheduleFraming);observer.observe(stage);
  const tabObserver=new ResizeObserver(revealActiveTab);
  tabObserver.observe(tabStrip);
  tabs.forEach(tab=>tabObserver.observe(tab));
  function targetCount(){return view?.targets?.length??0;}
  const unit=()=>targetUnit(view?.targets);
  function capacity(){return Math.max(1,view?.skill?.capacity??view?.selection?.capacity??1);}
  function action(){return view?.actions.find(a=>a.id===actionId);}
  const careOptions=()=>({scope:treatmentScope,...(actionId==='screen'&&screenFacing?{facing:screenFacing}:{}),...(actionId==='sprinkle'&&waterSpot?{waterSpot}:{})});
  const getQuote=(id=actionId,amount=dose)=>handlers.preview(id,amount,careOptions());
  function showScreenPreview(){
    if(actionId!=='screen')return;
    const row=view.targets[0];if(!row)return;
    handlers.toolPreview?.({actionId:'screen',dose,phase:'hover',hit:{site:row.address},...careOptions()});
  }
  const directTarget=site=>ownsTarget(site)&&(!actionId||treatmentScope!=='needed'||quote?.affectedTargets?.some(t=>matchesSite(t,site,handlers.key)));
  function panelScope(){
    const count=targetCount(),cap=capacity(),skill=view.skill??{},candidates=view.candidates??[],n=Math.min(cap,candidates.filter(c=>c.reachable!==false||c.selected).length);
    const xp=Number.isFinite(skill.xp)?skill.xp:0,nextTier=CARE_TIERS.find(tier=>tier.xp===skill.nextXP);
    const progress=nextTier?clamp(100*(xp-(skill.floorXP??0))/Math.max(1,nextTier.xp-(skill.floorXP??0)),0,100):100;
    const label=skill.name??'재배 숙련';
    const grid=plantingGrid(view),worldTools=scopeMode==='group'&&(!grid||!scopeListOpen);
    const candidateView=scopeListOpen?candidatePanel(view,{mode:scopeMode,cap,grid,focusedPosition,showAll:allCandidates}):'';
    return `<div class="care-scope-heading"><h3>관리할 식물</h3>${actionButton('scope-close','선택 범위 닫기','x')}</div>
      <details class="care-skill-line" data-care-disclosure="skill-tiers">
        <summary aria-label="숙련 단계 · ${safe(label)} · 최대 ${cap}${unit()}"><strong>최대 ${cap}${unit()}</strong>숙련 단계 · ${safe(label)}</summary>
        <ol aria-label="누적 경험별 관리 범위">${CARE_TIERS.map(tier=>`<li${tier.capacity===cap?' aria-current="step"':''}><span>${tier.capacity}${unit()}${tier.capacity===cap?' · 현재':''}</span><span>누적 경험 ${tier.xp}점</span></li>`).join('')}</ol>
      </details>
      ${nextTier?`<div class="care-xp" aria-hidden="true"><i style="width:${progress}%"></i></div><p class="care-xp-label">경험을 ${Math.max(0,nextTier.xp-xp)}점 더 쌓으면 최대 ${nextTier.capacity}${unit()}를 함께 돌볼 수 있어요. 같은 손질은 ${unit()}마다 하루 한 번 반영됩니다.</p>`:''}
      <div class="care-mode-switch" role="group" aria-label="선택 방법">
        <button type="button" data-care="mode" data-id="single" aria-pressed="${scopeMode==='single'}">한 ${unit()}</button>
        <button type="button" data-care="mode" data-id="group" aria-pressed="${scopeMode==='group'}" ${cap<2?'disabled':''}>여러 ${unit()}</button>
      </div>
      <div class="care-scope-step" ${scopeMode==='single'?'hidden':''}><span>가까운 ${unit()} 함께 선택</span><div>
        ${actionButton('fewer','인접 '+unit()+' 하나 줄이기','minus',count<=1?'disabled':'')}
        <output aria-label="선택한 식물 수">${count}</output>
        ${actionButton('more','인접 '+unit()+' 하나 늘리기','plus',count>=n?'disabled':'')}
      </div></div>
      ${worldTools&&handlers.sitesInRect?`<div class="care-shape-line"><span>화면에서 고르기</span><div role="group" aria-label="선택 도형"><button type="button" data-care="shape" data-id="stroke" aria-pressed="${brushShape==='stroke'}">쓸기</button><button type="button" data-care="shape" data-id="box" aria-pressed="${brushShape==='box'}">상자</button></div></div>`:''}
      <div class="care-brushes" ${worldTools?'':'hidden'} role="group" aria-label="화면에서 선택 범위 칠하기">
        <button type="button" data-care="brush" data-id="add" aria-pressed="${brush==='add'}" ${cap<2?'disabled':''}>${glyph('plus')}${brushShape==='box'?'상자에 담기':'쓸어 담기'}</button>
        <button type="button" data-care="brush" data-id="remove" aria-pressed="${brush==='remove'}" ${count<2?'disabled':''}>${glyph('minus')}${brushShape==='box'?'상자에서 빼기':'쓸어 빼기'}</button>
      </div>
      ${candidates.length?`<button type="button" class="care-list-toggle" data-care="list" aria-expanded="${scopeListOpen}">${glyph(scopeListOpen?'chevron-up':'chevron-down')}${grid?grid.title:'자리별 선택'} <span>${candidates.length}</span></button>`:''}
      ${candidateView}`;
  }
  function rememberSoil(hit){
    const point=hit?.point;
    if(hit?.soilFace!=='ground'||hit.part!=='soil'||!point||![point.x,point.y,point.z].every(Number.isFinite))return;
    const row=view.candidates.find(c=>matchesSite(c,hit.site,handlers.key));
    if(row)soilSpot={key:row.key,point:{x:point.x,y:point.y,z:point.z},coreOffsetMm:hit.coreOffsetMm};
  }
  function focusCare(kind,spot,key=locatedKey||view?.targets[0]?.key){
    if(kind==='soil'&&!spot?.coreOffsetMm&&!spot?.coreSide&&soilSpot&&soilSpot.key===key){
      const options=typeof spot==='string'?{soilLayer:spot}:spot;
      return handlers.focus?.(kind,{...options,...(soilSpot.coreOffsetMm?{coreOffsetMm:soilSpot.coreOffsetMm}:{point:soilSpot.point})});
    }
    return handlers.focus?.(kind,spot);
  }
  const layers=()=>view?.targets[0]?.layers??[];
  function currentLayer(){
    if(groupId!=='soil')return null;
    return layers().find(layer=>layer.id===soilLayerId)??layers()[0];
  }
  function currentMetric(){
    if(groupId==='overview')return null;
    const layer=currentLayer();
    if(!layer)return firstMetric(view,groupId,metricId);
    return view.metrics.find(m=>m.id===metricId&&layer.metricIds.includes(m.id))??view.metrics.find(m=>m.id===layer.metricIds[0]);
  }
  function toolList(){
    const group=careGroup(groupId),metric=currentMetric(),layer=currentLayer(),suggested=view.findings?.find(f=>f.metricId===metric?.id)?.actionId;
    const choices=view.actions.filter(a=>(layer?layer.metricIds.includes(a.metricId)||layer.id==='surface'&&['loosen','mulch'].includes(a.id):a.group===groupId)&&a.id!==suggested);
    if(!choices.length)return '';
    return `<div class="care-subhead"><h3>${safe(layer?.label??group.label)} 관리</h3></div><div class="care-tool-grid" role="group" aria-label="${group.label} 관리 도구">
      ${choices.map(a=>`<button type="button" data-care="tool" data-id="${safe(a.id)}" aria-pressed="${a.id===actionId}">${toolGlyph(a.id)}<span>${safe(a.label)}</span></button>`).join('')}
    </div>`;
  }
  function observe(){
    const m=currentMetric();if(!m)return '';
    const layer=currentLayer(),metrics=layer?layer.metricIds.map(id=>view.metrics.find(m=>m.id===id)).filter(Boolean):view.metrics.filter(item=>item.group===groupId);
    const finding=view.findings?.find(f=>f.metricId===m.id);
    const recommendation=finding&&view.actions.find(a=>a.id===finding.actionId);
    const hint=finding?`<div class="care-finding"><p>${safe(finding.description||finding.title)}</p>
      ${recommendation?`<button type="button" data-care="tool" data-id="${safe(recommendation.id)}">${toolGlyph(recommendation.id)}${safe(recommendation.label)}${glyph('chevron-right')}</button>`:''}</div>`:'';
    const rows=metrics.length>1?`<div class="care-metrics" role="group" aria-label="${careGroup(groupId).label}의 다른 측정값">${metrics.map(item=>{
      const label=safe(item.label+', '+readingLabel(item)+', '+readStatus(item.status));
      return `<button type="button" data-care="metric" data-id="${safe(item.id)}" aria-pressed="${item.id===m.id}" aria-label="${label}" title="${label}">
        <i class="care-state-dot" data-state="${safe(item.status)}" aria-hidden="true"></i><span>${safe(item.label)}</span><b>${safe(readingLabel(item))}</b>
      </button>`;
    }).join('')}</div>`:'';
    const tunnel=layer?soilLayers(layers(),layer):'';
    const canWalk=!scopeOpen&&!brush&&Boolean(handlers.workbench);
    const caseWater=groupId==='water'?travelCaseContext(view)+islandWaterContext(view,canWalk):'';
    const flow=caseWater+(groupId==='water'||layer?.id==='surface'||layer?.id==='root'?waterTransit(view.targets):'')+
      (groupId==='water'||layer?.id==='root'?mistRootContext(view,canWalk):'');
    const context=layer?`<details class="care-layer-note" data-care-disclosure="layer"><summary>${safe(layer.label)}의 흙결</summary><p>${safe(layer.description)}</p>${layer.id==='surface'?groundPrecipitation(view):''}${nativeAmendment(view)}</details>`:['air','health'].includes(groupId)?climateContext(view,Boolean(handlers.workbench)):'';
    const station=!scopeOpen&&!brush&&view.workbenchLabel&&handlers.workbench?'<button type="button" class="care-workbench-link" data-care="workbench">'+glyph('shovel')+'<span>'+safe((targetCount()>1?'기준 '+unit()+' · ':'')+view.workbenchLabel)+'</span>'+glyph('chevron-right')+'</button>':'';
    return flowerObservation(view,locatedKey)+tunnel+gauge(m,targetCount(),Boolean(handlers.readAt))+propagationObservation(view,locatedKey)+station+hint+diagnosis(view,finding)+flow+rows+context+nutrientResponse(view,null,'history',m.id)+rankedReadings(view,m,rankOrder,locatedKey,Boolean(handlers.locate));
  }
  function spotChange(result){
    if(!result?.spotSurface)return '';
    const {before,after}=result.spotSurface;
    return '<p class="care-tool-description">'+safe(bedOffsetLabel(result.waterSpot))+'<br>이 자리 겉수분 '+measure(before,'%')+' → '+measure(after,'%')+'</p>';
  }
  function previewPane(a){
    if(!a)return '';
    const rates=changedReadings(quote?.rates),effects=changedReadings([...(quote?.changes??[]),...rates],a.metricId),primary=effects.slice(0,2),other=effects.slice(2);
    const rows=primary.map(changeRow).join('');
    const levels=a.settings?view.targets.map(t=>t.settings?.[a.id]).filter(Number.isFinite):[];
    const current=levels.length?'현재 '+[...new Set(levels)].sort().map(n=>n===0?'해제':n+'단').join('·'):'';
    const resources=(quote?.resourceCosts??[]).map(r=>`${r.name} ${r.amount}${r.unit} · 보유 ${r.available}${r.unit}`);
    if(quote?.cost>0)resources.unshift(`비용 ${quote.cost}코인 · 보유 ${view.coins}코인`);
    const surface=a.id==='loosen'&&layers().find(layer=>layer.id==='surface'),resultLayer=surface&&layers().find(layer=>layer.metricIds.includes(a.metricId));
    const advice=view.findings?.find(f=>f.actionId===a.id&&f.metricId===a.metricId)??view.findings?.find(f=>f.actionId===a.id);
    return `<section class="care-tool-setting" aria-label="${safe(a.label)} 작업 설정">
      <div class="care-subhead"><h3>${toolGlyph(a.id)}${safe(a.label)}</h3><button class="care-return-tool" type="button" data-care="cancel-tool">${glyph('chevron-left')}도구 내려놓기</button></div>
      ${a.id==='sprinkle'&&targetCount()===1&&view.targets[0].address.kind==='bed'?surfaceMap(waterSpot,true,Boolean(pickingGround)):''}
      ${spotChange(quote)}
      ${resultLayer?`<p class="care-tool-description">${safe(surface.label.endsWith('표면')?surface.label:surface.label+' 표면')}을 손갈퀴로 쓸어 주세요. 다짐과 배수성 변화는 ${safe(resultLayer.label)} ${safe(measureRange(...resultLayer.depth,'cm'))}에서 확인합니다.</p>`:''}
      ${a.doses.length>1?doseOptions(a,dose,current,quote?.unitKind==='soil'?'뿌리':unit()):''}
      ${a.id==='screen'?windControl(view,quote,dose,screenFacing):''}
      ${scopeControl(view,a,treatmentScope,quote)}
      ${quote&&!a.scopeRule?perPlantResult(quote,view.metrics.find(m=>m.id===a.metricId),true):''}
      ${rows?`<div class="care-estimate"><h4>${targetCount()>1?'예상 변화 · 선택 평균':'예상 변화'}</h4><ul>${rows}${quoteDetailsOpen?other.map(changeRow).join(''):''}</ul>
        ${quoteDetailsOpen&&rates.length?'<p class="care-rate-note">배율 100%는 지역·시간·품종의 기본 속도입니다.</p>':''}
        ${other.length?`<button type="button" data-care="quote-more" aria-expanded="${quoteDetailsOpen}">${quoteDetailsOpen?'접기':'변화 '+other.length+'개 더 보기'} ${glyph(quoteDetailsOpen?'chevron-up':'chevron-down')}</button>`:''}</div>`:''}
      ${quote?.transitSeconds>0?`<p class="care-terms">${safe(quote.transitSeconds)}초에 걸쳐 뿌리까지 물이 스며듭니다.</p>`:''}
      ${resources.length?'<div class="care-terms">'+resources.map(r=>'<p>'+safe(r)+'</p>').join('')+'</div>':''}
      ${view.islandWater&&quote?.waterCost>view.islandWater.tank?islandWaterContext(view,Boolean(handlers.workbench),true):''}
      ${nutrientResponse(view,quote,'estimate')}
      ${sharedChanges(quote)}
      ${advice?.actionReason?`<details class="care-diagnosis" data-care-disclosure="tool-reason"><summary>이 작업을 권하는 이유</summary><p>${safe(advice.actionReason)}</p></details>`:''}
      ${a.description?'<p class="care-tool-description">'+safe(a.description)+'</p>':''}
      ${forecastPanel.launcher()}
      ${quote&&!quote.ok?'<p class="care-refusal">'+safe(quote.message)+'</p>':''}
    </section>`;
  }
  function receiptPane(result){
    const rates=changedReadings(result.rates),rows=changedReadings([...(result.changes??[]),...rates],result.metricId);
    const difference=rows.map(actual=>{
      const forecast=result.estimate.find(c=>c.id===actual.id);
      if(!forecast)return null;
      const expected=measure(forecast.after,actual.unit,actual.precision),measured=measure(actual.after,actual.unit,actual.precision);
      return expected===measured?null:actual.label+' 예상 '+expected+' · 실제 '+measured;
    }).filter(Boolean);
    const actual=result.surfaceReceipt?.values,expected=result.surfaceEstimate?.values;
    const changedSpots=actual&&expected?actual.filter((value,i)=>measure(value)!==measure(expected[i].after)).length:0;
    if(changedSpots)difference.push('겉흙 '+changedSpots+'곳의 직후 수분이 예상과 달랐습니다.');
    const summary=difference.length?difference.join(' / '):rows.length?'표시된 측정값이 예상과 일치합니다.':'이번 작업의 설정을 반영했습니다.';
    return `<section class="care-outcome"><div class="care-subhead"><h3>${glyph('check')}${safe(result.actionLabel)} 결과</h3></div>
      <p class="care-outcome-summary">${safe(summary)}</p>
      ${spotChange(result)}
      ${surfaceReceiptMap(result.surfaceEstimate,result.surfaceReceipt)}
      ${rows.length?`<div class="care-estimate"><h4>${targetCount()>1?'작업 전후 측정 · 선택 평균':'작업 전후 측정'}</h4><ul>${rows.map(c=>changeRow(c,targetCount()>1)).join('')}</ul></div>`:''}
      ${rates.length?'<p class="care-rate-note">배율 100%는 지역·시간·품종의 기본 속도입니다.</p>':''}
      <p class="care-result-count">직접 손질 ${result.affected??0}${unit()}${result.skipped?' · 제외 '+result.skipped+unit():''}${applicationFootprint(result)?' · '+applicationFootprint(result):''}</p>
      ${perPlantResult(result,view.metrics.find(m=>m.id===result.metricId))}
      ${nutrientResponse(view,result,'actual')}
      ${sharedChanges(result)}
    </section>`;
  }
  function paintFooter(a){
    if(receipt){
      const effects=changedReadings(receipt.changes,receipt.metricId);
      const primary=effects[0],change=primary?(targetCount()>1?'선택 평균 ':'')+primary.label+' '+measure(primary.before,primary.unit,primary.precision)+' → '+measure(primary.after,primary.unit,primary.precision):'';
      return `<div class="care-receipt">${glyph('check')}<div><strong>${safe(receipt.message)}</strong>${change?'<small>'+safe(change)+'</small>':''}${receipt.skillUp?'<small>'+safe(receipt.skillUp)+'</small>':''}</div><button type="button" class="care-outcome-toggle" data-care="outcome" aria-expanded="${Boolean(receipt.expanded)}">${receipt.expanded?'관찰로':'변화 보기'}</button>${actionButton('receipt-close','결과 닫기','x')}</div>`;
    }
    if(groundTarget()){
      const previous=pickingGround?'기존 범위 · '+(waterSpot?bedOffsetLabel(waterSpot):'밭 한 칸'):'시료를 뜰 밭흙 선택';
      return '<div class="care-ground-choice"><span id="'+id+'-ground-reading" data-ground-reading>'+safe(previous)+'</span><button type="button" data-care="'+(pickingGround?'tool-pick-ground':'sample-spot-cancel')+'">자리 선택 취소</button></div>';
    }
    if(!a)return '';
    const cost=typeof quote?.cost==='number'?quote.cost:0,count=Number.isInteger(quote?.affected)?quote.affected:targetCount(),skipped=Number.isInteger(quote?.skipped)?quote.skipped:0;
    const resources=quote?.resourceCosts??[],costs=[...(cost?[cost+'코인']:[]),...resources.map(r=>r.name+' '+r.amount+r.unit)];
    const missing=resources.find(r=>r.available<r.amount);
    const blocked=!quote?.ok?(missing?missing.name+' 부족 · '+missing.available+missing.unit+' 보유':cost>view.coins?'코인 부족 · '+view.coins+'코인 보유':count===0?'현재 적용할 '+unit()+' 없음':'현재 적용할 수 없음'):'';
    const shared=quote?.sharedEffects??[],sharedLabel=sharedWaterLabel(shared)||'공유 영향',footprint=applicationFootprint(quote);
    return `<div class="care-confirm-line"><span>${count}${unit()}에 적용${footprint?' · '+footprint:''}${skipped?' · '+skipped+unit()+' 제외':''}</span>${shared.length?`<button type="button" class="care-share-link" data-care="show-shared">${sharedLabel} ${shared.length}${targetUnit(shared)} ${glyph('chevron-right')}</button>`:''}<span>${costs.length?(cost?glyph('coins'):'')+safe(costs.join(' · ')):'무료'}</span></div>
      <button class="care-apply" data-care="apply" type="button" ${!quote?.ok||applying?'disabled':''}>${toolGlyph(a.id)}<span>${applying?'손질 중…':blocked?safe(blocked):safe(a.label)+' 적용'}</span>${glyph('arrow-right')}</button>`;
  }
  function paint(){
    if(!active||!view)return;
    const count=targetCount(),a=action(),m=currentMetric();
    if(pickingGround&&(a?.id!=='sprinkle'||count!==1||view.targets[0]?.key!==pickingGround||scopeOpen||sampler.showing))pickingGround='';
    const markedMetric=(a&&treatmentScope==='needed'?a.scopeRule?.metricId:m?.id)??'';
    if(lastMetric!==markedMetric){lastMetric=markedMetric;handlers.metric?.(markedMetric);}
    const located=count>1?view.targets.find(t=>t.key===locatedKey):null;
    if(locatedKey&&!located){locatedKey='';handlers.locate?.(null,m?.id);}
    const focus=count>1&&!scopeOpen?(sampler.mode==='core'?sampler.coreTarget():sampler.showing?null:located):null;
    const place=view.placeLabel??view.targets[0]?.label??'재배지';
    title.textContent=targetTitle(view);q('.care-place').textContent=focus?place+' · '+focus.label:place;
    const kind=view.targets[0]?.address?.kind;
    const backLabel={mist:'숲으로',island:'섬으로',hall:'식물원으로',case:'오두막으로',tray:'오두막으로'}[kind]??'정원으로';
    returnButton.querySelector('span').textContent=backLabel;
    returnButton.setAttribute('aria-label',backLabel+' 돌아가기');returnButton.title=backLabel+' 돌아가기 (Esc)';
    const specimenKey=careSpecimenKey(view.targets);
    if(specimenKey!==lastSpecimen){
      lastSpecimen=specimenKey;
      specimen.hidden=!specimenKey;
      if(specimenKey)specimen.src=specimenImage(specimenKey);
      else specimen.removeAttribute('src');
    }
    const growth=groupId==='overview'?overviewGrowthLabel(view):'';
    growthLabel.hidden=!growth;growthLabel.textContent=growth;
    const notebook=q('.care-notebook');
    if(notebook){
      const workbench=kind==='cover';
      const dest=workbench?'풋거름 작업대 열기':kind==='border'?'가장자리 화단 기록 열기':'식물 기록 열기';
      notebook.title=dest;notebook.setAttribute('aria-label',dest);notebook.classList.toggle('is-workbench',workbench);
      markup(notebook,workbench?glyph('shovel')+'<span>작업대</span>':glyph('book-open'));
    }
    scopeButton.querySelector('span').textContent='선택 '+count+unit();
    scopeButton.setAttribute('aria-expanded',String(scopeOpen));scopePanel.hidden=!scopeOpen;dialog.dataset.gridScope=String(Boolean(scopeOpen&&scopeListOpen&&plantingGrid(view)));
    if(scopeOpen)markup(scopePanel,panelScope());
    const wide=scopeOpen||Boolean(brush)||sampler.mode==='area';if(wide!==wideScope){wideScope=wide;handlers.scope?.(wide);}
    const bed=count===1&&view.targets[0]?.address.kind==='bed';
    showNorth(!wide&&(a?.id==='screen'||m?.id==='wind'||sampler.mode==='core'&&sampler.coreTarget()?.address.kind==='bed'||bed&&a?.id==='sprinkle'));
    const picking=Boolean(groundTarget());
    if(picking!==watchingGround){watchingGround=picking;handlers.watchGround?.(picking?drawAimReading:null);}
    dialog.dataset.pickingGround=String(picking);
    dialog.dataset.folded=String(folded);toggle.setAttribute('aria-label',folded?'도구판 펼치기':'도구판 접기');toggle.setAttribute('aria-expanded',String(!folded));
    for(const tab of tabs){
      const on=tab.dataset.id===groupId;tab.tabIndex=on?0:-1;tab.setAttribute('aria-selected',String(on));
      const attention=view.findings?.some(f=>f.severity==='attention'&&view.metrics.some(m=>m.id===f.metricId&&m.group===tab.dataset.id));
      tab.dataset.attention=String(Boolean(attention));tab.setAttribute('aria-label',careGroup(tab.dataset.id).label+(attention?' · 살필 항목 있음':''));
    }
    const showingResult=Boolean(receipt?.expanded),detail=Boolean(a)||showingResult||sampler.showing;
    dialog.dataset.tool=String(detail);dialog.dataset.sampling=String(sampler.showing);dialog.dataset.receipt=String(Boolean(receipt&&!showingResult));
    const overview=groupId==='overview'&&!detail;
    book.classList.toggle('is-overview',overview);
    tabStrip.hidden=overview;
    bookBody.setAttribute('role',overview?'region':'tabpanel');
    bookBody.setAttribute('aria-labelledby',overview?id+'-title':id+'-tab-'+groupId);
    observation.hidden=detail;toolbox.hidden=detail||overview;quoteBox.hidden=!detail;
    if(sampler.showing)markup(quoteBox,sampler.html());
    else if(showingResult)markup(quoteBox,receiptPane(receipt));
    else if(a&&forecastPanel.showing){markup(quoteBox,forecastPanel.frame());forecastPanel.sync(quoteBox);}
    else if(a)markup(quoteBox,previewPane(a));
    else if(overview)markup(observation,careOverview(view));
    else{markup(observation,observe());markup(toolbox,toolList());}
    if(sampler.showing||a?.id==='sprinkle'){
      syncSurfaceMap(quoteBox.querySelector('.care-water-map'),sampler.showing?sampler.coreTarget():view.targets[0],sampler.showing?null:quote?.surfacePreview);
    }
    markup(footer,paintFooter(a));footer.hidden=!footer.innerHTML;
    paintStage(a,located,m);
    scheduleFraming();if(aimActive&&groundTarget())scheduleAimReading();
  }
  function paintStage(tool,located,metric){
    let mode='look',icon='mouse-pointer-2',text=unit()+'를 눌러 선택 · 끌어서 회전';
    let label='확대한 재배지. '+unit()+'를 눌러 선택합니다.',keys='방향키 회전 · ± 확대 · Enter 선택',extra='';
    let shortcuts='ArrowLeft ArrowRight ArrowUp ArrowDown Home Enter Space';
    if(scopeOpen){
      mode='scope';icon='grid-2-x-2';text='재배지를 누르면 선택판을 닫습니다.';
      label='재배지로 돌아가기. Enter로 범위 선택판을 닫습니다.';keys='Esc 선택판 닫기';shortcuts='Enter Space Escape';
    }else if(groundTarget()){
      mode='ground';icon='crosshair';text='점선 안의 흙을 눌러 선택 · 끌어서 회전';
      label=(pickingGround?'물 줄':'시료를 뜰')+' 흙자리 선택. 땅을 누르거나 방향키로 조준점을 옮겨 Enter를 누르세요. Shift와 방향키로 시점을 돌립니다.';
      keys='방향키 조준 · Shift+방향키 회전 · Enter 선택 · Esc 취소';
    }else if(sampler.placing){
      mode='sample';icon='crosshair';text='포기 곁의 흙을 눌러 시료 자리 선택';
      label='시료를 뜰 자리 선택. 포기 곁의 흙을 누르거나 선택 목록에서 방향을 고르세요.';
      keys='방향키로 회전 · Tab으로 흙자리 목록 · Esc 취소';
    }else if(sampler.showing){
      mode='sample';icon='pipette';keys='Enter 측정 · Esc 관찰로';
      const layer=sampler.mode==='core'?sampler.layer:null;
      text=layer?layer.label+'에 측정봉 대기':(sampler.next==='a'?'기준':'비교')+' '+unit()+'를 눌러 재기';
      const cm=sampler.referenceDepth();
      if(cm!==null)keys='Enter 기준 깊이 재측정 · Esc 관찰로';
      label=sampler.metric.label+' 현장 계측. '+(cm!==null?layer.label+'의 기준 깊이 '+measure(cm,'cm',1)+'에서 다시 잽니다.':layer?layer.label+' 단면에서 잽니다.':unit()+'를 눌러 측정합니다.');
    }else if(brush){
      mode='brush';icon='brush';keys='Enter로 선택 끝내기';
      label=brush==='add'?'함께 돌볼 '+unit()+'를 담는 재배지.':'선택에서 '+unit()+'를 빼는 재배지.';
      text=brushShape==='box'?unit()+' 둘레에 선택 상자를 그리세요.':brush==='add'?'함께 돌볼 '+unit()+'를 쓸어 담으세요.':'범위에서 뺄 '+unit()+'를 쓸어 주세요.';
      extra='<button type="button" data-care="brush-done">선택 완료</button>';
    }else if(tool){
      mode='tool';icon='crosshair';text=waterSpot?'선택한 흙자리에 물 주기':gestureHint(tool,unit());keys=(tool.settings?'0–3단':'1–3 작업량')+' · Enter 적용 · Esc 취소';
      shortcuts+=(tool.settings?' 0':'')+' 1 2 3';
      const amount=tool.doses.find(choice=>choice.value===dose)?.label??'';
      const cost=[quote?.cost?quote.cost+'코인':'',...(quote?.resourceCosts??[]).map(r=>r.name+' '+r.amount+r.unit)].filter(Boolean).join(' · ');
      const terms=[amount,(quote?.affected??targetCount())+unit(),cost].filter(Boolean).join(' · ');
      label=tool.label+' 현장 작업. '+(quote?.ok?terms+'. Enter로 적용합니다.':quote?.message??'현재 적용할 수 없습니다.');
    }else if(located&&metric){
      text=located.label+' · '+measure(located.readings?.[metric.id],metric.unit,metric.precision);
      extra='<button type="button" data-care="unlocate">모둠 보기</button>';
    }
    markup(gesture,glyph(icon)+'<span class="care-pointer-hint">'+safe(text)+'</span><span class="care-key-hint">'+safe(keys)+'</span>'+extra);
    stage.dataset.mode=mode;stage.setAttribute('aria-describedby',id+'-gesture'+(mode==='ground'?' '+id+'-ground-reading':''));stage.setAttribute('aria-label',label);stage.setAttribute('aria-keyshortcuts',shortcuts);
  }
  function refresh(explicit=false){
    if(!active)return;
    if(!explicit&&heldControl.active()){pendingRefresh=true;return;}
    pendingRefresh=false;
    view=handlers.getView();
    if(organWorkbench.showing)organWorkbench.refresh(view?.targets??[]);
    if(waterSpot&&(view?.targets?.length!==1||view.targets[0].key!==waterSpot.key)){
      waterSpot=null;actionId='';quote=null;dose=null;forecastPanel.reset();
    }
    if(!view?.targets?.length){
      view={...view,targets:[],metrics:[],actions:[],candidates:[],findings:[],skill:view?.skill??{}};
      actionId='';quote=null;paint();markup(observation,'<p class="care-empty">이 자리에 관리할 식물이 없습니다.</p>');return;
    }
    if(groupId!=='overview'&&!view.metrics.some(m=>m.group===groupId))groupId='overview';
    metricId=currentMetric()?.id??'';
    const a=action();
    if(a&&!a.doses.some(choice=>choice.value===dose))dose=a.defaultDose??a.doses[0]?.value;
    if(!a){actionId='';dose=null;}
    if(targetCount()<2||!a?.scopeRule)treatmentScope='all';
    quote=a?getQuote():null;
    paint();
  }
  function clearReceipt(){
    receipt=null;
  }
  function setScope(on){
    if(on&&sampler.placing)sampler.place(false);
    input.cancel(true);if(on&&waterSpot){waterSpot=null;actionId='';quote=null;dose=null;forecastPanel.reset();}
    scopeOpen=on;if(on){brush=null;clearReceipt();announce('');scopeMode=targetCount()>1?'group':'single';scopeListOpen=scopeMode==='single'||Boolean(plantingGrid(view));allCandidates=false;focusedPosition=null;}
    paint();if(on)scopePanel.querySelector('[data-care="scope-close"]')?.focus({preventScroll:true});
    else if(sampler.mode==='core'&&!sampler.placing)frameSampleCore();
  }
  function endSample(keepFrame=false){
    if(!keepFrame&&sampler.mode==='core')handlers.locate?.(null,lastMetric);
    sampler.close();
  }
  function setTool(id,resume=null){
    if(applying)return;
    if(pickingGround){pickingGround='';focusCare('soil','surface');}
    forecastPanel.reset();input.cancel();endSample(Boolean(resume?.waterSpot));clearReceipt();brush=null;scopeOpen=false;quoteDetailsOpen=false;
    waterSpot=null;
    if(id===actionId||!id){const oldId=actionId;actionId='';dose=null;quote=null;
      if(oldId==='loosen')focusCare(careGroup(groupId).focus,currentLayer()?.id);
      paint();
      const trigger=q('[data-care="tool"][data-id="'+CSS.escape(oldId)+'"]');
      (trigger??stage).focus({preventScroll:true});return;}
    const a=view.actions.find(item=>item.id===id);if(!a)return;
    treatmentScope=resume?.scope==='needed'&&a.scopeRule&&targetCount()>1?'needed':'all';
    if(a.id==='sprinkle'&&targetCount()===1&&resume?.waterSpot?.key===view.targets[0].key)waterSpot=resume.waterSpot;
    screenFacing=undefined;actionId=a.id;metricId=a.metricId;
    dose=a.doses.find(d=>d.value===resume?.dose)?.value??a.defaultDose??a.doses[0]?.value;
    quote=getQuote(a.id,dose);
    if(waterSpot)focusCare('soil',{soilLayer:'surface',coreOffsetMm:{x:waterSpot.x,z:waterSpot.z}},waterSpot.key);
    else focusCare(careGroup(a.group).focus,a.id==='loosen'?'surface':currentLayer()?.id);
    paint();
    bookBody.scrollTop=0;quoteBox.querySelector('[data-care="cancel-tool"]')?.focus({preventScroll:true});
  }
  function revealActiveTab(){
    if(!active||!tabStrip.clientWidth||tabStrip.scrollWidth<=tabStrip.clientWidth+1)return;
    const tab=tabs.find(t=>t.dataset.id===groupId);
    if(!tab)return;
    const strip=tabStrip.getBoundingClientRect(),item=tab.getBoundingClientRect();
    tabStrip.scrollLeft+=Math.min(0,item.left-strip.left)||Math.max(0,item.right-strip.right);
  }
  function setGroup(group,frame=true,requestedMetric=''){
    const fromTabs=tabStrip.contains(document.activeElement);
    if(applying)return;waterSpot=null;forecastPanel.reset();input.cancel();endSample();if(locatedKey){locatedKey='';handlers.locate?.(null,lastMetric);}rankOrder=null;groupId=group;metricId=requestedMetric;actionId='';quote=null;brush=null;clearReceipt();folded=false;
    showGestureHelp(false);if(group==='overview')setTall(false);
    if(group==='soil'&&requestedMetric)soilLayerId=layers().find(layer=>layer.metricIds.includes(requestedMetric))?.id??soilLayerId;
    scopeOpen=false;bookBody.scrollTop=0;metricId=currentMetric()?.id??'';announce('');if(frame)focusCare(careGroup(group).focus,currentLayer()?.id);paint();revealActiveTab();
    if(group==='overview'&&fromTabs)observation.querySelector('.care-overview-cta,summary')?.focus({preventScroll:true});
  }
  async function select(command){
    if(!active||applying||selecting)return;
    const generation=session,before=targetCount();selecting=true;clearReceipt();
    try{
      const result=await handlers.select(command);if(!active||session!==generation)return;
      refresh(true);
      if(soilSpot&&!view.targets.some(row=>row.key===soilSpot.key))soilSpot=null;
      if(result?.message)announce(result.message);
      else if(result?.ok!==false){
        const multiple=Array.isArray(command.sites),actual=Math.abs(targetCount()-before);
        const feedback=multiple?command.sites.length+unit()+' 중 '+actual+unit()+' '+(command.kind==='removeMany'?'제외':'추가')+' · 현재 '+targetCount()+unit()+' 선택':'현재 '+targetCount()+unit()+' 선택';
        announce(feedback,multiple);
      }
      return result?.ok!==false;
    }catch(error){if(active&&session===generation)announce('선택을 갱신하지 못했습니다.');console.error('정밀관리 식물 선택 실패',error);}
    finally{if(session===generation)selecting=false;}
  }
  async function apply(hit){
    const a=action();if(!active||applying||selecting||pickingGround||!a||!hit&&input.pressed)return;
    if(!quote?.ok){announce(quote?.message??'현재 상태에서는 적용할 수 없습니다.');return;}
    if(!hit)input.cancel();
    const keyboardApply=dialog.dataset.keyboard==='true'&&document.activeElement?.dataset.care==='apply';
    const generation=session,command=a.id,sentDose=dose,token=quote.token,estimate=[...(quote.changes??[]),...(quote.rates??[])],oldCap=capacity();
    const surfaceEstimate=quote.surfacePreview?{time:view.targets[0].climate,values:quote.surfacePreview}:null;
    applying=true;paint();
    try{
      const result=await handlers.apply(command,sentDose,token,hit,careOptions());
      if(!active||session!==generation)return;
      if(!result?.ok){announce(result?.message??'작업을 적용할 수 없습니다.');return;}
      actionId='';waterSpot=null;dose=null;quote=null;brush=null;forecastPanel.reset();
      if(command==='loosen')focusCare(careGroup(groupId).focus,currentLayer()?.id);
      const skillUp=result.skill?.capacity>oldCap?'숙련 상승 · 이제 '+result.skill.capacity+unit()+'를 함께 돌볼 수 있습니다.':'';
      receipt={...result,metricId:a.metricId,actionLabel:a.label,estimate,surfaceEstimate,skillUp,expanded:false};announce([result.message,skillUp].filter(Boolean).join(' '),false);bookBody.scrollTop=0;
    }catch(error){if(active&&session===generation)announce('작업 결과를 확인하지 못했습니다.');console.error('정밀관리 작업 적용 실패',error);}
    finally{if(session===generation){applying=false;refresh(true);if(keyboardApply&&receipt)footer.querySelector('[data-care="outcome"]')?.focus({preventScroll:true});}}
  }
  function finish(){
    if(!active)return;
    organWorkbench.close();
    if(watchingGround){watchingGround=false;handlers.watchGround?.(null);}
    showNorth(false);cancelAnimationFrame(aimFrame);aimFrame=0;heldControl.reset();pendingRefresh=false;consumeClosingKey();forecastPanel.reset();input.cancel();sampler.close(true);if(wideScope){wideScope=false;handlers.scope?.(false);}active=false;session++;lastRect=null;
    setTall(false);clearTimeout(announceTimer);cancelAnimationFrame(frameRequest);frameRequest=0;
    if(dialog.open)dialog.close();
    handlers.close?.();const returnTo=previousFocus?.isConnected&&previousFocus!==document.body?previousFocus:document.getElementById('view');
    returnTo?.focus({preventScroll:true});previousFocus=null;
  }
  function open(preferredMetric,preparedTool){
    if(active){refresh();return;}
    const initial=handlers.getView();if(!initial?.targets?.length)return false;
    previousFocus=document.activeElement;soilSpot=null;waterSpot=null;pickingGround='';view=initial;session++;active=true;applying=false;selecting=false;
    actionId='';dose=null;quote=null;receipt=null;brush=null;scopeOpen=false;scopeListOpen=false;quoteDetailsOpen=false;
    folded=false;setTall(false);showGestureHelp(false);metricId='';locatedKey='';lastMetric=null;rankOrder=null;soilLayerId='surface';groupId='overview';
    const preferred=view.metrics.find(m=>m.id===preferredMetric);
    if(preferred){
      groupId=preferred.group;metricId=preferred.id;
      if(groupId==='soil')soilLayerId=layers().find(l=>l.metricIds.includes(metricId))?.id??soilLayerId;
    }
    metricId=currentMetric()?.id??'';lastRect=null;announce('');
    dialog.dataset.keyboard='false';dialog.showModal();
    const prepared=preparedTool&&view.actions.find(a=>a.id===preparedTool.id);
    if(prepared){groupId=prepared.group;setTool(prepared.id,preparedTool);}
    else{paint();stage.focus({preventScroll:true});}
    bookBody.scrollTop=0;scheduleFraming();return true;
  }
  function openReading(id,selectedMetric,basis='plant'){
    if(!active||applying||selecting||!handlers.keptReadings)return false;
    const metric=view.metrics.find(m=>m.id===selectedMetric);
    if(!metric)return false;
    const rows=handlers.keptReadings(metric.id),saved=rows.find(r=>r.id===id);
    if(!saved||(basis==='soil'?!saved.canRevisitSoil:saved.occupant!=='same'))return false;
    const currentKey=readingPlantKey(saved);if(!view.targets.some(t=>t.key===currentKey))return false;
    setGroup(metric.group,!Number.isFinite(saved.depthCm));
    if(groupId==='soil')soilLayerId=saved.layer?.id??soilLayerId;
    metricId=metric.id;sampler.open(metric,currentKey,rows);sampler.setSite(currentKey);
    if(Number.isFinite(saved.depthCm)&&sampler.modeTo('core')){
      paint();syncFraming();
      if(saved.coreOffsetMm)soilSpot=null;
      if(frameSampleCore(saved.depthCm,saved.coreOffsetMm)===false){
        sampler.load(id);announce('기준값을 불러왔습니다. 지금 보이는 밭에서 기록한 흙자리를 찾을 수 없습니다.');return true;
      }
    }
    const loaded=sampler.load(id);
    stage.focus({preventScroll:true});bookBody.scrollTop=0;return loaded;
  }
  function openWaterSpot(spot){
    const row=view?.targets[0],metric=view?.metrics.find(m=>m.id==='surfaceMoisture');
    if(!active||targetCount()!==1||row.address.kind!=='bed'||spot?.key!==row.key||!metric)return false;
    groupId=metric.group;metricId=metric.id;sampler.open(metric,row.key);
    if(!sampler.modeTo('core'))return false;
    paint();syncFraming();
    const cm=sampler.chosenDepth();
    const found=frameSampleCore(cm,{x:spot.x,z:spot.z})!==false;
    paint();stage.focus({preventScroll:true});bookBody.scrollTop=0;
    announce(found?bedOffsetLabel(spot)+' · 깊이를 고르고 겉수분을 재세요.':'현재 이 흙자리를 찾을 수 없습니다.');
    return found;
  }
  function showProbe(hit,x,y){
    const plant=view.targets.find(t=>matchesSite(t,hit.site,handlers.key));if(!plant)return;
    const part=hit.part,band=part==='soil'&&plant.layers?.find(layer=>layer.id===hit.soilLayer);
    if(part==='flower'&&plant.pollination){
      if(groupId==='overview')groupId='health';
      paint();const blooms=q('.care-blooms');if(blooms)blooms.open=true;bookBody.scrollTop=0;
      const text=bloomLabel(plant);input.showReading(x,y,text);announce(text,false);return;
    }
    const group=band?'soil':part==='pest'||part==='leaf'?'health':part==='air'?'air':['soil','nutrients','water'].includes(groupId)?groupId:'water';
    if(band){soilLayerId=band.id;metricId=band.metricIds[0];focusCare('soil',{depth:hit.depth,depthCm:hit.depthCm,soilLayer:band.id},plant.key);}
    else if(group!==groupId)metricId='';
    groupId=group;
    const metric=part==='pest'?view.metrics.find(m=>m.id==='pests'):currentMetric();
    if(!metric)return;
    metricId=metric.id;paint();bookBody.scrollTop=0;
    const atDepth=hit.soilFace==='sample'?readingAtSoilDepth(plant,metric.id,hit.depthCm,handlers.coreOffset?.(plant.address)):null;
    const reading=measure(atDepth??plant.readings?.[metric.id]??metric.value,metric.unit,metric.precision);
    const text=(band?band.label+' '+(Number.isFinite(hit.depthCm)?measure(hit.depthCm,'cm',1):band.depth.join('–')+' cm'):plant.name)+' · '+(atDepth===null?metric.label:'이 깊이의 수분')+' '+reading;
    input.showReading(x,y,text);announce(text,false);
  }
  function setWaterTarget(at){
    const row=view.targets[0];input.cancel(true);
    if(at&&focusCare('soil',{soilLayer:'surface',coreOffsetMm:at},row.key)===false){announce('이 자리에는 물을 줄 수 없습니다.');return;}
    if(!at&&pickingGround)focusCare('soil','surface');
    pickingGround='';waterSpot=at?{key:row.key,...at}:null;quote=getQuote();forecastPanel.reset();paint();
    announce(at?bedOffsetLabel(at):'이 밭 한 칸에 고르게 물을 줍니다.',false);
  }
  function cancelGroundPick(){
    pickingGround='';focusCare('soil',waterSpot?{soilLayer:'surface',coreOffsetMm:{x:waterSpot.x,z:waterSpot.z}}:'surface');
    paint();quoteBox.querySelector('[data-care="tool-pick-ground"]')?.focus({preventScroll:true});
  }
  function groundTarget(){
    if(pickingGround)return view?.targets[0];
    if(!sampler.placing)return null;
    const row=sampler.coreTarget();return row?.address.kind==='bed'?row:null;
  }
  function setGroundAim(x,y,activeAim=true){
    aimActive=activeAim;aimX=clamp(x,.025,.975);aimY=clamp(y,.025,.975);
    stage.style.setProperty('--care-aim-x',(aimX*100)+'%');stage.style.setProperty('--care-aim-y',(aimY*100)+'%');
    if(activeAim)scheduleAimReading();else delete stage.dataset.groundHit;
  }
  function aimedPoint(){
    const rect=stage.getBoundingClientRect(),x=rect.left+rect.width*aimX,y=rect.top+rect.height*aimY;
    return {x,y,hit:handlers.hit?.(x,y)};
  }
  function scheduleAimReading(){
    if(aimFrame)return;
    aimFrame=requestAnimationFrame(()=>{aimFrame=0;drawAimReading();});
  }
  function drawAimReading(){
    if(aimFrame){cancelAnimationFrame(aimFrame);aimFrame=0;}
    const row=groundTarget(),out=footer.querySelector('[data-ground-reading]');
    if(!active||!row||!out||!aimActive)return;
    const {hit}=aimedPoint(),at=hit?.soilFace==='ground'&&matchesSite(row,hit.site,handlers.key)?hit.coreOffsetMm:null;
    stage.dataset.groundHit=at?'yes':'no';
    const text=at?(pickingGround?'겉수분 '+measure(localSurfaceMoisture(row,at),'%')+' · ':'')+bedOffsetLabel(at):'점선 안에서 흙이 드러난 곳을 가리키세요.';
    out.setAttribute('aria-live',dialog.dataset.keyboard==='true'?'polite':'off');
    if(out.textContent!==text)out.textContent=text;
  }
  function beginGroundAim(){
    setGroundAim(.5,.5,dialog.dataset.keyboard==='true'||document.documentElement.classList.contains('using-gamepad'));
  }
  function pickAimedGround(){
    const {x,y,hit}=aimedPoint();chooseHit(hit,false,x,y);
  }
  // A semantic click from a gamepad or assistive switch operates the reticle.
  // Physical taps select their own contact point in the pointer-up handler.
  stage.addEventListener('click',e=>{
    if(groundTarget()&&e.detail===0&&e.target===stage)pickAimedGround();
  },options);
  function chooseHit(hit,toggleSelection,x,y){
    if(pickingGround){
      if(hit?.soilFace!=='ground'||!hit.coreOffsetMm||!ownsTarget(hit.site)){announce('선택한 포기 주변에서 드러난 흙을 눌러 주세요.');return;}
      setWaterTarget(hit.coreOffsetMm);return;
    }
    if(sampler.placing){
      if(!sampler.accepts(hit)){announce('선택한 포기 곁에서 보이는 밭흙을 눌러 주세요.');return;}
      rememberSoil(hit);chooseCoreSpot('current');return;
    }
    if(!hit?.site){announce('관리할 식물이나 그 곁의 흙을 눌러 주세요.');return;}
    if(!toggleSelection&&!action())rememberSoil(hit);
    if(sampler.showing){void sampler.sample(hit,true).then(text=>{if(active&&sampler.showing&&text)input.showReading(x,y,text);});return;}
    if(toggleSelection){void select({kind:'toggle',site:hit.site});return;}
    if(action()){
      if(!ownsTarget(hit.site)){announce('먼저 선택한 '+unit()+' 안에서 도구를 사용해 주세요.');return;}
      if(!directTarget(hit.site)){announce('이 '+unit()+'는 현재 처리 조건에서 제외됐습니다. 적용 대상으로 표시된 '+unit()+'를 골라 주세요.');return;}
      if(!acceptsToolHit(action(),hit)){announce(toolPartHint(action())+'에 도구를 대 주세요.');return;}
      if(!quote?.ok){announce(quote?.message??'현재 상태에서는 적용할 수 없습니다.');return;}
      void apply(hit);return;
    }
    if(targetCount()>1&&ownsTarget(hit.site)&&handlers.locate){
      locate(view.targets.find(t=>matchesSite(t,hit.site,handlers.key)),{quiet:true});
      showProbe(hit,x,y);
      return;
    }
    void select({kind:'single',site:hit.site}).then(ok=>{if(active&&ok)showProbe(hit,x,y);});
  }
  function locate(row,{quiet=false}={}){
    const metric=currentMetric();if(!row||(!metric&&!quiet))return;
    if(!handlers.locate){void select({kind:'single',site:row.address});return;}
    if(handlers.locate(row.address,metric?.id)===false){announce('지금 화면에서 이 '+unit()+'의 위치를 찾지 못했습니다.');return;}
    locatedKey=row.key;paint();
    if(!quiet)announce(row.label+' · '+row.name+' · '+metric.label+' '+measure(row.readings?.[metric.id],metric.unit,metric.precision)+' 위치',false);
  }
  function openOrgans(closeUp=false){
    const row=view.targets.find(t=>t.key===locatedKey)??view.targets[0];
    if(!row||!handlers.readOrgans||!organWorkbench.open(view.targets,row.key,closeUp)){
      announce('이 포기의 확대 장면을 열지 못했습니다.');return false;
    }
    input.cancel();showGestureHelp(false);
    return true;
  }
  function zoomCare(factor){
    const allow=handlers.readOrgans&&!applying&&!selecting&&!scopeOpen&&!brush&&!sampler.showing&&!actionId&&!receipt?.expanded;
    return handlers.zoom?.(factor,allow?()=>openOrgans(true):undefined);
  }
  function onButton(e){
    const el=e.target.closest('button[data-care]');if(!el)return;
    e.stopPropagation();if(el.disabled||!active)return;
    const cmd=el.dataset.care,value=el.dataset.id;
    if(el.getAttribute('aria-disabled')==='true'&&cmd!=='sample-keep'){announce(el.dataset.reason??'지금 선택할 수 없습니다.');return;}
    if(cmd==='gesture-help'){showGestureHelp(gestureToggle.getAttribute('aria-expanded')!=='true');return;}
    if(cmd==='close'){if(!applying)finish();return;}
    if(cmd==='notebook'&&!applying){handlers.notebook?.();return;}
    if(applying||selecting)return;
    switch(cmd){
      case 'mist-drain':if(!actionId&&!sampler.showing&&!receipt?.expanded&&view.targets[0]?.mistRoots)handlers.workbench?.('mist-drain',metricId);break;
      case 'isle-net':
        if(!sampler.showing&&!applying&&!selecting&&view.islandWater){
          const prepared=actionId&&quote?.waterCost>view.islandWater.tank?{id:actionId,dose,scope:treatmentScope}:null;
          handlers.workbench?.('isle-net',metricId,prepared);
        }break;
      case 'bed-greenhouse':if(!actionId&&!sampler.showing&&view.greenhouse)handlers.workbench?.('greenhouse',metricId);break;
      case 'workbench':if(!actionId&&!sampler.showing&&!receipt?.expanded&&view.workbenchLabel)handlers.workbench?.();break;
      case 'scope':setScope(!scopeOpen);break;
      case 'scope-close':setScope(false);scopeButton.focus({preventScroll:true});break;
      case 'mode':
        scopeMode=value;scopeListOpen=true;
        if(value==='single'&&targetCount()>1)void select({kind:'single',site:view.selection.anchor});
        else paint();
        break;
      case 'all-candidates':allCandidates=!allCandidates;paint();break;
      case 'shape':brushShape=value;paint();break;
      case 'list':scopeListOpen=!scopeListOpen;paint();break;
      case 'more':case 'fewer':void select({kind:'nearby',site:view.selection?.anchor,count:clamp(targetCount()+(cmd==='more'?1:-1),1,capacity())});break;
      case 'candidate':{const c=view.candidates[Number(value)];if(c)void select({kind:scopeMode==='single'?'single':'toggle',site:c.address});break;}
      case 'brush':endSample();brush=brush===value?null:value;scopeOpen=false;actionId='';quote=null;paint();stage.focus({preventScroll:true});break;
      case 'brush-done':brush=null;paint();scopeButton.focus({preventScroll:true});break;
      case 'fold':folded=!folded;scopeOpen=false;paint();break;
      case 'group':setGroup(value);break;
      case 'overview-metric':{
        const metric=view.metrics.find(item=>item.id===value);
        if(metric){
          setGroup(metric.group,true,metric.id);
          tabs.find(tab=>tab.dataset.id===metric.group)?.focus({preventScroll:true});
        }
        break;
      }
      case 'sample':{
        input.cancel();clearReceipt();scopeOpen=false;brush=null;const previous=locatedKey;locatedKey='';handlers.locate?.(null,lastMetric);
        sampler.open(currentMetric(),previous);paint();bookBody.scrollTop=0;stage.focus({preventScroll:true});break;
      }
      case 'sample-close':closeSample();break;
      case 'tool-pick-ground':{
        if(pickingGround){cancelGroundPick();break;}
        const row=view.targets[0];if(actionId!=='sprinkle'||targetCount()!==1||row.address.kind!=='bed')break;
        input.cancel(true);forecastPanel.reset();
        if(handlers.focus?.('ground')===false)break;
        pickingGround=row.key;beginGroundAim();paint();stage.focus({preventScroll:true});break;
      }
      case 'tool-map-site':case 'tool-whole-bed':{
        const row=view.targets[0],at=cmd==='tool-map-site'?BED_SURFACE_POINTS[Number(value)]:null;
        if(actionId!=='sprinkle'||targetCount()!==1||row.address.kind!=='bed'||cmd==='tool-map-site'&&!at)break;
        setWaterTarget(at);
        break;
      }
      case 'sample-map-site':{
        const at=BED_SURFACE_POINTS[Number(value)],row=sampler.coreTarget();
        if(at&&sampler.mode==='core'&&!sampler.placing&&targetCount()===1&&row.address.kind==='bed'&&['moisture','surfaceMoisture'].includes(sampler.metric.id)){
          input.cancel();soilSpot=null;
          const found=frameSampleCore(sampler.chosenDepth(),at)!==false;
          paint();announce(found?bedOffsetLabel(at):'이 자리에서 흙을 뜰 수 없습니다.');
        }
        break;
      }
      case 'sample-wet-spot':{
        const row=sampler.coreTarget(),position=row&&handlers.coreOffset?.(row.address);
        if(sampler.mode==='core'&&!sampler.placing&&position&&targetCount()===1&&row.address.kind==='bed'&&['moisture','surfaceMoisture'].includes(sampler.metric.id)){
          groupId='water';setTool('sprinkle',{waterSpot:{key:row.key,x:position.x,z:position.z}});
        }
        break;
      }
      case 'sample-spot-cancel':chooseCoreSpot('current');break;
      case 'sample-mode':
        if(sampler.modeTo(value)){input.cancel();paint();if(value==='core'){frameSampleCore();paint();}stage.focus({preventScroll:true});}
        break;
      case 'sample-slot':sampler.slot(value);break;
      case 'sample-reset':sampler.clear();break;
      case 'sample-keep':void sampler.keep(value);break;
      case 'sample-load':if(sampler.load())stage.focus({preventScroll:true});break;
      case 'sample-here':{
        const depth=quoteBox.querySelector('input[name="care-probe-depth"]');
        if(depth)sampler.chooseDepth(depth.valueAsNumber);
        void sampler.sampleHere(true);break;
      }
      case 'metric':metricId=value;rankOrder=null;clearReceipt();paint();break;
      case 'locate':locate(view.targets[Number(value)]);break;
      case 'unlocate':locatedKey='';handlers.locate?.(null,lastMetric);paint();break;
      case 'single-target':{const row=view.targets[Number(value)];if(row){locatedKey='';void select({kind:'single',site:row.address});}break;}
      case 'soil-layer':{
        const layer=layers().find(l=>l.id===value);if(!layer)break;
        soilLayerId=layer.id;metricId=layer.metricIds[0];clearReceipt();focusCare('soil',layer.id);paint();break;
      }
      case 'tool':setTool(value);break;
      case 'cancel-tool':setTool('');break;
      case 'facing':case 'facing-preserve':
        if(actionId==='screen'&&dose>0&&(cmd==='facing-preserve'||Object.hasOwn(WIND_SIDES,value))){
          input.cancel(true);screenFacing=cmd==='facing-preserve'?undefined:value;quote=getQuote();paint();showScreenPreview();
        }break;
      case 'condition':if(action()?.scopeRule&&targetCount()>1){
        input.cancel(true);treatmentScope=value==='needed'?'needed':'all';quote=getQuote();paint();
      }break;
      case 'quote-more':quoteDetailsOpen=!quoteDetailsOpen;paint();break;
      case 'show-shared':{
        if(forecastPanel.showing)forecastPanel.close();
        const shared=quoteBox.querySelector('.care-shared');if(shared){shared.open=true;shared.scrollIntoView({block:'nearest'});shared.querySelector('summary').focus({preventScroll:true});}break;
      }
      case 'forecast':case 'forecast-again':
        input.cancel();void forecastPanel.open(cmd==='forecast-again');bookBody.scrollTop=0;
        quoteBox.querySelector('[data-care="forecast-close"]')?.focus({preventScroll:true});break;
      case 'forecast-close':
        forecastPanel.close();quoteBox.querySelector('[data-care="forecast"]')?.focus({preventScroll:true});break;
      case 'apply':void apply();break;
      case 'outcome':if(receipt){receipt.expanded=!receipt.expanded;bookBody.scrollTop=0;paint();}break;
      case 'organs':openOrgans();break;
      case 'receipt-close':clearReceipt();paint();stage.focus({preventScroll:true});break;
      case 'near':zoomCare(.83);break;
      case 'far':zoomCare(1.20);break;
      case 'center':handlers.focus?.(groundTarget()?'ground':'plant');break;
    }
  }
  scopePanel.addEventListener('focusin',e=>{
    const cell=e.target.closest('[data-position]');if(!cell)return;
    focusedPosition=Number(cell.dataset.position);
    scopePanel.querySelectorAll('[data-position]').forEach(n=>{n.tabIndex=n===cell?0:-1;});
    const hint=scopePanel.querySelector('.care-grid-focus');if(hint)hint.textContent=cell.dataset.hint;
  },options);
  bookBody.addEventListener('focusin',e=>{
    const cell=e.target.closest('.care-water-map button[data-id]');if(!cell)return;
    for(const other of cell.parentElement.querySelectorAll('button[data-id]'))other.tabIndex=other===cell?0:-1;
  },options);
  dialog.addEventListener('pointerdown',()=>{dialog.dataset.keyboard='false';},{...options,capture:true});
  dialog.addEventListener('click',onButton,options);
  dialog.addEventListener('input',e=>{
    if(e.target.name==='care-forecast-time')forecastPanel.change(e.target,quoteBox);
    if(e.target.name==='care-probe-depth'){
      sampler.chooseDepth(e.target.valueAsNumber);
      const formatted=measure(e.target.valueAsNumber,'cm',1);
      e.target.setAttribute('aria-valuetext',formatted);
      e.target.closest('label').querySelector('output').textContent=formatted;
    }
  },options);
  dialog.addEventListener('change',e=>{
    if(e.target.name==='care-core-spot'){chooseCoreSpot(e.target.value);return;}
    if(e.target.name==='care-probe-depth'){
      if(sampler.chooseDepth(e.target.valueAsNumber))frameSampleCore(e.target.valueAsNumber);
      return;
    }
    if(e.target.name==='care-sample-kept'){sampler.pickKept(e.target.value);return;}
    if(e.target.name==='care-sample-site'){
      sampler.setSite(e.target.value);if(sampler.mode==='core'){paint();frameSampleCore();}return;
    }
    if(forecastPanel.change(e.target,quoteBox))return;
    if(e.target.name==='care-rank'){rankOrder=e.target.value;paint();return;}
    if(e.target.name!=='care-dose'||!active||applying)return;
    const a=action(),choice=a?.doses[Number(e.target.value)];if(!choice)return;
    dose=choice.value;quote=getQuote(a.id,dose);paint();showScreenPreview();
  },options);
  dialog.addEventListener('cancel',e=>{e.preventDefault();escape();},options);
  dialog.addEventListener('close',()=>{if(active&&!dialog.open)finish();},options);
  function frameSampleCore(depthCm,coreOffsetMm,coreSide){
    const row=sampler.coreTarget(),layer=sampler.layer;if(!row||!layer)return;
    if(targetCount()>1)handlers.locate?.(row.address,sampler.metric.id);
    return focusCare('soil',{soilLayer:layer.id,...(Number.isFinite(depthCm)?{depthCm}:{}),...(coreOffsetMm?{coreOffsetMm}:{}),...(coreSide?{coreSide}:{})},row.key);
  }
  function chooseCoreSpot(choice){
    const row=sampler.coreTarget(),cm=sampler.chosenDepth();
    if(choice==='pick'){
      if(!sampler.place(true))return;
      input.cancel();
      if(targetCount()>1)handlers.locate?.(row.address,sampler.metric.id);
      if(row.address.kind==='bed'){handlers.focus?.('ground');beginGroundAim();}else if(targetCount()===1)handlers.focus?.('plant');
      paint();stage.focus({preventScroll:true});announce('포기 곁에서 시료를 뜰 흙을 눌러 주세요.');return;
    }
    const reference=choice==='reference'?sampler.referenceOffset():null;
    const direction=['north','east','south','west'].includes(choice)?choice:null;
    if(choice!=='current'&&!reference&&!direction||!sampler.place(false))return;
    if(reference||direction)soilSpot=null;
    const found=frameSampleCore(cm,reference,direction)!==false;
    paint();stage.focus({preventScroll:true});
    announce(found?bedOffsetLabel(handlers.coreOffset?.(row.address))||'이 흙자리의 단면을 열었습니다.':'이 자리에서 흙을 뜰 수 없습니다.');
  }
  function closeSample(){
    input.cancel();const core=sampler.mode==='core';endSample();paint();if(core)handlers.focus?.('plant');
    q('[data-care="sample"]')?.focus({preventScroll:true});
  }
  function escape(){
    if(gestureToggle.offsetWidth&&gestureToggle.getAttribute('aria-expanded')==='true'){showGestureHelp(false);gestureToggle.focus({preventScroll:true});return;}
    if(applying)return;
    if(input.pressed){input.cancel(true);return;}
    if(scopeOpen){setScope(false);scopeButton.focus({preventScroll:true});}
    else if(brush){brush=null;paint();}
    else if(pickingGround){cancelGroundPick();}
    else if(sampler.placing){chooseCoreSpot('current');}
    else if(sampler.showing){closeSample();}
    else if(forecastPanel.showing){forecastPanel.close();quoteBox.querySelector('[data-care="forecast"]')?.focus({preventScroll:true});}
    else if(actionId)setTool('');
    else if(receipt?.expanded){receipt.expanded=false;paint();footer.querySelector('[data-care="outcome"]')?.focus({preventScroll:true});}
    else finish();
  }
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();dialog.dataset.keyboard='true';if(!active||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='Escape'){e.preventDefault();if(!e.repeat)escape();return;}
    const mapCell=e.target.closest('.care-water-map button[data-id]'),gridCell=e.target.closest('[data-position]');
    if(mapCell||gridCell){
      const board=mapCell?mapCell.parentElement:gridCell.closest('.care-site-grid');
      const attr=mapCell?'data-id':'data-position',get=h=>board.querySelector('['+attr+'="'+h+'"]');
      const position=Number((mapCell??gridCell).getAttribute(attr));
      const next=nextGridCell(position,e.key,h=>Boolean(get(h)),mapCell?3:Number(board.dataset.cols),mapCell?3:Number(board.dataset.rows));
      if(next!==null){e.preventDefault();get(next)?.focus();return;}
    }
    const t=e.target.closest('[role="tab"]');
    const verticalTab=t&&tabStrip.getAttribute('aria-orientation')==='vertical';
    if(t&&(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||verticalTab&&['ArrowUp','ArrowDown'].includes(e.key))){
      e.preventDefault();const i=tabs.indexOf(t),n=tabs.length;
      const backward=e.key==='ArrowLeft'||e.key==='ArrowUp';
      const next=tabs[e.key==='Home'?0:e.key==='End'?n-1:(i+(backward?-1:1)+n)%n];
      setGroup(next.dataset.id);next.focus({preventScroll:true});return;
    }
    if(e.target!==stage)return;
    if(scopeOpen){
      if((e.key==='Enter'||e.code==='Space')&&!e.repeat){e.preventDefault();setScope(false);}
      return;
    }
    const step=e.shiftKey?.20:.095;
    const arrows={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
    if(arrows[e.key]){
      e.preventDefault();const [dx,dy]=arrows[e.key];
      if(groundTarget()&&!e.shiftKey){
        const rect=stage.getBoundingClientRect(),stride=Math.min(rect.width,rect.height)*.065;
        setGroundAim(aimX+Math.sign(dx)*stride/Math.max(1,rect.width),aimY+Math.sign(dy)*stride/Math.max(1,rect.height));
        drawAimReading();
      }else handlers.orbit?.(dx,dy);
    }
    else if(['+','=','-','_'].includes(e.key)){e.preventDefault();zoomCare(e.key==='-'||e.key==='_'?1.15:.87);}
    else if(e.key==='Home'){e.preventDefault();if(groundTarget())setGroundAim(.5,.5);handlers.focus?.(groundTarget()?'ground':'plant');}
    else if((e.key==='Enter'||e.code==='Space')&&!e.repeat){
      e.preventDefault();
      if(groundTarget()){pickAimedGround();return;}
      if(sampler.showing){void sampler.sampleHere(true);}else if(brush){brush=null;paint();}else if(action())void apply();else setScope(true);
    }else if(/^[0-3]$/.test(e.key)&&action()&&!input.pressed){
      const a=action(),choice=a.doses.find(d=>d.value===Number(e.key));if(!choice)return;
      e.preventDefault();dose=choice.value;quote=getQuote();paint();showScreenPreview();announce(a.label+' · '+choice.label,false);
    }
  },options);
  dialog.addEventListener('keyup',e=>e.stopPropagation(),options);
  const sampler=createFieldSampler({readAt:handlers.readAt,getView:()=>view,paint,announce,preview:handlers.toolPreview,keyOf:handlers.key,keepReading:handlers.keepReading,keptReadings:handlers.keptReadings,coreHit:handlers.coreHit,coreOffset:handlers.coreOffset});
  const forecastPanel=createForecastPanel({forecast:handlers.forecast,context:()=>({action:action(),dose,quote,...careOptions(),targets:view?.targets??[]}),paint,markup});
  const input=bindCareStage(stage,{...handlers,zoom:zoomCare},{
    state:()=>({active,busy:applying||selecting,scopeOpen,brush,brushShape,room:Math.max(0,capacity()-targetCount()),probe:groundTarget()?null:sampler.metric,probeCore:sampler.mode==='core',tool:pickingGround?null:action(),pickingGround:Boolean(groundTarget()),facing:screenFacing,waterSpot,dose,quote}),
    aimAtGround(x,y){const r=stage.getBoundingClientRect();setGroundAim((x-r.left)/r.width,(y-r.top)/r.height);},
    owns:directTarget,probeHit:sampler.accepts,candidate:site=>view.candidates.some(c=>matchesSite(c,site,handlers.key)),announce,dismissScope:()=>setScope(false),pick:chooseHit,
    setDose(value){if(!actionId||value===dose)return;dose=value;quote=getQuote();paint();},
    applyBrush(op,sites){void select({kind:op==='add'?'addMany':'removeMany',sites});},
  },options);
  return {open,openReading,openWaterSpot,refresh,close:finish,get showing(){return active;},dispose(){finish();cleanup.abort();observer.disconnect();tabObserver.disconnect();dialog.remove();}};
}
