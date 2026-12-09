import {POT_YARD,defaultPotSpot,potSpot,yardEdge} from './pot-yard-layout.js';
import {potExposure} from './pot-microclimate.js';
import {placePot} from './pot-yard.js';
import './placement-interface.css';
import './pot-placement.css';

const directions={left:[-.25,0],right:[.25,0],up:[0,-.25],down:[0,.25]};
const keyDirection={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down'};

export function potPlacement({farm,potYard,scene,changed,hint}){
  const dialog=document.createElement('dialog');
  dialog.id='pot-placer';dialog.className='placement-workbench';
  dialog.setAttribute('aria-labelledby','pot-placement-title');
  dialog.setAttribute('aria-describedby','pot-placement-hint');
  dialog.innerHTML=`<section class="placement-card pot-placement-card" tabindex="-1">
    <header class="placement-title"><h2 id="pot-placement-title"></h2></header>
    <p id="pot-placement-hint" class="placement-hint">
      <span class="placement-pointer-hint">마당을 끌거나 눌러 고른 뒤, 화살표로 자리를 맞추세요.</span>
      <span class="placement-key-hint">마당을 누르거나 방향키로 25cm씩 자리를 맞추세요.</span>
      <span class="placement-pad-hint">십자키로 25cm씩 조정 · <kbd data-placement-binding="confirm">A</kbd> 놓기 · <kbd data-placement-binding="back">B</kbd> 취소</span>
    </p>
    <output class="pot-position" aria-live="polite" aria-atomic="true"></output>
    <div class="pot-placement-actions">
      <div class="pot-placement-arrows" role="group" aria-label="25센티미터씩 자리 조정">
        <button type="button" data-nudge="up" aria-label="북쪽으로 25센티미터">↑</button>
        <button type="button" data-nudge="left" aria-label="서쪽으로 25센티미터">←</button>
        <button type="button" data-nudge="down" aria-label="남쪽으로 25센티미터">↓</button>
        <button type="button" data-nudge="right" aria-label="동쪽으로 25센티미터">→</button>
      </div>
      <div class="placement-commands">
        <button type="button" data-place-pot="back">취소</button>
        <button type="button" class="placement-apply" data-place-pot="confirm">여기에 놓기</button>
      </div>
    </div>
  </section>`;
  document.querySelector('#game').append(dialog);
  const confirm=dialog.querySelector('[data-place-pot=confirm]'),status=dialog.querySelector('output'),card=dialog.querySelector('.pot-placement-card');
  let position=null,spot=null,id=null,region='',pointer=null;
  function choose(x,z){
    if(!Number.isFinite(x)||!Number.isFinite(z))return;
    const p=POT_YARD;
    const next={x:Math.round(Math.max(p.x-p.width/2-1,Math.min(p.x+p.width/2+1,x))*4)/4,
      z:Math.round(Math.max(p.z-p.depth/2-1,Math.min(p.z+p.depth/2+1,z))*4)/4};
    if(position?.x===next.x&&position.z===next.z)return;
    position=next;
    spot=potSpot(potYard.gardens[region],position.x,position.z,id);
    const player=scene.position(),overPlayer=Math.hypot(position.x-player.x,position.z-player.z)<.64;
    if(overPlayer)spot=null;
    if(!spot&&document.activeElement===confirm)card.focus({preventScroll:true});
    confirm.disabled=!spot;scene.previewPot(position.x,position.z,!!spot);
    const horizontal=Math.round((position.x-p.x+p.width/2)*100)/100,vertical=Math.round((position.z-p.z+p.depth/2)*100)/100;
    status.dataset.valid=String(!!spot);
    const message=spot?potExposure(spot.x,spot.z).name+' · 서쪽 경계에서 '+horizontal+'m, 북쪽 경계에서 '+vertical+'m':
      overPlayer?'정원사가 서 있는 곳에서 조금 옮겨 주세요.':yardEdge(position.x,position.z)>-.43?'경계석 안쪽에 놓아 주세요.':'다른 토분에서 조금 떨어진 곳을 골라 주세요.';
    if(status.textContent!==message)status.textContent=message;
  }
  function close(){
    if(!dialog.open)return;
    dialog.close();position=null;spot=null;pointer=null;scene.setYardView(false);scene.pause(false);
    document.querySelector('#view').focus({preventScroll:true});
  }
  function commit(){
    if(!spot||region!==farm.regionId)return;
    const result=placePot(potYard,farm,spot.x,spot.z,id);
    if(result.ok){close();changed();}
    hint(result.message);
  }
  function nudge(dir){
    const d=directions[dir];if(position&&d)choose(position.x+d[0],position.z+d[1]);
  }
  dialog.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(b){if(b.dataset.nudge)nudge(b.dataset.nudge);if(b.dataset.placePot==='confirm')commit();if(b.dataset.placePot==='back')close();return;}
  });
  function pick(e){
    const point=scene.yardPoint(e.clientX,e.clientY);
    if(point)choose(point.x,point.z);
  }
  dialog.addEventListener('pointerdown',e=>{
    if(e.target!==dialog||!e.isPrimary||e.button!==0)return;
    pointer=e.pointerId;dialog.setPointerCapture(pointer);e.preventDefault();pick(e);
  });
  dialog.addEventListener('pointermove',e=>{
    if(e.pointerId===pointer&&document.elementFromPoint(e.clientX,e.clientY)===dialog)pick(e);
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    dialog.addEventListener(type,e=>{if(e.pointerId===pointer)pointer=null;});
  }
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  dialog.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    e.stopPropagation();
    if(keyDirection[e.code]){e.preventDefault();nudge(keyDirection[e.code]);}
    if(e.code==='Enter'&&!e.repeat&&(e.target===dialog||e.target===card)){e.preventDefault();commit();}
  });
  return {close,get showing(){return dialog.open;},open(index){
    if(dialog.open||scene.indoor||scene.trail)return;
    region=farm.regionId;id=index;
    const p=defaultPotSpot(potYard.gardens[region],id);if(!p)return;
    dialog.querySelector('h2').textContent=id===null?'새 토분 놓기':(id+1)+'번 토분 옮기기';
    scene.pause(true);dialog.showModal();scene.setYardView(true);choose(p.x,p.z);
    card.focus({preventScroll:true});
  }};
}
