import {WILDLIFE_HABITATS} from './wildlife-species.js';
import {specimenImage} from './specimen-image.js';
import { REGIONS } from './farm.js';
import { WILDLIFE, BEHAVIORS, hostLabel, recordWildlife, wildlifeConditions } from './wildlife-album.js';
import { AIM_Y, aimRadius } from './wildlife-sight.js';
import './wildlife-lens.css';

const clock=c=>String(c.hour).padStart(2,'0')+':'+String(c.minute).padStart(2,'0');
export function wildlifeBook(album,{outdoors=true,habitatId=null}={}){
  const notes=Object.values(album.entries).sort((a,b)=>b.lastAt-a.lastAt);
  const button=outdoors?'<button type="button" class="action" data-cmd="wildlife-start">관찰 렌즈 들기 <kbd class="wildlife-key">I</kbd><kbd class="wildlife-pad-key">↑</kbd></button>':
    '<p>야외 정원과 비안개숲, 검은모래섬에서 관찰 렌즈를 들 수 있어요.</p>';
  const rows=notes.map(n=>{
    const c=wildlifeConditions(n,n.lastAt),first=wildlifeConditions(n,n.firstAt),site=WILDLIFE_HABITATS[n.habitatId]??REGIONS[n.regionId];
    const host=hostLabel(n.host),again=n.days>1?' · 첫 관찰 '+first.day+'일째 · '+n.days+'일 관찰':'';
    const portrait=specimenImage('wildlife-'+n.speciesId);
    return '<article class="entry wildlife-entry"><img class="wildlife-specimen" src="'+portrait+'" width="76" height="68" loading="lazy" alt="">'+
      '<div class="entry-body"><strong>'+WILDLIFE[n.speciesId].name+' · '+BEHAVIORS[n.behavior]+'</strong>'+
      '<small>'+site.name+' · '+site.climate+' · '+c.year+'년 '+c.season+' '+c.seasonDay+'일 · '+clock(c)+'</small>'+
      '<small>'+c.weather+' · '+c.temperature+'°C · 습도 '+c.humidity+'%'+(host?' · '+host+' 방문':'')+again+'</small></div></article>';
  }).join('');
  return '<p>렌즈의 원 안에 가까운 생물을 맞추면 실제로 보이는 행동을 기록할 수 있어요.</p>'+(WILDLIFE_HABITATS[habitatId]?'<p>'+WILDLIFE_HABITATS[habitatId].tip+'</p><button class="action alt" data-cmd="wildlife-habitat">관찰 자리까지 걸어가기</button>':'')+button+
    '<section class="specimen"><h3>관찰한 생물 '+new Set(notes.map(n=>n.speciesId)).size+'종 · 기록 '+notes.length+'건</h3>'+
    (rows||'<p>낮에는 텃밭의 꽃 주변을, 맑은 봄밤에는 풀밭 위의 작은 불빛을 살펴보세요.</p>')+'</section>';
}

export function setupWildlifeLens({sight,available,equipped,equip,unequip=()=>{},habitat=()=>null,farm,album,changed,notify}){
  const game=document.querySelector('#game'),view=document.querySelector('#view');
  const root=document.createElement('section');
  root.className='wildlife-observer';root.setAttribute('aria-label','야외 생물 관찰');root.hidden=true;
  root.innerHTML='<div class="wildlife-reticle" aria-hidden="true"><i></i></div><div class="wildlife-mark" aria-hidden="true"></div>'+
    '<div class="wildlife-strip"><img class="wildlife-portrait" alt="" width="58" height="58" hidden><div class="wildlife-caption" role="status" aria-live="polite"><strong></strong><small></small></div>'+
    '<button type="button" data-wildlife="record"><kbd>E</kbd> 기록</button><button type="button" data-wildlife="close" aria-label="생물 관찰 끝내기"><kbd class="wildlife-pad-key"></kbd> 종료</button></div>';
  const ring=root.querySelector('.wildlife-reticle'),mark=root.querySelector('.wildlife-mark');
  const title=root.querySelector('strong'),detail=root.querySelector('small'),submit=root.querySelector('[data-wildlife=record]');
  const portrait=root.querySelector('.wildlife-portrait');
  let showing=false,busy=false,run=0,lastKey='',lastSize=0,portraitId='';
  game.append(root);
  function close(){
    if(!showing)return;
    showing=false;busy=false;run++;sight.close();unequip();root.hidden=true;game.classList.remove('wildlife-mode');
    if(root.contains(document.activeElement))view.focus({preventScroll:true});
  }
  function update(){
    if(!showing)return;
    if(!available()||!equipped()||!sight.active){close();return;}
    const radius=aimRadius(view.clientWidth,view.clientHeight);
    if(lastSize!==radius){lastSize=radius;ring.style.width=ring.style.height=radius*2+'px';}
    const sample=sight.focus,h=hostLabel(sample?.host),key=[sample?.speciesId,sample?.behavior,h,busy,sight.unavailable].join('|');
    if(lastKey!==key){
      lastKey=key;
      const speciesId=sample?.speciesId??'';
      portrait.hidden=!speciesId;
      if(speciesId&&speciesId!==portraitId){
        portraitId=speciesId;portrait.src=specimenImage('wildlife-'+speciesId);
      }
      title.textContent=sample?WILDLIFE[sample.speciesId].name:'생물 관찰';
      detail.textContent=sight.unavailable?'이 기기에서는 렌즈의 시야를 확인할 수 없어요.':busy?'지금 보이는 모습 확인 중':
        sample?BEHAVIORS[sample.behavior]+(h?' · '+h:''):'가까운 생물을 원 안에 맞춰 주세요.';
      submit.disabled=!sample||busy;ring.classList.toggle('is-focused',!!sample);
    }
    mark.hidden=!sample;
    if(sample){mark.style.left=(sample.x*100)+'%';mark.style.top=(sample.y*100)+'%';}
  }
  function open(){
    if(showing)return true;
    if(!available()){notify('야외 정원에서 생물 관찰 렌즈를 들 수 있어요.');return false;}
    equip();sight.open();showing=true;run++;lastKey='';lastSize=0;root.hidden=false;game.classList.add('wildlife-mode');
    ring.style.top=(AIM_Y*100)+'%';view.focus({preventScroll:true});update();return true;
  }
  async function record(){
    if(!showing||busy||!available()||!equipped())return false;
    if(!sight.focus){notify('생물이 원 안에 들어오면 기록할 수 있어요.');return false;}
    const token=run;busy=true;update();
    const sample=await sight.confirm();
    if(token!==run||!showing)return false;
    busy=false;
    if(!sample||!available()||!equipped()){notify('생물이 보일 때 다시 기록해 주세요.');update();return false;}
    const outcome=recordWildlife(album,farm,sample,habitat());
    if(outcome.ok)changed();notify(outcome.message);update();return outcome.ok;
  }
  function handleKey(e){
    if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target?.matches?.('input,textarea,select,[contenteditable]'))return false;
    if(e.code==='KeyI'&&(showing||available())){e.preventDefault();if(showing)close();else open();return true;}
    if(!showing)return false;
    if(e.code==='Escape'){e.preventDefault();close();return true;}
    if(e.code==='Enter'&&e.target?.closest?.('button'))return true;
    if(e.code==='KeyE'||e.code==='Enter'){e.preventDefault();void record();return true;}
    return false;
  }
  function click(e){const action=e.target.closest('[data-wildlife]')?.dataset.wildlife;if(action==='record')void record();if(action==='close')close();}
  root.addEventListener('click',click);
  return {open,close,record,handleKey,update,get showing(){return showing;},
    dispose(){close();root.removeEventListener('click',click);root.remove();}};
}
