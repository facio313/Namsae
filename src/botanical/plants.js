import {oliveProfile} from './olive-profile.js';
import './plants.css';
import {specimenImage} from '../specimen-image.js';

const foliage = '관엽식물';
export const plants = [
  {
    id:'monstera', name:'몬스테라', category:foliage, latin:'Monstera deliciosa', homeImage:'monstera-home',
    spaces:['실내'], easy:true, tags:['실내', '큰 잎'], description:'넓은 잎이 전하는 일상 속 작은 초록.',
    heading:'초록을 가까이', note:'창가에 놓인 작은 화분이 공간의 표정을 바꿉니다.',
    look:'빛을 받은 잎맥과 갈라진 잎 가장자리를 가까이 들여다보세요.',
    care:'커튼을 통과한 밝은 빛이 드는 자리가 좋아요. 겉흙이 마르면 화분 바닥으로 물이 빠질 만큼 주세요.',
    pictures:[['monstera-leaf','넓게 펼쳐진 잎'], ['monstera-shoot','새롭게 난 잎'], ['monstera-study','잎의 모양과 결']]
  },
  {
    id:'rosemary', name:'로즈마리', category:'허브', latin:'Salvia rosmarinus',
    spaces:['베란다'], easy:false, tags:['베란다', '향기'], description:'가느다란 잎에 햇살과 향을 담은 허브.',
    heading:'햇빛을 따라 자라는 향기', note:'바람이 스칠 때마다 가는 잎 사이로 향이 퍼집니다.',
    look:'짧은 바늘처럼 마주 난 잎이 줄기를 촘촘하게 감싸요.',
    care:'직사광선이 들고 바람이 통하는 곳에 두세요. 흙이 충분히 마른 뒤 물을 주고 받침에 고인 물은 비워주세요.',
    pictures:[['rosemary','로즈마리의 잎과 가지']]
  },
  oliveProfile,
  {
    id:'basil', name:'바질', category:'허브', latin:'Ocimum basilicum',
    spaces:['실내','베란다'], easy:true, tags:['햇살 드는 창가', '허브'], description:'부드러운 잎을 따면 싱그러운 향이 남아요.',
    heading:'창가에서 한 잎씩', note:'돋아나는 잎 사이로 하루하루의 작은 변화가 보입니다.',
    look:'빛을 따라 마주 난 초록 잎과 갓 자라난 연한 순을 살펴보세요.',
    care:'밝고 따뜻한 창가가 어울려요. 흙의 윗부분이 마르면 물을 주고, 잎을 수확할 때는 마디 바로 위에서 줄기를 잘라주세요.',
    pictures:[['basil','바질의 잎과 어린순']]
  },
  ...[
    {
      id:'lavender',name:'라벤더',latin:'Lavandula angustifolia',category:'허브',easy:false,
      tags:['베란다','꽃향기'],description:'가느다란 꽃대 끝에 연보랏빛 꽃이 모여요.',
      heading:'보랏빛이 모이는 꽃대',note:'잎 위로 높이 올라온 꽃대가 바람을 따라 부드럽게 흔들립니다.',
      care:'햇빛이 들고 바람이 통하는 곳에 두세요. 흙이 마른 뒤 화분 밑으로 물이 빠지도록 충분히 주세요.'
    },
    {
      id:'daisy',name:'구절초',latin:'Gujeolcho',category:'꽃',easy:false,
      tags:['베란다','가을꽃'],description:'가을 볕 아래 하얀 꽃잎이 노란 중심을 둘러싸요.',
      heading:'한 송이 안의 작은 꽃들',note:'가느다란 꽃잎과 가운데 모여 있는 작은 꽃을 살펴보세요.',
      care:'햇볕이 드는 자리에 두고 흙 위가 마르면 물을 주세요. 시든 꽃은 따내어 줄기를 정돈해요.'
    },
    {
      id:'strawberry',name:'딸기',latin:'Fragaria × ananassa',category:'밭작물',easy:false,
      tags:['베란다','열매'],description:'낮게 펼쳐진 잎 사이에 하얀 꽃과 빨간 열매가 달려요.',
      heading:'잎 그늘 아래 익는 딸기',note:'세 장으로 갈라진 잎 아래에서 열매가 초록빛에서 붉은빛으로 변합니다.',
      care:'햇볕이 잘 드는 곳에서 키우고 흙이 지나치게 마르지 않게 살펴보세요. 물은 꽃과 열매를 피해 흙에 줍니다.'
    },
    {
      id:'tomato',name:'토마토',latin:'Solanum lycopersicum',category:'밭작물',easy:false,
      tags:['베란다','열매'],description:'노란 꽃이 지나간 자리에 동그란 열매가 맺혀요.',
      heading:'송이마다 물드는 붉은빛',note:'단단한 초록 열매가 자라고 익어 가는 모습을 지켜보세요.',
      care:'햇빛을 충분히 받도록 두고, 줄기가 넘어지기 전에 지지대를 세워주세요. 흙의 수분이 크게 변하지 않도록 살피세요.'
    },
    {
      id:'lettuce',name:'상추',latin:'Lactuca sativa',category:'밭작물',easy:true,
      tags:['베란다','잎채소'],description:'새 잎이 겹겹이 펼쳐지는 가벼운 잎채소예요.',
      heading:'가운데서 돋아나는 연둣빛',note:'바깥 잎을 하나씩 따면 가운데 어린잎은 계속 자랍니다.',
      care:'밝고 서늘한 곳에 두고 흙 위가 마르면 물을 주세요. 한 번에 너무 많은 잎을 수확하지 않도록 해요.'
    },
    {
      id:'carrot',name:'당근',latin:'Daucus carota',category:'밭작물',easy:false,
      tags:['베란다','뿌리채소'],description:'잘게 갈라진 잎 아래로 주황빛 뿌리가 자라요.',
      heading:'흙 아래의 작은 변화',note:'가벼운 잎이 펼쳐지는 동안 흙 아래에서는 곧은 뿌리가 자랍니다.',
      care:'뿌리가 뻗을 깊이의 화분에 돌이 없는 보슬보슬한 흙을 채워주세요. 싹이 모여 나면 간격을 두고 솎아 주세요.'
    },
    {
      id:'pea',name:'완두',latin:'Pisum sativum',category:'밭작물',easy:true,
      tags:['베란다','덩굴'],description:'작은 덩굴손이 지지대를 감고 올라가요.',
      heading:'덩굴 끝에 매달린 꼬투리',note:'가느다란 덩굴손과 꽃이 진 자리에 생기는 꼬투리를 찾아보세요.',
      care:'서늘하고 햇빛이 잘 드는 자리가 좋아요. 덩굴손이 붙잡을 지지대를 일찍 세워주세요.'
    },
    {
      id:'eggplant',name:'가지',latin:'Solanum melongena',category:'밭작물',easy:false,
      tags:['베란다','열매'],description:'보라색 꽃 아래에서 열매가 길어져요.',
      heading:'꽃받침 아래로 자라는 열매',note:'꽃이 진 뒤에도 초록 꽃받침이 열매 꼭대기를 감싸요.',
      care:'따뜻하고 햇볕이 잘 드는 곳에서 키우세요. 뿌리 주변 흙을 만져 보고 마르면 밑동 쪽으로 물을 주세요.'
    },
    {
      id:'corn',name:'찰옥수수',latin:'Zea mays',category:'밭작물',easy:false,
      spaces:['텃밭'],tags:['텃밭','이삭'],description:'곧게 선 줄기 옆에서 수염 달린 이삭이 자라요.',
      heading:'이삭 끝에 나온 옥수수수염',note:'줄기 끝의 수꽃에서 떨어진 꽃가루가 이삭의 수염에 닿아요.',
      care:'햇빛이 드는 넓은 자리에 여러 포기를 모아 심으세요. 수꽃과 수염이 나오고 이삭이 자라는 동안에는 흙이 지나치게 마르지 않게 살펴보세요.'
    },
    {
      id:'pumpkin',name:'단호박',latin:'Cucurbita maxima',category:'밭작물',easy:false,
      spaces:['텃밭'],tags:['텃밭','덩굴'],description:'넓은 잎을 펼치고 긴 덩굴을 뻗는 열매채소예요.',
      heading:'넓은 잎이 만드는 그늘',note:'굵은 줄기를 따라 커다란 잎과 나팔처럼 벌어지는 꽃이 자랍니다.',
      care:'덩굴이 자랄 넓은 자리와 풍부한 햇빛이 필요해요. 뿌리 쪽에 물을 주고 열매가 젖은 흙에 바로 닿지 않도록 해주세요.'
    }
  ].map(plant=>({
    spaces:['베란다'],...plant,specimen:plant.id,look:plant.note,
    pictures:[[plant.id,plant.name+' 식물 표본']]
  }))
];

const pageSize=4;
const filterGroups = [
  {title:'공간', values:['실내','베란다','텃밭']},
  {title:'종류', values:[foliage,'허브','나무','꽃','밭작물']},
  {title:'키우기', values:['처음 키우기']}
];
const sorts = [['featured','추천순'], ['name','이름순'], ['easy','쉬운 순']];
const validTags = filterGroups.flatMap(group=>group.values);
const plantLink = plant=>'#/plant/'+plant.id;

function plantImage(plant,ctx,stem,alt,className){
  if(!plant.specimen)return ctx.image(stem,alt,className);
  return `<img class="${className} bp-specimen-art" src="${specimenImage(plant.specimen)}" alt="${ctx.escape(alt)}" decoding="async">`;
}

export function plantCard(plant,ctx,imageStem=plant.id){
  const saved=ctx.saved.has(plant.id);
  return `<article class="bp-card">
    <a class="bp-card-link" href="${plantLink(plant)}">
      <div class="bp-card-media">${plantImage(plant,ctx,imageStem,'','bp-card-image')}</div>
      <div class="bp-card-info"><h3>${plant.name}</h3><p>${plant.category}</p></div>
    </a>
    <button type="button" class="bp-bookmark" data-save="${plant.id}" aria-label="${plant.name} 저장" aria-pressed="${saved}">${ctx.icon('bookmark')}</button>
  </article>`;
}

function choices(selected){
  return filterGroups.map(group=>`<fieldset class="bp-facet"><legend>${group.title}</legend>
    ${group.values.map(value=>`<label><input type="checkbox" value="${value}"${selected.has(value)?' checked':''}><span>${value}</span></label>`).join('')}
  </fieldset>`).join('');
}

function selectMatches(state){
  const query=state.q.normalize('NFC').trim().toLocaleLowerCase('ko-KR');
  const tokens=query.split(/\s+/).filter(Boolean);
  const selectedGroupMatches=(values,contains)=>{
    const selected=values.filter(value=>state.tags.has(value));
    return !selected.length || selected.some(contains);
  };
  const found=plants.filter(plant=>{
    const keywords=[plant.name,plant.latin,plant.category,...plant.spaces,...plant.tags,plant.description,plant.easy?'처음 키우기 초보':''].join(' ').toLocaleLowerCase('ko-KR');
    return tokens.every(token=>keywords.includes(token)) &&
      selectedGroupMatches(filterGroups[0].values,value=>plant.spaces.includes(value)) &&
      selectedGroupMatches(filterGroups[1].values,value=>plant.category===value) &&
      (!state.tags.has('처음 키우기')||plant.easy);
  });
  if(state.sort==='name')found.sort((a,b)=>a.name.localeCompare(b.name,'ko'));
  if(state.sort==='easy')found.sort((a,b)=>Number(b.easy)-Number(a.easy));
  return found;
}

function catalogUrl(state,pageNumber){
  const params=new URLSearchParams();
  if(state.q)params.set('q',state.q);
  state.tags.forEach(tag=>params.append('tag',tag));
  if(state.sort!=='featured')params.set('sort',state.sort);
  if(pageNumber>1)params.set('page',String(pageNumber));
  return '#/plants'+(params.size?'?'+params:'');
}

function pageLinks(ctx,state,totalPages){
  if(totalPages<=1)return '';
  const direction=(label,icon,target)=>{
    const content=ctx.icon(icon);
    return target<1||target>totalPages
      ? `<button type="button" aria-label="${label}" disabled>${content}</button>`
      : `<a href="${catalogUrl(state,target)}" aria-label="${label}">${content}</a>`;
  };
  const pages=Array.from({length:totalPages},(_,index)=>{
    const number=index+1;
    return `<a href="${catalogUrl(state,number)}" aria-label="${number}페이지"${number===state.page?' aria-current="page"':''}>${number}</a>`;
  });
  return direction('이전 페이지','chevron-left',state.page-1)+pages.join('')+direction('다음 페이지','chevron-right',state.page+1);
}

export function renderPlants(root,ctx){
  const requestedSort=ctx.params.get('sort');
  const state={
    page:Number(ctx.params.get('page'))||1,
    q:ctx.params.get('q')??'',
    tags:new Set(ctx.params.getAll('tag').filter(tag=>validTags.includes(tag))),
    sort:sorts.some(([id])=>id===requestedSort)?requestedSort:'featured'
  };
  const sortOptions=sorts.map(([id,label])=>`<option value="${id}"${id===state.sort?' selected':''}>${label}</option>`).join('');
  root.innerHTML=`<section class="bp-catalog">
    <header class="bp-catalog-heading"><div><h1>둘러보기</h1><p>내 일상에 어울리는 초록을 찾아보세요.</p></div>${ctx.image('decorative','','bp-heading-art')}</header>
    <div class="bp-catalog-body">
      <div class="bp-searchbar">
        <form role="search" class="bp-search"><input type="search" aria-label="식물 이름이나 키워드" placeholder="이름이나 키워드로 검색" value="${ctx.escape(state.q)}" maxlength="120"><button type="submit" aria-label="식물 검색">${ctx.icon('search')}</button></form>
        <button type="button" class="bp-filter-open" aria-controls="bp-filters">${ctx.icon('sliders-horizontal')}<span>필터</span><span class="bp-filter-count" hidden></span></button>
      </div>
      <div class="bp-layout">
        <aside class="bp-sidebar" id="bp-filters" aria-label="식물 필터"><h2>필터</h2><div class="bp-side-facets">${choices(state.tags)}</div>${ctx.image('lavender','','bp-side-art bp-side-light')}${ctx.image('banner','','bp-side-art bp-side-dark')}</aside>
        <div class="bp-results">
          <div class="bp-results-head"><label class="bp-sort"><select aria-label="식물 정렬">${sortOptions}</select>${ctx.icon('chevron-down')}</label><span class="bp-count" role="status" aria-live="polite"></span></div>
          <div class="bp-grid"></div>
          <nav class="bp-pages" aria-label="식물 목록 페이지" hidden></nav>
          <div class="bp-no-results" hidden><h2>찾으시는 식물이 없어요</h2><p>다른 검색어나 필터를 사용해 보세요.</p><button type="button" class="bp-outline" data-clear-search>검색 조건 지우기</button></div>
        </div>
      </div>
    </div>
    <dialog class="bp-filter-sheet" aria-labelledby="bp-filter-title"><div class="bp-sheet-heading"><h2 id="bp-filter-title">필터</h2><button type="button" class="bp-icon-btn" data-sheet-close aria-label="필터 닫기">${ctx.icon('x')}</button></div>
      <div class="bp-sheet-facets"></div><div class="bp-sheet-actions"><button type="button" class="bp-reset">초기화</button><button type="button" class="bp-primary" data-apply-filters>적용하기</button></div>
    </dialog>
  </section>`;
  const page=root.querySelector('.bp-catalog');
  const search=page.querySelector('input[type="search"]');
  const sidebar=page.querySelector('.bp-sidebar');
  const toggle=page.querySelector('.bp-filter-open');
  const sheet=page.querySelector('.bp-filter-sheet');
  const narrow=()=>matchMedia('(max-width: 700px)').matches;
  function refresh(resetPage=true){
    const matches=selectMatches(state);
    const totalPages=Math.ceil(matches.length/pageSize);
    state.page=resetPage || !Number.isInteger(state.page)?1:Math.max(1,Math.min(state.page,totalPages));
    const start=(state.page-1)*pageSize;
    page.querySelector('.bp-grid').innerHTML=matches.slice(start,start+pageSize).map(plant=>plantCard(plant,ctx)).join('');
    const pager=page.querySelector('.bp-pages');
    pager.innerHTML=pageLinks(ctx,state,totalPages);
    pager.hidden=totalPages<=1;
    page.querySelector('.bp-no-results').hidden=matches.length>0;
    page.querySelector('.bp-count').textContent=matches.length+'종';
    const count=page.querySelector('.bp-filter-count');
    count.textContent=String(state.tags.size);
    count.hidden=!state.tags.size;
    sidebar.querySelectorAll('input').forEach(input=>{input.checked=state.tags.has(input.value);});
    const hash=catalogUrl(state,state.page);
    if(resetPage || (ctx.params.has('page')&&ctx.params.get('page')!==String(state.page))){
      history.replaceState(history.state,'',hash);
    }
  }
  function syncToggle(){
    toggle.setAttribute('aria-expanded',String(narrow()?sheet.open:!page.classList.contains('bp-folded')));
    toggle.setAttribute('aria-controls',narrow()?'bp-mobile-filters':'bp-filters');
  }
  sheet.id='bp-mobile-filters';
  search.addEventListener('input',()=>{state.q=search.value;refresh();});
  page.querySelector('.bp-search').addEventListener('submit',event=>{event.preventDefault();state.q=search.value;refresh();search.blur();});
  page.querySelector('[data-clear-search]').addEventListener('click',()=>{state.q=search.value='';state.tags.clear();refresh();search.focus();});
  page.querySelector('select').addEventListener('change',event=>{state.sort=event.target.value;refresh();});
  sidebar.addEventListener('change',event=>{
    const input=event.target;
    if(input.checked)state.tags.add(input.value);else state.tags.delete(input.value);
    refresh();
  });
  toggle.addEventListener('click',()=>{
    if(narrow()){
      page.querySelector('.bp-sheet-facets').innerHTML=choices(state.tags);
      sheet.showModal();
    }else page.classList.toggle('bp-folded');
    syncToggle();
  });
  sheet.addEventListener('close',syncToggle);
  sheet.addEventListener('click',event=>{if(event.target===sheet && event.clientY<sheet.getBoundingClientRect().top)sheet.close();});
  sheet.querySelector('[data-sheet-close]').addEventListener('click',()=>sheet.close());
  sheet.querySelector('.bp-reset').addEventListener('click',()=>sheet.querySelectorAll('input').forEach(input=>{input.checked=false;}));
  sheet.querySelector('[data-apply-filters]').addEventListener('click',()=>{
    state.tags=new Set([...sheet.querySelectorAll('input:checked')].map(input=>input.value));
    sheet.close();refresh();
  });
  syncToggle();
  refresh(false);
}

function detailSave(plant,ctx){
  const saved=ctx.saved.has(plant.id);
  return `<button type="button" class="bp-primary bp-detail-save" data-save="${plant.id}" aria-pressed="${saved}">${ctx.icon('bookmark')}<span data-save-label>${saved?'저장됨':'저장하기'}</span></button>`;
}

const photoButton=(plant,ctx,[stem,label],index)=>`<button type="button" class="bp-photo" data-photo="${index}" aria-label="${plant.name} · ${label} 크게 보기">${plantImage(plant,ctx,stem,label,'bp-photo-image')}</button>`;
const sections=[['intro','소개'],['pot','내 화분'],['photos','사진'],['stories','관련 이야기']];

export function renderPlant(root,ctx,id){
  const plant=plants.find(candidate=>candidate.id===id);
  if(!plant){
    root.innerHTML='<section class="bp-missing"><h1>식물을 찾을 수 없어요</h1><a href="#/plants" class="bp-primary">둘러보기</a></section>';
    return;
  }
  const gallery=plant.pictures;
  root.innerHTML=`<article class="bp-detail">
    ${id==='monstera'?ctx.image('monstera-study','','bp-specimen-study'):''}
    <div class="bp-breadcrumb"><a href="#/plants">둘러보기</a><span aria-hidden="true">/</span><span>${plant.name}</span></div>
    <div class="bp-specimen">
      <div class="bp-specimen-image">${plantImage(plant,ctx,plant.id,plant.name,'bp-portrait')}<button type="button" class="bp-living" data-living-specimen>${ctx.icon('scissors')}잎·가지 손질하기</button></div>
      <section class="bp-specimen-copy"><p class="bp-type">${plant.category}</p><h1>${plant.name}</h1><p class="bp-desc">${plant.description}</p>
        <ul class="bp-tags" aria-label="식물 특징">${plant.tags.map(tag=>`<li>${tag}</li>`).join('')}</ul>
        <div class="bp-specimen-actions">${detailSave(plant,ctx)}<button type="button" class="bp-outline" data-bot-share>${ctx.icon('share-2')}공유</button></div>
      </section>
    </div>
    <div class="bp-tabs" role="tablist" aria-label="식물 상세">${sections.map(([key,label],i)=>`<button type="button" role="tab" aria-selected="${i===0}" id="bp-tab-${key}" aria-controls="bp-detail-panel" tabindex="${i===0?0:-1}" data-section="${key}">${label}</button>`).join('')}</div>
    <section class="bp-detail-panel" id="bp-detail-panel" role="tabpanel" aria-labelledby="bp-tab-intro"></section>
    <div class="bp-save-bar">${detailSave(plant,ctx)}</div>
    <dialog class="bp-lightbox" aria-labelledby="bp-photo-label"><div class="bp-lightbox-inner"><button type="button" class="bp-icon-btn" aria-label="사진 닫기">${ctx.icon('x')}</button><figure><div class="bp-lightbox-image"></div><figcaption id="bp-photo-label"></figcaption></figure></div></dialog>
  </article>`;
  const page=root.querySelector('.bp-detail');
  const living=page.querySelector('[data-living-specimen]');
  living.addEventListener('click',async()=>{
    living.disabled=true;
    try{
      const {openLivingSpecimen}=await import('./living-specimen.js');
      if(living.isConnected&&!openLivingSpecimen(plant,living))ctx.toast('이 브라우저에서 3D 표본을 열 수 없어요.');
    }catch{ctx.toast('3D 표본을 불러올 수 없어요.');}
    finally{living.disabled=false;}
  });
  const panel=page.querySelector('.bp-detail-panel');
  const tabs=[...page.querySelectorAll('[role="tab"]')];
  let notebookSession;
  function renderSection(key){
    notebookSession?.abort();
    tabs.forEach(tab=>{
      const selected=tab.dataset.section===key;
      tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
    });
    panel.setAttribute('aria-labelledby','bp-tab-'+key);
    panel.dataset.section=key;
    page.querySelector('.bp-save-bar').hidden=key==='pot';
    const thumbnails=key==='intro'||key==='photos'?gallery.map((photo,index)=>photoButton(plant,ctx,photo,index)).join(''):'';
    if(key==='intro'){
      panel.innerHTML=`<h2>${plant.heading}</h2><p>${plant.note}</p><div class="bp-gallery">${thumbnails}</div><div class="bp-care-note"><h3>돌보는 법</h3><p>${plant.care}</p></div>`;
    }else if(key==='pot'){
      notebookSession=new AbortController();
      const {signal}=notebookSession;
      panel.textContent='화분 기록을 여는 중이에요.';
      import('./pot-notebook.js').then(({renderPotNotebook})=>{
        if(panel.isConnected&&!signal.aborted)renderPotNotebook(panel,plant,signal);
      }).catch(()=>{
        if(panel.isConnected&&!signal.aborted)panel.textContent='기록을 열 수 없어요. 페이지를 새로고침해 주세요.';
      });
    }else if(key==='photos'){
      panel.innerHTML=`<h2>${plant.name} 사진</h2><p>${plant.look}</p><div class="bp-gallery">${thumbnails}</div>`;
    }else{
      const related=ctx.stories.filter(story=>story.plant===id&&story.visibility==='public');
      const entries=related.map(story=>`<a class="bp-story-row" href="#/story/${encodeURIComponent(story.id)}">${ctx.escape(story.title)}</a>`).join('');
      panel.innerHTML=`<h2>관련 이야기</h2>${related.length?entries:'<p>아직 이 식물의 이야기가 없어요.</p>'}<div class="bp-story-links"><a class="bp-outline" href="#/write?plant=${id}">이야기 쓰기</a><a href="#/stories?plant=${id}">이야기 모두 보기</a></div>`;
    }
  }
  tabs.forEach((tab,index)=>{
    tab.addEventListener('click',()=>{if(panel.dataset.section!==tab.dataset.section)renderSection(tab.dataset.section);});
    tab.addEventListener('keydown',event=>{
      const keys={ArrowRight:(index+1)%tabs.length,ArrowLeft:(index+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1};
      if(!Object.hasOwn(keys,event.key))return;
      event.preventDefault();const next=tabs[keys[event.key]];
      if(next!==tab)renderSection(next.dataset.section);
      next.focus();
    });
  });
  const lightbox=page.querySelector('.bp-lightbox');
  panel.addEventListener('click',event=>{
    const button=event.target.closest('[data-photo]');
    if(!button)return;
    const [stem,label]=gallery[Number(button.dataset.photo)];
    lightbox.querySelector('.bp-lightbox-image').innerHTML=plantImage(plant,ctx,stem,label,'bp-photo-full');
    lightbox.querySelector('figcaption').textContent=plant.name+' · '+label;
    lightbox.showModal();
  });
  lightbox.querySelector('button').addEventListener('click',()=>lightbox.close());
  lightbox.addEventListener('click',event=>{if(event.target===lightbox)lightbox.close();});
  renderSection(ctx.params?.get('tab')==='pot'?'pot':'intro');
  return ()=>notebookSession?.abort();
}
