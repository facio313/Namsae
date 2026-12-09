import {REGIONS} from './farm.js';
import {SEASONS} from './seasons.js';
import {trailSpec} from './trail-world-paths.js';
import {PHOTO_LIMIT,renameGardenPhotoNote,removeGardenPhoto,samePhotoSite} from './garden-photo-album.js';
import {escapeText} from './panel-text.js';
import './photo-album-ui.css';

const weather={clear:'맑음',cloudy:'구름',mist:'안개',rain:'비',snow:'눈'};
const pad=n=>String(n).padStart(2,'0');
const date=p=>p.year+'년차 '+SEASONS.find(s=>s.id===p.seasonId).name+' '+p.seasonDay+'일';
const time=p=>pad(p.hour)+':'+pad(p.minute);
const stamp=p=>p.day*1440+p.hour*60+p.minute;
function place({site}){
  if(site.kind==='trail')return trailSpec(site.from,site.to).name;
  if(site.kind==='mist')return '비안개숲';
  if(site.kind==='island')return '검은모래섬';
  if(site.kind==='conservatory')return '세 바람 식물원';
  const region=REGIONS[site.regionId].name;
  return site.kind==='cottage'?region.replace(/ 정원$/,'')+' 오두막':region;
}
function action(command,label,id,kind='alt',disabled=false){
  return '<button type="button" class="action '+kind+'" data-cmd="garden-photo-'+command+'" data-id="'+id+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
}
function picture(photo,thumb=false){
  const desc=thumb?'':place(photo)+' · '+date(photo)+' '+time(photo)+'에 촬영한 정원 사진';
  return '<img src="'+escapeText(photo.image)+'" alt="'+desc+'" width="'+photo.width+'" height="'+photo.height+'"'+(thumb?' loading="lazy"':'')+'>';
}
function tile(photo,command,selecting,featured=false){
  const note=photo.note?escapeText(photo.note):'';
  const label=place(photo)+' · '+date(photo)+' '+time(photo)+' · '+photo.ratio+' 사진 '+photo.id+(selecting?' 고르기':' 보기')+(note?' · '+note:'');
  return '<button type="button" class="gp-tile'+(featured?' gp-featured':'')+'" data-cmd="garden-photo-'+command+'" data-id="'+photo.id+'" aria-label="'+label+'">'+
    '<span class="gp-thumb">'+picture(photo,true)+'</span><span class="gp-caption"><strong>'+place(photo)+'</strong>'+
    '<small>'+date(photo)+' · '+time(photo)+'</small>'+(note?'<span class="gp-excerpt">'+note+'</span>':'')+'</span></button>';
}

// Keep one native slider for the keyboard, gamepad and assistive technology.
// The photograph changes that same slider after a horizontal gesture or a tap.
function bindPhotoDivider(frame,range){
  let drag=null;
  function update(event){
    const bounds=frame.getBoundingClientRect();
    // Rotation can move the frame before the browser cancels the old pointer.
    if(Math.abs(bounds.width-drag.width)>1||Math.abs(bounds.left-drag.left)>1){
      finish();
      return;
    }
    const value=Math.max(0,Math.min(100,Math.round((event.clientX-bounds.left-drag.offset)/bounds.width*100)));
    if(Number(range.value)!==value){
      range.value=String(value);
      range.dispatchEvent(new Event('input',{bubbles:true}));
    }
  }
  function finish(){
    const {id,initial}=drag;
    drag=null;
    if(frame.hasPointerCapture(id))frame.releasePointerCapture(id);
    if(range.value!==initial)range.dispatchEvent(new Event('change',{bubbles:true}));
  }
  function track(event,ending=false){
    if(drag?.id!==event.pointerId)return;
    if(!drag.horizontal){
      const x=Math.abs(event.clientX-drag.x),y=Math.abs(event.clientY-drag.y);
      if(y>5&&y>x){finish();return;}
      if(!ending&&x<5)return;
      drag.horizontal=true;
      range.focus({preventScroll:true});
    }
    update(event);
    if(ending&&drag)finish();
  }
  frame.onpointerdown=event=>{
    if(drag||!event.isPrimary||event.button!==0)return;
    const {left,width}=frame.getBoundingClientRect();
    if(!width)return;
    const onGrip=event.target.closest('.gp-split-grip');
    const offset=onGrip?event.clientX-(left+width*Number(range.value)/100):0;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,left,width,offset,initial:range.value,horizontal:false};
    frame.setPointerCapture(event.pointerId);
  };
  frame.onpointermove=event=>track(event);
  frame.onpointerup=event=>track(event,true);
  frame.onpointercancel=event=>{if(drag?.id===event.pointerId)finish();};
  frame.onlostpointercapture=event=>{if(event.target===frame&&drag?.id===event.pointerId)finish();};
  return ()=>{if(drag)finish();};
}

export function photoAlbumPanel(context){
  const album=context.photoAlbum;
  let mode,active,pair,editing,confirming,draft,revision,layered=false,cut=50,pickerOrigin='gallery';
  let galleryAnchor=null,directPhoto=null,endPhotoDrag=null;
  function releaseDivider(){endPhotoDrag?.();endPhotoDrag=null;}
  function reset(){
    releaseDivider();
    mode='gallery';active=null;pair=null;layered=false;cut=50;pickerOrigin='gallery';editing=false;confirming=false;draft='';revision=album.revision;
    galleryAnchor=null;directPhoto=null;
  }
  reset();
  const find=id=>album.entries.find(entry=>entry.id===id);
  function read(id){
    active=id;pair=null;mode='detail';editing=false;confirming=false;draft='';revision=album.revision;
  }
  function selectPhoto(id){
    if(!find(id))return false;
    read(id);directPhoto=id;return true;
  }
  function rememberTile(selector){
    const tile=document.querySelector(selector),sheet=tile?.closest('dialog');
    if(!sheet)return null;
    const box=sheet.getBoundingClientRect();
    return {width:box.width,offset:tile.getBoundingClientRect().top-box.top};
  }
  function refresh(render,selector,anchor=null){
    render();
    const next=document.querySelector(selector);
    if(!next)return;
    next.focus({preventScroll:true});
    const sheet=anchor&&next.closest('dialog'),box=sheet?.getBoundingClientRect();
    if(box&&Math.abs(box.width-anchor.width)<1){
      sheet.scrollTop+=next.getBoundingClientRect().top-box.top-anchor.offset;
    }else next.scrollIntoView({block:'nearest'});
  }
  function noteEditor(photo){
    const length=Array.from(draft).length;
    // Keep IME composition intact and count Unicode characters as the save format does.
    queueMicrotask(()=>{
      const input=document.getElementById('garden-photo-note'),output=document.getElementById('garden-photo-length');
      if(!input||!output||active!==photo.id||!editing)return;
      const count=()=>{
        const chars=Array.from(input.value);
        if(chars.length>60)input.value=chars.slice(0,60).join('');
        draft=input.value;output.textContent=Array.from(draft).length+' / 60';
      };
      input.oninput=e=>{if(!e.isComposing)count();};input.oncompositionend=count;
      input.onkeydown=e=>{
        if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){
          e.preventDefault();input.closest('.gp-edit').querySelector('[data-cmd="garden-photo-save"]').click();
        }
      };
    });
    return '<div class="gp-edit"><label for="garden-photo-note">한 줄 기록</label><small id="garden-photo-length">'+length+' / 60</small>'+
      '<input type="text" id="garden-photo-note" maxlength="120" aria-describedby="garden-photo-length" value="'+escapeText(draft)+'">'+
      '<div class="gp-actions">'+action('save','기록 저장',photo.id,'')+action('cancel','취소',photo.id)+'</div></div>';
  }
  function details(photo){
    const possible=context.canRevisitPhoto(photo);
    const nav=action('back','‹ 사진 목록',photo.id);
    const caption='<figcaption><strong>'+place(photo)+'</strong><span>'+date(photo)+' · '+time(photo)+'</span>'+
      '<small>'+weather[photo.weatherId]+' '+photo.temperature+'°C · '+photo.ratio+'</small></figcaption>';
    let commands;
    if(confirming){
      commands='<div class="gp-confirm" role="group" aria-label="사진 삭제 확인"><strong>이 사진과 한 줄 기록을 지울까요?</strong>'+
        '<div class="gp-actions">'+action('cancel','사진 남기기',photo.id)+action('remove','이 사진 지우기',photo.id,'gp-danger')+'</div></div>';
    }else if(editing)commands=noteEditor(photo);
    else{
      const note=photo.note?'<p class="gp-note">'+escapeText(photo.note)+'</p>':'';
      commands=note+'<div class="gp-actions">'+action('revisit','촬영 자리 다시 찾기',photo.id,'',!possible.ok)+
        (album.entries.length>1?action('pick','다른 사진과 비교',photo.id):'')+'</div>'+
        (possible.message?'<p class="gp-site-hint">'+escapeText(possible.message)+'</p>':'')+
        (album.readOnly?'':'<div class="gp-tools">'+action('edit',photo.note?'한 줄 기록 고치기':'한 줄 기록 쓰기',photo.id)+action('delete','사진 지우기',photo.id)+'</div>');
    }
    return nav+'<div class="gp-detail"><figure class="gp-print">'+picture(photo)+caption+'</figure><div class="gp-writing">'+commands+'</div></div>';
  }
  function comparison(a,b){
    const photos=[a,b].sort((x,y)=>stamp(x)-stamp(y)||x.id-y.id);
    const canLayer=a.ratio===b.ratio&&samePhotoSite(a.site,b.site);
    const layout=canLayer?'<div class="gp-layout" role="group" aria-label="사진 비교 방식">'+
      ['spread','layer'].map((kind,i)=>'<button type="button" data-cmd="garden-photo-'+kind+'" data-id="'+a.id+
        '" aria-pressed="'+(layered===Boolean(i))+'">'+(i?'겹쳐 보기':'두 장 펼치기')+'</button>').join('')+'</div>':'';
    const notes=(p,i)=>'<figcaption><b>'+(i?'나중 사진':'먼저 찍은 사진')+'</b><span>'+date(p)+' · '+time(p)+'</span></figcaption>';
    let frames;
    if(canLayer&&layered){
      const [before,after]=photos;
      const valueText=n=>'먼저 찍은 사진 '+n+'%, 나중 사진 '+(100-n)+'%';
      queueMicrotask(()=>{
        const range=document.querySelector('.gp-split-range'),frame=document.querySelector('.gp-split-frame');
        if(!range||!frame||mode!=='compare'||!layered)return;
        range.oninput=()=>{
          cut=Number(range.value);frame.style.setProperty('--photo-cut',cut+'%');
          range.setAttribute('aria-valuetext',valueText(cut));
        };
        endPhotoDrag=bindPhotoDivider(frame,range);
      });
      frames='<div class="gp-split"><div class="gp-split-frame" style="--photo-cut:'+cut+'%;--photo-ratio:'+before.width+'/'+before.height+';--photo-shape:'+(before.width/before.height)+'">'+
        picture(after)+'<span class="gp-split-before">'+picture(before)+'</span><i class="gp-split-line" aria-hidden="true"></i><span class="gp-split-grip" aria-hidden="true"></span></div>'+
        '<div class="gp-split-caption"><label for="gp-split-range">먼저 찍은 사진이 보이는 비율</label><span>사진에서 좌우로 끌기</span></div>'+
        '<input id="gp-split-range" class="gp-split-range" type="range" dir="ltr" min="0" max="100" value="'+cut+'" aria-valuetext="'+valueText(cut)+'">'+
        '<div class="gp-split-dates"><span>먼저 · '+date(before)+' '+time(before)+'</span><span>나중 · '+date(after)+' '+time(after)+'</span></div></div>';
    }else{
      frames='<div class="gp-pair">'+photos.map((p,i)=>'<figure>'+notes(p,i)+picture(p)+
        '<strong>'+place(p)+'</strong><small>'+weather[p.weatherId]+' '+p.temperature+'°C</small>'+
        (p.note?'<p>'+escapeText(p.note)+'</p>':'')+'</figure>').join('')+'</div>';
    }
    return '<div class="gp-compare-head">'+action('return','‹ 사진으로',a.id)+layout+'</div>'+frames+
      '<div class="gp-actions">'+action('pick','다른 사진 고르기',a.id)+action('back','사진 목록',a.id)+'</div>';
  }
  function render(){
    releaseDivider();
    const photos=album.entries;
    if((active!==null&&!find(active))||(pair!==null&&!find(pair)))reset();
    let content;
    if(mode==='detail')content=details(find(active));
    else if(mode==='compare')content=comparison(find(active),find(pair));
    else if(mode==='first'||mode==='second'){
      const first=mode==='second'&&find(active);
      content=action(first?'return':'back',first?'‹ 사진으로':'‹ 사진 목록',active??0)+
        '<p class="gp-prompt">'+(first?place(first)+' · '+time(first)+' 사진과 비교할 한 장을 골라 주세요.':'비교할 첫 사진을 골라 주세요.')+'</p>'+
        '<div class="gp-grid">'+photos.filter(p=>p.id!==active).map(p=>tile(p,first?'second':'first',true)).join('')+'</div>';
    }else{
      const camera='<button type="button" class="action gp-camera" data-cmd="photo-open">사진 찍기</button>';
      content='<div class="gp-gallery-head"><span>사진 '+photos.length+' / '+PHOTO_LIMIT+'장</span><div class="gp-actions">'+
        (photos.length>1?action('compare','두 장 비교',0):'')+camera+'</div></div>'+
        (photos.length?'<div class="gp-wall">'+tile(photos[0],'view',false,true)+
          (photos.length>1?'<div class="gp-grid gp-contact">'+photos.slice(1).map(p=>tile(p,'view',false)).join('')+'</div>':'')+'</div>':
          '<p class="gp-prompt">첫 사진을 남겨 보세요. 풍경 카메라에서 구도를 잡고 ‘사진일지에 담기’를 누르면 이곳에 보관됩니다.</p>');
    }
    return '<section class="garden-photos" aria-label="정원 사진일지">'+
      (album.readOnly?'<p class="gp-prompt">이 사진일지는 읽기 전용입니다.</p>':'')+content+'</section>';
  }
  function handle(cmd,value,{render,close}){
    if(!cmd?.startsWith('garden-photo-'))return false;
    const command=cmd.slice('garden-photo-'.length),id=Number(value),p=find(id);
    const selector=(cmd,id)=>'.garden-photos [data-cmd="garden-photo-'+cmd+'"]'+(id===undefined?'':'[data-id="'+id+'"]');
    if(command==='back'){
      const previous=active,anchor=galleryAnchor;reset();refresh(render,selector('view',previous??album.entries[0]?.id),anchor);return true;
    }
    if(command==='compare'&&mode==='gallery'&&album.entries.length>1){
      pickerOrigin='gallery';mode='first';refresh(render,selector('first'));return true;
    }
    if(command==='view'&&mode==='gallery'&&p){
      galleryAnchor=rememberTile(selector('view',id));
      read(id);refresh(render,selector('back'));return true;
    }
    if(command==='first'&&mode==='first'&&p){
      read(id);mode='second';refresh(render,selector('second'));return true;
    }
    if(command==='second'&&mode==='second'&&p&&id!==active){
      pair=id;mode='compare';layered=false;cut=50;refresh(render,selector('return'));return true;
    }
    if(!p||id!==active)return true;
    if((command==='layer'||command==='spread')&&mode==='compare'){
      const other=find(pair);
      if(other&&p.ratio===other.ratio&&samePhotoSite(p.site,other.site)){
        layered=command==='layer';refresh(render,selector(command,id));
      }
      return true;
    }
    if(command==='resume-picker'&&mode==='compare'){
      const previous=pair;mode='second';pair=null;refresh(render,selector('second',previous));return true;
    }
    if(command==='previous-first'&&mode==='second'&&pickerOrigin==='gallery'){
      const previous=active;mode='first';active=null;pair=null;refresh(render,selector('first',previous));return true;
    }
    if(command==='return'&&(mode==='second'||mode==='compare')){
      read(id);refresh(render,selector('pick'));return true;
    }
    if(command==='pick'&&(mode==='detail'||mode==='compare')&&!editing&&!confirming&&album.entries.length>1){
      if(mode==='detail')pickerOrigin='detail';
      mode='second';pair=null;refresh(render,selector('second'));return true;
    }
    if(mode!=='detail')return true;
    if(command==='revisit'&&!editing&&!confirming){
      const allowed=context.canRevisitPhoto(p);
      if(allowed.ok){reset();close();context.revisitPhoto(p);}else{render();context.hint(allowed.message);}
      return true;
    }
    if(command==='cancel'&&(editing||confirming)){
      const prior=editing?'edit':'delete';read(id);refresh(render,selector(prior,id));return true;
    }
    if(album.readOnly)return true;
    if(command==='edit'&&!editing&&!confirming){
      editing=true;revision=album.revision;draft=p.note;refresh(render,'#garden-photo-note');return true;
    }
    if(command==='delete'&&!editing&&!confirming){
      confirming=true;revision=album.revision;refresh(render,selector('cancel',id));return true;
    }
    let outcome,removedAt;
    if(command==='save'&&editing){
      const input=document.getElementById('garden-photo-note');
      if(!input)return true;
      outcome=renameGardenPhotoNote(album,id,input.value,revision);
    }else if(command==='remove'&&confirming){
      removedAt=album.entries.indexOf(p);
      outcome=removeGardenPhoto(album,id,revision);
    }else return true;
    if(outcome.ok)context.changed();
    if(outcome.code==='removed'){
      const adjacent=album.entries[removedAt]??album.entries.at(-1),anchor=galleryAnchor;
      reset();refresh(render,adjacent?selector('view',adjacent.id):'.garden-photos [data-cmd="photo-open"]',adjacent?anchor:null);
    }else{read(id);refresh(render,selector(command==='save'?'edit':'delete',id));}
    context.hint(outcome.message);return true;
  }
  function backStep(){
    if(mode==='detail'&&(editing||confirming))return {cmd:'garden-photo-cancel',id:active,label:editing?'메모 편집을 취소하고 사진으로':'삭제를 취소하고 사진으로'};
    if(mode==='compare')return {cmd:'garden-photo-resume-picker',id:active,label:'비교할 사진 선택으로 돌아가기'};
    if(mode==='second')return pickerOrigin==='gallery'?{cmd:'garden-photo-previous-first',id:active,label:'첫 사진 선택으로 돌아가기'}:
      {cmd:'garden-photo-return',id:active,label:'선택한 사진으로 돌아가기'};
    if(mode==='detail'&&active===directPhoto)return null;
    if(mode==='detail'||mode==='first')return {cmd:'garden-photo-back',id:active??0,label:'사진 목록으로 돌아가기'};
    return null;
  }
  return {render,handle,reset,backStep,selectPhoto};
}
