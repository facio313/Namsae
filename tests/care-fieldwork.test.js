import test from 'node:test';
import assert from 'node:assert/strict';
import {createFarm,DAY_SECONDS,harvest,plant,restoreFarm} from '../src/farm.js';
import {careAddress,careSiteKey,careStationSites,resolveCareSite} from '../src/care-sites.js';
import {applyPlantCare,previewPlantCare} from '../src/plant-care.js';
import {careJournalPanel,careRevisitGroup} from '../src/care-journal.js';
import {setupCareSession} from '../src/plant-care-session.js';
import {careGroupInBox} from '../src/world-care-selection.js';
import {emptyPlantCare,validPlantCare} from '../src/plant-care-state.js';
import {RICE_HILLS,riceHillPose} from '../src/rice-paddy-layout.js';
import {restorePaddy,plantRice,harvestRice,advancePaddy,setPaddyGate} from '../src/rice-paddy.js';
import {restoreBorders,plantBorder,liftBorder,advanceFarmWithBorders,readBorderPollination,getPollination,getBorders} from '../src/flower-borders.js';
import {restoreMistGarden,enterMistGarden,plantMistRoot,harvestMistRoot,advanceMistGarden} from '../src/mist-garden.js';
import {restoreConservatory,plantExhibit,liftExhibit,advanceConservatory} from '../src/conservatory.js';
import {restoreSeedTrays,sowTray,liftTray,advanceTrays} from '../src/seed-trays.js';
import {restoreTransplant,liftSeedling,plantSeedling} from '../src/transplant.js';
import {restoreTravelPlants,travelPlantWork,advanceTravelPlants} from '../src/travel-plants.js';

const field=(bed,cell)=>({kind:'bed',regionId:'meadow',bed,cell});
const key='bed/meadow/0/0';
const near=(a,b,epsilon=1e-9)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b);
function work(ctx,targets,action,dose=2){
  const quote=previewPlantCare(ctx,targets,action,dose);
  assert.ok(quote.ok,quote.message);
  const r=applyPlantCare(ctx,targets,action,dose,quote.token);assert.ok(r.ok,r.message);return r;
}
function practice(ctx){
  for(const id of ['water','loosen','drain','mulch','screen','clean'])work(ctx,key,id);
}
test('stations resolve physically accessible rice from the sluice and independent seedlings at a single shelf',()=>{
  const farm=createFarm(),ctx={farm,paddy:restorePaddy(null,farm),seedTrays:restoreSeedTrays(null,farm)};
  assert.ok(plantRice(ctx.paddy,farm,0,'yeoul').ok);
  const at=place=>careStationSites(ctx,{place});
  assert.deepEqual(at({id:'riceLower',paddyIndex:0}).map(s=>s.key),['rice/meadow/0/7']);
  assert.deepEqual(at({id:'riceUpper',paddyIndex:1}),[]);
  assert.ok(sowTray(ctx.seedTrays,farm,0,'pea','standard').ok);
  assert.ok(sowTray(ctx.seedTrays,farm,2,'carrot','early').ok);
  const shelf=careStationSites(ctx,{building:'cottage',place:{id:'cottage-shelf'}});
  assert.deepEqual(shelf.map(s=>s.key),['tray/meadow/0','tray/meadow/2']);
  assert.equal(shelf[0].waterStore,shelf[1].waterStore);
  assert.notEqual(shelf[0].soilKey,shelf[1].soilKey);
  for(const invalid of ['case/meadow/0','bed/meadow/0','hall/highland/meadow','rice/coast/0','pot/meadow/01','__proto__/coast/0']){
    assert.equal(careAddress(invalid),null,invalid);
  }
});

test('a recorded group opens its exact connected plants again, preserving the journal after one field is harvested',()=>{
  const ctx={farm:createFarm()};practice(ctx);
  let events=[],handlers,visible=false;
  const scene={openCareLens(rows){events.push(rows.map(t=>t.key));return true;},updateCareLens(rows){events.push(rows.map(t=>t.key));return true;},
    closeCareLens(){},careFeedback(){}};
  const session=setupCareSession({ctx,scene,available:()=>true,enter(){},leave(){},changed(){},notebook(){},
    createUI(h){handlers=h;return {open(){visible=true;return true;},refresh(){},close(){visible=false;h.close();}};}});
  assert.ok(session.open(key));
  assert.equal(handlers.select({kind:'toggle',site:field(0,4)}).ok,false);
  assert.ok(handlers.select({kind:'toggle',site:field(0,3)}).ok);
  assert.equal(handlers.getView().placeLabel,'이슬골 정원');
  const token=handlers.preview('mist',1).token;
  const applied=handlers.apply('mist',1,token);assert.ok(applied.ok,applied.message);
  const row=ctx.farm.plantCare.log.at(-1),desired=row.targets;
  assert.deepEqual(desired,[key,'bed/meadow/0/3']);assert.equal(row.samples.length,2);
  session.close();assert.equal(visible,false);
  const group=careRevisitGroup(ctx,row);
  assert.equal(group.destination.id,key);
  assert.ok(session.open(group.destination,group.addresses));
  assert.deepEqual(events.at(-1),desired);
  const journal=careJournalPanel(ctx);journal.open(key);
  assert.match(journal.render(),/이 모둠으로 걷기/);assert.match(journal.render(),/작업 전/);
  ctx.farm.regions.meadow.beds[0][0].cropId=null;
  assert.deepEqual(careRevisitGroup(ctx,row).addresses.map(careSiteKey),['bed/meadow/0/3']);
  assert.match(journal.render(),/현재 빈 자리/);
});

test('an old quote cannot treat the next rice or forest planting, even with the same cultivar in the same native container',()=>{
  for(const kind of ['rice','mist']){
    const farm=createFarm(),paddy=restorePaddy(null,farm),mistGarden=restoreMistGarden(null,farm),ctx={farm,paddy,mistGarden};
    const rice=kind==='rice',site=rice?'rice/meadow/0':'mist/mist/0',g=rice?paddy:mistGarden;
    if(!rice)assert.ok(enterMistGarden(g,farm).ok);
    const plant=()=>rice?plantRice(g,farm,0,'yeoul'):plantMistRoot(g,farm,0,'ginger','standard',g.plots[0].revision);
    assert.ok(plant().ok);g.plots[0].growth=1;
    const old=previewPlantCare(ctx,site,'screen',1);assert.ok(old.ok,old.message);
    const harvested=rice?harvestRice(g,farm,0,g.plots[0].revision):harvestMistRoot(g,farm,0,g.plots[0].revision);
    assert.ok(harvested.ok,harvested.message);assert.ok(plant().ok);
    assert.equal(applyPlantCare(ctx,site,'screen',1,old.token).ok,false);
    assert.equal(farm.plantCare,undefined);
  }
});

test('dragging more neighbors than there is room for preserves every plant already selected by hand',()=>{
  const farm=createFarm(),ctx={farm};farm.plantCare=emptyPlantCare();farm.plantCare.xp=19;
  let handlers;
  const scene={openCareLens:()=>true,updateCareLens:()=>true,closeCareLens(){}};
  const session=setupCareSession({ctx,scene,available:()=>true,enter(){},leave(){},
    createUI(h){handlers=h;return {open:()=>true,refresh(){},close:h.close};}});
  const line=[0,1,2].map(cell=>field(0,cell));
  assert.ok(session.open(line[0],line));
  assert.ok(handlers.select({kind:'addMany',sites:[field(0,4),field(0,3),field(0,3)]}).ok);
  assert.deepEqual(handlers.getView().targets.map(t=>t.key).sort(),[...line,field(0,3)].map(careSiteKey).sort());
  assert.equal(handlers.select({kind:'remove',site:field(0,1)}).ok,false);
  session.close();
});

test('a drag from the garden groups only living neighbors and honors the starting plant across separate beds',()=>{
  const farm=createFarm(),ctx={farm},hits=[field(1,0),field(0,0),field(0,1),field(0,2),field(0,3),field(0,3)];
  assert.equal(careGroupInBox(ctx,hits).targets.length,1);
  farm.plantCare=emptyPlantCare();farm.plantCare.xp=19;
  assert.equal(careGroupInBox(ctx,hits).targets.length,4);
  assert.deepEqual(careGroupInBox(ctx,hits,field(1,0)).targets,[field(1,0)]);
  assert.equal(careGroupInBox(ctx,[field(0,5)]),null);
});

test('seedlings carry leaf treatment through the shared tray and a highland glasshouse while their soil stays on site',()=>{
  const farm=createFarm(),ctx={farm,seedTrays:restoreSeedTrays(null,farm),conservatory:restoreConservatory(null,farm)};
  const transfer=restoreTransplant(null,farm);
  assert.ok(sowTray(ctx.seedTrays,farm,0,'pea','early').ok);
  farm.elapsed+=18;advanceTrays(ctx.seedTrays,farm);
  work(ctx,'tray/meadow/0','removePests',2);work(ctx,'tray/meadow/0','mulch',3);
  const treated=farm.plantCare.plants['tray/meadow/0'].pests;
  assert.ok(liftTray(ctx.seedTrays,farm,transfer,0).ok);
  farm.regionId='highland';
  assert.ok(plantExhibit(ctx.conservatory,farm,transfer,'meadow',1).ok);
  const key='hall/highland/meadow/1';
  assert.equal(farm.plantCare.plants[key].pests,treated);assert.equal(farm.plantCare.soils[key],undefined);
  assert.equal(farm.plantCare.soils['tray/meadow/0'].settings.mulch,3);
  assert.ok(liftExhibit(ctx.conservatory,farm,transfer,'meadow',1).ok);
  assert.equal(farm.plantCare.plants['carry/transplant'].pests,treated);
});

test('a long visit and one-second updates agree for treated rice, forest roots, display plants and a glass case',()=>{
  for(const kind of ['rice','mist','hall','case']){
    const farm=createFarm(),ctx={farm};let key,advance,native,routine;
    if(kind==='rice'){
      native=ctx.paddy=restorePaddy(null,farm);advance=advancePaddy;key='rice/meadow/0';
      assert.ok(plantRice(native,farm,0,'yeoul').ok);routine=p=>[p.plots[0].growth,p.plots[0].water];
    }else if(kind==='mist'){
      native=ctx.mistGarden=restoreMistGarden(null,farm);advance=advanceMistGarden;key='mist/mist/0';
      assert.ok(enterMistGarden(native,farm).ok);assert.ok(plantMistRoot(native,farm,0,'ginger','early',0).ok);
      routine=p=>[p.plots[0].growth,p.plots[0].moisture,p.plots[0].waterlogging];
    }else if(kind==='hall'){
      farm.regionId='highland';native=ctx.conservatory=restoreConservatory(null,farm);advance=advanceConservatory;key='hall/highland/coast/1';
      const transfer={held:{cropId:'pea',varietyId:'early',originRegion:'meadow',source:'tray',trails:[],growth:.19}};
      assert.ok(plantExhibit(native,farm,transfer,'coast',1).ok);routine=p=>[p.wings.coast.plots[1].growth,p.wings.coast.moisture];
    }else{
      native=ctx.travelPlants=restoreTravelPlants(null,farm);advance=advanceTravelPlants;key='case/meadow';
      native.hand={id:1,cropId:'taro',varietyId:'early',origin:'mist',maturity:.22,ripeness:0,harvests:0};native.revision=1;
      assert.ok(travelPlantWork(native,{...ctx,site:{kind:'cottage',regionId:'meadow'}},{kind:'plant'},1).ok);
      routine=p=>[p.cases.meadow.plant.maturity,p.cases.meadow.moisture];
    }
    const control=structuredClone(native);work(ctx,key,'mulch',3);work(ctx,key,'screen',2);
    const steps=structuredClone(native),stepFarm=structuredClone(farm);
    const duration=Math.floor(DAY_SECONDS*.46);
    farm.elapsed=duration;advance(native,farm);advance(control,{...farm,plantCare:undefined});
    for(let t=1;t<=duration;t++){stepFarm.elapsed=t;advance(steps,stepFarm);}
    const a=routine(native),b=routine(steps),c=routine(control);
    a.forEach((v,i)=>near(v,b[i]));
    assert.ok(a.some((v,i)=>Math.abs(v-c[i])>1e-5),kind+' should affect the native clock');
    assert.ok(resolveCareSite(ctx,key).growth>=0);
  }
});


test('each rice hill grows at its own rate in one flooded terrace, survives a reload, and contributes to one harvest',()=>{
  const farm=createFarm(),paddy=restorePaddy(null,farm),ctx={farm,paddy};
  const prefix='rice/meadow/0/',key=prefix+9,other=prefix+10;
  assert.ok(plantRice(paddy,farm,0,'yeoul').ok);
  assert.ok(setPaddyGate(paddy,farm,0,'fill').ok);
  const originalCoins=farm.coins;
  for(const action of ['screen','feedN','mulch'])work(ctx,key,action,3);
  const row=farm.plantCare.log.at(-1);
  const waypoint=careRevisitGroup(ctx,row).destination;
  assert.equal(waypoint.id,'rice/meadow/0');assert.equal(careSiteKey(waypoint),key);
  const first=resolveCareSite(ctx,key),second=resolveCareSite(ctx,other);
  assert.equal(first.waterStore,second.waterStore);assert.notEqual(first.soilKey,second.soilKey);
  assert.equal(first.position.x,riceHillPose(0,9).x);assert.ok(first.position.x<second.position.x);
  const state=JSON.parse(JSON.stringify(paddy)),stepped=structuredClone(farm);
  farm.elapsed=80;advancePaddy(paddy,farm);
  for(let t=1;t<=80;t++){stepped.elapsed=t;advancePaddy(state,stepped);}
  const plot=paddy.plots[0],hills=plot.hills;
  assert.equal(hills.length,RICE_HILLS);assert.ok(Math.abs(hills[9]-hills[10])>.0001);
  assert.ok(hills.every((v,i)=>i===9||v===hills[10]));
  hills.forEach((v,i)=>near(v,state.plots[0].hills[i]));near(plot.water,state.plots[0].water);
  near(plot.growth,hills.reduce((a,b)=>a+b,0)/hills.length);
  const restored=restorePaddy(JSON.parse(JSON.stringify(paddy)),farm);
  assert.deepEqual(restored.plots[0].hills,hills);assert.notEqual(restored.plots[0].hills,hills);
  farm.elapsed=100;advancePaddy(paddy,farm);assert.ok(setPaddyGate(paddy,farm,0,'drain').ok);
  farm.elapsed=215;advancePaddy(paddy,farm);
  assert.equal(plot.hills.every(g=>g===1),true);
  const quote=previewPlantCare(ctx,key,'screen',1);
  assert.ok(harvestRice(paddy,farm,0,plot.revision).ok);
  assert.equal(paddy.harvests.yeoul,1);assert.equal(plot.strawBundles,1);assert.equal(plot.hills,undefined);
  assert.ok(originalCoins<=farm.coins);assert.equal(harvestRice(paddy,farm,0,plot.revision).ok,false);
  assert.equal(resolveCareSite(ctx,other),null);assert.equal(farm.plantCare.plants[key],undefined);
  assert.ok(farm.plantCare.soils[key]?.harvest);assert.equal(farm.plantCare.soils[other],undefined);
  assert.equal(applyPlantCare(ctx,key,'screen',1,quote.token).ok,false);
});

function conditionalIrrigation(beforeWork){
  const farm=createFarm(),ctx={farm};farm.plantCare=emptyPlantCare();farm.plantCare.xp=39;
  const targets=[0,1,2].map(cell=>field(0,cell)),bed=farm.regions.meadow.beds[0];
  for(const [i,a] of targets.entries())Object.assign(bed[a.cell],{cropId:'carrot',varietyId:'standard',growth:.32,moisture:i===1?.8:.15});
  beforeWork?.(ctx,targets);
  const scope={scope:'needed'},selection={anchor:targets[0],targets};
  const quote=previewPlantCare(ctx,selection,'water',2,scope);
  assert.ok(quote.ok,quote.message);assert.ok(applyPlantCare(ctx,selection,'water',2,quote.token,scope).ok);
  return {farm,ctx,targets,bed,row:farm.plantCare.log.at(-1)};
}
test('revisiting conditional irrigation keeps the skipped living plant between two treated targets',()=>{
  const {ctx,targets,bed,row}=conditionalIrrigation();
  assert.deepEqual(row.targets,targets.filter(a=>a.cell!==1).map(careSiteKey));
  assert.deepEqual(careRevisitGroup(ctx,row).addresses.map(careSiteKey),targets.map(careSiteKey));
  const journal=careJournalPanel(ctx);journal.open();
  assert.match(journal.render(),/3포기 중 2포기/);assert.match(journal.render(),/1포기는 건너뛰었습니다/);
  bed[1].cropId=null;
  assert.equal(careRevisitGroup(ctx,row).addresses.length,1);
});
test('same-variety reseeding and lifting a skipped plant end its membership, including in the same second',()=>{
  for(const move of ['reseed','lift']){
    const {farm,bed,row,targets}=conditionalIrrigation(),middle=careSiteKey(targets[1]);
    assert.deepEqual(row.skipped,[{key:middle,cropId:'carrot',varietyId:'standard'}]);
    if(move==='reseed'){
      bed[1].growth=1;assert(harvest(farm,0,1).ok);assert(plant(farm,0,1,'carrot','standard').ok);
    }else{
      const transplant=restoreTransplant(null,farm);assert(liftSeedling(transplant,farm,null,0,1).ok);
      assert(plantSeedling(transplant,farm,null,0,1).ok);
    }
    assert.equal(row.skipped[0].endedAt,row.at);
    assert(validPlantCare(farm.plantCare,farm.elapsed));
    const loaded=restoreFarm(JSON.stringify(farm)),saved=loaded.plantCare.log.at(-1);
    assert.deepEqual(saved,row);assert.equal(saved.selection.length,3);assert.equal(saved.targets.length,2);
    const returned=careRevisitGroup({farm:loaded},saved).addresses.map(careSiteKey);
    assert.equal(returned.length,1);assert(!returned.includes(middle));
    const wrong=structuredClone(farm.plantCare);wrong.log.at(-1).skipped[0].key=row.targets[0];
    assert(!validPlantCare(wrong,farm.elapsed));wrong.log.at(-1).skipped[0]={...row.skipped[0],endedAt:farm.elapsed+1};
    assert(!validPlantCare(wrong,farm.elapsed));
  }
});
test('old conditional receipts use earlier surviving specimens, and preserve counts when membership is unknown',()=>{
  const {farm,ctx,row,targets,bed}=conditionalIrrigation((ctx,sites)=>work(ctx,sites[1],'loosen',1)),middle=careSiteKey(targets[1]);
  delete row.skipped;
  assert(validPlantCare(farm.plantCare,farm.elapsed));
  assert(careRevisitGroup(ctx,row).addresses.map(careSiteKey).includes(middle));
  // Both actions share one clock tick. A sample taken after this conditional
  // action cannot prove who stood in the middle at the earlier action.
  const first=farm.plantCare.log.shift();farm.plantCare.log.push(first);
  assert(!careRevisitGroup(ctx,row).addresses.map(careSiteKey).includes(middle));
  farm.plantCare.log.pop();farm.plantCare.log.unshift(first);
  bed[1].growth=1;assert(harvest(farm,0,1).ok);assert(plant(farm,0,1,'carrot').ok);
  assert.equal(first.samples[0].endedAt,row.at);assert(!careRevisitGroup(ctx,row).addresses.map(careSiteKey).includes(middle));
  // A terminal harvest remains independent evidence in an old imported
  // receipt whose earlier sample no longer carries a departure timestamp.
  delete first.samples[0].endedAt;
  assert(farm.plantCare.harvests.some(h=>h.key===middle));assert(!careRevisitGroup(ctx,row).addresses.map(careSiteKey).includes(middle));
  const journal=careJournalPanel(ctx);journal.open();assert.match(journal.render(),/3포기 중 2포기/);
  assert.match(journal.render(),/1포기는 건너뛰었습니다/);
});

test('a dated soil reading can identify a legacy skipped member, while a travelling leaf note cannot',()=>{
  const {farm,ctx,row,targets}=conditionalIrrigation((ctx,sites)=>{
    let h;const session=setupCareSession({ctx,scene:{openCareLens:()=>true,closeCareLens(){}},
      available:()=>true,enter(){},leave(){},changed(){},persist(){},createUI(handlers){
        h=handlers;return {open:()=>true,refresh(){},close:handlers.close};
      }});
    const site=careSiteKey(sites[1]);assert(session.open(site));
    for(const metric of ['pests','ph'])assert(h.keepReading(h.readAt(site,metric)).ok);
    session.close();ctx.farm.elapsed++;
  });
  delete row.skipped;const middle=careSiteKey(targets[1]);
  assert(careRevisitGroup(ctx,row).addresses.map(careSiteKey).includes(middle));
  farm.plantCare.readings=farm.plantCare.readings.filter(r=>r.metric==='pests');
  assert(!careRevisitGroup(ctx,row).addresses.map(careSiteKey).includes(middle));
});
test('the journal can revisit the surviving skipped member when both treated end plants have left',()=>{
  const {farm,ctx,row,targets,bed}=conditionalIrrigation();
  for(const cell of [0,2]){bed[cell].growth=1;assert(harvest(farm,0,cell).ok);}
  assert.deepEqual(careRevisitGroup(ctx,row).addresses.map(careSiteKey),[careSiteKey(targets[1])]);
  const journal=careJournalPanel(ctx);journal.open();assert.match(journal.render(),/이 모둠으로 걷기/);
});

test('the conditional orchard journal identifies tree parts and retains the recorded fractional value',()=>{
  const farm=createFarm(),tree='tree/highland/0',graft='graft/highland/0';
  farm.plantCare={...emptyPlantCare(),log:[{at:0,action:'feedK',dose:2,cost:2,water:0,xp:1,scope:'needed',
    targets:[graft],selection:[tree,graft],shared:[tree],
    samples:[{cropId:'apple',varietyId:'early',before:41.6,after:55.6}]}]};
  const journal=careJournalPanel({farm});journal.open();
  const html=journal.render();
  for(const text of ['2부위 중 1부위','1부위는 건너뛰었습니다','뿌리를 함께 쓰는 1부위도 영향받음','41.6점','55.6점'])assert.ok(html.includes(text),text);
});

test('a field measurement samples the tapped neighbor at the current game time while retaining the working selection',()=>{
  const farm=createFarm(),ctx={farm};practice(ctx);
  let handlers,selection,closed=false;
  const scene={openCareLens(rows){selection=rows.map(r=>r.key);return true;},closeCareLens(){}};
  const session=setupCareSession({ctx,scene,available:()=>true,enter(){},leave(){closed=true;},
    createUI(h){handlers=h;return {open(){return true;},close:h.close,refresh(){}};}});
  assert.ok(session.open(key));
  const before=JSON.stringify(farm);
  const soil=handlers.readAt(field(0,3),'ph');
  assert.ok(soil.ok);assert.equal(soil.key,'bed/meadow/0/3');assert.equal(soil.metric.unit,'pH');
  assert.deepEqual(soil.layer,{id:'root',label:'뿌리층',depth:[3,14]});
  assert.equal(handlers.readAt(field(0,3),'wind').layer,null);
  assert.ok(soil.metric.ideal[0]<soil.metric.ideal[1]);assert.equal(soil.at,farm.elapsed);
  assert.equal(handlers.readAt(field(1,3),'ph').ok,false);assert.equal(handlers.readAt(field(0,3),'unknown').ok,false);
  assert.deepEqual(selection,[key]);assert.deepEqual(handlers.getView().selection.targets.map(careSiteKey),[key]);
  assert.equal(JSON.stringify(farm),before);
  session.close();assert.ok(closed);assert.equal(handlers.readAt(field(0,3),'ph').ok,false);
});


test('the harvest journal shows one native rice bundle with separate observed hills and a scoped transplant history',()=>{
  const farm=createFarm(),ctx={farm};farm.plantCare=emptyPlantCare();
  const first='rice/meadow/0/1',second='rice/meadow/0/8';
  const plant=key=>({key,originKey:key,since:4,lastAt:12,actions:3,observations:2,dry:1,wet:0,balanced:1,
    rootMin:24,rootMax:53,diseaseFirst:21,diseaseAfterLast:11,final:{moisture:28,disease:8,nitrogen:51,phosphorus:48,potassium:46}});
  farm.plantCare.harvests=[{at:35,key:'rice/meadow/0',cropId:'rice',varietyId:'yeoul',quantity:1,plants:[plant(first),plant(second)]},
    {at:80,key:'bed/meadow/2/1',cropId:'carrot',varietyId:'standard',quantity:2,plants:[{...plant('bed/meadow/2/1'),originKey:'tray/meadow/2'}]}];
  const book=careJournalPanel(ctx);book.open(first,'harvests');
  const rice=book.render();assert.match(rice,/여울벼 1단 수확/);assert.match(rice,/2자리의 실제 측정/);assert.match(rice,/1줄 2번째 포기/);assert.match(rice,/2줄 2번째 포기/);
  assert.match(rice,/손질 3번 · 측정 시점 2회/);assert.match(rice,/24% ~ 53%/);
  book.open('tray/meadow/2','harvests');const moved=book.render();assert.match(moved,/2개 수확/);assert.match(moved,/처음 돌본 자리/);assert.doesNotMatch(moved,/여울벼/);
});


test('seven native flower crowns share a trough, keep separate growth, and leave their soil in place when lifted',()=>{
  const farm=createFarm(),borders=restoreBorders(null,farm),ctx={farm,borders};
  borders.discovered.daisy=true;borders.seedlings.daisy=1;
  assert.ok(plantBorder(borders,farm,0,'daisy').ok);
  const key='border/meadow/0/2',other='border/meadow/0/3';
  assert.equal(resolveCareSite(ctx,key).waterStore,resolveCareSite(ctx,other).waterStore);
  assert.notEqual(resolveCareSite(ctx,key).position.z,resolveCareSite(ctx,other).position.z);
  for(const tool of ['screen','feedP','mulch'])work(ctx,key,tool,3);
  const small=structuredClone(ctx);
  advanceFarmWithBorders(borders,farm,50);
  for(let i=0;i<50;i++)advanceFarmWithBorders(small.borders,small.farm,1);
  const flower=borders.gardens.meadow[0];
  assert.ok(Math.abs(flower.crowns[2]-flower.crowns[3])>.0001);
  assert.equal(flower.crowns.filter(v=>v===flower.crowns[3]).length,6);
  flower.crowns.forEach((v,i)=>near(v,small.borders.gardens.meadow[0].crowns[i]));
  near(flower.moisture,small.borders.gardens.meadow[0].moisture);
  const fresh=restoreBorders(JSON.parse(JSON.stringify(borders)),farm);assert.deepEqual(fresh.gardens.meadow[0],flower);
  const waypoint=careRevisitGroup(ctx,farm.plantCare.log.at(-1)).destination;
  assert.equal(waypoint.id,key);assert.equal(waypoint.bed,0);assert.equal(waypoint.crown,2);
  const quote=previewPlantCare(ctx,key,'screen',1);
  assert.ok(liftBorder(borders,farm,0).ok);assert.equal(resolveCareSite(ctx,key),null);
  assert.ok(plantBorder(borders,farm,0,'daisy').ok);assert.equal(applyPlantCare(ctx,key,'screen',1,quote.token).ok,false);
  assert.ok(farm.plantCare.soils[key]);assert.equal(farm.plantCare.plants[key],undefined);
});

test('one open flower crown and seven open crowns contribute different amounts of pollen to the same growing fruit',()=>{
  function setup(all){
    const farm=createFarm(),borders=restoreBorders(null,farm),cell=farm.regions.meadow.beds[0][2];
    Object.assign(cell,{cropId:'strawberry',varietyId:'standard',growth:.40,moisture:.86});
    const crowns=Array(7).fill(all?1:.30);crowns[0]=1;
    borders.gardens.meadow[0]={flowerId:'daisy',moisture:.69,growth:crowns.reduce((a,b)=>a+b,0)/7,crowns};
    return {farm,borders};
  }
  const partial=setup(false),full=setup(true);
  const read=(ctx,n,water)=>readBorderPollination(ctx.borders,ctx.farm,'meadow',0,n,water);
  const snapshot=JSON.stringify(partial);
  const one=read(partial,0),closed=read(partial,1),dry=read(partial,0,.12);
  assert.ok(one.blooming&&one.flying&&one.visiting);assert.equal(one.bloomingCount,1);assert.equal(closed.blooming,false);
  assert.equal(dry.bloomingCount,0);assert.equal(dry.visiting,false);assert.equal(JSON.stringify(partial),snapshot);
  const stages=getBorders(partial.borders,partial.farm)[0].crownStages;assert.equal(stages.filter(s=>s==='bloom').length,1);
  for(const ctx of [partial,full])advanceFarmWithBorders(ctx.borders,ctx.farm,8);
  const a=getPollination(partial.borders,partial.farm,0,2),b=getPollination(full.borders,full.farm,0,2);
  near(a.seconds,b.seconds/7);assert.equal(a.ready,false);assert.ok(b.ready);
});

test('real cover tufts share one water store and return the tended patch to its nearest vegetable cell exactly once',async()=>{
  const {coverPlantCount,coverPlantGrid,coverPlantPosition,coverApproachCell}=await import('../src/cover-layout.js');
  const {restoreCoverCrops,sowCoverCrop,advanceCoverCrops,turnCoverCrop,getCoverBeds}=await import('../src/cover-crops.js');
  const {emptyCell}=await import('../src/farm.js');
  const {previewCoverSoilTransfer}=await import('../src/plant-care-state.js');
  const farm=createFarm();farm.regions.meadow.beds[0]=Array.from({length:6},()=>({...emptyCell(),moisture:.7}));
  const cover=restoreCoverCrops(null,farm),ctx={farm,cover};
  farm.coins=150;farm.plantCare=emptyPlantCare();farm.plantCare.xp=45;
  const key='cover/meadow/0/21',other='cover/meadow/0/22';
  assert.ok(sowCoverCrop(cover,farm,0,'clover').ok);
  const a=resolveCareSite(ctx,key),b=resolveCareSite(ctx,other);
  assert.deepEqual(coverPlantGrid('clover',21),{row:3,col:1});
  assert.deepEqual(coverPlantGrid('buckwheat',14),{row:2,col:1});
  assert.equal(coverPlantCount('buckwheat'),20);assert.equal(coverPlantPosition(0,'buckwheat',20),null);
  assert.deepEqual(a.position,coverPlantPosition(0,'clover',21));assert.equal(a.waterStore,b.waterStore);assert.notEqual(a.soilKey,b.soilKey);
  const pair=careGroupInBox(ctx,[key,other],key);assert.equal(pair.targets.length,2);
  assert.equal(careGroupInBox(ctx,[key,'cover/meadow/0/20'],key).targets.length,1);
  const before=a.waterStore.moisture;
  work(ctx,pair,'water',1);assert.ok(b.waterStore.moisture>before);assert.equal(farm.plantCare.log.at(-1).shared.length,25);
  work(ctx,key,'feedP',3);const entry=farm.plantCare.log.at(-1);
  assert.deepEqual(careRevisitGroup(ctx,entry).destination,{id:key,label:a.label,cropId:'clover',...a.address});
  const twin=structuredClone(ctx);
  for(let n=0;n<23;n++){farm.elapsed++;advanceCoverCrops(cover,farm);}
  twin.farm.elapsed+=23;advanceCoverCrops(twin.cover,twin.farm);
  const row=cover.gardens.meadow[0],match=twin.cover.gardens.meadow[0];
  assert.equal(row.tufts.length,27);near(row.moisture,match.moisture);row.tufts.forEach((g,i)=>near(g,match.tufts[i]));
  assert.notEqual(row.tufts[21],row.tufts[22]);assert.deepEqual(restoreCoverCrops(structuredClone(cover),farm),cover);
  row.growth=1;row.stage='ripe';row.tufts.fill(1);
  const info=previewCoverSoilTransfer(farm,'meadow',0,'clover'),cell=coverApproachCell(0,'clover',21);
  assert.ok(info.cells[cell].changes.some(c=>c.id==='phosphorus'&&c.delta>0));
  const previous=previewPlantCare(ctx,key,'feedP',1),seeds=structuredClone(farm.seeds),coins=farm.coins;
  const turn=turnCoverCrop(cover,farm,0,row.revision);assert.ok(turn.ok);
  assert.deepEqual(turn.soilTransfer,info);assert.equal(turn.compostHarvests,3);assert.equal(getCoverBeds(cover,farm)[0].stage,'stubble');
  assert.equal(resolveCareSite(ctx,key),null);assert.equal(farm.coins,coins);assert.deepEqual(farm.seeds,seeds);
  assert.equal(previewCoverSoilTransfer(farm,'meadow',0,'clover').managed,0);
  assert.ok(sowCoverCrop(cover,farm,0,'buckwheat').ok);assert.equal(resolveCareSite(ctx,key),null);
  assert.equal(applyPlantCare(ctx,key,'feedP',1,previous.token).ok,false);
});

test('native workbench navigation keeps the precise hill and keyboard probing cannot reach unselected soil',()=>{
  const farm=createFarm(),paddy=restorePaddy(null,farm),ctx={farm,paddy};
  assert.ok(plantRice(paddy,farm,0,'yeoul').ok);
  let h,bench=null,closed=false;
  const a={kind:'rice',regionId:'meadow',slot:0,hill:14},other={...a,hill:15};
  const scene={openCareLens(){return true;},closeCareLens(){},careCoreHit(site,depthCm){return {site,depthCm,soilLayer:'root'};}};
  const session=setupCareSession({ctx,scene,available:()=>true,enter(){},leave(){closed=true;},workbench(row){assert.ok(closed);bench=row;},
    createUI(handlers){h=handlers;return {open(){return true;},close:h.close,refresh(){}};}});
  assert.ok(session.open(a));assert.match(h.getView().workbenchLabel,/수문/);
  assert.equal(h.coreHit(other,7.6),null);assert.equal(h.coreHit(a,NaN),null);assert.equal(h.coreHit(a,7.6).depthCm,7.6);
  scene.careCoreHit=()=>({site:other,depthCm:7.6});assert.equal(h.coreHit(a,7.6),null);
  h.workbench('mist-drain');assert.equal(bench,null);assert.equal(session.showing,true);
  h.workbench();assert.deepEqual(bench.address,a);assert.equal(session.showing,false);assert.equal(h.coreHit(a,7.6),null);
});
