import { Camera, Captions, Focus, ScanFace, ImageDown, Minus, Plus, UserRound, X, createIcons } from 'lucide';
import {albumDimensions,encodeAlbumPhoto,hasScenePixels,isFrameInside} from './photo-album-capture.js';
import {gardenText,loadGardenFont,afterGardenFonts} from './garden-lettering.js';
import './world-photo.css';

const formats={
  '16:9':{width:1920,height:1080},
  '1:1':{width:1440,height:1440},
  '4:5':{width:1280,height:1600},
};
let nextId=0;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const glyph=name=>'<i data-lucide="'+name+'" aria-hidden="true"></i>';
const png=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG 인코딩 실패')),'image/png'));

function fittedLine(ctx,text,available){
  if(ctx.measureText(text).width<=available)return text;
  const chars=Array.from(text);let lo=0,hi=chars.length;
  while(lo<hi){
    const mid=Math.ceil((lo+hi)/2);
    if(ctx.measureText(chars.slice(0,mid).join('')+'…').width<=available)lo=mid;else hi=mid-1;
  }
  return chars.slice(0,lo).join('')+'…';
}

// The viewfinder displays this same transparent strip that is composited onto
// the PNG, including the selected Korean font, measured line length and margins.
function paintCaption(canvas,size,title,detail){
  const {width,height}=size,unit=Math.min(width,height),strip=Math.round(height*.22);
  canvas.width=width;canvas.height=strip;canvas.style.height=(100*strip/height)+'%';
  const ctx=canvas.getContext('2d');if(!ctx||(!title&&!detail))return;
  const margin=Math.round(unit*.034),padding=Math.round(unit*.018);
  const available=width-2*margin-2*padding;
  const titlePx=Math.round(unit*.048),detailPx=Math.round(unit*.0215);
  const titleFont='700 '+titlePx+'px '+gardenText,detailFont='500 '+detailPx+'px '+gardenText;
  ctx.font=titleFont;const first=fittedLine(ctx,title,available),firstWidth=ctx.measureText(first).width;
  ctx.font=detailFont;const second=fittedLine(ctx,detail,available),secondWidth=ctx.measureText(second).width;
  const h=padding*2+(title?titlePx:0)+(detail?detailPx*1.35:0);
  const w=padding*2+Math.max(firstWidth,secondWidth),y=strip-margin-h;
  ctx.fillStyle='#f8f6ef';ctx.beginPath();ctx.roundRect(margin,y,w,h,padding*.7);ctx.fill();
  const x=margin+padding;
  let baseline=strip-margin-padding;
  ctx.textBaseline='alphabetic';ctx.textAlign='left';
  if(detail){
    ctx.font=detailFont;ctx.fillStyle='#586456';ctx.fillText(second,x,baseline);baseline-=detailPx*1.35;
  }
  if(title){
    ctx.font=titleFont;ctx.fillStyle='#38443b';ctx.fillText(first,x,baseline);
  }
}

function downloadName(title){
  const name=String(title||'풍경').replace(/[<>:"/\\|?*\u0000-\u001f]+/g,' ').trim().slice(0,64)||'풍경';
  const now=new Date(),two=n=>String(n).padStart(2,'0');
  return '남새_'+name+'_'+now.getFullYear()+two(now.getMonth()+1)+two(now.getDate())+'_'+two(now.getHours())+two(now.getMinutes())+two(now.getSeconds())+'.png';
}

export function setupWorldPhoto({scene,onClose,caption,notify,addToAlbum,photoAlbum,openAlbum,openSave}){
  const id='world-photo-'+(++nextId),dialog=document.createElement('dialog');
  dialog.className='world-photo';dialog.setAttribute('aria-labelledby',id+'-title');
  dialog.innerHTML=`<header class="world-photo-header">
    <h1 id="${id}-title">풍경 카메라</h1>
    <div class="world-photo-header-actions">
      <button type="button" class="world-photo-journal" data-photo="journal" aria-label="사진일지 열기" hidden><img alt="" width="36" height="29"><span>사진일지</span></button>
      <button type="button" class="world-photo-close" data-photo="close" aria-label="풍경 카메라 닫기" title="닫기 (Esc)">${glyph('x')}</button>
    </div>
    <div class="world-photo-feedback"><p class="world-photo-status" role="status" aria-live="polite"></p>
      <button type="button" class="world-photo-storage" data-photo="storage" hidden>저장 화면 열기</button></div>
  </header>
  <section class="world-photo-stage">
    <div class="world-photo-frame" tabindex="0" role="group" aria-label="사진 구도" aria-describedby="${id}-tip">
      <canvas aria-hidden="true"></canvas>
      <span class="world-photo-corners" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
    </div>
  </section>
  <footer class="world-photo-controls">
    <p class="world-photo-tip" id="${id}-tip"><span class="world-photo-key-tip">드래그 또는 방향키로 회전 · 휠이나 거리 버튼으로 확대와 축소 · Enter로 저장</span><span class="world-photo-touch-tip">한 손가락으로 회전 · 두 손가락이나 거리 버튼으로 확대와 축소</span></p>
    <div class="world-photo-bar">
      <button type="button" class="world-photo-settings-toggle" data-photo="settings" aria-expanded="false" aria-controls="${id}-settings">촬영 설정 <span aria-hidden="true">⌄</span></button>
      <div class="world-photo-settings" id="${id}-settings">
      <div class="world-photo-choices" role="group" aria-label="사진 화면비">
        <span class="world-photo-label" aria-hidden="true">화면비</span>
        ${Object.keys(formats).map(r=>`<button type="button" data-ratio="${r}" aria-label="화면비 ${r}" aria-pressed="false">${r}</button>`).join('')}
      </div>
      <div class="world-photo-zoom" role="group" aria-label="카메라 거리">
        <span class="world-photo-label" aria-hidden="true">거리</span>
        <button type="button" data-photo="far" aria-label="카메라 멀리" title="멀리 (−)">${glyph('minus')}</button>
        <button type="button" data-photo="near" aria-label="카메라 가까이" title="가까이 (+)">${glyph('plus')}</button>
      </div>
      <div class="world-photo-toggles" role="group" aria-label="사진 구성">
        <span class="world-photo-label" aria-hidden="true">사진 구성</span>
        <button type="button" data-photo="plant" aria-pressed="false" hidden>${glyph('focus')}작물 접사</button>
        <button type="button" data-photo="portrait" aria-pressed="false" aria-label="정원사 초상 구도">${glyph('scan-face')}초상</button>
        <button type="button" data-photo="avatar" aria-pressed="true" aria-label="사진에 정원사 포함">${glyph('user-round')}정원사</button>
        <button type="button" data-photo="info" aria-pressed="true" aria-label="사진에 촬영정보 포함">${glyph('captions')}촬영정보</button>
      </div>
      </div>
      <div class="world-photo-capture">
        ${typeof addToAlbum==='function'?'<button type="button" class="world-photo-album" data-photo="album"><span class="world-photo-release">'+glyph('camera')+'</span><span>사진일지에 담기</span></button>':''}
        <button type="button" class="world-photo-shutter" data-photo="save" aria-label="현재 구도로 PNG 저장">${glyph('image-down')}PNG 저장</button>
      </div>
    </div>
  </footer>`;
  document.body.append(dialog);
  createIcons({icons:{Camera,Captions,Focus,ScanFace,ImageDown,Minus,Plus,UserRound,X},root:dialog});
  const stage=dialog.querySelector('.world-photo-stage'),frame=dialog.querySelector('.world-photo-frame');
  const stamp=frame.querySelector('canvas'),status=dialog.querySelector('.world-photo-status');
  const button=key=>dialog.querySelector('[data-photo="'+key+'"]');
  const events=new AbortController(),opts={signal:events.signal},pointers=new Map(),downloads=new Map();
  let format=null,includeAvatar=true,includeInfo=true,subject={title:'',detail:''};
  let active=false,disposed=false,generation=0,busy=false,returnTo=null;

  function announce(text){if(active)status.textContent=text;else notify?.(text);}
  function showLatestPhoto(){
    const latest=photoAlbum?.entries[0],journal=button('journal');
    journal.hidden=!latest||!openAlbum;
    const image=journal.querySelector('img');
    if(!latest)image.removeAttribute('src');
    else if(image.getAttribute('src')!==latest.image)image.src=latest.image;
  }
  function arrange(renderPreview=true){
    if(!active)return;
    const area=stage.getBoundingClientRect(),size=formats[format],ratio=size.width/size.height;
    const w=Math.max(1,Math.min(Math.max(1,area.width-4),Math.max(1,area.height-4)*ratio));
    frame.style.width=w+'px';frame.style.height=(w/ratio)+'px';
    const rect=frame.getBoundingClientRect();
    if(isFrameInside(rect,document.querySelector('#view')?.getBoundingClientRect()))scene.photoFrame?.(rect,format,renderPreview);
  }
  function refresh(){
    for(const el of dialog.querySelectorAll('[data-ratio]'))el.setAttribute('aria-pressed',String(el.dataset.ratio===format));
    button('portrait').hidden=!scene.portraitAvailable;
    button('portrait').setAttribute('aria-pressed',String(!!scene.photoPortrait));
    button('plant').setAttribute('aria-pressed',String(!!scene.photoPlant));
    button('avatar').setAttribute('aria-pressed',String(includeAvatar));button('info').setAttribute('aria-pressed',String(includeInfo));
    stamp.hidden=!includeInfo;
    if(includeInfo)paintCaption(stamp,formats[format],subject.title,subject.detail);
    arrange();
  }
  const resize=new ResizeObserver(()=>arrange());resize.observe(stage);
  function setBusy(value){
    busy=value;button('save').disabled=value;
    const album=button('album');if(album)album.disabled=value;
    button('journal').disabled=value;button('storage').disabled=value;
  }
  function open(preset,trigger=null){
    if(disposed||active)return false;
    if(Object.hasOwn(formats,preset?.ratio))format=preset.ratio;
    else if(!format)format=matchMedia('(orientation: portrait)').matches?'4:5':'16:9';
    if(typeof preset?.showAvatar==='boolean')includeAvatar=preset.showAvatar;
    if(typeof preset?.showInfo==='boolean')includeInfo=preset.showInfo;
    const data=caption?.()??{};subject={title:String(data.title??''),detail:String(data.detail??'')};
    returnTo=trigger??document.activeElement;generation++;active=true;busy=false;status.textContent='';button('storage').hidden=true;
    button('plant').hidden=!(scene.photoCandidate||scene.photoPlant);
    button('plant').setAttribute('aria-pressed',String(!!scene.photoPlant));
    dialog.dataset.settingsOpen='false';button('settings').setAttribute('aria-expanded','false');
    dialog.querySelector('.world-photo-controls').scrollTop=0;
    showLatestPhoto();setBusy(false);dialog.showModal();scene.photoAvatar(includeAvatar);refresh();frame.focus({preventScroll:true});
    const opened=generation;
    afterGardenFonts(()=>{if(active&&generation===opened&&includeInfo)paintCaption(stamp,formats[format],subject.title,subject.detail);});
    return true;
  }
  function finish(){
    if(!active)return;
    active=false;generation++;busy=false;
    for(const pointer of pointers.keys())if(stage.hasPointerCapture(pointer))stage.releasePointerCapture(pointer);
    pointers.clear();status.textContent='';
    const previous=returnTo;returnTo=null;onClose?.();
    if(previous?.isConnected&&previous!==document.body&&previous.getClientRects().length)previous.focus({preventScroll:true});
    else document.querySelector('#view')?.focus({preventScroll:true});
  }
  function close(){if(dialog.open)dialog.close();finish();}
  function release(url){clearTimeout(downloads.get(url));downloads.delete(url);URL.revokeObjectURL(url);}
  function compose(size,forAlbum){
    // The crop is drawn at output resolution below and the live view restored immediately afterwards.
    arrange(false);
    const rect=frame.getBoundingClientRect(),viewport=document.querySelector('#view')?.getBoundingClientRect();
    if(!isFrameInside(rect,viewport))throw new Error('촬영 영역이 화면 안에 들어오도록 해 주세요.');
    const raw=scene.photoCapture(rect,size);
    if(raw?.width!==size.width||raw?.height!==size.height||forAlbum&&!hasScenePixels(raw))throw new Error('장면을 읽을 수 없어요.');
    if(includeInfo){
      const ctx=raw.getContext('2d');if(!ctx)throw new Error('사진 캔버스를 열 수 없어요.');
      const strip=stamp.height*size.height/formats[format].height;
      ctx.drawImage(stamp,0,size.height-strip,size.width,strip);
    }
    return raw;
  }
  async function save(forAlbum=false){
    if(!active||busy)return;
    const token=generation;setBusy(true);status.textContent='';
    try{
      if(includeInfo){
        await loadGardenFont();
        if(!active||generation!==token)return;
        paintCaption(stamp,formats[format],subject.title,subject.detail);
      }
      if(forAlbum){
        const thumb=albumDimensions(format),paper=compose({width:thumb.width*2,height:thumb.height*2},true);
        const capture={...encodeAlbumPhoto(paper,format),ratio:format,showAvatar:includeAvatar,showInfo:includeInfo};
        const result=await addToAlbum(capture);
        if(active&&generation===token)showLatestPhoto();
        if(active&&generation===token&&result?.needsExport&&openSave){
          button('storage').hidden=false;announce('사진이 이 탭에만 있어요.');
        }else if(!disposed&&(!active||generation===token))announce(result?.message||(result?.ok?'사진일지에 담았어요.':'사진일지에 담지 못했어요.'));
        return;
      }
      const paper=compose(formats[format],false);
      const name=downloadName(subject.title),blob=await png(paper);
      if(disposed)return;
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;
      document.body.append(link);
      try{link.click();}finally{link.remove();downloads.set(url,setTimeout(()=>release(url),60000));}
      if(!active||generation===token)announce('풍경 사진을 저장했어요.');
    }catch(error){
      if(active&&generation===token)announce((forAlbum?'사진일지에 담지 못했어요. ':'사진을 저장하지 못했어요. ')+(error?.message??'다시 시도해 주세요.'));
    }finally{
      if(active&&generation===token)setBusy(false);
    }
  }
  function zoom(amount){if(active&&Number.isFinite(amount))scene.photoZoom(amount);}
  dialog.addEventListener('click',e=>{
    const target=e.target.closest('button');if(!target||!active)return;
    const ratio=target.dataset.ratio;
    if(ratio&&Object.hasOwn(formats,ratio)){format=ratio;refresh();return;}
    switch(target.dataset.photo){
      case 'close':close();break;
      case 'journal':if(!busy&&openAlbum){close();openAlbum();}break;
      case 'storage':if(!busy&&openSave){close();openSave();}break;
      case 'settings':{
        const expanded=target.getAttribute('aria-expanded')!=='true';
        target.setAttribute('aria-expanded',String(expanded));dialog.dataset.settingsOpen=String(expanded);break;
      }
      case 'plant':{
        const on=scene.togglePhotoPlant?.();refresh();
        if(on&&scene.photoCandidate?.name)announce(scene.photoCandidate.name+'에 초점을 맞췄어요.');
        break;
      }
      case 'portrait':{
        if(scene.togglePhotoPortrait?.())includeAvatar=true;
        refresh();break;
      }
      case 'avatar':includeAvatar=!includeAvatar;scene.photoAvatar(includeAvatar);refresh();break;
      case 'info':includeInfo=!includeInfo;refresh();break;
      case 'near':zoom(-.8);break;
      case 'far':zoom(.8);break;
      case 'save':void save();break;
      case 'album':void save(true);break;
    }
  },opts);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();},opts);
  dialog.addEventListener('close',()=>{if(!dialog.open)finish();},opts);
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();if(!active||e.metaKey||e.ctrlKey||e.altKey)return;
    if(e.key==='Escape'||e.key.toLowerCase()==='p'){
      e.preventDefault();if(!e.repeat)close();return;
    }
    const step=e.shiftKey?44:22;
    const rotations={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]};
    if(Object.hasOwn(rotations,e.key)){e.preventDefault();scene.photoOrbit(...rotations[e.key]);}
    else if(e.key==='+'||e.key==='='||e.key==='-'||e.key==='_'){e.preventDefault();zoom((e.key==='-'||e.key==='_')?.55:-.55);}
    else if((e.key==='Enter'||e.key===' ') && e.target===frame){e.preventDefault();if(!e.repeat)void save();}
  },opts);
  dialog.addEventListener('keyup',e=>e.stopPropagation(),opts);
  stage.addEventListener('pointerdown',e=>{
    if(!active||e.button!==0)return;e.preventDefault();frame.focus({preventScroll:true});
    stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  },opts);
  const pinch=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y);};
  stage.addEventListener('pointermove',e=>{
    const old=pointers.get(e.pointerId);if(!old)return;
    const before=pointers.size===2?pinch():0;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===2){const after=pinch();if(before>4&&after>4)zoom(clamp(4*Math.log(before/after),-1.4,1.4));}
    else if(pointers.size===1)scene.photoOrbit(e.clientX-old.x,e.clientY-old.y);
  },opts);
  for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,e=>pointers.delete(e.pointerId),opts);
  stage.addEventListener('wheel',e=>{
    e.preventDefault();const unit=e.deltaMode===1?15:e.deltaMode===2?stage.clientHeight:1;
    zoom(clamp(e.deltaY*unit*.008,-2.4,2.4));
  },{...opts,passive:false});
  return {open,close,get showing(){return dialog.open;},dispose(){
    if(disposed)return;disposed=true;close();events.abort();resize.disconnect();for(const url of [...downloads.keys()])release(url);dialog.remove();
  }};
}
