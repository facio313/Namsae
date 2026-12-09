import {REGIONS} from './farm.js';
import {FENCE_SIDES,FENCE_STYLES,GATE_STYLES,GARDEN_GATE,getFenceDesign,applyFenceDesign} from './garden-fence.js';
import './placement-interface.css';
import './fence-editor.css';

const locations=[...FENCE_SIDES,'입구'];
const selectionAt=i=>i===4?'gate':i;
const isSection=value=>value==='gate'||(Number.isInteger(value)&&value>=0&&value<4);
const sameDesign=(a,b)=>a&&b&&a.gate===b.gate&&a.sides.every((value,i)=>value===b.sides[i]);

function styleButtons(styles){
  return Object.entries(styles).map(([id,name])=>
    `<button type="button" id="fence-style-${id}" data-fence-style="${id}" aria-pressed="false"><i class="fence-swatch swatch-${id}" aria-hidden="true"></i><span>${name}</span></button>`).join('');
}

export function setupFenceEditor({farm,prefs,enclosures,scene,changed,hint}){
  const dialog=document.createElement('dialog');
  dialog.id='fence-editor';dialog.className='placement-workbench';dialog.setAttribute('aria-labelledby','fence-editor-title');
  dialog.setAttribute('aria-describedby','fence-pick-hint');
  dialog.innerHTML=`<section class="placement-card fence-editor-card">
    <header class="placement-title"><div><p class="fence-region"></p><h2 id="fence-editor-title">울타리 공방</h2></div>
      <p class="placement-hint fence-pick-hint" id="fence-pick-hint">
        <span class="placement-pointer-hint">울타리를 누르거나 쓸어 구간을 고르세요.</span>
        <span class="placement-key-hint">울타리를 누르거나 1–5로 구간 선택 · Tab과 Enter로 모양 선택</span>
        <span class="placement-pad-hint">십자키 이동 · <kbd data-placement-binding="confirm">A</kbd> 선택 · <kbd data-placement-binding="back">B</kbd> 취소</span>
      </p></header>
    <div class="fence-parts" role="tablist" aria-label="꾸밀 울타리 구간">${locations.map((name,i)=>
      `<button type="button" id="fence-tab-${i}" role="tab" aria-controls="fence-options" data-fence-part="${i}">${name}</button>`).join('')}</div>
    <div id="fence-options" role="tabpanel">
      <div class="fence-styles" data-fence-options="sides">${styleButtons(FENCE_STYLES)}</div>
      <div class="fence-styles" data-fence-options="gate" hidden>${styleButtons(GATE_STYLES)}</div>
    </div>
    <footer><output aria-live="polite" aria-atomic="true"></output>
      <div class="placement-commands"><button type="button" id="fence-cancel" data-fence-cancel>취소</button><button type="button" class="placement-apply" id="fence-apply" data-fence-apply>적용</button></div></footer>
  </section>`;
  document.querySelector('#game').append(dialog);
  const tabs=[...dialog.querySelectorAll('[data-fence-part]')],variants=[...dialog.querySelectorAll('[data-fence-style]')];
  const groups=dialog.querySelectorAll('[data-fence-options]'),panel=dialog.querySelector('#fence-options');
  const apply=dialog.querySelector('[data-fence-apply]'),status=dialog.querySelector('output');
  let region=null,baseline=null,draft=null,selected=0,pointer=null;

  function refresh(){
    const gate=selected==='gate',index=gate?4:selected;
    const style=gate?draft.gate:draft.sides[selected],labels=gate?GATE_STYLES:FENCE_STYLES;
    tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;});
    panel.setAttribute('aria-labelledby',tabs[index].id);
    groups.forEach(group=>{group.hidden=group.dataset.fenceOptions!==(gate?'gate':'sides');});
    for(const button of variants)button.setAttribute('aria-pressed',String(button.dataset.fenceStyle===style));
    const dirty=!sameDesign(baseline,draft);
    apply.disabled=!dirty;
    status.textContent=locations[index]+' · '+labels[style]+(dirty?' · 미리보기':'');
  }

  function select(value,focus=false){
    if(!draft||!isSection(value))return;
    if(value!==selected){selected=value;scene.previewFence(draft,selected);refresh();}
    if(focus)tabs[selected==='gate'?4:selected].focus({preventScroll:true});
  }

  function finish(){
    if(!region)return;
    const saved=getFenceDesign(enclosures,farm.regionId);
    scene.setFenceView(false,saved,selected);
    region=null;baseline=null;draft=null;pointer=null;scene.pause(false);
    document.querySelector('#view')?.focus({preventScroll:true});
  }
  function close(){if(dialog.open)dialog.close();finish();}
  function open(){
    if(dialog.open||scene.indoor||scene.building||scene.island||scene.trail||scene.sailing||scene.place?.id!==GARDEN_GATE.id)return false;
    baseline=getFenceDesign(enclosures,farm.regionId);if(!baseline)return false;
    region=farm.regionId;draft={sides:baseline.sides.slice(),gate:baseline.gate};selected=0;
    dialog.querySelector('.fence-region').textContent=prefs.gardenNames?.[region]??REGIONS[region].name;
    scene.pause(true);refresh();dialog.showModal();scene.setFenceView(true,draft,selected);
    tabs[0].focus({preventScroll:true});return true;
  }
  function commit(){
    if(!draft||apply.disabled)return;
    if(farm.regionId!==region||!sameDesign(baseline,getFenceDesign(enclosures,region))){
      close();hint('정원 상태가 달라졌어요. 문패에서 울타리를 다시 확인해 주세요.');return;
    }
    const result=applyFenceDesign(enclosures,region,draft);
    if(result.ok){close();changed();}
    hint(result.message);
  }
  dialog.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b||!dialog.contains(b)||!draft)return;
    if(b.hasAttribute('data-fence-cancel')){close();return;}
    if(b.hasAttribute('data-fence-apply')){commit();return;}
    if(b.hasAttribute('data-fence-part')){select(selectionAt(Number(b.dataset.fencePart)));return;}
    const value=b.dataset.fenceStyle,gate=selected==='gate';
    if(!Object.hasOwn(gate?GATE_STYLES:FENCE_STYLES,value))return;
    if(gate)draft.gate=value;else draft.sides[selected]=value;
    scene.previewFence(draft,selected);refresh();
  });

  function pick(e){select(scene.fenceSectionAt(e.clientX,e.clientY));}
  dialog.addEventListener('pointerdown',e=>{
    if(e.target!==dialog||e.button!==0||!e.isPrimary)return;
    pointer=e.pointerId;dialog.setPointerCapture(pointer);e.preventDefault();pick(e);
  });
  dialog.addEventListener('pointermove',e=>{
    if(e.pointerId!==pointer)return;
    // A captured gesture can move over the controls; keep their underlying
    // scene sections unselected until the pointer re-enters the visible view.
    if(document.elementFromPoint(e.clientX,e.clientY)===dialog)pick(e);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    dialog.addEventListener(type,e=>{if(e.pointerId===pointer)pointer=null;});
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  dialog.addEventListener('close',()=>{if(!dialog.open)finish();});
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='Escape'){e.preventDefault();close();return;}
    const digit=Number(e.key);
    if(/^[1-5]$/.test(e.key)){e.preventDefault();select(selectionAt(digit-1),true);return;}
    const tab=e.target.closest('[data-fence-part]');if(!tab)return;
    const i=Number(tab.dataset.fencePart);
    const next={ArrowLeft:(i+4)%5,ArrowRight:(i+1)%5,Home:0,End:4}[e.key];
    if(next!==undefined){e.preventDefault();select(selectionAt(next),true);}
  });
  return {open,close,get showing(){return dialog.open;}};
}
