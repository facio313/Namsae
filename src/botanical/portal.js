import '../interface-type.css';
import './portal.css';
import {createElement,ArrowLeft,ArrowRight,Bookmark,BookOpen,Check,ChevronDown,ChevronLeft,ChevronRight,Menu,Monitor,Moon,Plus,Search,Scissors,Share2,SlidersHorizontal,Sun,UserRound,X} from 'lucide';
import {appearance,INTERFACE_THEMES} from '../appearance.js';
import {plantCard,plants,renderPlants,renderPlant} from './plants.js';
import {loadStories,renderStories,renderWrite,renderMy,renderStory} from './stories.js';

const app=document.getElementById('botanical');
const icons={'arrow-left':ArrowLeft,'arrow-right':ArrowRight,bookmark:Bookmark,'book-open':BookOpen,check:Check,'chevron-down':ChevronDown,'chevron-left':ChevronLeft,'chevron-right':ChevronRight,menu:Menu,monitor:Monitor,moon:Moon,plus:Plus,search:Search,scissors:Scissors,'share-2':Share2,'sliders-horizontal':SlidersHorizontal,sun:Sun,user:UserRound,x:X};
const icon=name=>icons[name]?createElement(icons[name],{'aria-hidden':'true',focusable:'false'}).outerHTML:'';
const escapes={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>escapes[c]);
// The standalone table unpacks a photograph when its key is read.
const artwork=import.meta.env.NAMSAE_PORTABLE?namsaePortable.botanical:
  import.meta.glob('./art/*.webp',{eager:true,query:'?url',import:'default'});
const artSrc=stem=>artwork['./art/'+stem+'.webp'];
function themedArt(stem){
  return artSrc(stem+'-'+document.documentElement.dataset.theme)??artSrc(stem+'-light')??artSrc(stem+'-dark');
}
function image(stem,alt='',className=''){
  const src=themedArt(stem);
  return src?`<img class="${escape(className)}" data-bot-art="${escape(stem)}" src="${src}" alt="${escape(alt)}" decoding="async">`:'';
}
function fixedArt(stem,className){
  return `<img class="${className}" data-home-art="${stem}" alt="" decoding="async" loading="${stem==='forest-dark'?'lazy':'eager'}">`;
}
const homeMobile=matchMedia('(max-width:700px)');
function syncHomeArt(){
  const dark=document.documentElement.dataset.theme==='dark';
  const active=dark?['daisies-dark','forest-dark']: [homeMobile.matches?'hero-mobile-light':'hero-light'];
  if(dark&&!homeMobile.matches)active.push('hero-dark');
  for(const stem of active){
    const img=app.querySelector('[data-home-art="'+stem+'"]:not([src])');
    if(img)img.src=artSrc(stem);
  }
}
homeMobile.addEventListener('change',syncHomeArt);

const bookmarkKey='namsae.botanical.bookmarks';
function readSaved(){
  const ids=JSON.parse(localStorage.getItem(bookmarkKey)??'[]');
  if(!Array.isArray(ids))throw new Error('Invalid bookmarks');
  return new Set(ids.filter(id=>plants.some(plant=>plant.id===id)));
}
const saved=new Set();
function replaceBookmarks(next){
  saved.clear();
  for(const id of next)saved.add(id);
}
try{replaceBookmarks(readSaved());}catch{/* Browsing remains available when storage cannot be read. */}

let toastTimer;
function toast(message){
  const node=app.querySelector('#bot-status');
  if(!node)return;
  clearTimeout(toastTimer);
  node.textContent=message;
  node.hidden=false;
  toastTimer=setTimeout(()=>{node.hidden=true;node.textContent='';},2700);
}
function syncBookmarks(){
  app.querySelectorAll('[data-save]').forEach(button=>{
    const selected=saved.has(button.dataset.save);
    button.setAttribute('aria-pressed',String(selected));
    const label=button.querySelector('[data-save-label]');
    if(label)label.textContent=selected?'저장됨':'저장하기';
  });
}
async function toggleSaved(id){
  if(!plants.some(plant=>plant.id===id))return;
  function update(){
    const next=readSaved();
    if(next.has(id))next.delete(id);else next.add(id);
    localStorage.setItem(bookmarkKey,JSON.stringify([...next]));
    replaceBookmarks(next);
  }
  try{
    if(navigator.locks)await navigator.locks.request(bookmarkKey,update);
    else update();
  }catch{toast('저장한 식물을 변경할 수 없어요. 브라우저 저장공간을 확인해 주세요.');return;}
  if(current.page==='my')render(false);else syncBookmarks();
  toast(saved.has(id)?'마이에 저장했어요.':'저장을 해제했어요.');
}
const go=path=>{location.hash=path;};
function readRoute(){
  const [path,query='']=location.hash.slice(1).split('?');
  const [page='',id='']=path.split('/').filter(Boolean);
  return {page,id,params:new URLSearchParams(query)};
}
let current=readRoute();
let stories;
const modeGlyph={system:'monitor',light:'sun',dark:'moon'};
function synchronizeTheme(choice){
  syncHomeArt();
  app.querySelectorAll('[data-bot-art]').forEach(img=>{const src=themedArt(img.dataset.botArt);if(src&&img.getAttribute('src')!==src)img.src=src;});
  app.querySelectorAll('[data-theme-choice]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.themeChoice===choice)));
  const toggle=app.querySelector('[data-menu-toggle="theme"]');
  if(toggle){toggle.innerHTML=icon(modeGlyph[choice]);toggle.title='화면 테마 · '+INTERFACE_THEMES[choice];}
}
const theme=appearance(synchronizeTheme);
const ctx={go,image,escape,icon,saved,toggleSaved,toast,
  get stories(){return stories??=loadStories();},set stories(records){stories=records;},
  get params(){return current.params;}};
const nav=[['','홈'],['plants','둘러보기'],['garden','3D 정원'],['stories','이야기']];
function navLinks(){
  const active={plant:'plants',story:'stories',write:'stories'}[current.page]??current.page;
  return nav.map(([page,label])=>`<a href="#/${page}" ${page===active?'aria-current="page"':''}>${label}</a>`).join('');
}
function themeButtons(){
  return Object.entries(INTERFACE_THEMES).map(([id,label])=>`<button type="button" data-theme-choice="${id}" aria-pressed="${id===theme.choice}">${icon(modeGlyph[id])}${label}</button>`).join('');
}
function renderHeader(){
  return `<header class="b-head b-bound">
    <div class="b-mainbar">
      <a class="b-brand" href="#/" aria-label="남새 홈">남새 <small>namsae</small></a>
      <nav class="b-nav" aria-label="주 메뉴">${navLinks()}</nav>
      <div class="b-utilities">
        <button type="button" class="b-icon-button" data-open-search aria-label="식물 검색">${icon('search')}</button>
        <button type="button" class="b-icon-button b-theme-button" data-menu-toggle="theme" aria-expanded="false" aria-controls="bot-theme-menu" aria-label="화면 테마 선택">${icon(modeGlyph[theme.choice])}</button>
        <a href="#/my" class="b-my" ${current.page==='my'?'aria-current="page"':''}>마이</a>
        <button type="button" class="b-icon-button b-menu-button" data-menu-toggle="mobile" aria-expanded="false" aria-controls="bot-mobile-menu" aria-label="메뉴">${icon('menu')}</button>
      </div>
    </div>
    <div class="b-pop" id="bot-theme-menu" hidden><strong>화면 테마</strong><div class="b-theme-list">${themeButtons()}</div></div>
    <div class="b-pop" id="bot-mobile-menu" hidden><nav aria-label="모바일 메뉴">${navLinks()}<a href="#/my">마이</a></nav><strong>화면 테마</strong><div class="b-theme-list">${themeButtons()}</div></div>
    ${current.page==='plant'?`<div class="b-detailbar"><a href="#/plants" data-detail-back aria-label="목록으로">${icon('arrow-left')}</a><a class="b-brand" href="#/">남새</a><button type="button" class="b-icon-button" data-bot-share aria-label="공유">${icon('share-2')}</button></div>`:''}
  </header>`;
}
function footer(){
  return `<footer class="b-footer b-bound"><a class="b-brand" href="#/">남새</a><nav aria-label="하단 메뉴"><a href="#/plants">식물 둘러보기</a><a href="#/garden">3D 정원</a><button type="button" data-menu-toggle="footer-theme" aria-expanded="false" aria-controls="bot-footer-theme">화면 테마</button></nav><small>© namsae</small><div class="b-pop" id="bot-footer-theme" hidden><strong>화면 테마</strong><div class="b-theme-list">${themeButtons()}</div></div></footer>`;
}
function home(){
  return `<section class="b-hero" aria-labelledby="bot-hero-heading">
    <div class="b-hero-inner b-bound">
      ${fixedArt('hero-light','b-olive-art')}${fixedArt('hero-mobile-light','b-mobile-olive')}${fixedArt('hero-dark','b-leaf-art')}${fixedArt('daisies-dark','b-daisy-art')}
      <div class="b-hero-copy"><p class="b-kicker" lang="en">Nature, close to you</p>
        <h1 id="bot-hero-heading">일상에<span class="b-title-break"> </span>초록을<br>들이다</h1>
        <span class="b-hero-rule" aria-hidden="true"></span>
        <p class="b-intro">식물과 함께하는 작은 변화,<br>남새에서 시작해요.</p>
        <div class="b-hero-links"><a class="b-solid" href="#/garden">3D 정원 가꾸기 ${icon('arrow-right')}</a><a class="b-story-link" href="#/plants">식물 둘러보기</a></div>
      </div><span class="b-plate" lang="en">Botanical notes · 01</span>
    </div>
  </section>
  <div class="b-search-band"><div class="b-bound b-search-row">
    <form class="b-search-form" role="search">${icon('search')}<input name="q" type="search" aria-label="식물 이름이나 키워드" placeholder="어떤 식물을 찾고 있나요?" autocomplete="off"></form>
    <div class="b-quick-tags">${['실내','베란다','처음 키우기'].map(t=>`<a href="#/plants?tag=${encodeURIComponent(t)}">${t}</a>`).join('')}</div>
  </div></div>
  <section class="b-feature b-bound" aria-labelledby="bot-plants-heading"><div class="b-section-title"><h2 id="bot-plants-heading">초록을 만나는 시간</h2><a href="#/plants">모두 보기 ${icon('arrow-right')}</a></div>
    <div class="b-home-grid">${plants.slice(0,3).map(plant=>plantCard(plant,ctx,plant.homeImage)).join('')}</div>
  </section>
  <section class="b-story-banner b-bound">${image('banner','','b-banner-art')}<div><span aria-hidden="true"></span><h2>함께 자라는 이야기</h2><p>작은 초록이 바꾸는 우리의 하루.</p><a href="#/stories">이야기 보기</a></div></section>
  <div class="b-forest">${fixedArt('forest-dark','b-forest-art')}<p>초록과 함께하는 일상</p></div>`;
}
function closeMenus(restore=false){
  for(const toggle of app.querySelectorAll('[data-menu-toggle][aria-expanded="true"]')){
    document.getElementById(toggle.getAttribute('aria-controls')).hidden=true;
    toggle.setAttribute('aria-expanded','false');
    if(restore)toggle.focus();
  }
}
function openMenu(toggle){
  const show=toggle.getAttribute('aria-expanded')!=='true';
  closeMenus();
  if(show){
    const panel=document.getElementById(toggle.getAttribute('aria-controls'));
    panel.hidden=false;toggle.setAttribute('aria-expanded','true');
  }
}
let focusSearch=false;
let leavePlant;
function render(moveFocus=true){
  leavePlant?.();
  leavePlant=undefined;
  current=readRoute();
  if(current.page==='garden'||location.hash==='#harvest')return;
  app.dataset.page=current.page||'home';
  app.innerHTML=renderHeader()+'<main id="bot-view" tabindex="-1"></main>'+footer()+'<div id="bot-status" role="status" hidden></div>';
  const root=app.querySelector('#bot-view');
  switch(current.page){
    case 'plants':renderPlants(root,ctx);break;
    case 'plant':leavePlant=renderPlant(root,ctx,current.id);break;
    case 'stories':renderStories(root,ctx);break;
    case 'story':renderStory(root,ctx,current.id);break;
    case 'write':renderWrite(root,ctx);break;
    case 'my':renderMy(root,ctx);break;
    default:root.innerHTML=home();syncHomeArt();
  }
  syncBookmarks();
  document.title=current.page?(root.querySelector('h1')?.textContent?.trim()||'남새')+' · Namsae':'남새 · 일상에 초록을 들이다';
  if(moveFocus){root.focus({preventScroll:true});window.scrollTo(0,0);}
  if(focusSearch){root.querySelector('input[type="search"],input[name="q"]')?.focus();focusSearch=false;}
}
app.addEventListener('submit',e=>{
  if(!e.target.matches('.b-search-form'))return;
  e.preventDefault();
  const q=new FormData(e.target).get('q').trim();
  go('/plants'+(q?'?q='+encodeURIComponent(q):''));
});
app.addEventListener('click',async e=>{
  const el=e.target.closest('button,a');
  if(!el)return;
  if(el.matches('[data-menu-toggle]')){openMenu(el);return;}
  if(el.matches('[data-theme-choice]')){theme.set(el.dataset.themeChoice);closeMenus(true);return;}
  if(el.matches('[data-save]')){e.preventDefault();toggleSaved(el.dataset.save);return;}
  if(el.matches('[data-open-search]')){
    if(current.page==='plants'){app.querySelector('#bot-view input[type=search]')?.focus();}
    else {focusSearch=true;go('/plants');}
    return;
  }
  if(el.matches('[data-detail-back]')&&history.state?.fromCatalog){
    e.preventDefault();history.back();return;
  }
  if(el.matches('[data-bot-share]')){
    try{
      if(navigator.share)await navigator.share({title:document.title,url:location.href});
      else{await navigator.clipboard.writeText(location.href);toast('링크를 복사했어요.');}
    }catch(error){if(error.name!=='AbortError')toast('주소 표시줄에서 이 식물의 링크를 복사할 수 있어요.');}
    return;
  }
});
document.addEventListener('click',e=>{if(!e.target.closest('.b-head,.b-footer'))closeMenus();});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus(true);});
window.addEventListener('storage',event=>{
  if(event.key===bookmarkKey||event.key===null){
    try{replaceBookmarks(readSaved());}
    catch{toast('저장한 식물 목록을 읽을 수 없어요.');return;}
    if(current.page==='my')render(false);else syncBookmarks();
  }
});
window.addEventListener('hashchange',event=>{
  if(new URL(event.oldURL).hash.startsWith('#/plants')&&location.hash.startsWith('#/plant/')){
    history.replaceState({...history.state,fromCatalog:true},'');
  }
  render();
});
render(false);
