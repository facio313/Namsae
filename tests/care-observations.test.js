import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceFarm,getConditions,createFarm,harvest,plant,restoreFarm,travel} from '../src/farm.js';
import {restoreTransplant,liftSeedling,plantSeedling} from '../src/transplant.js';
import {placePot,restorePotYard} from '../src/pot-yard.js';
import {setGreenhouseBed} from '../src/greenhouse.js';
import {nativeCrops,restoreArchive} from '../src/seed-archive.js';
import {setupCareSession} from '../src/plant-care-session.js';
import {validPlantCare,emptyPlantCare} from '../src/plant-care-state.js';
import {careJournalPanel,careRevisitGroup} from '../src/care-journal.js';
import {applyPlantCare,previewPlantCare} from '../src/plant-care.js';
import {fieldReadingSetting,fieldReadingSettingLabel,sameFieldSetting,keepCareReading,validKeptReadings,forgetSavedReading,MAX_CARE_READINGS} from '../src/care-observations.js';

const key='bed/meadow/0/0';
function garden(extraScene={}){
  const ctx={farm:createFarm()};let h,saved=0;
  const scene={openCareLens(){return true;},closeCareLens(){},...extraScene};
  const session=setupCareSession({ctx,scene,available:()=>true,enter(){},leave(){},changed(){},persist(){saved++;},
    createUI(value){h=value;return {open(){return true;},refresh(){},close:value.close};}});
  assert.ok(session.open(key));return {ctx,h,session,saves:()=>saved};
}
test('the field probe, its saved observation and the irrigation journal read the selected patch',async()=>{
  const {localSurfaceMoisture}=await import('../src/plant-care-water.js');
  const {inspectPlantCare}=await import('../src/plant-care.js');
  let x=240,preview;
  const {ctx,h}=garden({updateCareLens(){},careCoreOffset(){return {x,z:0};},careToolPreview(cmd){preview=cmd;}});
  const spot={key,x,z:0},result=applyPlantCare(ctx,key,'sprinkle',1,{waterSpot:spot});assert(result.ok);
  const near=h.readAt(key,'surfaceMoisture',1);assert(h.keepReading(near).ok);
  x=-x;const far=h.readAt(key,'surfaceMoisture',1);assert(h.keepReading(far).ok);
  assert(near.value>far.value+25);
  const row=inspectPlantCare(ctx,key).targets[0],journal=careJournalPanel(ctx);
  journal.open(key);assert.match(journal.render(),/물 준 흙자리 다시 재기/);
  const expected=localSurfaceMoisture(row,spot).toFixed(0)+'%';assert(journal.render().includes('현재 '+expected));
  assert.deepEqual(journal.waterDestination('0'),{row:{targets:[key]},inspection:{metricId:'surfaceMoisture',waterSpot:spot}});
  // Refresh the visible selection as the runtime does when a care action commits.
  h.select({kind:'single',site:key});h.toolPreview({actionId:'measure',probeCore:true,metricId:'surfaceMoisture',hit:{site:key,soilFace:'sample',depthCm:1}});
  assert.equal(preview.value,far.value);
});

test('a delayed watering receipt preserves the projected clock and measures all nine patches at commitment',async()=>{
  const {BED_SURFACE_POINTS}=await import('../src/soil-water-spots.js');
  const {surfaceReceiptMap}=await import('../src/plant-care-sampling.js');
  const {ctx,h,session}=garden({updateCareLens(){},careFeedback(){}}),scope={waterSpot:{key,x:300,z:0}};
  const quote=h.preview('sprinkle',1,scope),estimate={time:getConditions(ctx.farm),values:quote.surfacePreview};
  assert(quote.ok);advanceFarm(ctx.farm,5);session.refresh(true);
  const result=h.apply('sprinkle',1,quote.token,null,scope);assert(result.ok);
  const field=ctx.farm.plantCare.soils[key].surface;
  const recorded=BED_SURFACE_POINTS.map((_,i)=>100*(field.level+(field.zones?.[i]??0)));
  const {day,hour,minute}=getConditions(ctx.farm);
  assert.deepEqual(result.surfaceReceipt.time,{day,hour,minute});
  assert.notEqual(estimate.time.minute,minute);
  result.surfaceReceipt.values.forEach((v,i)=>assert(Math.abs(v-recorded[i])<1e-8));
  assert(estimate.values.some((v,i)=>Math.round(v.after)!==Math.round(recorded[i])));
  const html=surfaceReceiptMap(estimate,result.surfaceReceipt);
  for(const [i,v] of estimate.values.entries())assert(html.includes('<b>'+Math.round(v.after)+' → '+Math.round(recorded[i])+'%</b>'));
  assert.equal((html.match(/class="care-map-reading"/g)||[]).length,9);
  assert(!Object.hasOwn(ctx.farm.plantCare.log.at(-1),'surfaceReceipt'));
});

test('notes distinguish two soil cores at the same time and depth and retain their positions through a crop rotation',()=>{
  let offset={x:-112,z:85};
  const {ctx,h}=garden({careCoreOffset(){return {...offset};}}),farm=ctx.farm;
  const a=h.keepReading(h.readAt(key,'ph',7.6));
  offset={x:87,z:-119};
  const b=h.keepReading(h.readAt(key,'ph',7.6));
  assert(a.ok&&b.ok);assert.notEqual(a.id,b.id);
  assert.equal(h.keepReading(h.readAt(key,'ph',7.6)).id,b.id);
  const [first,second]=farm.plantCare.readings;
  assert.deepEqual(first.coreOffsetMm,{x:-112,z:85});assert.deepEqual(second.coreOffsetMm,offset);
  assert.equal(validKeptReadings([{...first,coreOffsetMm:{x:601,z:0}}],0),false);
  assert.equal(validKeptReadings([{...first,coreOffsetMm:{x:1.1,z:0}}],0),false);
  const plot=farm.regions.meadow.beds[0][0];plot.growth=1;
  assert(harvest(farm,0,0).ok);farm.seeds.pea=1;assert(plant(farm,0,0,'pea').ok);
  const stored=restoreFarm(structuredClone(farm)).plantCare.readings;
  assert.deepEqual(stored.map(r=>r.coreOffsetMm),[{x:-112,z:85},offset]);
  const journal=careJournalPanel(ctx);journal.open(key,'readings');
  const revisit=journal.readingDestination(a.id,'soil');
  assert.deepEqual(h.keptReadings(revisit.metricId).find(r=>r.id===revisit.id).coreOffsetMm,first.coreOffsetMm);
});
test('a kept soil probe preserves the original measurement, selected depth and time through reload and a same-variety replant',()=>{
  const {ctx,h,session,saves}=garden(),f=ctx.farm,c=f.regions.meadow.beds[0][0],{cropId,varietyId}=c;
  assert.equal(f.plantCare,undefined);
  const raw=h.readAt(key,'ph'),wallet=f.coins;
  const wrong=h.keepReading({...raw,depthCm:1});assert.equal(wrong.ok,false);assert.equal(f.plantCare,undefined);assert.equal(saves(),0);
  const mark=h.keepReading({...raw,depthCm:7.2,value:0});assert.ok(mark.ok);assert.equal(saves(),1);
  assert.equal(f.plantCare.xp,0);assert.equal(f.coins,wallet);assert.deepEqual(f.plantCare.log,[]);
  assert.equal(h.keepReading({...raw,depthCm:7.2}).alreadyKept,true);assert.equal(saves(),1);
  const q=previewPlantCare(ctx,key,'lime',2);assert.ok(applyPlantCare(ctx,key,'lime',2,q.token).ok);
  assert.ok(h.readAt(key,'ph').value>raw.value);
  const [note]=h.keptReadings('ph');assert.equal(note.id,mark.id);assert.equal(note.value,raw.value);assert.equal(note.depthCm,7.2);
  assert.equal(note.occupant,'same');assert.ok(note.regionLabel);assert.equal(note.at,raw.at);
  const panel=careJournalPanel(ctx);panel.open(key,'readings');assert.match(panel.render(),/7.2cm/);
  assert.deepEqual(careRevisitGroup(ctx,panel.readingDestination(note.id).row).addresses,[raw.address]);
  assert.deepEqual(restoreFarm(JSON.parse(JSON.stringify(f))).plantCare,f.plantCare);
  c.growth=1;assert.ok(harvest(f,0,0).ok);assert.equal(h.keptReadings('ph')[0].occupant,'empty');
  f.seeds[cropId]=1;assert.ok(plant(f,0,0,cropId,varietyId).ok);assert.equal(h.keptReadings('ph')[0].occupant,'changed');
  assert.equal(careRevisitGroup(ctx,f.plantCare.log.at(-1)),null);
  assert.equal(careRevisitGroup(ctx,panel.readingDestination(note.id).row),null);
  assert.equal(h.keepReading({...raw,depthCm:7.4}).ok,false);assert.match(panel.render(),/새 포기/);
  assert.ok(validPlantCare(f.plantCare,f.elapsed));assert.deepEqual(restoreFarm(structuredClone(f)).plantCare,f.plantCare);
  assert.ok(panel.removeReading(mark.id));assert.equal(f.plantCare.readings,undefined);
  session.close();assert.deepEqual(h.keptReadings('ph'),[]);
});

test('a full field notebook preserves all 12 entries and reuses only an explicitly emptied slot',()=>{
  const saved=emptyPlantCare(),base={key,cropId:'carrot',varietyId:'standard',label:'1번 밭',metric:'ph',metricLabel:'토양 pH',ideal:[6,7],value:6.4};
  let first;
  for(let at=0;at<MAX_CARE_READINGS;at++){const response=keepCareReading(saved,{...base,at},20);assert.ok(response.ok);if(!at)first=response.id;}
  assert.ok(validKeptReadings(saved.readings,20));const before=JSON.stringify(saved);
  assert.equal(keepCareReading(saved,{...base,at:12},20).ok,false);assert.equal(JSON.stringify(saved),before);
  assert.ok(forgetSavedReading(saved,first));assert.ok(keepCareReading(saved,{...base,at:12},20).ok);
  assert.equal(validKeptReadings([{...base,at:1,value:Infinity}],20),false);
  assert.equal(validKeptReadings([{...base,at:1,endedAt:0}],20),false);
  assert.equal(validKeptReadings([{...base,at:1},{...base,at:1}],20),false);
});

test('crop rotation keeps a fixed bed available for repeat soil probes while its leaf observations end with the harvest',()=>{
  const {ctx,h}=garden(),farm=ctx.farm,bed=farm.regions.meadow.beds[0][0],book=careJournalPanel(ctx);
  const soil=h.keepReading({...h.readAt(key,'ph'),depthCm:7.6}),leaf=h.keepReading(h.readAt(key,'pests'));
  assert.ok(soil.ok&&leaf.ok);book.open(key,'readings');
  const oldCrop=bed.cropId;
  assert.ok(applyPlantCare(ctx,key,'lime',2).ok);
  bed.growth=1;assert.ok(harvest(farm,0,0).ok);
  assert.equal(book.readingDestination(soil.id,'soil'),null);
  const nextCrop=oldCrop==='pea'?'carrot':'pea';assert.ok(plant(farm,0,0,nextCrop).ok);
  const dest=book.readingDestination(soil.id,'soil');assert.equal(dest.basis,'soil');assert.equal(dest.metricId,'ph');
  assert.equal(careRevisitGroup(ctx,dest.row).destination.id,key);
  assert.equal(h.readAt(key,'ph').cropId,nextCrop);
  assert.equal(careRevisitGroup(ctx,book.readingDestination(soil.id).row),null);
  assert.equal(book.readingDestination(leaf.id,'soil'),null);
  const old=h.keptReadings('ph')[0];assert.ok(old.canRevisitSoil);assert.equal(old.cropId,oldCrop);assert.equal(old.depthCm,7.6);
  assert.ok(h.readAt(key,'ph').value>old.value);
  assert.ok(h.keepReading({...h.readAt(key,'ph'),depthCm:7.6}).ok);
  const restored=restoreFarm(structuredClone(farm));assert.deepEqual(restored.plantCare.readings,farm.plantCare.readings);
  const journal=careJournalPanel({farm:restored});journal.open(key,'readings');
  assert.equal(careRevisitGroup({farm:restored},journal.readingDestination(soil.id,'soil').row).destination.id,key);
});

test('an identical reading after a same-second replant belongs to the new occupant and can be revisited on its own',()=>{
  const {ctx,h}=garden(),f=ctx.farm,c=f.regions.meadow.beds[0][0],{cropId,varietyId}=c;
  const old=h.keepReading(h.readAt(key,'shade'));assert.ok(old.ok);
  c.growth=1;assert.ok(harvest(f,0,0).ok);f.seeds[cropId]=1;assert.ok(plant(f,0,0,cropId,varietyId).ok);
  const raw=h.readAt(key,'shade'),next=h.keepReading(raw);
  assert.equal(raw.at,0);assert.equal(raw.value,f.plantCare.readings[0].value);
  assert.ok(next.ok);assert.equal(next.alreadyKept,false);assert.notEqual(next.id,old.id);
  assert.equal(h.keepReading(raw).id,next.id);
  const panel=careJournalPanel(ctx);panel.open(key,'readings');
  assert.equal(careRevisitGroup(ctx,panel.readingDestination(old.id).row),null);
  assert.equal(careRevisitGroup(ctx,panel.readingDestination(next.id).row).addresses.length,1);
  const restored=restoreFarm(structuredClone(f));assert.deepEqual(restored.plantCare.readings,f.plantCare.readings);
  assert.ok(panel.removeReading(old.id));assert.equal(h.keepReading(raw).id,next.id);
});

test('a sample keeps the gate, window or windscreen as it was measured, including a gate change within the same minute',()=>{
  const row={key:'mist/mist/0',cropId:'ginger',varietyId:'standard',label:'샘안 두둑',metric:'waterlogging',
    metricLabel:'뿌리에 쌓인 과습',ideal:[0,12],at:60,value:80};
  const state=emptyPlantCare(),site={address:{kind:'mist'},mistRoots:{drain:'hold'},covered:true};
  const earlier={...row,setting:fieldReadingSetting(site,row.metric)};
  const a=keepCareReading(state,earlier,60);assert.ok(a.ok);site.mistRoots.drain='soft-drain';
  const later={...row,setting:fieldReadingSetting(site,row.metric)},b=keepCareReading(state,later,60);
  assert.ok(b.ok);assert.notEqual(a.id,b.id);assert.equal(keepCareReading(state,later,60).id,b.id);
  assert.match(fieldReadingSettingLabel(earlier.setting),/물 가두기/);assert.match(fieldReadingSettingLabel(later.setting),/흘려보내기/);
  assert.ok(validKeptReadings(state.readings,60));assert.ok(!validKeptReadings([{...later,setting:{kind:'mist',drain:'other'}}],60));
  site.covered=false;
  const uncovered={...row,setting:fieldReadingSetting(site,row.metric)};
  const c=keepCareReading(state,uncovered,60);assert.ok(c.ok);assert.notEqual(b.id,c.id);
  assert.match(fieldReadingSettingLabel(later.setting),/갈대발 펼침/);assert.match(fieldReadingSettingLabel(uncovered.setting),/갈대발 걷힘/);
  const legacy={kind:'mist',drain:site.mistRoots.drain};
  assert.ok(validKeptReadings([{...row,setting:legacy}],60));
  assert.equal(sameFieldSetting(legacy,uncovered.setting),false);
  assert.equal(sameFieldSetting(uncovered.setting,legacy),false);
  const window=fieldReadingSetting({address:{kind:'case'},travelCase:{lid:'closed',window:{hour:6,minute:0}}},'humidity');
  assert.equal(fieldReadingSettingLabel(window),'뚜껑 닫힘 · 06:00 창가 기후');
  assert.ok(!validKeptReadings([{...row,setting:window}],60));
  const {ctx,h}=garden();assert.ok(applyPlantCare(ctx,key,'screen',3,{facing:'east'}).ok);
  const wind=h.readAt(key,'wind'),saved=h.keepReading(wind);assert.ok(saved.ok);assert.match(wind.contextLabel,/동쪽 바람막이 3단/);
  assert.ok(applyPlantCare(ctx,key,'screen',0).ok);assert.match(h.readAt(key,'wind').contextLabel,/바람막이 없음/);
  assert.equal(h.keptReadings('wind')[0].contextLabel,wind.contextLabel);
});

test('moving a greenhouse preserves the original roof and outside weather on each reading of the same roots',()=>{
  const {ctx,h}=garden(),farm=ctx.farm,archive=restoreArchive();
  for(const crop of nativeCrops('meadow'))for(const variety of ['standard','early'])archive.gardens.meadow.samples[crop.id+'/'+variety]=1;
  farm.elapsed=480;
  const outside=h.readAt(key,'moisture'),a=h.keepReading(outside);
  assert.ok(a.ok);assert.equal(outside.contextLabel,'노지 · 비');
  assert.ok(setGreenhouseBed(farm,archive,0).ok);
  const inside=h.readAt(key,'moisture'),b=h.keepReading(inside);
  assert.ok(b.ok);assert.notEqual(a.id,b.id);assert.equal(inside.at,outside.at);assert.equal(inside.value,outside.value);
  assert.equal(inside.contextLabel,'보전 온실 안 · 바깥 날씨 비');
  assert.equal(h.readAt(key,'humidity').setting.roof,true);
  assert.ok(setGreenhouseBed(farm,archive,1).ok);assert.equal(h.keepReading(h.readAt(key,'moisture')).id,a.id);
  const [first,second]=farm.plantCare.readings;
  assert.equal(first.setting.roof,false);assert.equal(second.setting.roof,true);
  assert.ok(!validKeptReadings([{...first,setting:{...first.setting,weather:'sheltered'}}],farm.elapsed));
  assert.deepEqual(restoreFarm(structuredClone(farm)).plantCare.readings,[first,second]);
});

test('a pointed moisture reading follows the depth on the soil face, retains its acquisition method and is re-read at that depth',()=>{
  const {ctx,h}=garden(),f=ctx.farm;
  f.regions.meadow.beds[0][0].moisture=.08;
  const q=previewPlantCare(ctx,key,'sprinkle',3);assert.ok(applyPlantCare(ctx,key,'sprinkle',3,q.token).ok);
  const area=h.readAt(key,'moisture'),top=h.readAt(key,'surfaceMoisture',.2);
  const shallow=h.readAt(key,'moisture',3.8),deep=h.readAt(key,'moisture',10);
  assert.equal(area.pointMoisture,undefined);assert.equal(top.pointMoisture,true);
  assert.ok(top.value>shallow.value&&shallow.value>deep.value);assert.equal(deep.value,area.value);
  assert.equal(h.readAt(key,'moisture',1).ok,false);assert.equal(h.keepReading({...shallow,depthCm:8}).ok,false);
  const kept=h.keepReading(shallow);assert.ok(kept.ok);
  const earlier={...f.plantCare.readings[0]};delete earlier.pointMoisture;
  assert.ok(validKeptReadings([earlier],f.elapsed));
  assert.ok(!validKeptReadings([{...earlier,metric:'ph',pointMoisture:true}],f.elapsed));
  assert.ok(!validKeptReadings([{...earlier,depthCm:undefined,pointMoisture:true}],f.elapsed));
  assert.deepEqual(restoreFarm(structuredClone(f)).plantCare.readings,f.plantCare.readings);
  const book=careJournalPanel(ctx);book.open(null,'readings');
  assert.match(book.render(),/이 깊이의 수분/);
  const wet=previewPlantCare(ctx,key,'water',2);assert.ok(applyPlantCare(ctx,key,'water',2,wet.token).ok);
  const now=h.readAt(key,'moisture',3.8);
  assert.ok(book.render().includes('현재 '+now.value.toFixed(0)+'% · 측정 당시 '+shallow.value.toFixed(0)+'%'));
});

test('eligible beds open the greenhouse purchase or management screen while preserving the selected group and readout',()=>{
  const ctx={farm:createFarm(),archive:restoreArchive()};ctx.farm.plantCare=emptyPlantCare();ctx.farm.plantCare.xp=6;
  let h,trip,openedMetric;
  const scene={openCareLens:()=>true,closeCareLens(){}};
  const session=setupCareSession({ctx,scene,available:()=>true,enter(){},leave(){},
    workbench(row,station,inspection){trip={key:row.key,station,inspection};},
    createUI(handlers){h=handlers;return {open(metric){openedMetric=metric;return true;},refresh(){},close:handlers.close};}});
  const group=['bed/meadow/0/0','bed/meadow/0/3'];assert.ok(session.open(key,group));
  const startingCoins=ctx.farm.coins;
  h.workbench('greenhouse','temperature');assert.equal(trip.station,'greenhouse');
  assert.equal(session.showing,false);assert.equal(ctx.farm.coins,startingCoins);
  assert.equal(ctx.farm.regions.meadow.greenhouseBed,null);
  for(const crop of nativeCrops('meadow'))for(const variety of ['standard','early'])ctx.archive.gardens.meadow.samples[crop.id+'/'+variety]=1;
  session.close();assert.ok(session.open(key,group));h.workbench('greenhouse','temperature');
  assert.equal(trip.station,'greenhouse');assert.equal(session.showing,false);assert.equal(trip.inspection.group.length,2);
  assert.ok(setGreenhouseBed(ctx.farm,ctx.archive,0).ok);assert.ok(session.open(trip.key,trip.inspection.group,trip.inspection));
  assert.equal(openedMetric,'temperature');assert.deepEqual(h.getView().targets.map(t=>t.key),group);
});

test('a moved pot keeps the courtyard exposure at each reading on the same living plant',()=>{
  const {ctx,h,session}=garden(),pot='pot/meadow/0';
  ctx.potYard=restorePotYard(null,ctx.farm);
  assert.ok(placePot(ctx.potYard,ctx.farm,4.5,10.75).ok);
  Object.assign(ctx.potYard.gardens.meadow[0],{cropId:'carrot',varietyId:'standard',growth:.4});
  session.close();
  assert.ok(session.open(pot));
  const raw=h.readAt(pot,'moisture'),shaded=h.keepReading(raw);assert.ok(shaded.ok);
  for(const [z,expected] of [[12,'탁 트인 마당'],[13.5,'볕돌 곁']]){
    assert.ok(placePot(ctx.potYard,ctx.farm,4.5,z,0).ok);
    const current=h.readAt(pot,'moisture');
    assert.equal(current.value,raw.value);assert.equal(current.at,raw.at);assert.ok(current.contextLabel.includes(expected));
    assert.equal(h.keepReading(current).alreadyKept,false);
  }
  const notes=h.keptReadings('moisture');assert.equal(notes.length,3);
  assert.ok(notes.every(n=>n.occupant==='same'));
  assert.match(notes.find(n=>n.id===shaded.id).contextLabel,/갈대발 아래/);
  assert.deepEqual(restoreFarm(structuredClone(ctx.farm)).plantCare.readings,ctx.farm.plantCare.readings);
});

test('a leaf baseline follows its living seedling across gardens and reloads while a soil sample stays at the source',()=>{
  const {ctx,h,session}=garden(),farm=ctx.farm,hand=restoreTransplant(null,farm),cell=farm.regions.meadow.beds[0][0];
  ctx.transplant=hand;
  cell.growth=.2;
  const {cropId,varietyId}=cell,leaf=h.keepReading(h.readAt(key,'pests')),soil=h.keepReading(h.readAt(key,'ph'));
  const card=()=>h.keptReadings('pests').find(n=>n.id===leaf.id);
  assert.ok(leaf.ok&&soil.ok);
  assert.ok(liftSeedling(hand,farm,null,0,0).ok);
  assert.equal(card().occupant,'carried');assert.equal(card().currentKey,'carry/transplant');
  assert.equal(h.keptReadings('ph')[0].currentKey,undefined);
  assert.equal(h.keptReadings('ph')[0].occupant,'empty');
  assert.deepEqual(restoreFarm(structuredClone(farm)).plantCare,farm.plantCare);
  const journal=careJournalPanel(ctx);
  journal.open(key,'readings');journal.toggleReading(leaf.id);
  assert.match(journal.render(),/운반 화분에 있습니다/);
  assert.equal(careRevisitGroup(ctx,journal.readingDestination(leaf.id).row),null);
  // A new plant may have the same cultivar and reading on the same tick.
  farm.seeds[cropId]=1;assert.ok(plant(farm,0,0,cropId,varietyId).ok);
  const next=h.keepReading(h.readAt(key,'pests'));assert.ok(next.ok);assert.notEqual(next.id,leaf.id);
  assert.equal(card().occupant,'carried');
  assert.ok(travel(farm,'coast').ok);
  const [bed,slot]=farm.regions.coast.beds.flatMap((row,b)=>row.flatMap((p,c)=>p.cropId?[]:[[b,c]]))[0];
  const target='bed/coast/'+bed+'/'+slot;
  assert.ok(plantSeedling(hand,farm,null,bed,slot).ok);
  const placed=card();assert.equal(placed.key,key);assert.equal(placed.currentKey,target);assert.equal(placed.occupant,'same');
  assert.match(placed.currentLabel,/파도곶/);assert.equal(placed.value,farm.plantCare.readings[0].value);
  journal.open(target,'readings');assert.match(journal.render(),/옮겨 심은 곳/);
  assert.equal(careRevisitGroup(ctx,journal.readingDestination(leaf.id).row).addresses[0].regionId,'coast');
  assert.equal(journal.readingDestination(soil.id),null);
  assert.ok(!validKeptReadings([{...farm.plantCare.readings[0],currentKey:'carry/travel'}],farm.elapsed));
  assert.ok(!validKeptReadings([{...farm.plantCare.readings[1],currentKey:target}],farm.elapsed));
  farm.regions.coast.beds[bed][slot].growth=1;assert.ok(harvest(farm,bed,slot).ok);
  farm.seeds[cropId]=1;assert.ok(plant(farm,bed,slot,cropId,varietyId).ok);
  assert.equal(card().occupant,'ended');assert.equal(careRevisitGroup(ctx,journal.readingDestination(leaf.id).row),null);
  assert.deepEqual(restoreFarm(structuredClone(farm)).plantCare.readings,farm.plantCare.readings);
  session.close();
});
