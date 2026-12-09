import {CROPS,REGIONS,cropAvailable,getConditions,getForecast,varietyAvailable,varietyLabel} from './farm.js';
import {readableOxField} from './ox-field.js';
import {PLACES} from './fieldwork.js';
import {icon,weatherIcon} from './icons.js';
import {escapeText} from './panel-text.js';
import {specimenImage} from './specimen-image.js';
import {cultivarSeasonFactor} from './seed-selection.js';
import {SEASONS,seasonalRate} from './seasons.js';
import {weatherReading} from './weather-reading.js';

const chapters=[
  ['재배', [['overview','내 텃밭'],['care-journal','돌봄 기록'],['basket','수확 바구니'],['orchard','과수원'],['fixtures','설비']]],
  ['기록', [['records','수확 기록'],['trials','비교 재배'],['archive','보관소'],['visits','탐방 기록'],['photos','사진일지']]],
  ['정원 생활', [['projects','정원 계획'],['forecast','일기표·달력'],['orders','지역 의뢰'],['save','저장']]],
];

export function notebookPage(tab,menuOpen,content){
  const current=chapters.flatMap(group=>group[1]).find(([id])=>id===tab)?.[1]??'내 텃밭';
  const quick=['overview','records','orchard'];
  const chapterButton=([id,name])=>`<button type="button" data-cmd="book-tab" data-id="${id}" ${id===tab?'aria-current="page"':''}>${name}</button>`;
  const entries=chapters.flatMap(group=>group[1]);
  const index=chapters.map(([label,group])=>`<section><h3>${label}</h3>${group.filter(([id])=>!quick.includes(id)).map(chapterButton).join('')}</section>`).join('');
  return `<div class="book-spread" data-index-open="${menuOpen}"><div class="book-index">
    <nav class="book-shortcuts" aria-label="수첩 페이지">${quick.map(key=>chapterButton(entries.find(([id])=>id===key))).join('')}
      <button type="button" class="book-index-toggle" data-cmd="book-index" aria-expanded="${menuOpen}" aria-controls="book-index-list">목차 ${icon('chevron-right')}</button></nav>
    <div class="book-index-list" id="book-index-list" role="group" aria-label="정원 수첩 목차" ${menuOpen?'':'hidden'}>${index}</div></div>
    <section class="book-page" aria-label="${current}" data-chapter="${tab}" ${menuOpen?'hidden':''}>
      ${['overview','orchard','records'].includes(tab)?'':'<h3 class="book-page-title">'+current+'</h3>'}${content}
    </section></div>`;
}

function gardenPhoto(photo,title){
  const season=SEASONS.find(s=>s.id===photo.seasonId).name;
  const time=[photo.hour,photo.minute].map(n=>String(n).padStart(2,'0')).join(':');
  const date=season+' '+photo.seasonDay+'일 · '+time;
  return '<button type="button" class="book-garden-photo" data-cmd="open-garden-photo" data-id="'+photo.id+'" aria-label="'+
    escapeText(title)+'의 사진 열기 · '+photo.year+'년차 '+date+'"><img src="'+escapeText(photo.image)+'" width="'+photo.width+'" height="'+
    photo.height+'" alt=""><span><strong>최근 정원 사진</strong><small>'+date+'</small></span>'+icon('chevron-right')+'</button>';
}
export function gardenOverview(farm,prefs,plotTitle,cover,photo=null){
  const region=farm.regionId,local=REGIONS[region],beds=farm.regions[region].beds,conditions=getConditions(farm);
  const plants=beds.flatMap((bed,b)=>cover.active(b)?[]:bed.filter(cell=>cell.cropId));
  const ripe=plants.filter(c=>c.growth===1).length;
  const title=prefs.gardenNames[region]||local.name;
  const bedsForPage=beds.map((bed,b)=>{
    const occupied=cover.active(b),plants=bed.filter(cell=>cell.cropId);
    const ready=occupied?0:plants.filter(cell=>cell.growth===1).length;
    const ground=occupied?'<span class="book-cover-mark">'+icon('sprout')+'</span>':
      '<span class="book-bed-grid" aria-hidden="true">'+bed.map(cell=>{
        if(!cell.cropId)return '<i title="빈 자리"></i>';
        const species=CROPS[cell.cropId];
        return `<i title="${species.varieties[cell.varietyId].name} · 성장 ${Math.round(cell.growth*100)}%" style="--crop-color:${species.color}" class="is-planted${cell.growth===1?' is-ripe':''}"></i>`;
      }).join('')+'</span>';
    const summary=occupied?cover.summary(b):plants.length?plants.length+'포기 재배 중':'빈 밭';
    return {ground,summary,ready,name:escapeText(plotTitle(b))};
  });
  const plan=bedsForPage.map(({ground,name,summary},b)=>
    `<button type="button" data-cmd="open-plan" data-id="${b}" aria-label="${b+1}번 재배도 열기 · ${name} · ${escapeText(summary)}" title="${name} · ${escapeText(summary)}">
      ${ground}<span class="plan-number" aria-hidden="true">${b+1}</span></button>`).join('');
  const plots=bedsForPage.map(({ground,summary,ready,name},b)=>{
    const count=ready?'<span id="book-yield-'+b+'" class="book-bed-yield">수확 '+ready+'포기</span>':'';
    return `<button type="button" id="book-bed-${b}" class="book-bed" data-cmd="open-plan" data-id="${b}" aria-label="${b+1}번 재배도 열기" aria-describedby="book-plot-${b}${ready?' book-yield-'+b:''}">
      ${ground}<span class="book-bed-copy" id="book-plot-${b}"><strong>${name}</strong><small>${escapeText(summary)}</small></span>${count}${icon('chevron-right')}</button>`;
  }).join('');
  const harvest=ripe?'수확할 작물 <strong>'+ripe+'포기</strong>':plants.length?'자라는 작물 <strong>'+plants.length+'포기</strong>':'첫 씨앗을 심어 보세요.';
  return `<header class="book-landscape"><div class="book-garden-caption">
      <div class="book-weather">${icon(weatherIcon[conditions.weatherId])}<span>${conditions.season} ${conditions.seasonDay}일 · ${conditions.weather} ${conditions.temperature}°C</span></div>
      <h3>${escapeText(title)}</h3><p>${harvest}</p>
      <button type="button" class="book-care-action" data-cmd="open-rounds">정원 돌보기 ${icon('chevron-right')}</button></div>
      <div class="book-plan" role="group" aria-label="재배상자 배치 · 재배도 바로 열기">${plan}</div></header>
    <details class="book-beds" data-book-fold="beds"><summary>재배상자 <span>${beds.length}개</span>${icon('chevron-right')}</summary>
      <p class="book-growing">${local.climate} · 재배 중 ${plants.length}포기</p>${plots}</details>
    ${photo?gardenPhoto(photo,title):''}`;
}

export function seedLibrary({farm,cropId,varietyId,pickerOpen,button}){
  const crop=CROPS[cropId],variety=crop.varieties[varietyId],region=REGIONS[crop.regionId];
  const cultivarTitle=variety.name.endsWith(crop.name)
    ? variety.name.slice(0,-crop.name.length)+'<wbr><span>'+crop.name+'</span>' : variety.name;
  const bestSeason=SEASONS.map((s,index)=>({name:s.name,rate:seasonalRate(cropId,{index})*cultivarSeasonFactor(cropId,varietyId,region.id,s.id)}))
    .sort((a,b)=>b.rate-a.rate)[0].name;
  const known=cropAvailable(farm,crop.id),held=varietyAvailable(farm,crop.id,variety.id),seeds=farm.seeds[crop.id];
  const items=Object.values(CROPS).map(c=>{
    const active=c.id===crop.id;
    return `<button type="button" class="seed-index-item" data-cmd="browse" data-id="${c.id}" aria-pressed="${active}">
      <img src="${specimenImage(c.id,'standard')}" alt=""><span><strong>${c.name}</strong><small>${cropAvailable(farm,c.id)?farm.seeds[c.id]+'알':'미발견'}</small></span>${active?icon('check'):''}</button>`;
  }).join('');
  const cultivars=Object.values(crop.varieties).map(v=>
    `<button type="button" class="seed-cultivar" data-cmd="variety" data-id="${v.id}" aria-pressed="${v.id===variety.id}">${varietyLabel(v.id)}${v.id==='heirloom'&&!varietyAvailable(farm,crop.id,v.id)?' · 미육성':''}</button>`).join('');
  const notes=[];
  if(variety.id==='heirloom'){
    notes.push(variety.seasonName+'의 '+region.name+' 노지에서 40% 더 빨리 자랍니다.');
    if(!held)notes.push(region.name+'의 같은 상자에서 기본·조생 두 품종을 성장 30% 이상 85% 미만까지 길러 보세요. 한 포기를 살펴보고 꽃가루를 나눈 뒤 표식을 단 포기를 수확하면 이 품종을 등록합니다.');
  }
  if(!known)notes.push(region.name+'의 '+PLACES[crop.discovery].name+'에서 이 작물을 만날 수 있어요.');
  return `<div class="seed-spread" data-index-open="${pickerOpen}"><div class="seed-index">
    <div class="seed-index-bar"><button type="button" class="book-index-toggle" data-cmd="seed-index" aria-expanded="${pickerOpen}" aria-controls="seed-index-list">
      ${icon('sprout')}<strong>작물 바꾸기</strong><span>${crop.name}</span>${icon('chevron-right')}</button>
      <span class="seed-wallet" aria-label="보유 ${farm.coins}동전">${icon('coins')}${farm.coins.toLocaleString('ko-KR')}동전</span></div>
    <div id="seed-index-list" class="seed-index-list" role="group" aria-label="작물 고르기" ${pickerOpen?'':'hidden'}>${items}</div></div>
    <section class="seed-page" aria-label="${variety.name} 씨앗 정보" ${pickerOpen?'hidden':''}><div class="seed-plate" data-crop="${crop.id}">
      <figure class="seed-packet" style="--packet-ink:${crop.color}"><img src="${specimenImage(crop.id,variety.id)}" alt=""><figcaption lang="la">${crop.botanical}</figcaption></figure>
      <div class="seed-id"><h3>${cultivarTitle}</h3><p class="seed-origin">${region.name} · ${region.climate}</p>
        <dl class="seed-stock"><div><dt>보유 씨앗</dt><dd>${seeds}알</dd></div><div><dt>원산지 제철</dt><dd>${bestSeason}</dd></div></dl>
      </div><div class="seed-order"><div class="seed-picker" role="group" aria-label="품종 고르기">${cultivars}</div>
    ${!held&&notes.length?'<div class="seed-notes">'+notes.map(n=>'<p>'+n+'</p>').join('')+'</div>':''}
    <div class="seed-actions">${button(icon('sprout')+'이 씨앗 들기','equip','',false,!held||!seeds)}${button('3알 구매 · '+crop.price+'동전','buy','data-id="'+crop.id+'"',true,farm.coins<crop.price||!held)}</div></div></div>
    <details class="seed-guide" data-book-fold="seed"><summary>키우는 법 ${icon('chevron-right')}</summary>
      <dl class="seed-facts"><div><dt>기본 생육</dt><dd>${variety.growSeconds}초</dd></div><div><dt>수확물 판매가</dt><dd>${variety.value}동전</dd></div></dl>
      ${held&&notes.length?'<div class="seed-notes">'+notes.map(n=>'<p>'+n+'</p>').join('')+'</div>':''}
      <button type="button" class="book-text-link seed-calendar" data-cmd="open-calendar">작물 달력${icon('chevron-right')}</button>
    </details></section></div>`;
}

export function harvestRecords(farm,journal,oxField){
  const region=farm.regionId,harvests=journal.harvests[region];
  const crops=Object.values(CROPS);
  const columns=['standard','early'];
  if(crops.some(c=>farm.bred?.[c.id]))columns.push('heirloom');
  const total=Object.values(harvests).flatMap(Object.values).reduce((a,n)=>a+n,0);
  const rows=crops.map(c=>{
    const cells=columns.map(id=>{
      const v=c.varieties[id];
      if(!v||id==='heirloom'&&!farm.bred?.[c.id])return '<td aria-label="해당 품종 없음">—</td>';
      return '<td data-cultivar="'+varietyLabel(id)+'"><strong>'+(harvests[c.id][id]??0)+'</strong><small>'+v.name+'</small></td>';
    }).join('');
    return '<tr><th scope="row"><img src="'+specimenImage(c.id)+'" alt=""><span>'+c.name+'</span></th>'+cells+'</tr>';
  }).join('');
  const communal=region==='highland'&&readableOxField(oxField,farm)&&oxField.owned;
  const furrows=communal?'<section aria-label="공동 경작지 당근 수확"><h4>공동 경작지에서 캔 당근</h4>'+
    ['standard','early'].map(id=>'<div class="entry"><div class="entry-body"><strong>'+CROPS.carrot.varieties[id].name+' · '+oxField.harvests[id]+'뿌리</strong></div>'+
      '<button type="button" class="book-text-link" data-cmd="record-cultivar" data-id="carrot/'+id+'">'+CROPS.carrot.varieties[id].name+' 도감'+icon('chevron-right')+'</button></div>').join('')+'</section>':'';
  return '<div class="record-heading"><p>'+REGIONS[region].name+(communal?' 밭과 토분':'')+'에서 거둔 작물 <strong>'+total+'포기</strong></p>'+
    '<button type="button" class="book-text-link" data-cmd="open-cultivars">내 품종 도감'+icon('chevron-right')+'</button></div>'+
    '<table class="record-table"><thead><tr><th scope="col">작물</th>'+columns.map(id=>'<th scope="col">'+varietyLabel(id)+'</th>').join('')+'</tr></thead><tbody>'+rows+'</tbody></table>'+furrows;
}

export function weatherRegister(farm,{regionId=farm.regionId,showCalendar=true,showHeading=true}={}){
  const days=getForecast(farm,regionId),today=getConditions(farm,regionId);
  const minimum=Math.min(...days.map(d=>d.lowTemperature)),maximum=Math.max(...days.map(d=>d.highTemperature));
  const scale=maximum-minimum;
  const rows=days.map((d,i)=>{
    const left=(d.lowTemperature-minimum)/scale*100,width=(d.highTemperature-d.lowTemperature)/scale*100;
    return '<li><div class="forecast-date"><strong>'+['오늘','내일','모레'][i]+'</strong><small>'+d.season+' '+d.seasonDay+'일</small></div>'+
      '<div class="forecast-sky">'+icon(weatherIcon[d.weatherId])+d.weather+'</div><span class="forecast-range" aria-hidden="true"><i style="left:'+left+'%;width:'+width+'%"></i></span>'+
      '<span class="forecast-temperatures" aria-label="최저 '+d.lowTemperature+'도, 최고 '+d.highTemperature+'도">'+d.lowTemperature+'° – '+d.highTemperature+'°</span></li>';
  }).join('');
  return '<div class="weather-register">'+(showHeading?'<h3>'+REGIONS[regionId].name+' 일기표</h3><p class="weather-season-note">한 계절은 정원 시간으로 8일입니다.</p>':'')+weatherReading(today)+
    '<ul aria-label="사흘간의 날씨와 최저·최고 기온">'+rows+'</ul><p>맑은 날은 흙이 마르고, 비가 오면 물기가 차오릅니다. 짚을 덮으면 맑은 날에도 흙이 천천히 마릅니다.</p>'+
    (showCalendar?'<button type="button" class="book-text-link" data-cmd="open-calendar">작물 달력 열기'+icon('chevron-right')+'</button>':'')+'</div>';
}

const controls={
  keyboard:[
    ['걷기','<kbd>W A S D</kbd> 또는 방향키. <kbd>Shift</kbd>를 함께 누르면 달립니다. 땅을 클릭하면 그곳까지 걸어갑니다.'],
    ['도구와 밭일','도구대 또는 <kbd>1</kbd>~<kbd>4</kbd>로 도구를 고르고 밭 칸을 왼쪽 클릭하세요. 물뿌리개를 고르면 그 칸에 물을 줍니다. 가까운 칸은 <kbd>E</kbd>로도 작업할 수 있어요.'],
    ['현장 작업','토분·과수·논·섬 돌담밭·숲 두둑에서 <kbd>Space</kbd>를 누르면 화면에 표시된 일을 합니다. <kbd>E</kbd>로 작업 목록을 엽니다.'],
    ['확대 돌보기','식물을 오른쪽 클릭하면 그 포기를 확대합니다. 키보드에서는 포기 곁에서 <kbd>F</kbd>를 누르세요.'],
    ['둘러보기','드래그로 회전하고 휠로 거리를 조절합니다. <kbd>V</kbd>로 정원사 어깨 너머와 넓은 시점을 바꿉니다.'],
    ['지도와 수첩','<kbd>M</kbd> 세계 지도 · <kbd>J</kbd> 정원 수첩 · <kbd>B</kbd> 씨앗 수첩. <kbd>Esc</kbd>로 정원에 돌아갑니다.'],
  ],
  touch:[
    ['걷기','왼쪽 이동 패드를 밀거나 가려는 땅을 누르세요. 다른 곳을 누르면 행선지가 바뀝니다.'],
    ['도구와 밭일','씨앗 봉투·물뿌리개·수확 바구니 중 하나를 고르고 작업할 밭 칸을 누르세요.'],
    ['확대 돌보기','정원에서는 관찰 렌즈를 고르고 살펴볼 식물을 누르세요. 원하는 상태를 누르면 측정과 관리 도구가 열립니다.'],
    ['둘러보기','빈 화면을 한 손가락으로 끌어 시점을 돌립니다. 두 손가락을 벌리거나 모으면 거리가 바뀝니다.'],
    ['풍경 사진','정원 오른쪽 위의 더보기(···)에서 풍경 카메라를 엽니다. 화면을 끌어 구도를 잡고 사진일지에 담으세요.'],
    ['지도와 수첩','세계 지도에서 목적지를 고릅니다. 정원 수첩의 목차로 기록·수확·저장을 찾을 수 있습니다.'],
  ],
  gamepad:[
    ['걷기','왼쪽 스틱을 밀어 걷고 스틱을 누른 채 달립니다.'],
    ['도구와 밭일','양쪽 범퍼로 도구를 바꿉니다. 확인 버튼으로 밭일을 하고, 십자키 왼쪽으로 가까운 곳의 현장 작업을 합니다.'],
    ['확대 돌보기','관찰 렌즈로 포기를 살펴보세요. 오른쪽 스틱으로 회전하고 양쪽 트리거로 거리를 조절합니다.'],
    ['지도와 수첩','화면에 표시된 지도·수첩 버튼을 누르세요. 메뉴는 십자키로 움직이고, 범퍼로 앞뒤 항목을 고를 수 있습니다.'],
    ['정원 설정','정원에서 오른쪽 스틱을 눌러 설정을 엽니다. 화면과 조작에서 시점·대비를 바꾸거나 조작 안내를 다시 볼 수 있습니다.'],
  ],
};

export function helpPage(mode,trail){
  const keys=[['keyboard','키보드·마우스'],['touch','터치'],['gamepad','게임패드']];
  const keyHints=mode==='keyboard'?'<p><kbd>Q</kbd>·<kbd>R</kbd> 회전, <kbd>+</kbd>·<kbd>−</kbd> 거리, <kbd>Page Up</kbd>·<kbd>Page Down</kbd> 높이, <kbd>Home</kbd> 정원사 뒤로 돌아가기. <kbd>P</kbd>로 풍경 카메라를 엽니다.</p>':'';
  return `<div class="guide-spread"><section class="guide-controls"><div class="guide-mode" role="group" aria-label="조작 방식">${keys.map(([id,name])=>`<button type="button" data-cmd="help-mode" data-id="${id}" aria-pressed="${mode===id}">${name}</button>`).join('')}</div>
    <dl class="guide-controls-list">${controls[mode].map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')}</dl></section>
    <div class="guide-chapters"><h3>정원에서 하는 일</h3>
      <details><summary>품종과 밭일</summary><p>씨앗 수첩에서 품종을 고릅니다. 수확 바구니에서 수확물을 담아 두거나 곧바로 팔 수 있습니다.</p>
        <p>확대 돌보기에서 수분·토양·공기·병충해·양분을 살피세요. 도구와 양을 고르면 비용과 예상 변화가 보입니다. 같은 날 다른 포기나 다른 작업을 돌보면 숙련이 오릅니다. 선택 범위에서 이웃한 포기를 더하거나 뺄 수 있어요.</p>
        <p>토분·과수·논·섬 돌담밭·숲 두둑에서는 가까이 다가가 현장 작업을 고르세요.</p></details>
      <details><summary>다섯 기후 찾아가기</summary><p>본토의 세 정원은 산책길로 이어집니다. 파도곶 선착장의 배는 검은모래섬으로, 이슬골 샘가 모종원의 돌계단은 비안개숲으로 이어집니다. 멀리 있는 밭도 계속 자랍니다.</p>
        <p>본토의 텃밭 문패에서 정원의 이름과 울타리를 바꿀 수 있습니다.</p></details>
      <details><summary>시점과 사진</summary>${keyHints}<p>정원 설정에서 풍경 카메라를 열 수 있습니다. 촬영한 곳은 사진일지에 기록되고 다른 계절에 다시 찾아갈 수 있습니다.</p></details>
      <details><summary>정원 저장과 기기 옮기기</summary><p>정원은 현재 기기의 브라우저에 자동 저장됩니다. 다른 기기로 옮기려면 정원 수첩의 저장에서 정원 파일을 내보내세요. 수첩을 펴거나 탭을 숨기면 정원 시간이 멈춥니다.</p></details>
      <div class="guide-actions"><button type="button" class="action" data-cmd="open-first-walk">첫 텃밭 길잡이 열기</button>
        ${trail?'':'<button class="book-text-link" type="button" data-cmd="help-cultivars">내 품종 도감'+icon('chevron-right')+'</button>'}</div></div></div>`;
}
