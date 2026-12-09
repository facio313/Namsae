import {careSiteKey,resolveCareSite} from './care-sites.js';
import {careSelection,careSkill} from './plant-care.js';
import {targetUnit} from './plant-care-display.js';

// Start with the plant under the pointer when possible. If the box began on
// bare ground, choose the largest connected set in one planting area.
export function careGroupInBox(ctx,hits,first){
  const unique=new Map();
  for(const hit of hits){
    const site=resolveCareSite(ctx,hit?.site??hit?.address??hit);
    if(site)unique.set(site.key,site.address);
  }
  const choices=[...unique.values()],preferred=unique.get(careSiteKey(first));
  if(preferred)return careSelection(ctx,preferred,choices.length,choices);
  let best=null;
  for(const anchor of choices){
    const next=careSelection(ctx,anchor,choices.length,choices);
    if(!best||next.targets.length>best.targets.length)best=next;
    if(best.targets.length===best.capacity)break;
  }
  return best;
}

export function setupWorldCareSelection({game,canvas,button,ctx,scene,available,nearest,open,onPause,restore}){
  const overlay=document.createElement('div');
  overlay.className='care-world-area';overlay.hidden=true;
  overlay.innerHTML=`<div class="care-world-box" hidden></div>
    <section class="care-world-guide" aria-label="모둠 범위 선택">
      <div class="care-world-heading"><strong>모둠 선택</strong><span class="care-world-capacity"></span></div>
      <p>함께 돌볼 식물을 둘러 끌고 손을 놓으세요.</p>
      <output role="status" aria-live="polite"></output>
      <div class="care-world-actions">
        <button type="button" data-sweep="near">가까운 모둠 확대</button>
        <button type="button" data-sweep="cancel">취소</button>
      </div>
    </section>`;
  game.append(overlay);
  const box=overlay.querySelector('.care-world-box'),status=overlay.querySelector('output'),nearButton=overlay.querySelector('[data-sweep="near"]');
  let active=false,drag=null,group=null,pending=0,last='',restoreFocus=null;
  function mark(next){
    group=next;
    const signature=next?.targets.map(careSiteKey).join('|')??'';
    if(last!==signature){scene.careMarkGroup?.(next?.targets??[]);last=signature;}
    const message=group?group.targets.length+targetUnit(group.targets)+' 선택':'선택한 포기가 없습니다.';
    if(status.textContent!==message)status.textContent=message;
  }
  function begin(){
    if(!available()||careSkill(ctx.farm).capacity<2)return false;
    if(active)return true;
    active=true;restoreFocus=document.activeElement;onPause();
    game.classList.add('choosing-care-plants');overlay.hidden=false;
    const anchor=nearest()?.address,skill=careSkill(ctx.farm);
    overlay.querySelector('.care-world-capacity').textContent='최대 '+skill.capacity+'자리';
    nearButton.disabled=!anchor;
    mark(anchor?careSelection(ctx,anchor,skill.capacity):null);
    canvas.focus({preventScroll:true});
    return true;
  }
  function cancel(){
    if(!active)return;
    active=false;cancelAnimationFrame(pending);pending=0;box.hidden=true;
    const id=drag?.id;drag=null;
    if(id!=null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    scene.careMarkGroup?.([]);last='';group=null;overlay.hidden=true;game.classList.remove('choosing-care-plants');
    restore();
    if(restoreFocus?.isConnected)restoreFocus.focus({preventScroll:true});
    restoreFocus=null;
  }
  function finish(next){
    if(!next?.targets.length)return;
    cancel();open(next.anchor,next.targets);
  }
  function measure(){
    pending=0;if(!drag)return;
    const {x,y,atX,atY,first}=drag,rect={left:Math.min(x,atX),top:Math.min(y,atY),width:Math.abs(x-atX),height:Math.abs(y-atY)};
    if(rect.width+rect.height<8){
      box.hidden=true;mark(first?careSelection(ctx,first):null);return;
    }
    box.hidden=false;
    Object.assign(box.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
    mark(careGroupInBox(ctx,scene.careSitesInRect(rect),first));
  }
  function consume(e){e.preventDefault();e.stopImmediatePropagation();}
  canvas.addEventListener('pointerdown',e=>{
    if(!active&&!(e.shiftKey&&e.button===0&&begin()))return;
    if(e.button!==0)return;
    consume(e);
    if(drag){cancel();return;}
    const first=scene.careHit(e.clientX,e.clientY)?.site;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,atX:e.clientX,atY:e.clientY,first};
    canvas.setPointerCapture(e.pointerId);measure();
  },true);
  canvas.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    consume(e);drag.atX=e.clientX;drag.atY=e.clientY;
    if(!pending)pending=requestAnimationFrame(measure);
  },true);
  canvas.addEventListener('pointerup',e=>{
    if(!drag||e.pointerId!==drag.id)return;
    consume(e);drag.atX=e.clientX;drag.atY=e.clientY;cancelAnimationFrame(pending);measure();
    const id=drag.id;drag=null;box.hidden=true;
    if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
    if(group)finish(group);else status.textContent='범위 안에 식물이 없어요. 다른 자리를 골라 주세요.';
  },true);
  canvas.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId){consume(e);cancel();}},true);
  canvas.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)cancel();});
  overlay.addEventListener('click',e=>{
    const cmd=e.target.closest('button')?.dataset.sweep;
    if(cmd==='cancel')cancel();
    if(cmd==='near'){
      const anchor=nearest()?.address;
      if(anchor)finish(careSelection(ctx,anchor,careSkill(ctx.farm).capacity));
    }
  });
  button.addEventListener('click',()=>begin());
  window.addEventListener('keydown',e=>{
    if(e.isComposing||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target.matches?.('input,textarea,select,[contenteditable]'))return;
    if(!active){if(e.code==='KeyG'&&begin())consume(e);return;}
    if(e.code==='Escape'||e.code==='KeyG'){consume(e);cancel();}
    else if(e.code==='Enter'&&e.target===canvas&&!nearButton.disabled){consume(e);nearButton.click();}
  },true);
  window.addEventListener('blur',cancel);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
  return {begin,cancel,confirm(){if(active)finish(group);},get active(){return active;}};
}
