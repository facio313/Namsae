import {harvestInvestments,investmentPlanner} from './harvest-investments.js';
import {afterGardenFonts} from './garden-lettering.js';
import {fitRegionalMap,regionalStationAt} from './regional-map-labels.js';
import './weather-reading.css';
import {gardenOverview,harvestRecords,helpPage,notebookPage,seedLibrary,weatherRegister} from './fieldbook-pages.js';
import {borderApproachCell} from './navigation.js';
import {careJournalPanel} from './care-journal.js';
import {careStationSites,resolveCareSite} from './care-sites.js';
import './care-journal.css';
import {cultivarTrialPanel} from './cultivar-trial-ui.js';
import {firstWalkCard} from './first-walk-ui.js';
import {photoAlbumPanel} from './photo-album-ui.js';
import {coverBlocksPlanting} from './cover-crops.js';
import {coverCropPanel} from './cover-crop-ui.js';
import {regionRouteMap,paintWorldRoutes} from './region-route-map.js';
import {travelCasePanel} from './travel-case-ui.js';
import {mistGardenPanel} from './mist-garden-ui.js';
import {MIST_BEDS} from './mist-layout.js';
import {islandPanel} from './island-ui.js';
import {ISLAND_PITS} from './island-layout.js';
import {potYardPanel} from './pot-yard-ui.js';
import {rainGardenPanel} from './rain-garden-ui.js';
import {oxFieldPanel} from './ox-field-ui.js';
import {oliveTerracePanel} from './olive-terrace-ui.js';
import {potatoPanel} from './potato-field-ui.js';
import {ricePaddyPanel} from './rice-paddy-ui.js';
import {paddyLandLabel} from './rice-paddy-layout.js';
import {wildlifeBook} from './wildlife-lens.js';
import {conservatoryPanel} from './conservatory-ui.js';
import {gardenRoundPanel} from './garden-rounds.js';
import {windowBasilPanel} from './window-basil-ui.js';
import './window-basil.css';
import {seedTrayPanel} from './seed-tray-ui.js';
import {cottageGuide,cottageExhibit} from './cottage-room-ui.js';
import {projectPanel} from './project-ui.js';
import {projectAdvice,trackGardenProject} from './garden-projects.js';
import {transplantPanel} from './transplant-ui.js';
import {bedTitle,paintSign} from './field-signs.js';
import {signEditor,trailSampleCard} from './field-signs-ui.js';
import {escapeText} from './panel-text.js';
import {selectionCard} from './selection-ui.js';
import {crossFlowers} from './seed-selection.js';
import {cropCalendarPanel} from './crop-calendar-ui.js';
import {seedlingPostPanel} from './seedling-post-ui.js';
import {produceStorePanel} from './produce-store-ui.js';
import {basketPanel} from './basket-ui.js';
import {harvestExchangePanel} from './harvest-exchange-ui.js';
import {trellisCard} from './trellis-ui.js';
import {tendTrellis} from './trellis.js';
import {KEEPERS,keeperSpeech} from './keepers.js';
import {flowerPanel} from './border-ui.js';
import {BORDER_FLOWERS} from './flower-borders.js';
import {cropFamily,rotationBonus} from './crop-rotation.js';
import {trailDirections} from './trails.js';
import {drawTrailAtlas,trailAtlasContent} from './trail-atlas.js';
import {specimenImage} from './specimen-image.js';
import {orchardPanel} from './orchard-ui.js';
import {canWaterCell,getWateringPlan,CROPS,REGIONS,getConditions,cropAvailable,varietyAvailable,DISCOVERY_CROPS} from './farm.js';
import {GREENHOUSE_PRICE,greenhouseStatus,bedConditions} from './greenhouse.js';
import {bedPlan} from './bed-plan.js';
import {wetRootLabel} from './root-wetness.js';
import {wateringAdvice} from './watering-dose.js';
import {bindWaterVisits,manualWaterDetails,readManualWater,waterVisitDetails} from './watering-ui.js';
import {preferencePanel} from './preferences-ui.js';
import {runnerCupPanel} from './runner-cup-ui.js';
import {cultivarCollectionPanel} from './cultivar-collection-ui.js';
import {herbariumPanel} from './harvest-herbarium.js';
import {archivePanel} from './archive-ui.js';
import {seedLending} from './seed-lending.js';
import {fixturePanel} from './homestead-ui.js';
import {BED_TREATMENTS,getBedSummary} from './stewardship.js';
import {PLACES,FIELD_NOTES} from './fieldwork.js';
import {getJournalGoals,getCommission} from './journal.js';
import {icon,regionIcon,decorate} from './icons.js';
import {drawMap,mapPoint} from './cartography.js';

const meta={
  'produce-store':'오두막 보관 선반','seedling-post':'친구와 바질 나누기',
  'window-basil':'창가의 바질',
  'care-journal':'돌봄 기록','local-weather':'날씨 예보',
  herbarium:'수확 표본첩',exchange:'다섯 정원 나눔상',
  runner:'딸기 번식 화분',cultivars:'내 품종 도감',
  trials:'비교 재배 기록',cover:'풋거름밭',
  'case-journal':'여행 식물 재배 기록','cottage-case':'여행 식물 유리상자','mist-book':'비안개숲 수첩','mist-guide':'비안개숲 지도','mist-entry':'샘가 돌계단','mist-drain':'돌물꼬','mist-bed':'숲 두둑','mist-lookout':'물소리 쉼터','mist-save':'정원 저장',
  'first-walk':'첫 텃밭 길잡이',photos:'정원 사진일지','island-save':'정원 저장','garden-save':'정원 열기','island-book':'검은모래섬 수첩','island-guide':'검은모래섬 지도','island-dock':'검은모래 선창','island-net':'바람고개 안개 그물','island-lookout':'분화구 전망대','island-pit':'돌담밭',
  'world-map':'세계 지도',
  'island-basket':'검은모래섬 수확 바구니','mist-basket':'비안개숲 수확 바구니',
  'ox-field':'구름재 공동 경작지','olive-terrace':'해풍 올리브밭','rain-garden':'이슬골 빗물정원','potato-field':'씨감자밭','pot-yard':'내 화분 마당','rice-paddy':'이슬골 다랑논',
  'wildlife-book':'정원 생물 관찰','hall-catalog':'식물원 도감','hall-guide':'세 바람 식물원 안내','hall-wing':'식물원 화단',rounds:'정원 돌보기','seed-trays':'창가의 육묘상자','cottage-guide':'오두막 실내 안내','cottage-rest':'정원사의 침대','cottage-exhibit':'오두막 전시대',
  projects:'정원 계획', 'trail-sample':'산책길 표본함',calendar:'작물 달력',keeper:'정원지기',trail:'산책길 지도',orchard:'과수원',plan:'재배도',options:'정원 설정',archive:'종자 보관소',fixtures:'정원 설비',map:'세계 지도',atlas:'지역 지도',book:'정원 수첩',
  tasks:'정원 일지',seeds:'씨앗 수첩',help:'조작 안내',bed:'텃밭 살펴보기',place:'지역 탐방'
};
const pct=f=>Math.round(f*100)+'%';
const btn=(text,cmd,data='',alt=false,disabled=false)=>`<button class="action${alt?' alt':''}" data-cmd="${cmd}" ${data} ${disabled?'disabled':''}>${text}</button>`;
const regionBadge=id=>`<span class="region-icon ${id}">${icon(regionIcon[id])}</span>`;
export function setupPanels(context) {
  const {farm,journal,prefs,scene,field}=context;
  const careBook=careJournalPanel(context);
  function stationPlants(){
    if(which==='runner'||which==='bed'){
      const site=resolveCareSite(context,{kind:'runner',regionId:farm.regionId,bed:detail?.b,cell:detail?.c});
      return site&&!scene.building&&!scene.trail&&scene.nearBedCell(detail.b,detail.c)?[site]:[];
    }
    const kinds={orchard:['tree','graft'],'pot-yard':['pot'],'rice-paddy':['rice'],'seed-trays':['tray'],
      'cottage-case':['case'],'hall-wing':['hall'],'mist-bed':['mist'],'island-pit':['island']}[which];
    return kinds?careStationSites(context,scene).filter(site=>kinds.includes(site.address.kind)):[];
  }
  const dialog=document.querySelector('#panel'),body=document.querySelector('#panel-body');
  const basil=windowBasilPanel(context);
  const projects=projectPanel(context),trays=seedTrayPanel(context),rounds=gardenRoundPanel(context),hall=conservatoryPanel(context);
  const rainGarden=rainGardenPanel(context);
  const ox=oxFieldPanel(context);
  const olive=oliveTerracePanel(context);
  const potato=potatoPanel(context);
  const rice=ricePaddyPanel(context),pottery=potYardPanel(context),islet=islandPanel(context),mist=mistGardenPanel(context),travelCases=travelCasePanel(context),coverPanel=coverCropPanel(context);
  const photos=photoAlbumPanel(context),trials=cultivarTrialPanel(context);
  const calendar=cropCalendarPanel(farm,prefs,context);
  const transfer=transplantPanel(context.transplant,farm,context.borders);
  const store=produceStorePanel(context),post=seedlingPostPanel(context);
  const exchange=harvestExchangePanel(context);
  const basket=basketPanel(context.basket,farm,exchange.link),investment=investmentPlanner(context);
  const flowers=flowerPanel(context.borders,farm);
  const plotTitle=b=>bedTitle(context.fieldSigns,farm.regionId,b);
  const grove=orchardPanel(context.orchard,farm,scene,context.basket,context.grafts);
  const planner=bedPlan(farm,prefs);
  const options=preferencePanel(farm,prefs,scene,context.sound);
  const runners=runnerCupPanel(context),cultivars=cultivarCollectionPanel(context),herbarium=herbariumPanel(context);
  const collection=archivePanel(context.archive,farm,journal);
  const fixtures=fixturePanel(context.home,farm,field,context.irrigation,context.cover);
  let which='',detail=null,tab='overview',browsed=prefs.cropId,variety=prefs.varietyId,focusTrigger=null;
  let readingWeather=false;
  let exchangeOrigin='book';
  const history=[];
  let bookIndexOpen=false,seedIndexOpen=false,helpMode='keyboard';
  let activatedControl=null,activatedWithoutPointer=false;
  bindWaterVisits(body,context);
  body.addEventListener('click',event=>{
    activatedControl=event.target.closest('[data-cmd]');
    activatedWithoutPointer=event.detail===0;
  },true);
  window.addEventListener('click',()=>{activatedControl=null;});
  function matchedControl(root,control){
    if(!control?.cmd)return null;
    const original=control.nodeId&&document.getElementById(control.nodeId);
    if(original&&root.contains(original)&&canReceiveFocus(original))return original;
    return [...root.querySelectorAll('[data-cmd]')].find(el=>el.dataset.cmd===control.cmd&&el.dataset.id===control.id&&el.getClientRects().length);
  }
  function canReceiveFocus(node){
    return node?.isConnected&&node!==document.body&&!node.matches(':disabled')&&
      !node.closest('[hidden],[inert],dialog:not([open])')&&node.getClientRects().length>0&&getComputedStyle(node).visibility==='visible';
  }
  function followingActions(button){
    const section=button.closest('section')??body;
    const actions=[...section.querySelectorAll('[data-cmd]')];
    return actions.slice(actions.indexOf(button)+1).map(el=>({cmd:el.dataset.cmd,id:el.dataset.id}));
  }
  function scrollParent(node){
    for(let p=node.parentElement;p&&p!==dialog;p=p.parentElement){
      if(p.scrollHeight>p.clientHeight+1&&/auto|scroll/.test(getComputedStyle(p).overflowY))return p;
    }
    return dialog;
  }
  function locationSnapshot(){
    if(!which||!dialog.open)return null;
    const focus=document.activeElement,selected=body.contains(activatedControl)?activatedControl:dialog.contains(focus)?focus:null;
    return {
      name:which,detail,tab,browsed,variety,bookIndexOpen,seedIndexOpen,helpMode,worldSelection:worldMap.selected,scroll:dialog.scrollTop,bodyScroll:body.scrollTop,
      pageScroll:body.querySelector('.book-page,.seed-page,.settings-content')?.scrollTop??0,
      indexScroll:body.querySelector('.book-index-list,.seed-index-list')?.scrollTop??0,
      cultivar:which==='cultivars'?cultivars.snapshot():null,
      bookFold:body.querySelector('details[data-book-fold][open]')?.dataset.bookFold,
      focused:selected?.dataset.cmd?{cmd:selected.dataset.cmd,id:selected.dataset.id,nodeId:selected.id}:null
    };
  }
  function restoreBookFold(key){
    const fold=key&&body.querySelector('details[data-book-fold]');
    if(fold&&fold.dataset.bookFold===key)fold.open=true;
  }
  function focusControl(control){
    const node=matchedControl(dialog,control);
    if(!canReceiveFocus(node))return false;
    node.focus({preventScroll:true});return true;
  }
  const herbariumBackLabels={'cottage-exhibit':'전시대로 돌아가기',projects:'정원 계획으로 돌아가기',garden:'정원으로 돌아가기'};
  const atSeedCabinet=()=>['cottage','cottage-shelf'].includes(scene.place?.id);
  function open(name,trigger,payload,restore=null){
    const potatoPlan=name==='projects'&&prefs.project==='potato';
    if(scene.mist&&name==='book')name='mist-book';
    if(scene.mist&&!potatoPlan&&!name.startsWith('mist-')&&!['garden-save','help','options','photos','first-walk','local-weather','wildlife-book','cultivars','world-map','exchange','herbarium','care-journal'].includes(name))name='mist-guide';
    if(scene.island&&name==='book')name='island-book';
    if(scene.island&&!potatoPlan&&!name.startsWith('island-')&&!['garden-save','help','options','photos','first-walk','local-weather','wildlife-book','cultivars','world-map','exchange','herbarium','care-journal'].includes(name))name='island-guide';
    const previous=locationSnapshot();
    islet.reset();coverPanel.reset();grove.reset();if(which==='trials'||name==='trials')trials.reset();if(which==='photos'||name==='photos')photos.reset();
    if(['bed','plan'].includes(name)&&coverPanel.active(payload?.b))name='cover';
    if(scene.indoor&&['map','atlas'].includes(name))name=scene.building==='conservatory'?'hall-guide':'cottage-guide';
    if(scene.trail&&name==='book')name='photos';
    if(scene.trail&&!['garden-save','help','options','photos','first-walk','local-weather','trail','trail-sample'].includes(name))name='trail';
    if(which==='herbarium')herbarium.close();
    detail=payload??null;
    if(!Object.hasOwn(meta,name))return;
    if(!dialog.open){
      history.length=0;focusTrigger=trigger??document.activeElement;dialog.showModal();
      readingWeather=name==='local-weather';scene.pause(true,readingWeather);
    }else if(!restore&&previous&&previous.name!==name){
      if(history.at(-1)?.name===name)history.pop();
      else history.push(previous);
    }
    if(readingWeather&&name!=='local-weather'){readingWeather=false;scene.pause(true);}
    bookIndexOpen=restore?.bookIndexOpen??false;seedIndexOpen=restore?.seedIndexOpen??false;
    which=name;
    if(name==='seedling-post')post.reset();
    if(name==='help'){
      const input=document.documentElement.classList;
      helpMode=restore?.helpMode??(input.contains('using-gamepad')?'gamepad':input.contains('using-keyboard-mouse')?'keyboard':matchMedia('(pointer:coarse)').matches?'touch':'keyboard');
    }
    if(name==='map'||name==='world-map')worldMap.choose(restore?.worldSelection??scene.outdoorKind??farm.regionId);
    if(name==='photos'&&detail?.gardenPhotoId)photos.selectPhoto(detail.gardenPhotoId);
    if(name==='cultivars')cultivars.focus(payload?.id??scene.outdoorKind??farm.regionId,restore?.cultivar);
    if(name==='calendar')calendar.focus(payload??{});
    if(name==='care-journal')careBook.open(payload?.site,payload?.tab);
    if(name==='plan')planner.enter(detail.b);
    if(name==='fixtures'&&detail?.siteId)fixtures.select(detail.siteId);
    if(name==='book'){tab=payload?.tab==='records'?'records':'overview';collection.focus(farm.regionId);}
    if(name==='archive')collection.focus(farm.regionId);
    if(name==='seeds'){
      const hasChoice=Object.hasOwn(CROPS,payload?.cropId)&&Object.hasOwn(CROPS[payload.cropId].varieties,payload.varietyId);
      browsed=hasChoice?payload.cropId:prefs.cropId;variety=hasChoice?payload.varietyId:prefs.varietyId;
    }
    if(restore){
      if(name==='book')tab=restore.tab;
      if(name==='seeds'){browsed=restore.browsed;variety=restore.variety;}
    }
    render();restoreBookFold(restore?.bookFold);
    dialog.scrollTop=restore?.scroll??0;body.scrollTop=restore?.bodyScroll??0;
    const page=body.querySelector('.book-page,.seed-page,.settings-content'),index=body.querySelector('.book-index-list,.seed-index-list');
    if(page)page.scrollTop=restore?.pageScroll??0;if(index)index.scrollTop=restore?.indexScroll??0;
    if(restore&&focusControl(restore.focused))return;
    document.querySelector('#panel-title').focus({preventScroll:true});
    const basilSlot=payload?.basilSlot;
    const focus=name==='ox-field'&&Number.isInteger(payload?.oxRow)&&payload.oxRow>=0&&payload.oxRow<3?'#ox-row-'+payload.oxRow:
      name==='window-basil'&&(basilSlot==='jar'||Number.isInteger(basilSlot))?'#basil-pot-'+basilSlot:
      name==='cultivars'&&payload?.id?'#cultivar-current':name==='bed'&&payload?.focusFlowers?'.flower-care':
      name==='bed'&&(payload?.greenhouseReturn||payload?.focusGreenhouse)?'[data-cmd="greenhouse"],[data-cmd="buy-greenhouse"]':
      payload?.returnToPlant?'[data-cmd="island-collect"]:enabled,[data-cmd="mist-set-drain"]:enabled,[data-cmd="return-water-plant"]':null;
    if(focus){
      const card=body.querySelector(focus);
      if(card){card.focus({preventScroll:true});card.scrollIntoView({block:'nearest'});}
    }
  }
  function finishClose(){
    if(dialog.open || !which)return;
    if(which==='photos')photos.reset();
    if(which==='herbarium')herbarium.close();
    investment.reset();which='';history.length=0;scene.pause(false,readingWeather);readingWeather=false;
    const returnTo=[focusTrigger,document.querySelector('.hud-utilities>summary'),document.getElementById('view')].find(canReceiveFocus);
    returnTo?.focus({preventScroll:true});focusTrigger=null;
  }
  function close(){if(dialog.open)dialog.close();finishClose();}
  dialog.addEventListener('close',finishClose);
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)close();}});
  function trailChoices(){
    return '<section class="trail-choices"><h3>걸어서 가는 길</h3>'+trailDirections(farm.regionId).map(t=>
      '<div class="entry"><div class="entry-body"><strong>'+t.name+'</strong><small>'+t.destination.name+'까지 · 개울 건널목에서 출발</small></div>'+btn('걸어서 출발','trail-depart','data-id="'+t.to+'"',true)+'</div>').join('')+'</section>';
  }
  const worldMap=regionRouteMap({farm,scene,rounds,islet,mist,button:btn});
  function worldAtlas(){
    if(scene.outdoorKind)return worldMap.draw();
    return worldMap.draw()+trailChoices();
  }
  function keeperLink(){
    const id=farm.regionId,p=KEEPERS[id],where=scene.keeper;
    if(!where)return '';
    return `<div class="entry"><div class="entry-body"><strong>${p.name} · ${p.role}</strong><small>${where.place}</small></div>
      ${where.visible?btn('만나러 걷기','walk-keeper','',true):btn('오두막으로','walk-landmark','data-id="cottage"',true)}</div>`;
  }
  function keeperMeeting(){
    const region=farm.regionId,person=KEEPERS[region],words=keeperSpeech(farm);
    const clothing={meadow:'밀짚모자와 황토색 양봉 앞치마',coast:'청록색 두건과 조개 모양 모종삽',highland:'올리브색 모자와 묘목을 멘 등짐'};
    return `<article class="keeper-dialogue"><section class="keeper-conversation" aria-label="${person.name}와 대화">
      <div class="keeper-portrait" data-keeper="${region}" role="img" aria-label="${person.name} · ${clothing[region]}"></div>
      <div class="keeper-greeting"><p class="keeper-role">${person.role}</p><blockquote>“${words.greeting}”</blockquote></div>
      <div class="keeper-advice"><h3>밭 소식</h3><p>${words.advice}</p></div>
      </section><div class="keeper-requests">${exchange.link()}${basket.orderCard(true)}${commissions()}</div></article>`;
  }
  function paintLocalAtlas(canvas){
    fitRegionalMap(canvas);
    drawMap(canvas,farm.regionId,scene.landmarks,scene.position(),{mini:false,keeper:scene.keeper,ownsPotatoAnnex:context.potatoes.ownsAnnex,paddyLand:context.paddy.annex.phase});
  }
  function atlas(){
    const stops=scene.landmarks.map(m=>{
      const name=m.id==='riceAnnex'?paddyLandLabel(context.paddy?.annex?.phase):PLACES[m.id].name;
      return `<button class="local-map-stop" type="button" data-cmd="walk-landmark" data-id="${m.id}" aria-label="${name}까지 걷기">${icon(PLACES[m.id].icon)}<span>${name}</span>${icon('chevron-right')}</button>`;
    }).join('');
    return `<div class="local-map-spread"><figure class="local-map-figure"><canvas class="map-card" id="big-map" width="720" height="540" role="img" aria-label="${REGIONS[farm.regionId].name} 지도"></canvas><figcaption>지도에서 목적지를 누르면 정원사가 걸어갑니다.</figcaption></figure>
      <section class="local-map-index"><h3>걸어갈 곳</h3>${stops}${keeperLink()}<button type="button" class="book-text-link" data-cmd="open-map">${icon('map')}세계 지도${icon('chevron-right')}</button></section></div>`;
  }
  function seeds(){
    return seedLibrary({farm,cropId:browsed,varietyId:variety,pickerOpen:seedIndexOpen,button:btn})+
      (farm.seeds[browsed]===0&&!scene.trail&&!scene.outdoorKind?btn('씨앗 대출 알아보기','open-seed-lending','',true):'');
  }
  function goals(){
    const goals=getJournalGoals(journal),done=goals.filter(g=>g.status==='claimed'),future=goals.filter(g=>g.status==='locked');
    const current=goals.find(g=>g.status==='ready'||g.status==='active');
    const lines=items=>items.map(g=>`<li><strong>${g.title}</strong><span>${g.description}</span><small>보상 ${g.reward}동전</small></li>`).join('');
    return `<section class="goal-journal"><p class="goal-count" role="status">처음 정원 일지 · ${done.length} / ${goals.length}개 완료</p>
      ${current?`<div class="goal-current"><h3>${current.title}</h3><p>${current.description}</p>
        <div class="goal-reward"><span>보상 ${current.reward}동전</span>${current.status==='ready'?btn('보상 받기','claim-goal','data-id="'+current.id+'"'):'<strong>진행 중</strong>'}</div></div>`:
        '<h3>처음 정원 일지를 모두 마쳤어요</h3>'}
      <div class="goal-links">${btn('첫 텃밭 길잡이','open-first-walk','',true)}${btn('다음 정원 계획 고르기','open-projects','',true)}</div>
      ${future.length?'<details class="goal-list"><summary>앞으로 할 일 <small>'+future.length+'개</small></summary><ol>'+lines(future)+'</ol></details>':''}
      ${done.length?'<details class="goal-list"><summary>마친 일 <small>'+done.length+'개</small></summary><ol>'+lines(done)+'</ol></details>':''}</section>`;
  }
  function commissions(){
    const order=getCommission(journal,farm.regionId);
    const control=order.status==='active'?'<span class="commission-active">진행 중</span>':btn(order.status==='offered'?'의뢰 수락':'보상 받기',order.status==='offered'?'accept':'claim-order','data-id="'+order.id+'"');
    return `<section class="commission-slip"><small>${REGIONS[farm.regionId].name} 씨앗 교환회</small><h3>${order.title}</h3><p>${order.description}</p>
      <dl><div><dt>수확 진행</dt><dd>${order.progress} / ${order.target}</dd></div><div><dt>보상</dt><dd>${order.reward}<small>동전</small></dd></div></dl>
      <div class="commission-action">${control}</div></section>`;
  }
  const latestGardenPhoto=()=>context.photoAlbum.entries.find(p=>p.site.kind==='garden'&&p.site.regionId===farm.regionId);
  function book(){
    const pages={
      overview:()=>gardenOverview(farm,prefs,plotTitle,coverPanel,latestGardenPhoto())+transfer.summary()+btn('오두막 바질 창가로 걷기','walk-window-basil','',true),
      basket:()=>basket.render(undefined,store.link()+investment.render()),orchard:grove.render,records:()=>harvestRecords(farm,journal,context.oxField),orders:()=>commissions()+keeperLink(),visits,forecast,
      save:()=>context.saveUI.html(farm),fixtures:fixtures.render,
      archive:()=>btn('여행 식물 재배 기록','open-case-journal','',true)+btn('세 바람 식물원 도감','hall-catalog','',true)+collection.render(false)
    };
    return notebookPage(tab,bookIndexOpen,(pages[tab]??pages.overview)());
  }
  function forecast(){return weatherRegister(farm);}
  function localWeather(){
    if(scene.island)return islet.weather();
    if(scene.mist)return mist.weather();
    return weatherRegister(farm,{regionId:scene.climateRegion(),showCalendar:!scene.trail,showHeading:false});
  }
  function visits(){
    const r=farm.regionId;
    return btn('정원 생물 관찰','wildlife-book','',true)+keeperLink()+scene.landmarks.map(m=>{
      const seen=field.places[r][m.id].seen;
      return `<article class="entry">${regionBadge(r)}<div class="entry-body"><strong>${PLACES[m.id].name}</strong><small>${seen?FIELD_NOTES[r][m.id]:'아직 방문하기 전입니다.'}</small></div>${btn('걸어가기','walk-landmark','data-id="'+m.id+'"',true)}</article>`;
    }).join('')+(transfer.history?.()??'');
  }
  function place(){
    const r=farm.regionId,id=detail.id,p=PLACES[id];
    if(id==='gardenGate')return '<p>'+FIELD_NOTES[r][id]+'</p>'+btn('울타리와 출입문 꾸미기','fence-edit');
    const discovered=DISCOVERY_CROPS[id];
    const discovery=discovered?`<section class="specimen discovery-box"><div><small class="sub">이 지역의 작물</small><h3>${CROPS[discovered].name}</h3><p>${CROPS[discovered].botanical}</p>${btn(cropAvailable(farm,discovered)?'수첩에 등록됨':'품종 배우기 · 씨앗 3알','discover','data-id="'+id+'"',false,cropAvailable(farm,discovered))}</div><img class="specimen-art" src="${specimenImage(discovered)}" alt=""></section>`:'';
    const flower=Object.values(BORDER_FLOWERS).find(f=>f.habitatId===id);
    const foundFlower=flower&&context.borders.discovered[flower.id];
    const flowerGift=flower?`<div class="specimen"><strong>${flower.name} 모종</strong><p>내 정원의 재배상자 가장자리에 심을 수 있습니다.</p>${btn(foundFlower?'모종 도감에 등록됨':'모종 배우기 · 한 포기 받기','flower-discover','data-id="'+id+'"',false,foundFlower)}</div>`:'';
    const gift=p.crop,supply=p.material,claimed=field.places[r][id].lastGift>=getConditions(farm).day;
    if(id==='bridge')return '<p>'+FIELD_NOTES[r][id]+'</p>'+trailChoices()+'<div class="actions">'+btn('세계 지도','open-map','','true')+'</div>';
    return (id==='springNursery'?btn('비안개숲으로 내려가기','enter-mist'):'')+(id==='tideLanding'?btn('검은모래섬으로 배 타기','sail-island'):'')+(id==='stoneGate'?btn('돌문 너머 식물원 들어가기','enter-hall'):'')+`<p>${FIELD_NOTES[r][id]}</p>${discovery}${transfer.nursery(id)}${flowerGift}`+(id==='cottage'?`<div class="specimen">${forecast()}<div class="actions">${btn('오두막 안으로 들어가기','enter-cottage')}${btn('종자 보관소 열기','open-archive', '',true)}${btn('다음 아침 08:00까지 쉬기','rest','',true)}</div><small class="sub">쉬는 동안 세 정원 모두 시간이 흐릅니다.</small></div>`:`<div class="specimen"><strong>${supply?'오늘의 텃밭 재료':'오늘의 씨앗'}</strong><p>${supply?BED_TREATMENTS[supply].name+' 한 몫':CROPS[gift].name+' 씨앗 2알'}</p>${btn(claimed?'오늘 수령 완료':supply?'재료 받기':'씨앗 받기','gather','data-id="'+id+'"',false,claimed)}</div>`);
  }
  function bedDetail(){
    const {b,c}=detail,cell=farm.regions[farm.regionId].beds[b][c],s=getBedSummary(farm,b);
    const careKey='bed/'+farm.regionId+'/'+b+'/'+c;
    const hasCareRecord=farm.plantCare?.log.some(row=>row.targets.includes(careKey))||
      farm.plantCare?.readings?.some(row=>row.key===careKey||row.currentKey===careKey);
    const house=greenhouseStatus(farm,context.archive),air=bedConditions(farm,b);
    const back=detail.greenhouseReturn?btn('선택한 식물로 돌아가기','greenhouse-return','',true):'';
    const glassTitle=house.donated>=house.required?'보전 온실':'재배 온실';
    const glass=house.unlocked?`<div class="specimen"><strong>${glassTitle}</strong><p>${air.sheltered?'온실 안은 20°C로 유지됩니다. 지붕이 비를 막아 물주기가 필요해요.':'이 정원의 재배상자 한 곳에 온실을 놓을 수 있어요. 옮길 때는 동전이 들지 않습니다.'}</p>${btn(air.sheltered?'온실 걷기':house.bedIndex===null?'이 밭에 온실 설치':(house.bedIndex+1)+'번에서 이곳으로 옮기기','greenhouse','data-id="'+(air.sheltered?'remove':'place')+'"',air.sheltered)}${back}</div>`:
      `<section class="specimen"><h3>재배 온실</h3><p>지붕을 씌우면 눈·비가 들지 않고 온실 안이 20°C로 유지됩니다. 지역 품종 여섯 가지를 기증하면 무료로 설치할 수 있어요. 현재 ${house.donated} / ${house.required}품종을 보전했어요.</p>
      ${btn('자재 구입해 이 밭에 짓기 · '+GREENHOUSE_PRICE+'동전','buy-greenhouse','data-id="'+farm.regionId+'/'+b+'"',true,farm.coins<GREENHOUSE_PRICE)}${back}</section>`;
    const previous=cell.lastCropId&&CROPS[cell.lastCropId],nextId=cell.cropId??prefs.cropId;
    const bonus=rotationBonus(cell.lastCropId,nextId);
    const history=previous?`<section class="specimen"><strong>이 칸의 돌려짓기</strong><p>지난 수확은 ${previous.name}(${cropFamily(previous.id)})입니다. ${CROPS[nextId].name}(${cropFamily(nextId)})${cell.cropId?' 재배 중':' 파종 시'} 성장 속도 ${bonus?'+'+bonus+'%':'기본'}.</p><small class="sub">다른 과의 작물로 바꾸면 6%, 완두 다음에는 12% 빨리 자랍니다.</small></section>`:'';
    const crop=cell.cropId&&CROPS[cell.cropId],v=crop?.varieties[cell.varietyId];
    const watering=coverBlocksPlanting(context.cover,farm.regionId,b)?null:getWateringPlan(cell,farm,careKey);
    const wetRoots=wetRootLabel(cell);
    const nearby=watering&&scene.nearBedCell(b,c);
    const measured=watering?.recommendedMl&&nearby?
      btn('권장량 주기','bed-water-dose','data-id="recommended"',true)+btn('절반만 · '+Math.ceil(watering.recommendedMl/2).toLocaleString('ko-KR')+' mL','bed-water-dose','data-id="half"',true):'';
    const areas={soil:'흙과 설비',plants:'포기와 번식',edge:'꽃과 팻말'};
    const selected=Object.hasOwn(areas,detail.bedSection)?detail.bedSection:detail.focusFlowers?'edge':'soil';
    const portrait=crop?`<img class="bed-plate-art" src="${specimenImage(crop.id,cell.varietyId)}" alt=""><div><small>${crop.botanical}</small><h3>${v.name}</h3>
      <p>${cell.growth===1?'수확할 수 있어요':cell.moisture<=.24?'흙이 말라 성장을 쉬고 있어요':'자라는 중'}</p></div>`:
      '<div><h3>빈 밭 칸</h3><p>씨앗 봉투를 들고 이 자리에 심을 수 있어요.</p></div>';
    const actions=crop?btn('확대 돌보기','care-open-bed')+btn('관찰 렌즈','observe-plant','',true)+btn('품종 도감','bed-cultivar','',true):
      btn('이 칸의 작물 달력','open-calendar','',true);
    let page;
    if(selected==='soil'){
      const treatments=Object.values(BED_TREATMENTS).map(t=>{
        const left=t.id==='mulch'?s.mulchSecondsRemaining:s.compostHarvests;
        const active=t.id==='mulch'?Math.ceil(left/60)+'분 남음':left+'회 수확 남음';
        return `<article class="entry"><div class="entry-body"><strong>${t.name}</strong><small>${t.description}</small></div>${btn(left?active:field.supplies[t.id]?'보관 재료 사용':t.cost+' 동전 · 적용','care','data-id="'+t.id+'" data-bed="'+b+'"',false,!!left||(!field.supplies[t.id]&&farm.coins<t.cost))}</article>`;
      }).join('');
      page=`<div class="bed-chapter-head"><div><h4>${b+1}번 재배상자</h4><p>재배 ${s.planted}/6칸 · 건조로 성장이 멈춘 작물 ${s.dry}포기</p></div><span>보유 ${farm.coins}동전</span></div>`+
        treatments+btn('풋거름 재배','open-cover','data-id="'+b+'"',true)+history+glass;
    }else if(selected==='plants'){
      page=runners.card(b,c)+trials.bed(b,c)+transfer.bed(b,c)+selectionCard(farm,b,c)+trellisCard(farm,b,c);
      if(!page)page='<p>씨앗을 심으면 이곳에서 포기의 성장을 기록하고 번식할 수 있어요.</p>';
    }else page=flowers.render(b,c)+signEditor(context.fieldSigns,farm.regionId,b);
    const nav=Object.entries(areas).map(([id,name])=>`<button type="button" data-cmd="bed-section" data-id="${id}" aria-pressed="${id===selected}" aria-controls="bed-chapter">${name}</button>`).join('');
    return `<section class="bed-notebook"><div class="bed-spread"><section class="bed-subject"><div class="bed-plate">${portrait}</div>
      <dl class="bed-readings">${crop?'<div><dt>성장</dt><dd>'+pct(cell.growth)+'</dd></div>':''}<div><dt>흙 수분</dt><dd>${pct(cell.moisture)}</dd></div></dl>
      ${watering?'<p>'+wateringAdvice(watering)+'</p>':''}${wetRoots?'<p>'+wetRoots+'</p>':''}${watering&&crop?waterVisitDetails(careKey):''}
      ${nearby&&canWaterCell(cell)?manualWaterDetails(watering,'bed-water-dose','manual'):''}
      <div class="bed-links">${measured}${actions}${hasCareRecord?btn('돌봄 기록','open-care-log','',true):''}</div></section>
      <section class="bed-work"><div class="bed-chapters" role="group" aria-label="밭 관리 분야">${nav}</div>
      <div class="bed-chapter" id="bed-chapter" aria-label="${areas[selected]}">${page}</div></section></div></section>`;

  }
  function help(){return helpPage(helpMode,scene.trail);}
  function walkRunner(r,b,c){
    if(scene.outdoorKind||scene.trail||!Object.hasOwn(REGIONS,r))return;
    close();if(scene.indoor)scene.leaveRoom();if(farm.regionId!==r)context.travelTo(r);
    if(farm.regionId===r)scene.walkBedCell(b,c,()=>{if(farm.regionId===r&&scene.nearBedCell(b,c))open('runner',null,{b,c});});
  }
  function savingPage(){
    return ['garden-save','mist-save','island-save'].includes(which)||(which==='book'&&tab==='save');
  }
  function innerBack(){
    if(savingPage())return context.saveUI.backStep();
    if(which==='photos')return photos.backStep();
    if(which==='cultivars')return cultivars.backStep();
    return null;
  }
  function render(){
    if(!which)return;
    const samePage=dialog.dataset.page===which;
    const bookFold=samePage&&dialog.open?body.querySelector('details[data-book-fold][open]')?.dataset.bookFold:null;
    dialog.dataset.page=which;
    const title=which==='keeper'?KEEPERS[farm.regionId].name:meta[which],today=getConditions(farm);
    const site=scene.outdoorKind==='island'?'검은모래섬':scene.outdoorKind==='mist'?'비안개숲':REGIONS[which==='local-weather'?scene.climateRegion():farm.regionId].name;
    document.querySelector('#panel-eyebrow').textContent=site+' · '+today.year+'년차 '+today.season+' '+today.seasonDay+'일';
    const backButton=dialog.querySelector('.fieldbook-back');
    const step=innerBack();
    backButton.hidden=!step&&!history.length;
    if(step||history.length)backButton.setAttribute('aria-label',step?.label??('이전 화면으로 돌아가기 · '+meta[history.at(-1).name]));
    document.querySelector('#panel-title').textContent=which==='cover'?coverPanel.title(detail.b):['island-pit','mist-bed'].includes(which)?detail.name:which==='plan'?planner.name:which==='atlas'?REGIONS[farm.regionId].name:['place','rice-paddy','potato-field'].includes(which)?PLACES[detail.id].name:which==='bed'?plotTitle(detail.b):title;
    const focused=body.contains(document.activeElement)?document.activeElement:null;
    const oldScroll=dialog.scrollTop,oldBodyScroll=body.scrollTop;
    const oldPane=body.querySelector('.book-page,.seed-page,.settings-content'),oldIndex=body.querySelector('.book-index-list,.seed-index-list');
    const previousContent=oldPane?.dataset.chapter??oldPane?.getAttribute('aria-label');
    const oldHouseBed=oldPane?.querySelector('[data-house-bed]')?.value;
    const paneScroll=oldPane?.scrollTop??0,indexScroll=oldIndex?.scrollTop??0;
    const active=body.contains(activatedControl)?activatedControl:focused;
    const anchor=samePage&&active?.dataset.cmd?{cmd:active.dataset.cmd,id:active.dataset.id,y:active.getBoundingClientRect().top}:null;
    const follow=anchor&&focused===activatedControl&&focused===active&&activatedWithoutPointer?followingActions(focused):null;
    body.innerHTML=({'seedling-post':post.render,'produce-store':store.render,'local-weather':localWeather,'care-journal':()=>careBook.render()+btn('정원 수첩으로','care-log-back','',true),herbarium:()=>herbarium.html()+btn(herbariumBackLabels[detail?.from]??'도감으로 돌아가기','herbarium-back','',true),exchange:()=>exchange.render()+btn('돌아가기','exchange-back','',true),runner:()=>runners.card(detail.b,detail.c)||'<p>이곳의 번식 화분은 비어 있어요.</p>',cultivars:()=>cultivars.render()+btn(detail?.returnTo==='help'?'조작 안내로 돌아가기':detail?.returnTo==='bed'?'텃밭 살펴보기로 돌아가기':detail?.returnTo==='garden'?'작물 곁으로 돌아가기':detail?.returnTo==='exchange'?'나눔상으로 돌아가기':detail?.returnTo==='plant-site'?'재배지로 돌아가기':'수첩으로 돌아가기','cultivars-back','',true),trials:trials.render,'first-walk':()=>firstWalkCard(context.firstWalk,context.getFirstStep(),{local:context.firstWalkLocal()}),photos:photos.render,cover:()=>coverPanel.render(detail.b,detail.tuft)+runners.link(detail.b),'garden-save':()=>context.saveUI.html(farm),'mist-save':()=>context.saveUI.html(farm),'mist-book':mist.book,'mist-basket':()=>basket.render('mist'),'mist-guide':mist.guide,'case-journal':travelCases.journal,'cottage-case':travelCases.box,'mist-entry':()=>mist.entry()+travelCases.origin('mist'),'mist-drain':mist.drain,'mist-lookout':mist.lookout,'mist-bed':()=>mist.bed(MIST_BEDS.findIndex(p=>p.id===detail.id)),'island-save':()=>context.saveUI.html(farm),'island-book':islet.book,'island-basket':()=>basket.render('island'),'island-guide':islet.guide,'island-dock':()=>islet.dock()+travelCases.origin('island'),'island-net':islet.net,'island-lookout':islet.lookout,'island-pit':()=>islet.pit(ISLAND_PITS.findIndex(p=>p.id===detail.id)),'pot-yard':()=>pottery.render(detail.potId??null),'rain-garden':rainGarden.render,'ox-field':ox.render,'olive-terrace':olive.render,'potato-field':()=>potato.render(detail.potatoIndex),'rice-paddy':()=>rice.render(detail.paddyIndex),'wildlife-book':()=>wildlifeBook(context.wildlifeAlbum,{outdoors:!scene.indoor&&!scene.trail,habitatId:scene.outdoorKind}),'hall-catalog':hall.catalog,'hall-guide':hall.guide,'hall-wing':()=>hall.wing(detail.wing),rounds:rounds.render,'window-basil':basil.render,'seed-trays':trays.render,'cottage-guide':()=>cottageGuide(farm.regionId),'cottage-rest':()=>forecast()+btn('다음 아침 08:00까지 쉬기','rest'),'cottage-exhibit':()=>cottageExhibit(farm.regionId,context),projects:projects.render,'trail-sample':()=>trailSampleCard(farm,context.fieldSigns,scene.trail),calendar:calendar.render,keeper:keeperMeeting,trail:()=>trailAtlasContent(scene.trail,scene.position()),orchard:grove.render,map:worldAtlas,'world-map':worldAtlas,atlas,plan:()=>planner.render()+btn('이 밭의 풋거름','open-cover','data-id="'+detail.b+'"',true),options:options.render,archive:()=>(scene.indoor&&atSeedCabinet()?store.link()+btn('육묘상자 돌보기','open-seed-trays')+btn('바질 창가로 걷기','walk-window-basil','',true):'')+collection.render(atSeedCabinet()),fixtures:fixtures.render,seeds,tasks:goals,book,help,place,bed:bedDetail}[which])();
    if(detail?.returnToPlant&&['island-net','mist-drain'].includes(which)){
      const label=which==='island-net'?'보던 돌담밭으로 돌아가기':'보던 두둑으로 돌아가기';
      body.insertAdjacentHTML('beforeend',btn(label,'return-water-plant','',true));
    }
    const specimens=stationPlants();
    if(specimens.length)body.insertAdjacentHTML('afterbegin','<div class="actions">'+specimens.map(s=>btn(escapeText(s.name)+' · '+(s.address.kind==='graft'?'접가지 ':s.address.kind==='tree'?'원줄기 ':s.address.kind==='runner'?'번식 화분 ':'')+(specimens.length>1&&Number.isInteger(s.address.slot)&&!['graft','tree'].includes(s.address.kind)?(s.address.slot+1)+'번 ':'')+'확대 돌보기','care-open-site','data-id="'+s.key+'"',true)).join('')+'</div>');
    restoreBookFold(bookFold);
    decorate(body);
    if(which==='herbarium')void herbarium.mount(body);
    if(which==='seedling-post')void post.mount(body);
    const next=matchedControl(body,anchor);
    if(focused===active&&next&&!next.disabled)next.focus({preventScroll:true});
    const pane=body.querySelector('.book-page,.seed-page,.settings-content'),index=body.querySelector('.book-index-list,.seed-index-list');
    const sameContent=pane&&(pane.dataset.chapter??pane.getAttribute('aria-label'))===previousContent;
    if(sameContent){
      pane.scrollTop=paneScroll;
      const houseBed=oldHouseBed!==undefined&&pane.querySelector('[data-house-bed]');
      if(houseBed&&[...houseBed.options].some(o=>o.value===oldHouseBed))houseBed.value=oldHouseBed;
    }
    if(index)index.scrollTop=indexScroll;
    if(samePage){dialog.scrollTop=oldScroll;body.scrollTop=oldBodyScroll;}
    if(next&&(!pane?.contains(next)||sameContent))scrollParent(next).scrollTop+=next.getBoundingClientRect().top-anchor.y;
    if(follow&&(!next||next.disabled)){
      if(!follow.some(focusControl))document.getElementById('panel-title').focus({preventScroll:true});
      document.activeElement.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    if(which==='map'||which==='world-map')paintWorldRoutes(body.querySelector('.world-routes'));
    if(which==='mist-guide')mist.bindMap(body.querySelector('canvas'),close);
    if(which==='island-guide')islet.bindMap(body.querySelector('canvas'),close);
    if(which==='trail')drawTrailAtlas(body.querySelector('#trip-map'),scene.trail,scene.position());
    if(which==='atlas'){
      const map=body.querySelector('canvas');
      paintLocalAtlas(map);
      map.addEventListener('click',e=>{
        const point=regionalStationAt(map,e)??mapPoint(map,e.clientX,e.clientY,farm.regionId);
        if(!point){context.hint('지도에서 정원 경계 안쪽을 골라 주세요.');return;}
        close();scene.navigate(point);
      });
    }
  }
  let mapResizeFrame=0;
  function redrawOpenMap(){
    if(mapResizeFrame||!dialog.open||!['atlas','island-guide','mist-guide'].includes(which))return;
    mapResizeFrame=requestAnimationFrame(()=>{
      mapResizeFrame=0;
      if(!dialog.open)return;
      const canvas=body.querySelector('canvas');
      if(which==='atlas')paintLocalAtlas(canvas);
      if(which==='island-guide')islet.paintMap(canvas);
      if(which==='mist-guide')mist.paintMap(canvas);
    });
  }
  window.addEventListener('resize',redrawOpenMap);
  afterGardenFonts(redrawOpenMap);
  body.addEventListener('input',event=>{
    if(event.target.matches('[data-sale-quantity]'))basket.updateQuantity(event.target);
  });
  body.addEventListener('change',event=>{
    const field=event.target;
    if(which==='book'&&tab==='basket'&&field.matches('[data-investment-target],[data-investment-lot]')){
      const target=field.matches('[data-investment-target]');
      if(target)investment.chooseGoal(field.value);else investment.chooseLot(field.value);
      render();body.querySelector(target?'[data-investment-target]:checked':'[data-investment-lot]')?.focus({preventScroll:true});return;
    }
    if(which==='seedling-post'&&field.matches('[data-post-file]'))void post.readFile(field,()=>which==='seedling-post'&&dialog.open,render);
    if(which==='seedling-post'&&field.matches('[data-post-outgoing]'))post.choose(field,render);
    if(which==='exchange'&&field.matches('select[data-cmd="exchange-choice"]')&&exchange.choose(field.dataset.id,field.value))render();
  });
  function handle(cmd,id){
    if(which==='herbarium'&&cmd==='herbarium-rain-garden'){
      close();void context.visitCultivarSite({kind:'garden-station',regionId:'meadow',station:'rainGarden'},()=>true);
      return true;
    }
    if(cmd==='open-seedling-post'&&which==='window-basil'){open('seedling-post');return true;}
    if(which==='seedling-post'&&post.handle(cmd,id,render))return true;
    if(cmd==='open-produce-store'){open('produce-store');return true;}
    if(cmd==='investment-sell'&&which==='book'&&tab==='basket'){
      const result=investment.sell(id);
      if(result.ok)context.changed();
      render();context.hint(result.message);
      const row=body.querySelector('[data-investment-target]:checked')?.closest('li');
      (row?.querySelector('[data-investment-lot]')??row?.querySelector('[data-cmd="investment-visit"]'))?.focus({preventScroll:true});
      return true;
    }
    if(cmd==='investment-visit'&&which==='book'&&tab==='basket'){
      const row=harvestInvestments(context).find(choice=>choice.id===id);
      if(!row)return true;
      if(id==='seeds'){open('seeds',null,{cropId:'carrot',varietyId:'standard'});return true;}
      if(id==='irrigation'){open('fixtures',null,{siteId:row.fixtureSite});return true;}
      if(id==='greenhouse'){
        const bed=Number(body.querySelector('[data-house-bed]')?.value);
        if(!row.beds.includes(bed))return true;
        close();void context.visitCultivarSite({kind:'bed',regionId:farm.regionId,bed,cell:0},()=>true,
          ()=>open('bed',null,{b:bed,c:0,focusGreenhouse:true}));return true;
      }
      close();void context.visitCultivarSite(row.site,()=>true,id==='shelf'?()=>open('produce-store'):undefined);
      return true;
    }
    if(which==='produce-store'&&store.handle(cmd,id,{render,walk(){close();context.goShelf(()=>open('produce-store'));}}))return true;
    if(cmd==='import-cancel'&&savingPage()){void context.saveUI.command(cmd);return true;}
    if(which==='options'&&cmd==='open-help'){open('help');return true;}
    if(which==='help'&&cmd==='help-mode'&&['keyboard','touch','gamepad'].includes(id)){
      helpMode=id;render();return true;
    }
    if(which==='book'&&tab==='overview'&&cmd==='open-garden-photo'){
      const photo=latestGardenPhoto();
      if(photo&&photo.id===Number(id))open('photos',null,{gardenPhotoId:photo.id});
      return true;
    }
    if(cmd==='fieldbook-back'){
      const step=innerBack();if(step)return handle(step.cmd,String(step.id));
      const previous=history.pop();if(previous)open(previous.name,null,previous.detail,previous);return true;
    }
    if(which==='book'&&cmd==='book-index'||which==='seeds'&&cmd==='seed-index'){
      if(which==='book')bookIndexOpen=!bookIndexOpen;else seedIndexOpen=!seedIndexOpen;
      render();
      const toggle=body.querySelector('.book-index-toggle');toggle?.focus({preventScroll:true});return true;
    }
    if(cmd==='bed-water-dose'&&which==='bed'&&['half','recommended','manual'].includes(id)){
      const {b,c}=detail,cell=farm.regions[farm.regionId].beds[b][c];
      if(!scene.nearBedCell(b,c)||coverBlocksPlanting(context.cover,farm.regionId,b))return true;
      const plan=getWateringPlan(cell,farm,'bed/'+farm.regionId+'/'+b+'/'+c);
      const amount=id==='manual'?readManualWater(body,plan):id==='half'&&plan.recommendedMl?Math.ceil(plan.recommendedMl/2):'recommended';
      if(amount!==null){close();context.waterBed(b,c,amount);}
      return true;
    }
    if(cmd==='bed-section'&&which==='bed'&&['soil','plants','edge'].includes(id)){
      detail={...detail,bedSection:id};render();
      body.querySelector('[data-cmd="bed-section"][data-id="'+id+'"]')?.focus({preventScroll:true});
      return true;
    }
    if(cmd==='greenhouse-return'&&which==='bed'&&detail?.greenhouseReturn){
      const {address,group,metricId}=detail.greenhouseReturn;
      if(resolveCareSite(context,address)){close();context.openCare(address,group,{metricId});}
      return true;
    }
    if(cmd==='return-water-plant'&&detail?.returnToPlant&&['island-net','mist-drain'].includes(which)){
      const resume=detail.returnToPlant;close();void resume();return true;
    }
    if(cmd==='care-open-site'){
      const site=stationPlants().find(s=>s.key===id);
      if(site){close();if(!context.openCare(site.address))context.hint('재배지 가까이에서 식물을 다시 골라 주세요.');}
      return true;
    }
    if(cmd==='open-care-log'||cmd==='book-tab'&&id==='care-journal'){
      open('care-journal',null,{site:which==='bed'?{kind:'bed',regionId:farm.regionId,bed:detail.b,cell:detail.c}:null});return true;
    }
    if(which==='care-journal'){
      if(cmd==='care-log-back'){open('book');return true;}
      if(cmd==='care-log-all'){careBook.open(null);render();return true;}
      if(cmd==='care-log-tab'){careBook.tab(id);render();return true;}
      if(cmd==='care-reading-toggle'){careBook.toggleReading(id);render();return true;}
      if(cmd==='care-reading-remove'){if(careBook.removeReading(id))context.changed();render();return true;}
      if(cmd==='care-reading-walk'||cmd==='care-reading-soil'){
        const note=careBook.readingDestination(id,cmd==='care-reading-soil'?'soil':'plant');
        if(note){close();context.revisitCare(note.row,{id:note.id,metricId:note.metricId,basis:note.basis});}
        return true;
      }
      if(cmd==='care-yield-toggle'){careBook.toggleHarvest(id);render();return true;}
      if(cmd==='care-log-toggle'){careBook.toggle(id);render();return true;}
      if(cmd==='care-log-water-spot'){
        const target=careBook.waterDestination(id);
        if(target){close();context.revisitCare(target.row,target.inspection);}
        return true;
      }
      if(cmd==='care-log-walk'){
        const row=careBook.row(id);
        if(row){close();context.revisitCare(row);}
        return true;
      }
    }
    const lessonCare=which==='first-walk'&&cmd==='first-walk-care'&&context.firstWalkLocal()&&context.getFirstStep().plantName;
    if(lessonCare||which==='bed'&&(cmd==='care-open-bed'||cmd==='care-open-border')){
      const {b,c}=lessonCare?context.firstWalk:detail,regionId=farm.regionId,border=cmd==='care-open-border';
      const crown=detail?.crown??(c<3?1:5);
      const site=border?{kind:'border',regionId,bed:b,crown}:{kind:'bed',regionId,bed:b,cell:c};
      const cell=border?borderApproachCell(crown):c;
      if(!resolveCareSite(context,site))return true;
      close();
      const arrive=()=>{
        if(farm.regionId===regionId&&scene.nearBedCell(b,cell)&&!context.openCare(site))
          context.hint('포기 가까이에서 다시 확대해 주세요.');
      };
      if(scene.nearBedCell(b,cell))arrive();
      else if(!scene.walkBedCell(b,cell,arrive))context.hint('이 재배상자로 향하는 길을 다시 골라 주세요.');
      return true;
    }
    if((which==='bed'||which==='runner')&&runners.handle(cmd,id,detail.b,detail.c,{walk:walkRunner,render}))return true;
    if(which==='cover'&&cmd==='runner-visit'&&Number(id)===detail.b){
      const cup=context.runners.gardens[farm.regionId][detail.b];
      if(cup.anchorCell!==null)walkRunner(farm.regionId,detail.b,cup.anchorCell);
      return true;
    }
    if(cmd==='open-herbarium'&&['cultivars','cottage-exhibit','projects'].includes(which)){
      open('herbarium',null,{from:which});return true;
    }
    if(which==='herbarium'&&cmd==='herbarium-zoom'){herbarium.zoom(body);return true;}
    if(which==='herbarium'&&cmd==='herbarium-back'){
      if(detail?.from==='garden'||!history.length)close();
      else handle('fieldbook-back');
      return true;
    }
    if(which==='help'&&cmd==='help-cultivars'){open('cultivars',null,{returnTo:'help'});return true;}
    if(cmd==='open-cultivars'){open('cultivars');return true;}
    if(which==='book'&&tab==='records'&&cmd==='record-cultivar'&&['carrot/standard','carrot/early'].includes(id)){
      open('cultivars',null,{id,returnTo:'records'});return true;
    }
    if(which==='ox-field'&&cmd==='furrow-cultivar'&&/^[0-2]$/.test(id)){
      const variety=context.oxField?.rows?.[Number(id)]?.crop?.varietyId;
      if(variety==='standard'||variety==='early')open('cultivars',null,{id:'carrot/'+variety,returnTo:'plant-site'});
      return true;
    }
    if(which==='bed'&&cmd==='bed-cultivar'){
      const {b,c}=detail,cell=farm.regions[farm.regionId].beds[b][c];
      if(cell.cropId)open('cultivars',null,{id:cell.cropId+'/'+cell.varietyId,returnTo:'bed',b,c});
      return true;
    }
    if(cmd==='specialty-cultivar'&&(which==='window-basil'&&id==='basil/standard'||which==='potato-field'&&id==='potato/standard'||which==='olive-terrace'&&id==='olive/standard')){
      open('cultivars',null,{id,returnTo:'plant-site'});return true;
    }
    if(which==='cultivars'&&cmd==='cultivars-back'){
      if(['plant-site','records'].includes(detail?.returnTo)&&history.length){const prior=history.pop();open(prior.name,null,prior.detail,prior);return true;}
      if(detail?.returnTo==='help')open('help');else if(detail?.returnTo==='bed')open('bed',null,{b:detail.b,c:detail.c});else if(detail?.returnTo==='garden')close();else if(detail?.returnTo==='exchange')open('exchange');else open('book',null,{tab:'records'});
      return true;
    }
    if(cmd==='open-exchange'){exchangeOrigin=which;exchange.reset();open('exchange');return true;}
    if(which==='exchange'){
      if(cmd==='exchange-back'){
        if(exchangeOrigin==='keeper'&&scene.nearbyKeeper)open('keeper');
        else if(scene.outdoorKind)open(scene.outdoorKind+'-basket');
        else{open('book');tab='basket';render();}
        return true;
      }
      if(cmd==='exchange-catalog'){open('cultivars',null,{id,returnTo:'exchange'});return true;}
      if(cmd==='exchange-walk'){close();void context.goExchangeKeeper();return true;}
      if(cmd==='exchange-give'){exchange.give(id);render();return true;}
    }
    if(which==='cultivars'&&cultivars.handle(cmd,id,{render,close,showSeeds(cropId,varietyId){
      open('seeds',null,{cropId,varietyId});
      const choice=body.querySelector('[data-cmd="variety"].active');
      choice?.focus({preventScroll:true});choice?.scrollIntoView({block:'center'});
    }}))return true;
    if(cmd==='open-world-map'&&['mist-guide','island-guide'].includes(which)){open('world-map');return true;}
    if(cmd==='world-travel'&&which==='world-map'&&scene.outdoorKind){close();void context.travelFromOutdoor(id);return true;}
    if(cmd==='map-ox'&&(which==='map'||which==='world-map')&&worldMap.selected==='highland'){
      close();void context.visitCultivarSite({kind:'garden-station',regionId:'highland',station:'oxField'},()=>true);return true;
    }
    if(cmd==='map-olive'&&(which==='map'||which==='world-map')&&worldMap.selected==='coast'){
      close();void context.visitCultivarSite({kind:'garden-station',regionId:'coast',station:'oliveTerrace'},()=>true);return true;
    }
    if(cmd==='world-peek'&&(which==='map'||which==='world-map')){worldMap.choose(id);render();return true;}
    if(which==='book'&&cmd==='book-tab'&&(id==='trials'||id==='projects')){open(id);return true;}
    if(trials.handle(cmd,id,which,detail,{open,close,render}))return true;
    if(cmd==='open-first-walk'){open('first-walk');return true;}
    if(which==='first-walk'&&cmd==='first-walk-seeds'){open('seeds');return true;}
    if(which==='first-walk'&&['first-walk-begin','first-walk-go','first-walk-pause','first-walk-restart'].includes(cmd)){context.firstWalkAction(cmd,close,render);return true;}
    if(cmd==='open-photos'||(cmd==='book-tab'&&id==='photos')){open('photos');return true;}
    if(which==='photos'&&photos.handle(cmd,id,{render,close}))return true;
    if(travelCases.handle(cmd,id,which,{open,close,render}))return true;
    if(mist.handle(cmd,id,which,detail,{open,close,render}))return true;
    if(islet.handle(cmd,id,which,detail,{open,close,render}))return true;
    if(cmd==='open-cover'&&['bed','plan'].includes(which)&&Number(id)===detail.b){open('cover',null,{b:detail.b});return true;}
    if(which==='cover'&&coverPanel.handle(cmd,id,detail.b,{close,open,render}))return true;
    if(cmd==='fence-edit'&&which==='place'&&scene.place?.id==='gardenGate'){close();context.editFence();return true;}
    if(cmd==='walk-mist'&&which==='map'){close();context.walkToMist();return true;}
    if(cmd==='walk-ferry'&&which==='map'){close();context.walkToFerry();return true;}
    if(cmd==='pot-walk'&&which==='pot-yard'&&scene.place?.id==='potYard'){
      const index=Number(id);
      if(context.potYard.gardens[farm.regionId].some(p=>p.id===index)){close();scene.walkToPot(index);}return true;
    }
    if(which==='pot-yard'&&scene.place?.id===detail.id&&pottery.handle(cmd,id,detail.potId??null,{
      changed:context.changed,refresh:render,hint:context.hint,manualDose:plan=>readManualWater(body,plan),
      startPlacement(index){close();context.startPotPlacement(index);}
    }))return true;
    if((which==='rain-garden'||which==='cottage-exhibit')&&rainGarden.handle(cmd,id,{changed:context.changed,refresh:render,hint:context.hint,close}))return true;
    if(which==='ox-field'&&ox.handle(cmd,id,{changed:context.changed,refresh:render,hint:context.hint,close}))return true;
    if(which==='olive-terrace'&&olive.handle(cmd,id,{changed:context.changed,refresh:render,hint:context.hint}))return true;
    if(which==='potato-field'&&potato.handle(cmd,id,detail.potatoIndex,{changed:context.changed,refresh:render,hint:context.hint}))return true;
    if(which==='rice-paddy'&&scene.place?.id===detail.id&&rice.handle(cmd,id,detail.paddyIndex,{changed:context.changed,refresh:render,hint:context.hint}))return true;
    if(cmd==='wildlife-book'){open('wildlife-book');return true;}
    if(cmd==='wildlife-habitat'&&which==='wildlife-book'&&scene.outdoorKind){
      close();if(!scene.walkWildlifeHabitat(context.openWildlife))context.hint('관찰 자리까지 갈 길을 찾지 못했어요.');return true;
    }
    if(cmd==='wildlife-start'&&which==='wildlife-book'&&!scene.indoor&&!scene.trail){close();context.openWildlife();return true;}
    if(cmd==='hall-catalog'){open('hall-catalog');return true;}
    if(cmd==='go-conservatory'&&which==='hall-catalog'){close();context.goConservatory();return true;}
    if(cmd==='hall-walk'&&scene.building==='conservatory'){close();scene.walkRoom(id,true);return true;}
    if(which==='hall-wing'&&scene.place?.id==='hall-'+detail.wing&&hall.handle(cmd,id,detail.wing,{changed:context.changed,render,hint:context.hint}))return true;
    if(cmd==='open-rounds'){open('rounds');return true;}
    if(which==='rounds'&&cmd==='round-filter'){rounds.select(id);render();return true;}
    if(which==='rounds'&&cmd==='round-journey'){rounds.journey(id,{close,render});return true;}
    if(which==='rounds'&&cmd==='round-work'){
      rounds.work(id,{close,render,runner:walkRunner,travel:context.travelTo,start:context.startOrder,goShelf:context.goShelf,openCover:b=>open('cover',null,{b})});return true;
    }
    if(cmd==='walk-window-basil'&&!scene.trail&&!scene.outdoorKind){
      close();context.goShelf(true,'cottage-basil');return true;
    }
    if(which==='window-basil'&&scene.place?.id==='cottage-basil'&&cmd==='inspect-basil-jar'){
      close();if(scene.inspectBasilBottle())context.hint('병 속의 수면과 뿌리를 살펴보세요. 걸음을 옮기면 창가 전체가 다시 보여요.');return true;
    }
    if(which==='window-basil'&&scene.place?.id==='cottage-basil'&&cmd?.startsWith('basil-')){
      const result=basil.act(cmd,id);if(result.ok)context.changed();render();context.hint(result.message);return true;
    }
    if(cmd==='open-seed-trays'&&scene.place?.id==='cottage-shelf'){open('seed-trays');return true;}
    if(which==='seed-trays'&&scene.place?.id==='cottage-shelf'&&['tray-water','tray-dose','tray-lift','tray-sow'].includes(cmd)){
      const result=trays.act(cmd,id,body.querySelector('#tray-variety')?.value);
      if(result.ok)context.changed('tray',cmd==='tray-dose'?'water':cmd.slice(5));render();context.hint(result.message);return true;
    }
    if(cmd==='cottage-walk'&&scene.indoor){close();scene.walkRoom(id,true);return true;}
    if(transfer.handle(cmd,id,{bed:which==='bed'?detail:null,placeId:which==='place'?scene.place?.id:null,blocked:b=>coverPanel.active(b),
      beforeWork:context.prepTrial,finishWork:context.finishTrialWork,changed:context.changed,refresh:render,hint:context.hint,worked(kind,b,c){context.movedSeedling(kind,b,c);close();scene.work('transplant',b,c);}}))return true;
    if(which==='potato-field'&&cmd==='track-potato-plan'){
      if(prefs.project!=='potato'){projects.choose('potato');context.changed();}
      open('projects');return true;
    }
    if(cmd==='open-projects'||cmd==='open-tutorial'){open(cmd==='open-projects'?'projects':'tasks');return true;}
    if(which==='projects'&&cmd==='project-track'){projects.choose(id);context.changed();render();return true;}
    if(which==='projects'&&cmd==='project-clear'){trackGardenProject(prefs,null);context.changed();render();return true;}
    if(which==='projects'&&cmd==='project-act'){
      const task=projectAdvice(id,context);
      if(!task||prefs.project!==id)return true;
      const action=task.action;
      if(action==='project-site'){
        close();
        context.visitCultivarSite(task.site,()=>true,task.panel?()=>open(task.panel):undefined);
      }
      else if(action==='basket'&&scene.outdoorKind){open(scene.outdoorKind+'-basket');}
      else if(action==='cultivars'){open('cultivars',null,{id:task.entry});}
      else if(action==='cell'){close();context.startOrder(task.b,[task.c],'inspect');}
      else if(action==='keeper'){close();scene.goKeeper();}
      else if(action==='hall'){close();context.goConservatory(task.wing);}
      else if(action==='map'){open('map');}
      else if(action==='habitat'||action==='cottage'){const point=scene.landmarks.find(m=>m.id===(task.place??'cottage'));if(point){close();scene.navigate(point);}}
      else if(['archive','orchard','overview','forecast','basket'].includes(action)){open('book');tab=action;render();}
      return true;
    }
    if(cmd==='apply-sign'&&which==='bed'){
      const result=paintSign(context.fieldSigns,farm.regionId,detail.b,body.querySelector('#field-sign-name').value,body.querySelector('#field-sign-pigment').value);
      if(result.ok)context.changed();
      render();context.hint(result.message);return true;
    }
    if(cmd==='trail-sample-walk'){close();scene.followTrail(false,true);return true;}
    if(cmd==='open-calendar'){
      const selection=which==='bed'?{b:detail.b,c:detail.c}:which==='seeds'?{cropId:browsed}:{};
      open('calendar',null,selection);return true;
    }
    if(which==='calendar'&&calendar.handle(cmd,id,{refresh:render,equip(cropId,varietyId){context.equip(cropId,varietyId);close();}}))return true;
    if((cmd==='trellis'||cmd==='cross-flowers')&&which==='bed'){
      const result=cmd==='trellis'?tendTrellis(farm,detail.b,detail.c,id):crossFlowers(farm,detail.b,detail.c,Number(id));
      if(result.ok){
        if(cmd==='cross-flowers'||id==='train')scene.chore(cmd==='cross-flowers'?'pollinate':'tie',{b:detail.b,c:detail.c,donor:Number(id)});
        context.changed('bed',cmd==='cross-flowers'?'pollinate':id);
      }
      render();context.hint(result.message);return true;
    }
    if(cmd==='trail-depart'){close();void context.departOnFoot(id);return true;}
    if(cmd==='trail-follow'||cmd==='trail-backtrack'){close();scene.followTrail(cmd==='trail-backtrack');return true;}
    if(basket.handle(cmd,id,{atKeeper:which==='keeper'&&!!scene.nearbyKeeper,changed:context.changed,refresh:render,hint:context.hint}))return true;
    if(flowers.handle(cmd,id,which==='bed'?detail.b:null,{changed:context.changed,refresh:render,hint:context.hint}))return true;
    if(grove.handle(cmd,id,{changed:context.changed,refresh:render,hint:context.hint,walk(spot){close();scene.visitFixture(spot);}}))return true;
    if(cmd==='walk-keeper'){if(!scene.outdoorKind&&!scene.trail){close();scene.goKeeper();}return true;}
    if(cmd==='open-basket'){open('book');tab='basket';render();return true;}
    if(cmd==='open-plan'){open('plan',null,{b:Number(id)});return true;}
    if(planner.handle(cmd,id,{hint:context.hint,refresh:render,start(b,cells,kind){close();context.startOrder(b,cells,kind);}}))return true;
    if(options.handle(cmd,id,{hint:context.hint,apply:context.applyStyle,refresh:render}))return true;
    if(cmd==='observe-plant' && which==='bed'){void context.observe(detail.b,detail.c);return true;}
    if(cmd==='open-archive'){open('archive');return true;}
    if(cmd==='equip-loaned-seed'){
      const book=seedLending(context.archive),loan=book?.active;
      if(which==='archive'&&atSeedCabinet()&&loan?.region===farm.regionId&&id===loan.region+':'+book.revision&&farm.seeds[loan.crop]>0){
        context.equip(loan.crop,loan.variety);close();
      }
      return true;
    }
    if(cmd==='open-seed-lending'||cmd==='visit-seed-lending'){
      const show=()=>{open('archive');collection.focus(farm.regionId,'lending');render();};
      if(cmd==='open-seed-lending')show();
      else if(!scene.trail&&!scene.outdoorKind){close();context.goShelf(show);}
      return true;
    }
    if(collection.handle(cmd,id,{atCottage:which==='archive'&&atSeedCabinet(),observe:context.observeSaved,changed:context.changed,hint:context.hint,refresh:render}))return true;
    if(fixtures.handle(cmd,id,{changed:context.changed,hint:context.hint,refresh:render,walk(spot){close();scene.visitFixture(spot);}}))return true;
    if(cmd==='close'){close();return true;}
    if(cmd==='open-atlas'||cmd==='open-map'){open(cmd.slice(5));return true;}
    if(cmd==='walk-landmark'){const m=scene.landmarks.find(x=>x.id===id);if(m){close();scene.navigate(m);}return true;}
    if(which==='book'&&cmd==='book-tab'){
      const compact=bookIndexOpen;bookIndexOpen=false;grove.reset();tab=id;render();
      if(compact)body.querySelector('.book-index-toggle')?.focus({preventScroll:true});return true;
    }
    if(which==='seeds'&&cmd==='browse'&&Object.hasOwn(CROPS,id)){
      const compact=seedIndexOpen;seedIndexOpen=false;browsed=id;variety='standard';render();
      if(compact)body.querySelector('.book-index-toggle')?.focus({preventScroll:true});return true;
    }
    if(cmd==='variety'){variety=id;render();return true;}
    if(cmd==='equip'){if(varietyAvailable(farm,browsed,variety)&&farm.seeds[browsed]>0){context.equip(browsed,variety);close();}return true;}
    return false;
  }
  return {open,close,render,handle,get readingWeather(){return readingWeather;},hasNote(key){return (which==='archive'||which==='book'&&tab==='archive')&&[...body.querySelectorAll('[data-cmd=archive-observe]')].some(el=>el.dataset.id===key);},get inspectedBed(){return which==='bed'?detail?.b:null;},inspecting(b,c){return which==='bed'&&detail?.b===b&&detail?.c===c;},get showing(){return dialog.open;}};
}
