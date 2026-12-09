import {prepareWoodlandPhotos} from './landscape-atlas.js';
import {gardenDaylight} from './sky-orbit.js';
import {firstGardenArt} from './garden-art-readiness.js';
import {wateringAdvice} from './watering-dose.js';
import {restoreCultivarTrial,serializeCultivarTrial,observeTrial,prepareTrialWork,recordTrialWork} from './cultivar-trial.js';
import {restoreGrafts,advanceGrafts} from './orchard-grafts.js';
import {restoreFirstWalk,beginFirstWalk,firstWalkStep,recordFirstWalkWork,pauseFirstWalk} from './first-garden-walk.js';
import {restorePhotoAlbum,serializePhotoAlbum,addGardenPhoto,samePhotoSite} from './garden-photo-album.js';
import {restoreEnclosures} from './garden-fence.js';
import {setupFenceEditor} from './fence-editor.js';
import {restoreCoverCrops,advanceCoverCrops,coverBlocksPlanting,COVER_SPECIES,getCoverBeds,waterCoverCrop,turnCoverCrop} from './cover-crops.js';
import {fieldShortcut} from './field-shortcut.js';
import {restoreVolcanicGarden,advanceVolcanicGarden,getVolcanicConditions,enterVolcanicGarden,leaveVolcanicGarden} from './volcanic-garden.js';
import {restoreMistGarden,serializeMistGarden,advanceMistGarden,getMistConditions,enterMistGarden,leaveMistGarden} from './mist-garden.js';
import {restoreTravelPlants,serializeTravelPlants,advanceTravelPlants} from './travel-plants.js';
import {drawMistMap} from './mist-map.js';
import {drawIslandMap} from './island-map.js';
import {restorePotYard,advancePotYard} from './pot-yard.js';
import {potPlacement} from './pot-placement.js';
import {restoreRunners,serializeRunners,advanceRunners,syncRunnerMother} from './strawberry-runners.js';
import {restoreRainGarden,serializeRainGarden,advanceRainGarden} from './rain-garden.js';
import {restoreOxField,serializeOxField,advanceOxField} from './ox-field.js';
import {restoreOliveTerrace,serializeOliveTerrace,advanceOliveTerrace} from './olive-terrace.js';
import {restorePotatoes,serializePotatoes,advancePotatoes} from './potato-field.js';
import {restorePaddy,advancePaddy,serializePaddy} from './rice-paddy.js';
import {restoreWildlifeAlbum} from './wildlife-album.js';
import {setupWildlifeLens} from './wildlife-lens.js';
import {restoreConservatory,advanceConservatory} from './conservatory.js';
import {restoreWindowBasil,serializeWindowBasil,advanceWindowBasil} from './window-basil.js';
import {advanceTrays,restoreSeedTrays} from './seed-trays.js';
import {projectAdvice} from './garden-projects.js';
import {restoreTransplant,recordWalkedTrail,finishTransplantHarvest} from './transplant.js';
import {restoreFieldSigns,collectPigment} from './field-signs.js';
import {restoreSeedlingPost,serializeSeedlingPost} from './seedling-post.js';
import {restoreProduceStore,serializeProduceStore} from './produce-store.js';
import {restoreBasket,gatherBed} from './harvest-basket.js';
import {restoreHarvestExchange,serializeHarvestExchange} from './harvest-exchange.js';
import {advanceGarden} from './garden-clock.js';
import {restoreIrrigation,disconnectMissingDrip} from './irrigation.js';
import {groundWeather} from './ground-weather.js';
import './style.css';
import './interface-type.css';
import './basket-ui.css';
import './bed-notebook.css';
import './orchard-notebook.css';
import './garden-records.css';
import './ferry-passage.css';
import './bed-plan.css';
import {CROPS,REGIONS,createFarm,restoreFarm,getConditions,getWateringPlan,plant,water,buySeeds,varietyAvailable,travel,discoverLocalCrop} from './farm.js';
import {createJournal,restoreJournal,recordGardenAction,getJournalGoals,claimGoal,claimCommission,acceptCommission} from './journal.js';
import {restoreBorders,discoverBorderFlower} from './flower-borders.js';
import {restoreTrail,trailBetween,trailProgress} from './trails.js';
import {drawTrailAtlas} from './trail-atlas.js';
import {BRIDGE_X,riverZ} from './world-terrain.js';
import {WORK_LABELS} from './work-orders.js';
import {restoreStyle,CLOCK_SPEEDS,LAMP_MODES} from './personalization.js';
import {restoreOrchard} from './orchard.js';
import {restoreArchive,recordObservation,noteKey,observedStages} from './seed-archive.js';
import {restoreHomestead,recordGardenHarvest} from './homestead.js';
import {initialSave,setupSaveUI} from './save-ui.js';
import {PLACES,restoreFieldwork,visitPlace,gatherLocalSeed,restUntilMorning} from './fieldwork.js';
import {setGreenhouseBed} from './greenhouse.js';
import {applyBedCare} from './stewardship.js';
import {makeScene} from './scene.js';
import {drawMap} from './cartography.js';
import {decorate,icon,weatherIcon} from './icons.js';
import {setupPanels} from './panels.js';
import {gardenSound} from './sound.js';
import {setupGamepad} from './gamepad-controls.js';
import {OUTDOOR_GATEWAYS,createWorldJourney,waitForWorldWalk} from './world-journey.js';
import {cultivarWalkSteps,walkCultivarLeg} from './cultivar-walk.js';
import {fieldCultivar,inspectionSpace} from './crop-inspection-tag.js';
import {createCareForecastClient} from './plant-care-forecast-client.js';
import CareForecastWorker from './plant-care-worker.js?worker&inline';
import {setupCareSession} from './plant-care-session.js';
import {setupPlantCareUI} from './plant-care-ui.js';
import {careStationSites,resolveCareSite} from './care-sites.js';
import {careOccupantRevision} from './plant-care-state.js';
import {borderApproachCell} from './navigation.js';
import {careRevisitGroup} from './care-journal.js';
import {setupWorldCareSelection} from './world-care-selection.js';
import {careSkill} from './plant-care-catalog.js';
import './world-care-selection.css';
import './fieldbook-interface.css';
import './world-interface.css';
import './garden-chrome.css';
import './keeper-dialogue.css';
import {appearance} from './appearance.js';
import './appearance.css';

const $=id=>document.getElementById(id);
const saved=initialSave.data;
const screenContrast=matchMedia('(prefers-contrast: more)');
const farm=saved?restoreFarm(saved.farm):createFarm();
let cachedClimate=null;
function activeClimate(regionId=farm.regionId,environment=null){
  if(cachedClimate?.regionId===regionId && cachedClimate.environment===environment && cachedClimate.elapsed===farm.elapsed)return cachedClimate.data;
  const data=environment==='mist'?getMistConditions(farm):environment==='island'?getVolcanicConditions(farm):{...getConditions(farm,regionId),...groundWeather(farm,regionId)};
  data.daylight=gardenDaylight(data,environment==='mist'?'meadow':environment==='island'?'coast':regionId);
  cachedClimate={regionId,environment,elapsed:farm.elapsed,data};
  return data;
}
const journal=saved?restoreJournal(saved.journal):createJournal();
const prefs={...saved?.prefs,cropId:'carrot',varietyId:'standard',tool:'plant'};
if(Object.hasOwn(CROPS,saved?.prefs?.cropId))prefs.cropId=saved.prefs.cropId;
if(varietyAvailable(farm,prefs.cropId,saved?.prefs?.varietyId))prefs.varietyId=saved.prefs.varietyId;
if(['plant','water','harvest','inspect'].includes(saved?.prefs?.tool))prefs.tool=saved.prefs.tool;
Object.assign(prefs,restoreStyle(prefs));
const gameAppearance=appearance(choice=>{prefs.theme=choice;},prefs.theme);
const field=restoreFieldwork(saved?.fieldwork);
const archive=restoreArchive(saved?.extensions?.archive);
const home=restoreHomestead(saved?.extensions?.homestead);
const orchard=restoreOrchard(saved?.extensions?.orchard,farm);
const grafts=restoreGrafts(saved?.extensions?.grafts,orchard,farm);
const transplant=restoreTransplant(saved?.extensions?.transplant,farm);
const trial=restoreCultivarTrial(saved?.extensions?.cultivarTrial,farm);
const firstWalk=restoreFirstWalk(saved?.extensions?.firstWalk);
const photoAlbum=restorePhotoAlbum(saved?.extensions?.photoAlbum);
const wildlifeAlbum=restoreWildlifeAlbum(saved?.extensions?.wildlifeAlbum,farm);
const conservatory=restoreConservatory(saved?.extensions?.conservatory,farm);
const enclosures=restoreEnclosures(saved?.extensions?.enclosures,{newGarden:!saved});
const cover=restoreCoverCrops(saved?.extensions?.cover,farm);
const travelPlants=restoreTravelPlants(saved?.extensions?.travelPlants,farm);
const mistGarden=restoreMistGarden(saved?.extensions?.mistGarden,farm);
const volcanicGarden=restoreVolcanicGarden(saved?.extensions?.volcanicGarden,farm);
const potYard=restorePotYard(saved?.extensions?.potYard,farm);
const runners=restoreRunners(saved?.extensions?.strawberryRunners,farm);
const paddy=restorePaddy(saved?.extensions?.paddy,farm);
const rainGarden=restoreRainGarden(saved?.extensions?.rainGarden,farm);
const oxField=restoreOxField(saved?.extensions?.oxField,farm);
const oliveTerrace=restoreOliveTerrace(saved?.extensions?.oliveTerrace,farm);
const potatoes=restorePotatoes(saved?.extensions?.potatoes,farm);
const windowBasil=restoreWindowBasil(saved?.extensions?.windowBasil,farm);
const seedTrays=restoreSeedTrays(saved?.extensions?.seedTrays,farm);
const fieldSigns=restoreFieldSigns(saved?.extensions?.fieldSigns);
const seedlingPost=restoreSeedlingPost(saved?.extensions?.seedlingPost);
const produceStore=restoreProduceStore(saved?.extensions?.produceStore);
const basket=restoreBasket(saved?.extensions?.basket);
const harvestExchange=restoreHarvestExchange(saved?.extensions?.harvestExchange);
const borders=restoreBorders(saved?.extensions?.borders,farm);
const irrigation=restoreIrrigation(saved?.extensions?.irrigation,farm);
const careContext={farm,archive,fieldSigns,orchard,grafts,seedTrays,transplant,trial,conservatory,paddy,potYard,volcanicGarden,mistGarden,travelPlants,runners,borders,home,irrigation,cover};
disconnectMissingDrip(irrigation,home);
function advanceGardenClock(state,seconds){
  advanceGarden(state,borders,home,irrigation,seconds,cover);if(state.elapsed!==runners.elapsed)advanceRunners(runners,state);observeTrial(trial,state);if(state.elapsed!==grafts.elapsed)advanceGrafts(grafts,orchard,state);advanceTrays(seedTrays,state);advanceWindowBasil(windowBasil,state);advanceConservatory(conservatory,state);advancePaddy(paddy,state);advancePotatoes(potatoes,state);advanceOliveTerrace(oliveTerrace,state);advanceOxField(oxField,state);advanceRainGarden(rainGarden,state);advancePotYard(potYard,state);advanceVolcanicGarden(volcanicGarden,state);advanceMistGarden(mistGarden,state);advanceTravelPlants(travelPlants,state);if(cover.elapsed!==state.elapsed)advanceCoverCrops(cover,state);
}
const sound=gardenSound();sound.setVolume(prefs.volume);
let scene,panels,gamepad,wildlifeLens,placer,fenceEditor,shortcut,care,worldCare,lens=null,lensPromise=null,target=null,conditions=activeClimate(),saveUI,toastTimeout;
let graphicsLost=false,photo=null,photoOpening=false,roomOpening=false;
const worldJourney=createWorldJourney({
  perform:walkWorldLeg,
  stop:()=>scene.stopWalking(),
  show(id){
    const pill=$('order-pill');
    pill.hidden=!id;pill.dataset.cmd=id?'cancel-journey':'cancel-order';
    if(id)$('order-text').textContent=(OUTDOOR_GATEWAYS[id]?.name??REGIONS[id].name)+'까지 걷는 중';
  }
});
let cachedIcon='',prevDay=-1,previous=0,ticking=0,autosave=0,mapClock=0;
const positions={};
for(const r of Object.keys(REGIONS)){
  const p=saved?.positions?.[r];
  if(p&&Number.isFinite(p.x)&&Number.isFinite(p.z))positions[r]=p;
}
let lastHarvestNotice=farm.plantCare?.harvests?.at(-1);
function toast(message){
  const latest=farm.plantCare?.harvests?.at(-1);
  if(latest&&latest!==lastHarvestNotice){
    lastHarvestNotice=latest;
    if(farm.elapsed-latest.at<=2)message+=' · 수첩의 돌봄 기록에 수확 결과를 남겼어요.';
  }
  const el=$('toast');
  // A modal dialog establishes a top layer, so announce feedback inside it.
  const hud=$('hud');
  const parent=panels?.showing?$('panel-title').parentElement:hud.hidden?$('game'):hud.querySelector('.hud-register');
  if(el.parentNode!==parent)parent.append(el);
  el.textContent=message;el.classList.add('show');clearTimeout(toastTimeout);
  toastTimeout=setTimeout(()=>el.classList.remove('show'),2650);
}
function snapshot(){
  advanceGrafts(grafts,orchard,farm);advanceConservatory(conservatory,farm);
  const trip=scene.trail;
  if(!trip)positions[farm.regionId]=scene.gardenPosition;
  const journey=trip?{from:trip.from,to:trip.to,position:scene.position()}:null;
  const visit=scene.building?{regionId:farm.regionId,position:scene.position()}:null;
  const islandVisit=scene.island?visit:null,mistVisit=scene.mist?visit:null;
  const cottage=scene.building==='cottage'?visit:null,hallVisit=scene.building==='conservatory'?visit:null;
  return {farm,journal,prefs,positions,fieldwork:field,extensions:{...saved?.extensions,produceStore:serializeProduceStore(produceStore),seedlingPost:serializeSeedlingPost(seedlingPost),homestead:home,archive,orchard,grafts,borders,irrigation,basket,harvestExchange:serializeHarvestExchange(harvestExchange),potatoes:serializePotatoes(potatoes),oliveTerrace:serializeOliveTerrace(oliveTerrace),oxField:serializeOxField(oxField),rainGarden:serializeRainGarden(rainGarden),fieldSigns,transplant,seedTrays,windowBasil:serializeWindowBasil(windowBasil),conservatory,wildlifeAlbum,paddy:serializePaddy(paddy),potYard,volcanicGarden,cover,enclosures,firstWalk,strawberryRunners:serializeRunners(runners),cultivarTrial:serializeCultivarTrial(trial),photoAlbum:serializePhotoAlbum(photoAlbum),mistGarden:serializeMistGarden(mistGarden),travelPlants:serializeTravelPlants(travelPlants),mistVisit,islandVisit,journey,cottage,hallVisit}};
}
function save(){if(saveUI)void saveUI.save();}
function nearbyCare(next=scene?.target){
  if(!scene||scene.trail)return null;
  const station=careStationSites(careContext,scene);
  if(station.length===1)return station[0];
  const candidate=resolveCareSite(careContext,scene.careCandidate());
  if(station.length)return station.find(s=>s.key===candidate?.key)??station[0];
  if(next&&!scene.indoor&&!scene.outdoorKind&&scene.nearBedCell(next.b,next.c)){
    const field=resolveCareSite(careContext,{kind:'bed',regionId:farm.regionId,bed:next.b,cell:next.c});
    if(field&&candidate&&candidate.address.kind!=='bed'){
      const pos=scene.position(),distance=s=>Math.hypot(s.position.x-pos.x,s.position.z-pos.z);
      if(distance(candidate)+.12<distance(field))return candidate;
    }
    if(field)return field;
  }
  return candidate;
}
function targetText(next,place=scene?.place){
  shortcut?.refresh(place);
  const interact=$('interact'),subject=$('field-subject');
  interact.hidden=!!next;subject.hidden=true;
  const specimen=scene?.localCultivar;
  if(specimen){
    subject.textContent=specimen.name+' · '+specimen.type.replace(' 품종','')+' · '+specimen.state;
    subject.hidden=false;
  }
  const inspect=$('inspect');
  const plant=!next&&(scene?.building||place)?nearbyCare(next):null;
  inspect.hidden=!!next||(!plant&&!specimen);
  if(!inspect.hidden){
    const label=plant?'확대 돌보기':'품종 보기';
    inspect.querySelector('span').textContent=label;
    inspect.setAttribute('aria-label',(plant??specimen).name+' · '+label);
  }
  const near=scene?.nearbyKeeper;
  $('speak').hidden=!near||place?.id==='keeper';
  if(near)$('speak').setAttribute('aria-label',near.action);
  if(scene?.mist){target=null;interact.hidden=!place;$('interact-text').textContent=place?.action??'숲 지도 열기';return;}
  if(scene?.island){target=null;interact.hidden=!place;$('interact-text').textContent=place?.action??'섬 지도 열기';return;}
  if(scene?.indoor){
    target=null;inspect.hidden=!plant;interact.hidden=!place;
    $('interact-text').textContent=place?.action??place?.name??(scene.building==='conservatory'?'화단 가까이 가기':'가구 가까이 가기');return;
  }
  if(scene?.trail){
    target=null;$('inspect').hidden=true;
    $('interact-text').textContent=place?.name??'도착 표지까지 걷기';
    return;
  }
  target=next;
  if(!next){
    $('interact-text').textContent=place?(place.action??(place.name??PLACES[place.id].name)+' 살펴보기'):'텃밭으로 걷기';
    return;
  }
  const cell=farm.regions[farm.regionId].beds[next.b][next.c];
  let name,status;
  if(coverBlocksPlanting(cover,farm.regionId,next.b)){
    const row=cover.gardens[farm.regionId][next.b];
    name=COVER_SPECIES[row.species].name;status=Math.round(row.growth*100)+'% 성장';
  }else{
    name=cell.cropId?fieldCultivar(cell).name:'빈 자리';
    status=prefs.tool==='water'?wateringAdvice(getWateringPlan(cell,farm,'bed/'+farm.regionId+'/'+next.b+'/'+next.c)):
      !cell.cropId?'수분 '+Math.round(cell.moisture*100)+'%':
      cell.growth>=1?'수확 가능':Math.min(99,Math.round(cell.growth*100))+'% 성장';
    if(prefs.tool==='plant'&&!cell.cropId&&farm.seeds[prefs.cropId]===0)status='씨앗이 다 떨어졌어요';
  }
  subject.textContent=name+' · '+status;subject.hidden=false;
}
let locationKey='',arrivalTimer;
function showArrival(site){
  if(site===locationKey)return;
  locationKey=site;clearTimeout(arrivalTimer);
  $('game').classList.remove('walking-hud');
  arrivalTimer=setTimeout(()=>$('game').classList.add('walking-hud'),5700);
}
function refreshHud(full=false){
  const trip=scene.trail;
  const r=REGIONS[scene.climateRegion()],c=conditions;
  if(trip){
    const a=trailProgress(trip.points,scene.position());
    $('trail-distance').textContent=REGIONS[trip.to].name+'까지 '+Math.ceil(a.remaining)+'m';
  }
  if(full){
    $('world-care-select').hidden=!scene.careSitesInRect||!!scene.trail||careSkill(farm).capacity<2||!scene.building&&prefs.tool!=='inspect';
    $('game').dataset.contrast=prefs.contrast==='system'?(screenContrast.matches?'high':'standard'):prefs.contrast;
    $('region-name').textContent=prefs.gardenNames[r.id]??r.name;$('climate').textContent=(prefs.gardenNames[r.id]?r.name+' · ':'')+r.climate;
    $('game').classList.toggle('on-trail',!!trip);$('trail-tools').hidden=!trip;
    $('game').classList.toggle('in-cottage',scene.indoor);$('game').classList.toggle('in-conservatory',scene.building==='conservatory');
    $('game').classList.toggle('on-island',scene.island);$('game').classList.toggle('in-mist',scene.mist);
    $('cottage-guide').hidden=!scene.building;$('cottage-guide').querySelector('span').textContent=scene.mist?'숲 지도':scene.island?'섬 지도':'실내 안내';
    $('cottage-guide').dataset.panel=scene.mist?'mist-guide':scene.island?'island-guide':scene.building==='conservatory'?'hall-guide':'cottage-guide';
    const mapLabel=trip?'산책 지도':scene.mist?'숲 지도':scene.island?'섬 지도':scene.indoor?'실내 안내':'세계 지도';
    const bookLabel=trip?'사진일지':scene.mist?'숲 수첩':scene.island?'섬 수첩':'정원 수첩';
    document.querySelector('nav [data-panel="map"] span').textContent=mapLabel;
    $('hud-book-label').textContent=bookLabel;
    $('hud-book-label').parentElement.title=bookLabel;
    $('wallet').dataset.panel=scene.outdoorKind?'book':'seeds';
    if(scene.mist){
      $('region-name').textContent='비안개숲';$('climate').textContent='따뜻하고 습한 대숲 골짜기';
    }
    if(scene.island){
      $('region-name').textContent='검은모래섬';$('climate').textContent='건조한 화산섬 · 해양성 기후';
    }
    if(scene.indoor){
      const hall=scene.building==='conservatory';
      $('region-name').textContent=hall?'세 바람 식물원':'정원사의 오두막';$('climate').textContent=(prefs.gardenNames[r.id]??r.name)+(hall?' · 기후 전시 온실':' · 실내');
    }
    if(trip){
      $('region-name').textContent=trailBetween(trip.from,trip.to).name;
      $('climate').textContent=REGIONS[trip.from].name+' → '+REGIONS[trip.to].name;
    }
    showArrival([r.id,trip?.from,trip?.to,scene.building,$('region-name').textContent].join('/'));
    for(const el of document.querySelectorAll('[data-tool]'))el.setAttribute('aria-pressed',String(el.dataset.tool===prefs.tool));
    $('balance').textContent=String(farm.coins);
    $('wallet').setAttribute('aria-label','보유 동전 '+farm.coins+'개 · '+(scene.outdoorKind?bookLabel:'씨앗 수첩')+' 열기');
    const goals=getJournalGoals(journal),active=goals.find(g=>g.status==='active'||g.status==='ready');
    $('objective').dataset.panel=active?'tasks':'projects';$('objective').querySelector('small').textContent=active?'정원 일지':'정원 계획';
    $('objective-title').textContent=active?(active.status==='ready'?'기록 보상 받기':active.title):'새 정원 계획 고르기';
    const hints={
      'first-seed':'씨앗 봉투로 빈 칸을 누르세요.',
      'first-water':'물뿌리개로 심은 칸을 누르세요.',
      'first-harvest':'바구니로 익은 작물을 누르세요.',
      'first-trip':'세계 지도에서 다른 정원을 고르세요.',
      'home-climate':'씨앗 수첩에서 잘 맞는 기후를 살펴보세요.',
      'early-cultivar':'씨앗 수첩에서 조생 품종을 고르세요.'
    };
    $('objective-hint').textContent=active?.status==='ready'?'일지를 열어 동전을 받으세요.':hints[active?.id]??'다음으로 가꿀 작물과 정원을 골라 보세요.';
    const varietyName=CROPS[prefs.cropId].varieties[prefs.varietyId].name;
    const seedStock=farm.seeds[prefs.cropId]+'알';
    const basketMode=basket.mode==='store'?'담아 두기':'바로 판매';
    $('pocket-seed').querySelector('b').textContent=varietyName;
    $('pocket-seed').querySelector('small').textContent=seedStock;
    $('pocket-basket').textContent=basketMode;
    $('pocket-seed').hidden=prefs.tool!=='plant';
    $('pocket-basket').hidden=prefs.tool!=='harvest';
    const carrying={plant:varietyName+' 씨앗 '+seedStock,water:'물뿌리개',harvest:'수확 바구니 · '+basketMode,inspect:'관찰 렌즈'};
    if($('carried').textContent!==carrying[prefs.tool])$('carried').textContent=carrying[prefs.tool];
  }
  if(cachedIcon!==c.weatherId){cachedIcon=c.weatherId;$('weather-icon').innerHTML=icon(weatherIcon[c.weatherId]);decorate($('weather-icon'));}
  if(prevDay!==c.day){prevDay=c.day;$('day').textContent=c.season+' '+c.seasonDay+'일 · '+c.year+'년차';}
  $('clock').textContent=String(c.hour).padStart(2,'0')+':'+String(c.minute).padStart(2,'0');
  $('weather').textContent=c.weather;$('temperature').textContent=c.temperature+'°C';
  $('register-glance').textContent=c.season+' '+c.seasonDay+'일 · '+$('clock').textContent;
  sound.environment(r.id,c.weatherId,c,trip,scene.indoor,scene.island,scene.mist);
  if(prefs.project&&!trip){
    const plan=projectAdvice(prefs.project,{produceStore,windowBasil,potatoes,oliveTerrace,oxField,farm,journal,prefs,cover,orchard,grafts,basket,archive,transplant,conservatory,paddy,potYard,fieldSigns,runners,seedTrays,mistGarden,volcanicGarden,travelPlants,scene});
    if(plan){
      const objective=$('objective');
      objective.dataset.panel=plan.focusName||prefs.project==='collection'&&scene.outdoorKind?'cultivars':'projects';
      if(plan.action==='herbarium')objective.dataset.panel='herbarium';
      objective.dataset.entry=plan.entry??'';
      objective.querySelector('small').textContent=plan.focusName?'추적하는 품종':'정원 계획 · '+plan.count+'/'+plan.total+plan.unit;
      $('objective-title').textContent=plan.action==='herbarium'?plan.button:plan.focusName??plan.name;
      $('objective-hint').textContent=plan.hint;
    }
  }
  const lesson=getFirstStep();
  scene.setFirstWalkStep(lesson);
  if(firstWalk.active&&lesson.phase!=='complete'){
    $('objective').dataset.panel='first-walk';$('objective').querySelector('small').textContent='첫 텃밭 길잡이';
    $('objective-title').textContent=lessonTitle(lesson.phase);
    $('objective-hint').textContent=lesson.canWork?'표시한 밭을 누르거나 옆에서 행동하세요.':lesson.text;
  }else if(!prefs.project&&lesson.phase==='complete'&&lesson.plantName&&!farm.plantCare?.log.length&&
      firstWalkLocal()&&scene.nearBedCell(firstWalk.b,firstWalk.c)){
    $('objective').dataset.panel='first-walk';$('objective').querySelector('small').textContent='첫 텃밭 길잡이';
    $('objective-title').textContent=lesson.plantName+' 확대 돌보기';$('objective-hint').textContent='새로 심은 포기의 흙과 뿌리를 살펴보세요.';
  }else if(!prefs.project&&firstWalk.phase==='off'&&farm.regionId==='meadow'&&!journal.actions.plant&&!journal.actions.water&&!Object.values(farm.harvests).some(Boolean)){
    $('objective').dataset.panel='first-walk';$('objective').querySelector('small').textContent='첫 텃밭 길잡이';
    $('objective-title').textContent='첫 포기 함께 가꾸기';$('objective-hint').textContent='한 칸에서 수확하고 다시 심어 보세요.';
  }
  $('objective').title=$('objective-title').textContent;
  if(target)targetText(target);else shortcut?.refresh();
}
function firstWalkLocal(){return farm.regionId==='meadow'&&!scene?.building&&!scene?.trail;}
function getFirstStep(){
  const step=firstWalkStep(firstWalk,farm,prefs,cover);
  if(!firstWalkLocal()&&firstWalk.active&&step.phase!=='complete')return {...step,phase:'away',tool:null,canWork:false,text:'이슬골의 야외 텃밭으로 돌아가면 이어서 돌볼 수 있어요.'};
  return step;
}
function lessonTitle(phase){
  return {harvest:'익은 포기 수확하기',plant:'같은 자리에 씨앗 심기',water:'새 포기의 첫물 확인',blocked:'밭 상태 살펴보기',away:'이슬골에서 이어가기'}[phase]??'첫 텃밭 길잡이';
}
function walkLesson(close){
  const step=getFirstStep();
  if(!step.canWork){toast(step.text);return;}
  close();setTool(step.tool);
  if(scene.walkBedCell(step.b,step.c,()=>toast('표시한 칸을 누르거나 바로 옆에서 행동 버튼을 누르세요.')))toast(step.text);
}
function firstWalkAction(cmd,close,render){
  if(cmd==='first-walk-go'){walkLesson(close);return;}
  if(cmd==='first-walk-pause'){pauseFirstWalk(firstWalk);save();refreshHud(true);render();return;}
  if(!firstWalkLocal()){toast('이슬골 야외 텃밭에서 시작할 수 있어요.');return;}
  const result=beginFirstWalk(firstWalk,farm,prefs,scene.position(),cover,cmd==='first-walk-restart');
  if(!result.ok){toast(result.message);return;}
  save();refreshHud(true);
  if(getFirstStep().canWork)walkLesson(close);else render();
}
function visitTrialPlot(record,inspect){
  if(scene.sailing||scene.trail||scene.outdoorKind)return;
  if(scene.indoor)scene.leaveRoom();
  if(farm.regionId!==record.regionId)changeRegion(record.regionId);
  if(farm.regionId!==record.regionId)return;
  scene.walkBedCell(record.b,record.c,()=>{if(inspect)panels.open('bed',null,{b:record.b,c:record.c,bedSection:'plants'});});
}
function prepTrial(kind,b,c){return prepareTrialWork(trial,farm,{kind,regionId:farm.regionId,b,c});}
function setTool(tool){
  if(scene.trail||scene.outdoorKind&&tool!=='inspect')return;
  prefs.tool=tool;scene.setTool(tool,prefs.cropId);refreshHud(true);save();
}
function perform(b,c,choice={}){
  const kind=choice.tool??prefs.tool;
  if(kind!==prefs.tool)return {ok:false,message:'도구를 바꿔 밭 작업을 취소했어요.'};
  if(coverBlocksPlanting(cover,farm.regionId,b)){
    const row=getCoverBeds(cover,farm)[b];
    if(kind!=='water'&&kind!=='harvest'){
      panels.open('cover',null,{b});return {ok:false,message:'이 밭에서 풋거름이 자라고 있어요.'};
    }
    const result=kind==='water'?waterCoverCrop(cover,farm,b,row.revision):turnCoverCrop(cover,farm,b,row.revision);
    if(result.ok){scene.coverWork(kind==='water'?'cover-water':'cover-turn',b,null,row.species);scene.syncPlants();sound.action(kind==='water'?'water':'turn','cover');save();refreshHud(true);}
    toast(result.message);return result;
  }
  if(kind==='inspect'){
    if(!care.open({kind:'bed',regionId:farm.regionId,bed:b,cell:c})){
      scene.work('inspect',b,c);panels.open('bed',null,{b,c});
    }
    return {ok:true};
  }
  const before=farm.regions[farm.regionId].beds[b][c];
  const cropId=kind==='plant'?(choice.cropId??prefs.cropId):before.cropId;
  const varietyId=kind==='plant'?(choice.varietyId??prefs.varietyId):before.varietyId;
  const ticket=prepTrial(kind,b,c);
  const result=kind==='plant'?plant(farm,b,c,cropId,varietyId):kind==='water'?water(farm,b,c,choice.amountMl??'recommended'):gatherBed(basket,borders,farm,b,c);
  if(result.ok){
    recordTrialWork(trial,farm,ticket,result);
    if(kind==='harvest'){
      if(cropId==='strawberry')syncRunnerMother(runners,farm,farm.regionId,b);
      recordGardenHarvest(home,farm.regionId);
      const adaptation=finishTransplantHarvest(transplant,farm,b,c,cropId,varietyId);
      if(adaptation&&adaptation.originRegion!==adaptation.destinationRegion)result.message+=' · '+REGIONS[adaptation.originRegion].name+'에서 온 포기의 적응 재배를 기록했어요.';
    }
    recordGardenAction(journal,{type:kind,regionId:farm.regionId,cropId,varietyId});
    if(kind==='water'){
      const name=before.cropId?fieldCultivar(before).name:'빈 흙';
      result.message=(b+1)+'번 상자 '+(c+1)+'번 칸 · '+name+' · '+result.message;
    }
    scene.work(kind,b,c,cropId,varietyId);scene.syncPlants();sound.action(kind);
    if(recordFirstWalkWork(firstWalk,farm,{kind,b,c,cropId,varietyId,regionId:farm.regionId},result)){
      const next=getFirstStep();
      if(next.canWork&&!scene.workingOrder){prefs.tool=next.tool;scene.setTool(next.tool,prefs.cropId);}
      result.message+=' · '+(next.phase==='complete'?'첫 밭일을 마쳤어요.':next.canWork?lessonTitle(next.phase):next.text);
    }
    save();refreshHud(true);
  }else if(kind==='water'&&result.waterCheck&&recordFirstWalkWork(firstWalk,farm,{kind,b,c,cropId,varietyId,regionId:farm.regionId},result)){
    result.message+=' · 첫 밭일을 마쳤어요.';save();refreshHud(true);
  }
  toast(result.message);return result;
}
function inspectBed(){
  if(care.open(nearbyCare()?.address))return;
  const crop=scene.localCultivar;
  if(crop)panels.open('cultivars',null,{id:crop.cropId+'/'+crop.varietyId,returnTo:'garden'});
  else if(scene.target)panels.open('bed',null,scene.target);else if(scene.place)visit(scene.place);
}
function visit(mark){
  if(!mark || (scene.place?.id!==mark.id&&!(mark.id==='keeper'&&scene.nearbyKeeper)))return;
  if(scene.mist){
    const page=mark.id.startsWith('mist-bed-')?'mist-bed':{'mist-entry':'mist-entry','mist-lookout':'mist-lookout','mist-drain':'mist-drain'}[mark.id];
    if(page)panels.open(page,null,mark);return;
  }
  if(scene.island){
    const page=mark.id.startsWith('isle-pit-')?'island-pit':{'isle-dock':'island-dock','isle-net':'island-net','isle-lookout':'island-lookout'}[mark.id];
    if(page)panels.open(page,null,mark);return;
  }
  if(scene.indoor){
    if(mark.id==='cottage-door'||mark.id==='hall-door'){scene.leaveRoom();return;}
    if(scene.building==='conservatory'){
      const wing=mark.id.slice(5);
      if(Object.hasOwn(REGIONS,wing))panels.open('hall-wing',null,{wing});return;
    }
    const panel={'cottage-bed':'cottage-rest','cottage-shelf':'archive','cottage-basil':'window-basil','cottage-desk':'book','cottage-exhibit':'cottage-exhibit','cottage-case':'cottage-case'}[mark.id];
    if(panel)panels.open(panel);return;
  }
  if(scene.trail){
    if(mark.id==='trail-return'||mark.id==='trail-arrive')finishTrail(mark.regionId);
    if(mark.id==='trail-sample')panels.open('trail-sample');
    return;
  }
  if(mark.id==='keeper'){
    visitPlace(field,farm.regionId,'keeper');save();scene.beginKeeperTalk();panels.open('keeper',null,mark);return;
  }
  if(mark.id==='potYard'||Number.isInteger(mark.potId)){
    if(mark.id==='potYard'&&visitPlace(field,farm.regionId,mark.id))save();
    panels.open('pot-yard',null,mark);return;
  }
  if(mark.siteId){panels.open('fixtures',null,mark);return;}
  visitPlace(field,farm.regionId,mark.id);save();
  if(mark.id==='rainGarden'){scene.faceRainGarden();panels.open('rain-garden',null,mark);return;}
  if(mark.id==='oxField'){scene.faceOxField();panels.open('ox-field',null,mark);return;}
  if(mark.id==='oliveTerrace'){scene.faceOliveTerrace();panels.open('olive-terrace',null,mark);return;}
  if(Number.isInteger(mark.potatoIndex)){scene.facePotatoRidge(mark.potatoIndex);panels.open('potato-field',null,mark);return;}
  if(Number.isInteger(mark.paddyIndex)){if(mark.id==='riceAnnex')scene.facePaddyAnnex();panels.open('rice-paddy',null,mark);return;}
  panels.open(mark.id==='orchard'?'orchard':'place',null,mark);
}
function walkToMist(onArrival=visit){
  if(scene.trail||scene.outdoorKind)return;
  if(scene.indoor)scene.leaveRoom();
  if(farm.regionId!=='meadow')changeRegion('meadow');
  const door=scene.landmarks.find(m=>m.id==='springNursery');
  scene.navigate(door,()=>{if(scene.place?.id==='springNursery')onArrival(scene.place);});
}
async function enterMist(restoring=false,signal){
  const atEntrance=()=>!signal?.aborted&&farm.regionId==='meadow'&&!scene.building&&!scene.trail&&(restoring||scene.place?.id==='springNursery');
  if(roomOpening||!atEntrance())return;
  roomOpening=true;
  try{
    const {createMistRoom}=await import('./mist-room.js');
    if(!atEntrance())return;
    panels.close();
    let arrival;
    if(!scene.enterRoom(createMistRoom,restoring?saved?.extensions?.mistVisit?.position:null,()=>{
      if(!mistGarden.visiting)arrival=enterMistGarden(mistGarden,farm);
      conditions=activeClimate(farm.regionId,'mist');
    }))return;
    refreshHud(true);redrawMini();save();
    if(arrival)toast(arrival.message);
    return true;
  }catch(error){console.error('비안개숲 열기 실패',error);toast('숲길을 열 수 없어요. 모종원에서 다시 시도해 주세요.');}
  finally{roomOpening=false;}
}
async function sailToIsland(restoring=false,signal){
  const atDock=()=>!signal?.aborted&&farm.regionId==='coast'&&!scene.building&&!scene.trail&&(restoring||scene.place?.id==='tideLanding');
  if(roomOpening||!atDock())return;
  roomOpening=true;
  try{
    const [{createVolcanicIsland},ferry]=await Promise.all([import('./volcanic-island.js'),restoring?null:import('./ferry-passage.js')]);
    if(!atDock())return;
    panels.close();
    if(ferry){gamepad?.reset();if(!await scene.playFerry(ferry.createFerryPassage,'coast',conditions,$('game'))||!atDock())return;}
    let arrival;
    if(!scene.enterRoom(createVolcanicIsland,restoring?saved?.extensions?.islandVisit?.position:null,()=>{
      if(!volcanicGarden.visiting)arrival=enterVolcanicGarden(volcanicGarden,farm);
      conditions=activeClimate(farm.regionId,'island');
    }))return;
    refreshHud(true);redrawMini();save();
    if(arrival)toast(arrival.message);
    return true;
  }catch(error){console.error('검은모래섬 열기 실패',error);toast('섬을 열 수 없어요. 선착장에서 다시 시도해 주세요.');}
  finally{roomOpening=false;}
}
async function sailHome(signal){
  const atDock=()=>!signal?.aborted&&scene.island&&scene.place?.id==='isle-dock';
  if(roomOpening||!atDock())return;
  roomOpening=true;
  try{
    const {createFerryPassage}=await import('./ferry-passage.js');
    if(!atDock())return;
    gamepad?.reset();
    if(await scene.playFerry(createFerryPassage,'island',conditions,$('game'))&&atDock())return scene.leaveRoom();
  }catch(error){console.error('도선 귀항 실패',error);toast('배를 준비하지 못했어요. 선창에서 다시 시도해 주세요.');}
  finally{roomOpening=false;}
}
function walkToFerry(onArrival=visit){
  if(scene.trail||scene.outdoorKind)return;
  if(scene.indoor)scene.leaveRoom();
  if(farm.regionId!=='coast')changeRegion('coast');
  const pier=scene.landmarks.find(m=>m.id==='tideLanding');
  scene.navigate(pier,()=>{if(scene.place?.id==='tideLanding')onArrival(scene.place);});
}
function walkToNativeWork(place,station){
  if(place==='mist'){
    walkToMist(async()=>{if(await enterMist())scene.walkRoom(station,true);});
  }else if(place==='island'){
    walkToFerry(async()=>{if(await sailToIsland())scene.walkRoom(station,true);});
  }
}
async function enterBuilding(kind,restored=null,signal){
  const hall=kind==='conservatory',door=hall?'stoneGate':'cottage';
  if(signal?.aborted||roomOpening||scene.building||scene.trail||(hall&&farm.regionId!=='highland')||(!restored&&scene.place?.id!==door))return;
  const region=farm.regionId;roomOpening=true;
  try{
    const factory=hall?(await import('./conservatory-3d.js')).createConservatory:(await import('./cottage-room.js')).createCottageRoom;
    if(signal?.aborted||farm.regionId!==region||scene.trail||scene.building||(!restored&&scene.place?.id!==door))return;
    panels.close();
    if(scene.enterRoom(factory,restored)){refreshHud(true);save();return true;}
  }catch(error){console.error('실내 열기 실패',error);toast('실내를 열 수 없어요. 문 앞에서 다시 시도해 주세요.');}
  finally{roomOpening=false;}
}
function goConservatory(wing){
  const arrive=()=>{if(Object.hasOwn(REGIONS,wing))scene.walkRoom('hall-'+wing,true);else panels.open('hall-guide');};
  if(scene.building==='conservatory'){arrive();return;}
  if(farm.regionId!=='highland')changeRegion('highland');
  const gate=scene.landmarks.find(p=>p.id==='stoneGate');
  scene.navigate(gate,async()=>{if(await enterBuilding('conservatory'))arrive();});
}
function goShelf(onArrival=true,station='cottage-shelf'){
  if(scene.trail||scene.outdoorKind)return;
  if(scene.indoor&&scene.building!=='cottage')scene.leaveRoom();
  if(scene.building==='cottage'){scene.walkRoom(station,onArrival);return;}
  const cottage=scene.landmarks.find(p=>p.id==='cottage');
  scene.navigate(cottage,async()=>{
    if(await enterBuilding('cottage'))scene.walkRoom(station,onArrival);
  });
}
function goTravelCase(id){
  if(scene.trail||scene.outdoorKind||!Object.hasOwn(REGIONS,id))return;
  if(scene.building==='cottage'&&farm.regionId===id){scene.walkRoom('cottage-case',true);return;}
  if(scene.indoor)scene.leaveRoom();
  if(id!==farm.regionId)changeRegion(id);
  const cottage=scene.landmarks.find(p=>p.id==='cottage');
  scene.navigate(cottage,async()=>{if(await enterBuilding('cottage'))scene.walkRoom('cottage-case',true);});
}
let lastMini=null;
function redrawMini(force=true){
  if(scene.indoor){lastMini=null;return;}
  const canvas=$('mini');
  if(!canvas.closest('details').open)return;
  const position=scene.position(),trip=scene.trail,keeper=scene.keeper;
  const scope=scene.outdoorKind??(trip?trip.from+'/'+trip.to:farm.regionId);
  const riceLand=farm.regionId==='meadow'?paddy.annex.phase:null;
  const kx=keeper?.visible?keeper.x:null,kz=keeper?.visible?keeper.z:null;
  if(!force&&lastMini&&scope===lastMini.scope&&riceLand===lastMini.riceLand&&canvas.width===lastMini.w&&canvas.height===lastMini.h&&
    position.x===lastMini.x&&position.z===lastMini.z&&position.angle===lastMini.angle&&kx===lastMini.kx&&kz===lastMini.kz)return;
  lastMini={scope,riceLand,w:canvas.width,h:canvas.height,x:position.x,z:position.z,angle:position.angle,kx,kz};
  if(scene.mist)drawMistMap(canvas,position,true);
  else if(scene.island)drawIslandMap(canvas,position,true);
  else if(trip)drawTrailAtlas(canvas,trip,position,true);
  else drawMap(canvas,farm.regionId,scene.landmarks,position,{mini:true,keeper,ownsPotatoAnnex:potatoes.ownsAnnex,paddyLand:paddy.annex.phase});
}
function enterTrail(from,to,factory,restored=null){
  positions[from]=scene.position();
  if(!scene.beginTrail(from,to,factory,restored))return false;
  conditions=activeClimate(scene.climateRegion(),scene.outdoorKind);target=null;
  refreshHud(true);redrawMini();save();
  if(!restored)toast(trailBetween(from,to).name+'에 들어섰어요.');
  return true;
}
async function walkWorldLeg(step,signal){
  if(signal.aborted)return false;
  if(['room-exit','room-enter','find-plant'].includes(step.kind))return walkCultivarLeg(step,signal,scene,enterBuilding);
  if(step.kind==='trail'){
    if(farm.regionId!==step.from||scene.building||scene.trail)return false;
    const {createTrailWorld}=await import('./trail-world.js');
    if(!await waitForWorldWalk(signal,done=>scene.approachTrail(done)))return false;
    if(signal.aborted||scene.building||scene.trail||farm.regionId!==step.from||scene.place?.id!=='bridge')return false;
    if(!enterTrail(step.from,step.to,createTrailWorld))return false;
    if(!await waitForWorldWalk(signal,done=>scene.followTrail(false,false,done)))return false;
    if(signal.aborted||scene.trail?.to!==step.to||scene.place?.id!=='trail-arrive')return false;
    finishTrail(step.to);return farm.regionId===step.to&&!scene.trail;
  }
  const gate=OUTDOOR_GATEWAYS[step.site];
  if(farm.regionId!==gate.home)return false;
  if(step.kind==='leave'){
    if(scene.outdoorKind!==step.site||!await waitForWorldWalk(signal,done=>scene.walkRoom(gate.exit,done)))return false;
    if(signal.aborted||scene.outdoorKind!==step.site||scene.place?.id!==gate.exit)return false;
    return step.site==='island'?sailHome(signal):scene.leaveRoom();
  }
  if(scene.building||scene.trail)return false;
  const point=scene.landmarks.find(mark=>mark.id===gate.entrance);
  if(!await waitForWorldWalk(signal,done=>scene.navigate(point,done)))return false;
  if(signal.aborted||scene.building||scene.trail||scene.place?.id!==gate.entrance)return false;
  return step.site==='island'?sailToIsland(false,signal):enterMist(false,signal);
}
async function travelFromOutdoor(id){
  if(!scene.outdoorKind||scene.sailing||roomOpening)return;
  try{await worldJourney.start(scene.outdoorKind,id);}
  catch(error){console.error('세계 지도 길 안내 실패',error);toast('길을 연결할 수 없어요. 지도에서 목적지를 다시 골라 주세요.');}
}
async function goExchangeKeeper(){
  if(scene.sailing||scene.trail||roomOpening)return;
  const from=scene.outdoorKind;
  if(from){
    try{
      if(!await worldJourney.start(from,OUTDOOR_GATEWAYS[from].home))return;
    }catch(error){console.error('정원지기 길 안내 실패',error);toast('본토로 가는 길을 다시 골라 주세요.');return;}
  }
  if(scene.indoor)scene.leaveRoom();
  scene.goKeeper();
}
async function visitCultivarSite(site,stillPlanted,onArrival){
  if(scene.trail||scene.sailing||roomOpening)return;
  const from=scene.outdoorKind??farm.regionId;
  const steps=cultivarWalkSteps(from,scene.building,site);
  try{
    if(!await worldJourney.follow(site.regionId,steps))return;
    if(!stillPlanted()){toast('이 자리의 포기가 바뀌었어요. 품종 도감에서 다시 확인해 주세요.');return;}
    if(onArrival){onArrival();return;}
    if(site.kind==='bed'||site.kind==='runner')panels.open(site.kind,null,{b:site.bed,c:site.cell});
    else if(site.kind==='tray')panels.open('seed-trays');
    else if(site.kind==='basil')panels.open('window-basil',null,{basilSlot:site.slot});
    else if(site.station==='oxField')visit({...scene.place,oxRow:site.oxRow});
    else visit(scene.place);
  }catch(error){
    console.error('품종 재배지 길 안내 실패',error);toast('이 포기로 가는 길을 찾지 못했어요. 도감에서 다시 골라 주세요.');
  }
}
function stillAtCareSite(site){
  const revision=careOccupantRevision(site.plant);
  return ()=>{
    const now=resolveCareSite(careContext,site.address);
    return now?.plant===site.plant&&careOccupantRevision(now.plant)===revision&&now.cropId===site.cropId&&now.varietyId===site.varietyId;
  };
}
function visitCareWorkbench(row,station=null,inspection=null){
  const site=resolveCareSite(careContext,row.address),group=site&&careRevisitGroup(careContext,{targets:[site.key]});
  if(!group){toast('이 포기의 작업대를 찾을 수 없습니다.');return;}
  if(station==='greenhouse'){
    const a=site.address,c=a.kind==='border'?borderApproachCell(a.crown):a.cell;
    void visitCultivarSite(group.destination,stillAtCareSite(site),()=>panels.open('bed',null,
      {b:a.bed,c,greenhouseReturn:{address:a,...inspection}}));
    return;
  }
  if(station==='mist-drain'||station==='isle-net'){
    const page=station==='isle-net'?'island-net':'mist-drain',unchanged=stillAtCareSite(site);
    const returnToPlant=()=>visitCultivarSite(group.destination,unchanged,()=>{
      if(!care.open(site.address,inspection.group,inspection))toast('식물 곁에서 확대 돌보기를 다시 열어 주세요.');
    });
    void visitCultivarSite({...group.destination,station},unchanged,()=>panels.open(page,null,{...scene.place,returnToPlant}));
    return;
  }
  void visitCultivarSite(group.destination,stillAtCareSite(site));
}
function revisitCare(row,reading=null){
  const group=careRevisitGroup(careContext,row);
  if(!group){toast('이 자리에 다시 돌볼 포기가 남지 않았어요.');return;}
  const {destination}=group,anchor=resolveCareSite(careContext,destination);
  void visitCultivarSite(destination,stillAtCareSite(anchor),()=>{
    const updated=careRevisitGroup(careContext,row);
    if(!updated||!care.open(destination,updated.addresses,reading))toast('포기 가까이에서 다시 확대해 주세요.');
  });
}
async function departOnFoot(to,restored=null){
  const from=farm.regionId;
  if(scene.trail || !trailBetween(from,to))return;
  try{
    const {createTrailWorld}=await import('./trail-world.js');
    if(scene.trail || farm.regionId!==from)return;
    const enter=()=>{
      if(scene.trail || farm.regionId!==from)return;
      enterTrail(from,to,createTrailWorld,restored);
    };
    if(restored)enter();
    else{toast('개울 건널목을 지나 '+REGIONS[to].name+'으로 출발해요.');scene.approachTrail(enter);}
  }catch(error){console.error('산책길 읽기 실패',error);toast('산책길을 열 수 없어요. 지도를 다시 열어 주세요.');}
}
function finishTrail(id){
  if(!scene.trail || (id!==scene.trail.from && id!==scene.trail.to))return;
  if(id!==farm.regionId){
    const result=travel(farm,id);if(!result.ok){toast(result.message);return;}
    recordWalkedTrail(transplant,scene.trail.from,id);
    recordGardenAction(journal,{type:'travel',regionId:id});
  }
  const bridge={x:BRIDGE_X,z:riverZ(BRIDGE_X),angle:0,yaw:.55,pitch:positions[id]?.pitch,distance:positions[id]?.distance};
  target=null;conditions=activeClimate();scene.switchRegion(farm,bridge);
  refreshHud(true);redrawMini();save();toast(REGIONS[id].name+' 개울 건널목에 도착했어요.');
}
function changeRegion(id){
  if(scene.trail||scene.outdoorKind||id===farm.regionId)return;
  scene.leaveRoom();
  positions[farm.regionId]=scene.position();
  const result=travel(farm,id);if(!result.ok){toast(result.message);return;}
  recordGardenAction(journal,{type:'travel',regionId:id});
  target=null;conditions=activeClimate();scene.switchRegion(farm,positions[id]);panels.close();refreshHud(true);save();toast(REGIONS[id].name+'에 도착했어요.');
}
function photoSite(){
  const trip=scene.trail;
  if(trip)return {kind:'trail',from:trip.from,to:trip.to,regionId:scene.climateRegion()};
  return {kind:scene.building??'garden',regionId:farm.regionId};
}
async function addPhotoToAlbum(frame){
  const c=activeClimate(scene.climateRegion(),scene.outdoorKind);
  const details={...frame,site:photoSite(),pose:scene.photoPose(),framing:scene.photoFraming(),day:c.day,year:c.year,seasonId:c.seasonId,
    seasonDay:c.seasonDay,hour:c.hour,minute:c.minute,weatherId:c.weatherId,temperature:c.temperature};
  if(photoAlbum.readOnly)return addGardenPhoto(photoAlbum,details,photoAlbum.revision);
  const previous=photoAlbum.revision;
  const next={...photoAlbum,entries:[...photoAlbum.entries]};
  const added=addGardenPhoto(next,details,next.revision);
  if(!added.ok)return added;
  return saveUI.savePhoto(()=>{
    const candidate=snapshot();candidate.extensions.photoAlbum=next;return candidate;
  },()=>{
    if(photoAlbum.revision!==previous)return {ok:false,message:'사진일지가 바뀌었어요. 다시 촬영해 주세요.'};
    photoAlbum.entries=next.entries;photoAlbum.revision=next.revision;
    return added;
  });
}
function canRevisitPhoto(entry){
  const current=photoSite(),site=entry.site,name=REGIONS[site.regionId].name;
  if(samePhotoSite(site,current))return scene.canWalkPhotoSpot(entry.pose)?{ok:true,message:''}:
    {ok:false,message:'지금 그 자리를 가구나 울타리가 막고 있어요. 자리를 비우면 다시 촬영할 수 있어요.'};
  if(site.kind==='garden'&&current.kind==='garden')return {ok:true,message:name+'으로 이동해 촬영 자리까지 걸어요.'};
  const direction=site.kind==='mist'?'이슬골 샘가 모종원에서 비안개숲으로 내려가세요.':site.kind==='island'?'파도곶 조수 선착장에서 배로 검은모래섬에 건너가세요.':
    site.kind==='trail'?trailBetween(site.from,site.to).name+' 산책길에 들어가세요.':
    site.kind==='conservatory'?'구름재의 돌문을 통과해 세 바람 식물원으로 들어가세요.':
    site.kind==='cottage'?name+'의 오두막에 들어가세요.':name+'의 야외 정원으로 가세요.';
  return {ok:false,message:direction+' 그곳에서 같은 자리를 다시 찾을 수 있어요.'};
}
function revisitPhoto(entry){
  const allow=canRevisitPhoto(entry);if(!allow.ok){toast(allow.message);return;}
  if(!samePhotoSite(entry.site,photoSite()))changeRegion(entry.site.regionId);
  if(!samePhotoSite(entry.site,photoSite()))return;
  const reached=()=>{if(samePhotoSite(entry.site,photoSite()))void openPhoto(entry);};
  if(!scene.walkPhotoSpot(entry.pose,reached))toast('촬영 자리까지 가는 길이 막혔어요.');
}
async function openPhoto(preset=null,returnFocus=null){
  if(graphicsLost||photoOpening||photo?.showing||lens?.showing||care?.showing)return;
  wildlifeLens?.close();photoOpening=true;
  try{
    if(!photo){
      const {setupWorldPhoto}=await import('./world-photo.js');
      photo=setupWorldPhoto({scene,notify:toast,addToAlbum:addPhotoToAlbum,photoAlbum,
        openAlbum(){panels.open('photos',document.querySelector('#hud nav [data-panel="book"]'));},
        openSave(){panels.open('garden-save',document.querySelector('#hud nav [data-panel="book"]'));},
        caption(){
          const trip=scene.trail;
          const region=prefs.gardenNames[farm.regionId]??REGIONS[farm.regionId].name;
          const title=trip?trailBetween(trip.from,trip.to).name:scene.mist?'비안개숲':scene.island?'검은모래섬':scene.building==='conservatory'?'세 바람 식물원':scene.indoor?region+' 오두막':region;
          const detail=conditions.year+'년차 '+conditions.season+' '+conditions.seasonDay+'일 · '+conditions.weather+' · '+$('clock').textContent;
          return {title,detail};
        },
        onClose(){
          scene.endPhoto();scene.pause(graphicsLost||panels.showing);$('hud').hidden=false;$('game').classList.remove('taking-photo');previous=0;
        }
      });
    }
    if(graphicsLost)return;
    panels.close();scene.pause(true);scene.beginPhoto();$('hud').hidden=true;$('game').classList.add('taking-photo');
    if(preset?.pose)scene.photoReframe(preset.pose,preset.framing,preset.ratio);
    photo.open(preset,returnFocus);
  }catch(error){
    $('hud').hidden=false;$('game').classList.remove('taking-photo');scene.endPhoto();scene.pause(graphicsLost||panels.showing);
    console.error('풍경 카메라 열기 실패',error);toast('풍경 카메라를 열 수 없어요.');
  }finally{photoOpening=false;}
}
function watchGraphics(){
  const view=$('view'),notice=$('graphics-recovery'),retry=$('graphics-reload');
  const message=$('graphics-message'),waitingMessage=message.textContent;
  let delayedButton;
  view.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    graphicsLost=true;worldCare?.cancel();care?.close();wildlifeLens?.close();placer?.close();
    if(photo?.showing)photo.close();
    scene.pause(true);
    previous=0;
    save();
    message.textContent=waitingMessage;
    retry.hidden=true;
    if(!notice.open)notice.showModal();
    $('graphics-title').focus({preventScroll:true});
    clearTimeout(delayedButton);
    delayedButton=setTimeout(()=>{retry.hidden=false;},6500);
  });
  view.addEventListener('webglcontextrestored',()=>{
    clearTimeout(delayedButton);
    // A restored canvas can still refuse the game's replacement renderer.
    if(!scene.graphicsAvailable){
      message.textContent='그래픽을 다시 연결하지 못했어요. 정원 다시 열기를 누르면 마지막 저장에서 이어집니다.';
      retry.hidden=false;return;
    }
    if(notice.open)notice.close();
    previous=0;graphicsLost=false;
    scene.pause(Boolean(panels.showing||fenceEditor?.showing||lens?.showing));
    scene.redraw();
  });
  notice.addEventListener('cancel',event=>event.preventDefault());
  notice.addEventListener('keydown',event=>event.stopPropagation());
  retry.addEventListener('click',()=>location.reload());
}
function controllerAction(kind){
  if(kind==='back'){
    const menu=document.querySelector('.hud-utilities[open]');
    if(menu){
      menu.open=false;
      menu.querySelector('summary').focus({preventScroll:true});
      return true;
    }
    if(!$('garden-facts').hidden&&!document.querySelector('dialog[open]')){
      $('register-toggle').click();return true;
    }
  }
  if(worldCare?.active){
    if(kind==='back'||kind==='careGroup')worldCare.cancel();
    else if(kind==='interact')worldCare.confirm();
    return;
  }
  if(care?.showing){if(kind==='back')care.close();return;}
  if(graphicsLost||scene.sailing||panels.showing||photo?.showing||lens?.showing)return;
  if(worldJourney.cancel()&&kind==='back')return true;
  if(kind==='wildlife'){
    if(wildlifeLens?.showing)wildlifeLens.close();
    else wildlifeLens?.open();
    return;
  }
  if(kind==='back'&&wildlifeLens?.showing){wildlifeLens.close();return true;}
  if(wildlifeLens?.showing&&['interact','inspect'].includes(kind)){wildlifeLens.record();return;}
  if(['seeds','book','map','options'].includes(kind)){panels.open(kind);return;}
  if(kind==='careGroup'){if(!wildlifeLens?.showing)worldCare?.begin();return;}
  if(kind==='quick'){if(!wildlifeLens?.showing)shortcut.use();return;}
  if(kind==='interact'){scene.interact();return;}
  if(kind==='inspect'){inspectBed();return;}
  if(kind==='talk'){if(scene.nearbyKeeper)visit(scene.nearbyKeeper);return;}
  if(kind==='toolNext'||kind==='toolPrev'){
    const tools=['plant','water','harvest','inspect'];
    setTool(tools[(tools.indexOf(prefs.tool)+(kind==='toolNext'?1:3))%tools.length]);
  }
}
function setupInput(){
  const register=$('register-toggle'),registerCard=register.closest('.hud-register');
  const facts=$('garden-facts');
  function foldRegister(folded){
    facts.hidden=folded;
    registerCard.toggleAttribute('data-folded',folded);
    register.setAttribute('aria-expanded',String(!folded));
    register.setAttribute('aria-describedby',folded?'register-glance':'climate');
    register.title=folded?'정원 정보 열기':'정원 정보 닫기';
    $('register-command').textContent=register.title;
  }
  const utilities=document.querySelector('.hud-utilities');
  const utilitiesToggle=utilities.querySelector('summary');
  utilities.addEventListener('toggle',()=>{
    if(utilities.open){foldRegister(true);redrawMini();}
  });
  registerCard.addEventListener('focusout',event=>{
    if(!facts.hidden&&event.relatedTarget&&!registerCard.contains(event.relatedTarget))foldRegister(true);
  });
  document.addEventListener('pointerdown',event=>{
    if(utilities.open&&!utilities.contains(event.target))utilities.open=false;
    if(!facts.hidden&&!registerCard.contains(event.target))foldRegister(true);
  });
  utilities.addEventListener('focusout',event=>{
    if(event.relatedTarget&&!utilities.contains(event.relatedTarget))utilities.open=false;
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||document.querySelector('dialog[open]'))return;
    if(utilities.open){
      event.preventDefault();event.stopImmediatePropagation();
      utilities.open=false;
      utilitiesToggle.focus({preventScroll:true});
    }else if(!facts.hidden){
      event.preventDefault();event.stopImmediatePropagation();
      foldRegister(true);register.focus({preventScroll:true});
    }
  },true);
  document.addEventListener('input',e=>{
    if(e.target.id==='garden-volume'){
      prefs.volume=Number(e.target.value)/100;sound.setVolume(prefs.volume);$('volume-value').textContent=e.target.value+'%';
    }
  });
  document.addEventListener('change',e=>{if(e.target.id==='garden-volume')save();});
  document.addEventListener('click',async e=>{
    if(scene.sailing||care?.showing||worldCare?.active)return;
    const el=e.target.closest('button');if(!el)return;
    const {panel,tool,cmd,id}=el.dataset;
    if(el===register){
      const folded=register.getAttribute('aria-expanded')==='true';
      if(utilities.open)utilities.open=false;
      foldRegister(folded);
      register.focus({preventScroll:true});
      return;
    }
    if(panel!=='local-weather'&&!panels.readingWeather&&worldJourney.cancel()&&cmd==='cancel-journey')return;
    if(panel){
      const view=panel==='herbarium'?{from:'garden'}:panel==='cultivars'&&el.dataset.entry?{id:el.dataset.entry}:undefined;
      const fromUtilities=utilities.contains(el);
      const fromRegister=facts.contains(el);
      if(utilities.open)utilities.open=false;
      if(!facts.hidden)foldRegister(true);
      panels.open(panel,fromUtilities?utilitiesToggle:fromRegister?register:el,view);return;
    }
    if(tool){setTool(tool);return;}
    if(el.id==='quick-work'){shortcut.use();return;}
    if(el.id==='speak'){visit(scene.nearbyKeeper);return;}
    if(el.id==='inspect'){inspectBed();return;}
    if(el.id==='interact'){if(wildlifeLens?.showing)wildlifeLens.record();else scene.interact();return;}
    if(!cmd||panels.handle(cmd,id))return;
    if(['export-file','import-confirm','import-cancel','restore-backup','reload-file','preview-harvest'].includes(cmd)){await saveUI.command(cmd);return;}
    if(cmd==='cancel-order'){scene.cancelOrder();return;}
    if(cmd==='audio'){
      try{await sound.toggle();}
      catch{toast('이 브라우저에서 소리를 시작할 수 없어요.');}
      const on=sound.enabled,hudButton=$('hud').querySelector('[data-cmd="audio"]');
      hudButton.innerHTML=icon(on?'volume-2':'volume-x');hudButton.title=on?'환경음 끄기':'환경음 켜기';
      hudButton.setAttribute('aria-label',hudButton.title);decorate(hudButton);
      const soundSwitch=$('garden-sound');
      if(soundSwitch){
        soundSwitch.setAttribute('aria-checked',String(on));
        soundSwitch.querySelector('span').textContent=on?'켜짐':'꺼짐';
        if(on)sound.tick(performance.now()/1000,scene.position,paddy.plots);
      }
      return;
    }
    if(cmd==='photo-open'){
      const fromMenu=utilities.contains(el);
      if(fromMenu){utilities.open=false;utilitiesToggle.focus({preventScroll:true});}
      void openPhoto(null,fromMenu?utilitiesToggle:null);return;
    }
    if(cmd==='enter-mist'){void enterMist();return;}
    if(cmd==='sail-island'){void sailToIsland();return;}
    if(cmd==='enter-cottage'||cmd==='enter-hall'){void enterBuilding(cmd==='enter-hall'?'conservatory':'cottage');return;}
    if(cmd==='trail-map'){panels.open('trail');return;}
    if(cmd==='travel'&&Object.hasOwn(REGIONS,id)){
      const dialog=el.closest('dialog'),label=el.textContent;
      if(!dialog||dialog.querySelector('[data-cmd="travel"][aria-busy="true"]'))return;
      el.disabled=true;el.setAttribute('aria-busy','true');el.textContent=REGIONS[id].name+' 이동 중…';
      try{
        // Let the selected destination paint before constructing its 3D garden.
        await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
        if(el.isConnected&&dialog.open)changeRegion(id);
      }finally{
        el.disabled=false;el.removeAttribute('aria-busy');el.textContent=label;
      }
      return;
    }
    let result;
    if(cmd==='take-pigment' && scene.trail && scene.place?.id==='trail-sample'){
      result=collectPigment(fieldSigns,scene.trail.world.id,getConditions(farm).day);
    }
    if(cmd==='care' && panels.inspectedBed===Number(el.dataset.bed)){result=applyBedCare(farm,panels.inspectedBed,id,field.supplies);if(result.ok)scene.syncPlants();}
    if((cmd==='greenhouse'||cmd==='buy-greenhouse') && panels.inspectedBed!==null){
      const purchase=cmd==='buy-greenhouse';
      if(purchase&&id!==farm.regionId+'/'+panels.inspectedBed)return;
      result=id!=='remove'&&coverBlocksPlanting(cover,farm.regionId,panels.inspectedBed)?{ok:false,message:'풋거름을 흙에 돌려준 뒤 온실을 놓아 주세요.'}:setGreenhouseBed(farm,archive,id==='remove'?null:panels.inspectedBed,runners,borders,{purchase});
      if(result.ok)scene.syncPlants();
    }
    if(cmd==='flower-discover' && scene.place?.id===id)result=discoverBorderFlower(borders,farm,id);
    if(cmd==='discover' && scene.place?.id===id)result=discoverLocalCrop(farm,id);
    if(cmd==='gather' && scene.place?.id===id)result=gatherLocalSeed(field,farm,id);
    if(cmd==='rest' && ['cottage','cottage-bed'].includes(scene.place?.id)){
      const rested=restUntilMorning(farm,advanceGardenClock);conditions=activeClimate();scene.syncPlants();panels.close();save();refreshHud(true);toast(rested.message);return;
    }
    if(cmd==='buy')result=buySeeds(farm,id);
    if(cmd==='claim-goal')result=claimGoal(journal,farm,id);
    if(cmd==='accept')result=acceptCommission(journal,farm.regionId,id);
    if(cmd==='claim-order')result=claimCommission(journal,farm,farm.regionId,id);
    if(result){if(result.ok){save();refreshHud(true);panels.render();}toast(result.message);}
  });
  document.addEventListener('keydown',e=>{
    if(e.target.matches?.('input,textarea,select,[contenteditable]'))return;
    if((e.target===register||e.target===$('register-almanac'))&&(e.code==='Space'||e.code==='Enter'))return;
    if(scene.sailing||care?.showing||worldCare?.active||e.defaultPrevented||fenceEditor?.showing||placer?.showing||photo?.showing||graphicsLost||lens?.showing||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
    if(!panels.readingWeather&&worldJourney.active&&['Escape','Space','KeyE','KeyF','KeyI','KeyT','KeyL','Digit1','Digit2','Digit3','Digit4','KeyB','KeyM','KeyJ','KeyP','Slash'].includes(e.code)){
      worldJourney.cancel();if(e.code==='Escape'){e.preventDefault();return;}
    }
    if(wildlifeLens?.handleKey(e))return;
    if(e.code==='KeyP'){e.preventDefault();void openPhoto();return;}
    if(panels.showing){if(['KeyB','KeyM','KeyJ'].includes(e.code)){e.preventDefault();panels.close();}return;}
    if(e.code==='Space'&&(!e.target.closest?.('button,summary')||e.target.id==='quick-work'||e.target.id==='interact')&&shortcut.use()){e.preventDefault();return;}
    if(e.code==='KeyL'){
      e.preventDefault();
      const modes=Object.keys(LAMP_MODES);
      prefs.lampMode=modes[(modes.indexOf(prefs.lampMode)+1)%modes.length];
      scene.style(prefs);save();toast('작업등 · '+LAMP_MODES[prefs.lampMode]);return;
    }
    if(e.code==='KeyV'&&!scene.indoor){
      e.preventDefault();prefs.walkCamera=prefs.walkCamera==='shoulder'?'wide':'shoulder';
      scene.style(prefs);save();toast(prefs.walkCamera==='shoulder'?'정원사 어깨 너머로 봅니다.':'정원을 넓게 봅니다.');return;
    }
    const tool={Digit1:'plant',Digit2:'water',Digit3:'harvest',Digit4:'inspect'}[e.code];
    const panel={KeyB:'seeds',KeyM:'map',KeyJ:'book',Slash:'help'}[e.code];
    if(tool){e.preventDefault();setTool(tool);}
    if(panel){e.preventDefault();panels.open(panel);}
    if(e.code==='KeyT'){e.preventDefault();visit(scene.nearbyKeeper);}
    if(e.code==='KeyF'){e.preventDefault();inspectBed();}
    if(e.code==='KeyE'){e.preventDefault();scene.interact(e.timeStamp);}
  });

}
function frame(now){
  requestAnimationFrame(frame);
  if(!previous||document.hidden||graphicsLost){previous=now;return;}
  const dt=Math.max(0,(now-previous)/1000);previous=now;
  if(!scene.sailing)gamepad?.update(dt);
  if(!panels.showing&&!photo?.showing&&!placer?.showing&&!fenceEditor?.showing){
    advanceGardenClock(farm,Math.min(dt,2)*CLOCK_SPEEDS[prefs.clockSpeed]);ticking+=dt;autosave+=dt;mapClock+=dt;
    if(ticking>=.55){ticking=0;conditions=activeClimate(scene.climateRegion(),scene.outdoorKind);scene.syncPlants();if(care?.showing)care.refresh();else refreshHud();}
    if(autosave>=8){autosave=0;save();}
    if(mapClock>.13){mapClock=0;redrawMini(false);}
    sound.tick(now/1000,scene.position,paddy.plots);
  }
  scene.update(dt,conditions,now);wildlifeLens?.update();scene.prepareNearbyWindow(now);
}
async function openLens(){
  try{
    lensPromise??=import('./observation.js').then(({setupObservation})=>setupObservation({
      getFarm:()=>farm,
      onRecord(entry){
        const result=recordObservation(archive,entry);
        if(result.ok)save();
        return result;
      }
    }));
    lens=await lensPromise;
    return lens;
  }catch(error){
    lensPromise=null;console.error('관찰 렌즈 시작 실패',error);toast('관찰 렌즈를 열 수 없어요.');return null;
  }
}
async function start(){
  decorate();
  try{
    const resume=restoreTrail(saved?.extensions?.journey,farm.regionId);
    const indoorPosition=key=>{
      const visit=saved?.extensions?.[key];
      return visit?.regionId===farm.regionId?visit.position:null;
    };
    const hall=indoorPosition('hallVisit'),cottage=indoorPosition('cottage');
    const winterForest=prefs.quality==='light'&&farm.regionId==='highland'&&conditions.seasonId==='winter';
    const openingWoodland=winterForest&&!resume&&!hall&&!cottage&&!mistGarden.visiting&&!volcanicGarden.visiting?prepareWoodlandPhotos():null;
    // Let the browser start the scans before the synchronous mountain geometry build.
    if(openingWoodland)await new Promise(resolve=>setTimeout(resolve,0));
    scene=makeScene($('view'),{action:perform,footstep:sound.footstep,target:targetText,hint:toast,visit,carePick:site=>care?.open(site)??false,
      inspectionSpace:inspectionSpace($('view'),$('hud')),inspectionLabel:visible=>$('hud').classList.toggle('reading-plant',visible),
      guide:()=>$('cottage-guide').click(),cancelJourney:worldJourney.cancel,leftCottage(kind){if(kind==='island'){
      const arrival=leaveVolcanicGarden(volcanicGarden,farm);conditions=activeClimate();if(arrival.ok)toast(arrival.message);
    }else if(kind==='mist'){
      const arrival=leaveMistGarden(mistGarden,farm);conditions=activeClimate();if(arrival.ok)toast(arrival.message);
    }refreshHud(true);redrawMini();save();},order(status){
      if(worldJourney.active)return;
      $('order-pill').hidden=!status;
      if(status)$('order-text').textContent=WORK_LABELS[status.kind]+' '+status.done+'/'+status.total+'칸';
      else scene?.displayTool(prefs.tool,prefs.cropId);
    }},document.querySelector('.touchpad'),{rainGarden,produceStore,potatoes,oliveTerrace,oxField,windowBasil,home,archive,orchard,grafts,trial,borders,irrigation,basket,fieldSigns,transplant,seedTrays,conservatory,paddy,potYard,volcanicGarden,mistGarden,travelPlants,runners,cover,enclosures,harvestExchange});
    scene.style(prefs);

    let trailFactory;
    if(resume){
      try{({createTrailWorld:trailFactory}=await import('./trail-world.js'));}
      catch(error){console.error('산책길 읽기 실패',error);toast('산책길을 열 수 없어요. 지도를 다시 열어 주세요.');}
    }
    if(trailFactory){
      const departure=scene.resumeTrail(farm,positions[resume.from],resume,trailFactory);
      if(departure){positions[resume.from]=departure;conditions=activeClimate(scene.climateRegion(),scene.outdoorKind);}
    }else scene.switchRegion(farm,positions[farm.regionId]);
    scene.setTool(prefs.tool,prefs.cropId);
    saveUI=setupSaveUI(snapshot,toast,()=>panels?.render());
    function changed(field,action){
      if(action)sound.action(action,field);
      scene.syncPlants();save();refreshHud(true);
    }
    care=setupCareSession({ctx:careContext,scene,persist:save,workbench:visitCareWorkbench,forecastClient:createCareForecastClient(()=>new CareForecastWorker()),createUI:setupPlantCareUI,
      available:()=>!graphicsLost&&!photoOpening&&!roomOpening&&!photo?.showing&&!lens?.showing&&!panels?.showing&&!fenceEditor?.showing&&!placer?.showing,
      enter(){worldJourney.cancel();wildlifeLens?.close();gamepad?.reset();scene.pause(true);$('hud').hidden=true;},
      leave(){$('hud').hidden=false;scene.pause(graphicsLost||Boolean(panels?.showing));if(!graphicsLost)refreshHud(true);},
      changed(action,result,stroke){scene.syncPlants();save();sound.action(action,'care',stroke);},
      notebook(row){
        const a=row.address;
        if(a.kind==='bed')panels.open('bed',null,{b:a.bed,c:a.cell});
        else if(a.kind==='cover')panels.open('cover',null,{b:a.bed,tuft:a.tuft});
        else if(a.kind==='border')panels.open('bed',null,{b:a.bed,c:borderApproachCell(a.crown),crown:a.crown,focusFlowers:true});
        else panels.open('cultivars',null,{id:row.cropId+'/'+row.varietyId,returnTo:'garden'});
      }
    });
    worldCare=setupWorldCareSelection({game:$('game'),canvas:$('view'),button:$('world-care-select'),ctx:careContext,scene,
      available:()=>Boolean(scene.careSitesInRect)&&!scene.sailing&&!scene.trail&&!graphicsLost&&!roomOpening&&
        !photoOpening&&!photo?.showing&&!lens?.showing&&!care.showing&&!panels?.showing&&!fenceEditor?.showing&&!placer?.showing&&
        (prefs.tool==='inspect'||Boolean(scene.building)),
      nearest:nearbyCare,open:(a,group)=>care.open(a,group),
      onPause(){worldJourney.cancel();wildlifeLens?.close();gamepad?.reset();scene.pause(true);},
      restore(){scene.pause(graphicsLost||Boolean(panels?.showing));}
    });
    panels=setupPanels({farm,journal,prefs,sound,trial,visitTrialPlot,visitCultivarSite,prepTrial,openCare:(site,group,inspection)=>care.open(site,group,inspection),revisitCare,finishTrialWork(ticket,result){recordTrialWork(trial,farm,ticket,result);},firstWalk,getFirstStep,firstWalkLocal,firstWalkAction,
      movedSeedling(kind,b,c){recordFirstWalkWork(firstWalk,farm,{kind:kind==='lift'?'lift':'transplant',b,c,regionId:farm.regionId},{ok:true});},
      rainGarden,windowBasil,potatoes,oliveTerrace,oxField,photoAlbum,canRevisitPhoto,revisitPhoto,produceStore,seedlingPost,field,home,archive,orchard,grafts,borders,irrigation,basket,fieldSigns,transplant,seedTrays,conservatory,paddy,potYard,volcanicGarden,mistGarden,travelPlants,runners,harvestExchange,goExchangeKeeper,goTravelCase,walkToNativeWork,walkToMist,travelFromOutdoor,cover,editFence:()=>fenceEditor.open(),walkToFerry,sailHome,startPotPlacement:id=>placer.open(id),wildlifeAlbum,openWildlife:()=>wildlifeLens?.open(),scene,saveUI,departOnFoot,travelTo:changeRegion,goShelf,goConservatory,hint:toast,waterBed(b,c,amountMl){
      if(!scene.nearBedCell(b,c))return;
      setTool('water');perform(b,c,{tool:'water',amountMl});
    },startOrder(b,cells,kind){
      setTool(kind);
      if(kind==='inspect')scene.tendCell(b,cells[0]);else scene.startOrder(b,cells,kind);
    },applyStyle(){gameAppearance.set(prefs.theme);scene.style(prefs);sound.setVolume(prefs.volume);refreshHud(true);save();},
    async observe(b,c){
      const viewer=await openLens();
      if(viewer&&panels.inspecting(b,c)&&!viewer.showing)viewer.open(b,c);
    },async observeSaved(record){
      const viewer=await openLens();
      if(viewer&&panels.hasNote(noteKey(record))&&!viewer.showing)viewer.openSaved(record,observedStages(archive,record));
    },changed,equip(cropId,varietyId){prefs.cropId=cropId;prefs.varietyId=varietyId;setTool('plant');}});
    placer=potPlacement({farm,potYard,scene,changed(){scene.syncPlants();save();refreshHud(true);},hint:toast});
    shortcut=fieldShortcut({farm,field,prefs,scene,volcanicGarden,mistGarden,paddy,potYard,orchard,grafts,basket,journal,home,borders,transplant},$('quick-work'),{
      changed,hint:toast
    });
    fenceEditor=setupFenceEditor({farm,prefs,enclosures,scene,changed(){save();refreshHud(true);},hint:toast});
    if(resume){if(scene.trail)save();}
    else if(mistGarden.visiting)await enterMist(true);
    else if(volcanicGarden.visiting)await sailToIsland(true);
    else if(hall)await enterBuilding('conservatory',hall);
    else if(cottage)await enterBuilding('cottage',cottage);
    wildlifeLens=setupWildlifeLens({sight:scene.wildlifeSight,
      available:()=>!scene.indoor&&!scene.trail&&!scene.sailing&&!panels.showing&&!care.showing&&!photo?.showing&&!lens?.showing&&!graphicsLost,
      equipped:()=>!!scene.outdoorKind||prefs.tool==='inspect',equip:()=>scene.outdoorKind?scene.displayTool('inspect',prefs.cropId):setTool('inspect'),
      unequip:()=>{if(scene.outdoorKind)scene.displayTool(prefs.tool,prefs.cropId);},habitat:()=>scene.outdoorKind,farm,album:wildlifeAlbum,changed:save,notify:toast});
    setupInput();
    gamepad=setupGamepad({
      move:(x,y,run)=>scene.controllerMove(x,y,run),
      look:(dx,dy)=>care.showing?scene.careOrbit(-dx*.006,-dy*.0048):photo?.showing?scene.photoOrbit(dx,dy):scene.controllerLook(dx,dy),
      zoom:metres=>care.showing?scene.careZoom(Math.exp(metres*.22)):photo?.showing?scene.photoZoom(metres):scene.controllerZoom(metres),
      action:controllerAction,enabled:()=>!graphicsLost&&!document.hidden
    });
    watchGraphics();screenContrast.addEventListener?.('change',()=>refreshHud(true));refreshHud(true);
    redrawMini();
    await firstGardenArt(loading=>scene.prepareFirstTurn(loading,conditions,openingWoodland).catch(error=>console.warn('첫 카메라 회전 준비 실패',error)));
    // Present the loaded forest before removing the overlay, even at the lower frame rate.
    scene.update(.016,conditions,undefined,!!openingWoodland);
    $('loading').hidden=true;saveUI.initialNotice();requestAnimationFrame(frame);
    function openHarvestLink(){
      if(location.hash!=='#harvest')return;
      // Clear the link before confirming an import, which reloads this document.
      try{history.replaceState(history.state,'',location.href.split('#')[0]+'#/garden');}
      catch{location.hash='/garden';}
      panels.open('garden-save');
      void saveUI.command('preview-harvest');
    }
    openHarvestLink();window.addEventListener('hashchange',openHarvestLink);
    let savedOnHide=false;
    function saveOnHide(){
      if(savedOnHide)return;
      savedOnHide=true;
      void saveUI.save({immediate:true});
    }
    document.addEventListener('visibilitychange',()=>{previous=0;scene.resetFrameHistory();sound.visibility(document.hidden);if(document.hidden){worldJourney.cancel();gamepad.reset();saveOnHide();}else savedOnHide=false;});
    window.addEventListener('pagehide',saveOnHide);
    window.addEventListener('pageshow',()=>{savedOnHide=false;});
  }catch(error){
    console.error('정원 시작 실패',error);$('loading-message').textContent='3D 정원을 불러오지 못했어요. WebGL 2를 지원하는 브라우저에서 다시 열어 주세요.';
    const retry=document.createElement('button');retry.textContent='다시 불러오기';retry.onclick=()=>location.reload();$('loading').append(retry);
  }
}
start();
