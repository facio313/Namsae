import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptsToolHit,bindCareControlHold,bindCareStage,guardClosingKey,boxBetween,dragDose,toolGesture} from '../src/plant-care-input.js';
import {changedReadings,gauge,measureRange,targetTitle,targetUnit,waterTransit} from '../src/plant-care-display.js';
import {createFarm} from '../src/farm.js';
import {harvestCards} from '../src/care-harvest-journal.js';
import {readingPlace} from '../src/care-observations.js';
import {CARE_ACTIONS} from '../src/plant-care-catalog.js';

import {createFieldSampler,readingDifference,syncSurfaceMap} from '../src/plant-care-sampling.js';
import {candidatePanel,nextGridCell,nextRiceHill,plantingGrid} from '../src/plant-care-selection-ui.js';
import {coverPlantCount,coverPlantGrid} from '../src/cover-layout.js';
import {applicationFootprint,climateContext,groundPrecipitation,mistRootContext,nutrientResponse,rankPlants,scopeControl,sharedWaterLabel} from '../src/plant-care-inspection.js';
import {flowerForecast,flowerObservation} from '../src/plant-care-pollination-ui.js';
import {windControl} from '../src/plant-care-wind-ui.js';
import {createForecastPanel,forecastDomain,forecastMetricsFor} from '../src/plant-care-forecast-ui.js';
import {propagationForecast,propagationObservation} from '../src/plant-care-propagation-ui.js';

const site={kind:'bed',regionId:'meadow',bed:0,cell:0};
test('direct tools recognize the part being treated and a released tool has no target',()=>{
  assert.equal(acceptsToolHit(CARE_ACTIONS.removePests,{site,part:'soil'}),false);
  assert.equal(acceptsToolHit(CARE_ACTIONS.removePests,{site,part:'leaf'}),true);
  assert.equal(acceptsToolHit(CARE_ACTIONS.loosen,{site,part:'soil'}),true);
  assert.equal(acceptsToolHit(CARE_ACTIONS.loosen,{site,part:'soil',soilLayer:'surface',soilFace:'sample'}),true);
  assert.equal(acceptsToolHit(CARE_ACTIONS.loosen,{site,part:'soil',soilLayer:'root',soilFace:'sample'}),false);
  assert.equal(acceptsToolHit(CARE_ACTIONS.loosen,{site,part:'soil',soilLayer:'subsoil',soilFace:'sample'}),false);
  assert.equal(acceptsToolHit(CARE_ACTIONS.pruneSick,{site,part:'stem'}),true);
  assert.equal(acceptsToolHit(CARE_ACTIONS.pruneSick,{site,part:'leaf',organ:'calyx'}),false);
  assert.equal(acceptsToolHit(CARE_ACTIONS.pruneSick,{site,part:'pest',organ:'calyx'}),false);
  assert.equal(acceptsToolHit(CARE_ACTIONS.removePests,{site,part:'pest',organ:'calyx'}),true);
  assert.equal(acceptsToolHit(null,{site,part:'pest'}),false);
  assert.equal(toolGesture(CARE_ACTIONS.sprinkle),'pour');
});
test('dragging an installed screen selects real gear levels including removal on tiny and tall stages',()=>{
  for(const height of [96,730]){
    const down={kind:'height',initialDose:2,y:160};
    assert.equal(dragDose(down,700,CARE_ACTIONS.screen.doses,height).value,0);
    assert.equal(dragDose(down,162,CARE_ACTIONS.screen.doses,height).value,2);
    assert.equal(dragDose(down,5,CARE_ACTIONS.screen.doses,height).value,3);
  }
  const diag=boxBetween(140,20,30,75);
  assert.deepEqual(diag,{left:30,top:20,width:110,height:55});
});
test('a group spread can change even if its average stays constant',()=>{
  const change={id:'screenSetting',label:'바람막이 단계',unit:'단',precision:0,before:2,after:2,beforeLow:1,beforeHigh:3,afterLow:2,afterHigh:2};
  assert.deepEqual(changedReadings([change],'screenSetting'),[change]);
});
test('mixed cultivars with disjoint ideal ranges have no shared gauge interval',()=>{
  const metric={label:'뿌리 수분',min:0,max:100,value:44,low:32,high:56,ideal:[67,49],status:'mixed',unit:'%',precision:0};
  const result=gauge(metric,2);
  assert.match(result,/공통 적정 범위 없음/);
  assert.doesNotMatch(result,/67–49|class="care-ideal"/);
});

test('rice-grid arrow keys preserve rows, skip missing hills and stop at the edge',()=>{
  const present=h=>h!==9;
  assert.equal(nextRiceHill(8,'ArrowRight',present),10);
  assert.equal(nextRiceHill(13,'ArrowRight',present),13);
  assert.equal(nextRiceHill(8,'ArrowDown',present),15);
  assert.equal(nextRiceHill(26,'End',present),27);
  assert.equal(nextRiceHill(0,'ArrowUp',present),0);
});
test('ranking by deviation uses each plant’s own variety interval',()=>{
  const view={targets:[{key:'a',readings:{moisture:33}},{key:'b',readings:{moisture:57}}]};
  const metric={id:'moisture',ideals:[[27,44],[76,85]]};
  assert.equal(rankPlants(view,metric,'low')[0].row.key,'a');
  assert.equal(rankPlants(view,metric,'deviation')[0].row.key,'b');
});
test('a forecast with identical mature plants keeps its graph inside 0–100%',()=>{
  const domain=forecastDomain([{a:100,b:100},{a:100,b:100}],{min:0,max:100});
  assert.equal(domain[1],100);assert.ok(domain[0]<domain[1]&&domain[0]>=0);
});

test('a forecast keeps its observation time and selected reading until the player requests a fresh comparison',async t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'requestAnimationFrame');
  globalThis.requestAnimationFrame=callback=>setImmediate(callback);
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'requestAnimationFrame',previous);else delete globalThis.requestAnimationFrame;});
  let day=4,hour=12,calculations=0;
  const metrics=[{id:'moisture',label:'뿌리 수분'},{id:'growth',label:'생장'}].map(m=>({...m,unit:'%',min:0,max:100,precision:0}));
  const targets=[{key:'first',label:'1번',name:'당근'},{key:'second',label:'2번',name:'당근'}];
  const context=()=>({action:{id:'water',metricId:'moisture'},dose:1,quote:{ok:true,token:'same'},targets:targets.map(t=>({...t,climate:{day}}))});
  const forecast=async()=>{
    calculations++;
    const untreated={moisture:30,growth:62},treated={moisture:50,growth:62},byTarget=values=>targets.map(t=>({key:t.key,...values}));
    const point={day,hour,minute:30,offset:0,untreated,treated,untreatedByTarget:byTarget(untreated),treatedByTarget:byTarget(treated)};
    return {ok:true,targets,metrics,points:[point,{...point,day:day+1,offset:240}]};
  };
  const panel=createForecastPanel({context,forecast,paint(){},markup(){}});
  const range={setAttribute(name,value){this[name]=value;}},notice={},metric={},target={};
  const fields={'[name="care-forecast-time"]':range,'[name="care-forecast-metric"]':metric,'[name="care-forecast-target"]':target,'[data-forecast-stale]':notice};
  const root={querySelector:selector=>fields[selector]??{}};
  await panel.open();assert.match(panel.frame(),/4일 12:30 기준/);assert.equal(calculations,1);
  panel.change({name:'care-forecast-target',value:'second'},root);panel.change({name:'care-forecast-metric',value:'growth'},root);
  panel.change({name:'care-forecast-time',value:'0'},root);
  panel.close();hour=13;await panel.open();assert.equal(calculations,1);
  await panel.open(true);assert.match(panel.frame(),/4일 13:30 기준/);assert.equal(calculations,2);
  panel.sync(root);assert.deepEqual([range.value,metric.value,target.value],[0,'growth','second']);
  const frame=panel.frame();day=5;panel.sync(root);assert.equal(panel.frame(),frame);assert.equal(notice.hidden,false);
  panel.close();await panel.open();assert.equal(calculations,3);assert.match(panel.frame(),/5일 13:30 기준/);
  panel.sync(root);assert.equal(notice.hidden,true);
});

test('metered water only commits on release, and drag or a second finger cancels the pending dose',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const stage=new EventTarget(),piece=()=>({hidden:true,style:{},offsetWidth:50,offsetHeight:20});
  const tip=piece(),box=piece(),hits=[],zoom=[],tool=CARE_ACTIONS.water;
  let dose=2;
  Object.assign(stage,{querySelector:name=>name.includes('tip')?tip:box,clientHeight:310,focus(){},setPointerCapture(){},
    getBoundingClientRect:()=>({left:0,top:0,right:400,bottom:310,width:400,height:310})});
  const api={hit:()=>({site,part:'soil'}),zoom:n=>zoom.push(n),orbit(){}};
  const ui={state:()=>({active:true,busy:false,scopeOpen:false,brush:null,brushShape:'stroke',tool,dose,quote:{ok:true}}),
    owns:()=>true,setDose:value=>{dose=value;},pick:()=>hits.push(dose)};
  const abort=new AbortController();
  bindCareStage(stage,api,ui,{signal:abort.signal});
  function send(type,x=100,y=100,id=1){
    const e=new Event(type,{cancelable:true});
    Object.assign(e,{pointerId:id,clientX:x,clientY:y,button:0,pointerType:'touch'});stage.dispatchEvent(e);
  }
  send('pointerdown');t.mock.timers.tick(1550);assert.equal(dose,3);assert.deepEqual(hits,[]);
  send('pointercancel');assert.equal(dose,2);assert.deepEqual(hits,[]);
  send('pointerdown');t.mock.timers.tick(1550);send('pointermove',131);send('pointerup',131);
  assert.equal(dose,2);assert.deepEqual(hits,[]);
  send('pointerdown');t.mock.timers.tick(450);assert.equal(dose,1);send('pointerdown',140,100,2);
  send('pointermove',160,100,2);send('pointerup',160,100,2);send('pointerup');
  assert.equal(dose,2);assert.ok(zoom.length);assert.deepEqual(hits,[]);
  send('pointerdown');t.mock.timers.tick(1550);send('pointerup');send('lostpointercapture');
  assert.deepEqual(hits,[3]);abort.abort();
});

test('field readings retain their time and variety, and distinguish pH from percentage-point differences',async()=>{
  const a={...site,cell:0},b={...site,cell:1};
  const layer={id:'root',label:'뿌리층',depth:[3,14],metricIds:['ph']};
  const one={key:'a',name:'토마토',label:'첫 재배상자',address:a,layers:[layer]},two={key:'b',name:'완두',label:'둘째 재배상자',address:b};
  const view={targets:[one],candidates:[one,two]};
  const metric={id:'ph',group:'soil',label:'토양 pH',unit:'pH',precision:1,ideal:[5.7,7.2]};
  const preview=[],labels=[];
  const readAt=async address=>({ok:true,key:address.cell?'b':'a',address,name:address.cell?'완두':'토마토',label:'재배상자 '+address.cell,
    metric,layer,value:address.cell?6.7:5.9,day:1,hour:8,minute:24+address.cell,at:address.cell});
  const sampler=createFieldSampler({readAt,getView:()=>view,paint(){},announce(t){labels.push(t);},preview:c=>preview.push(c)});
  sampler.open(metric);assert.ok(sampler.modeTo('core'));
  await sampler.sample({site:a,part:'soil',soilLayer:'surface',depthCm:1.1},true);
  assert.equal(sampler.next,'a');assert.match(labels.pop(),/뿌리층 3–14 cm/);assert.deepEqual(preview,[]);
  await sampler.sample({site:a,part:'soil',soilLayer:'root',depthCm:7.6},true);
  assert.match(sampler.html(),/비교할 깊이의 흙/);
  assert.ok(sampler.modeTo('area'));sampler.setSite('b');await sampler.sample({site:sampler.site()},false);
  const markup=sampler.html();
  assert.match(markup,/pH 5\.9/);assert.match(markup,/pH 6\.7/);assert.match(markup,/pH 5\.7–7\.2/);
  assert.match(markup,/7\.6 cm/);assert.match(markup,/뿌리층 3–14 cm/);assert.match(markup,/1일 08:25/);assert.equal(preview.at(-1).phase,'read');assert.equal(preview.at(-1).value,6.7);
  assert.deepEqual(view.targets,[one]);assert.equal(labels.length,2);
  assert.match(readingDifference({value:40,key:'a'},{value:57,key:'b',metric:{label:'수분',unit:'%',precision:0}}),/17%p/);
  assert.equal(measureRange(5.8,7.2,'pH',1),'pH 5.8–7.2');
});


test('a mixed windscreen group keeps individual facings, while a chosen facing stages each affected row',()=>{
  const targets=[
    {key:'a',label:'첫 뿌리',name:'구절초',wind:{bearing:180,from:'남',facing:'north',shelter:.12},settings:{screen:2}},
    {key:'b',label:'둘째 뿌리',name:'구절초',wind:{bearing:180,from:'남',facing:'south',shelter:.68},settings:{screen:2}},
  ];
  const quote={affectedTargets:targets.map(t=>({key:t.key,reason:'apply',windBefore:t.wind,windAfter:{...t.wind,facing:'east',shelter:.1}}))};
  const view={targets};
  assert.match(windControl(view,null,3),/포기별 방향 유지/);
  const east=windControl(view,quote,3,'east');
  assert.match(east,/2단 · 북 → 3단 · 동/);assert.match(east,/2단 · 남 → 3단 · 동/);
});
test('flower details use crop-specific visit clocks and group watering describes the shared border',()=>{
  const fruit={cell:2,cropId:'strawberry',varietyId:'standard',growth:.44,seconds:1.7,target:8,ready:false};
  const a={stageName:'개화',bloomingCount:2,total:7,flying:true,visiting:true,targets:[fruit]};
  const view={targets:[{key:'flower',pollination:a}]};
  const field=flowerObservation(view);assert.match(field,/2\/7포기 개화/);assert.match(field,/봄빛딸기/);assert.match(field,/1.7 초 \/ 8 초/);
  const b={...a,targets:[{...fruit,seconds:8,ready:true}]},point={untreatedByTarget:[{key:'flower',pollination:a}],treatedByTarget:[{key:'flower',pollination:b}]};
  assert.match(flowerForecast(point,'flower','pollinatedPlants'),/1.7 초 → 8 초 \/ 8 초/);
  assert.equal(flowerForecast(point,'flower','moisture'),'');
  assert.equal(sharedWaterLabel([{address:{kind:'border'},kind:'water'}]),'공동 꽃화단 수분');
});
test('nutrition details distinguish the growth-rate change of each nutrient at the stage it was applied',()=>{
  const nitrogen={before:78,after:87,ideal:[45,73],growth:.24,rateChange:-1.45};
  const phosphorus={before:42,after:56,ideal:[54,80],growth:.24,rateChange:2.5};
  const target={name:'아침당근',label:'첫째 칸',nutrition:{nitrogen,phosphorus}},view={targets:[target]};
  assert.match(nutrientResponse(view,{affectedTargets:[target]},'estimate'),/−1.45%p/);
  const history=nutrientResponse(view,null,'history','phosphorus');
  assert.match(history,/생장 24%/);assert.match(history,/\+2.50%p/);assert.doesNotMatch(history,/질소/);
  target.nutrition.phosphorus={...phosphorus,growth:1,phaseLabel:'뿌리·활착기',growthLabel:'번식컵 뿌리내림'};
  target.propagation={kind:'runner',limit:1,progress:1,transplantGrowth:.18};
  const rooted=nutrientResponse(view,null,'history','phosphorus');
  assert.match(rooted,/뿌리·활착기 · 번식컵 뿌리내림 100%/);assert.match(rooted,/떼어 내면 생장 18%인 딸기 묘/);
  assert.doesNotMatch(nutrientResponse(view,null,'history','nitrogen'),/뿌리내림이 끝났습니다/);
});

test('the number plate in each cover crop bed has no selectable or keyboard plant address',()=>{
  for(const cropId of ['clover','rye','buckwheat']){
    const count=coverPlantCount(cropId),addresses=Array.from({length:count},(_,tuft)=>({kind:'cover',regionId:'coast',bed:2,tuft}));
    const candidates=addresses.map((address,i)=>({name:cropId,key:String(i),cropId,address,selected:i===0,reachable:i===1}));
    const view={selection:{anchor:addresses[0]},targets:[candidates[0]],candidates},grid=plantingGrid(view);
    const sign=(grid.rows-1)*grid.columns,present=new Set(addresses.map(a=>{const g=coverPlantGrid(cropId,a.tuft);return g.row*grid.columns+g.col;}));
    assert.equal(present.has(sign),false);assert.equal(nextGridCell(sign+6,'Home',p=>present.has(p),grid.columns,grid.rows),sign+1);
    assert.equal(nextGridCell(sign-7,'ArrowDown',p=>present.has(p),grid.columns,grid.rows),sign-7);
    const html=candidatePanel(view,{grid,mode:'group',cap:2});
    assert.equal((html.match(/data-tuft=/g)??[]).length,count);assert.equal((html.match(/class="care-grid-sign"/g)??[]).length,1);
    assert.doesNotMatch(html,new RegExp('data-position="'+sign+'"'));
  }
});

test('kept readings retain specimen, time and exact depth and enter A only on explicit choice',async()=>{
  const address={...site,cell:0},layer={id:'root',label:'뿌리층',depth:[3,14],metricIds:['ph']};
  const metric={id:'ph',label:'토양 pH',unit:'pH',precision:1,ideal:[5.5,7]};
  const view={targets:[{key:'here',address,layers:[layer]}],candidates:[{key:'here',address,name:'오늘 당근',label:'1번 칸'}]};
  const reading={ok:true,key:'here',address,layer,metric,value:6.1,at:12.45,day:1,hour:8,minute:17,name:'어제 당근',label:'1번 칸'};
  const saved=[],announcements=[];let calls=0,now=reading;
  const sampler=createFieldSampler({getView:()=>view,readAt:()=>now,paint(){},announce:s=>announcements.push(s),
    keptReadings:id=>saved.filter(s=>s.metric.id===id),
    keepReading:s=>{calls++;saved.unshift({...s,id:'measurement-1',regionLabel:'이슬골 정원',occupant:'same'});return {ok:true,id:'measurement-1',message:'기록했습니다.'};}});
  sampler.open(metric);sampler.modeTo('core');
  await sampler.sample({site:address,part:'soil',soilLayer:'root',depthCm:7.4},true);
  await Promise.all([sampler.keep('a'),sampler.keep('a')]);await sampler.keep('a');
  assert.equal(calls,1);assert.equal(saved[0].at,12.45);assert.equal(saved[0].depthCm,7.4);
  assert.match(sampler.html(),/일지에 남김/);assert.match(announcements.at(-1),/이미 일지/);
  sampler.close(true);saved[0].occupant='changed';now={...reading,day:2,hour:9,value:6.7,at:274,name:'오늘 당근'};
  sampler.open(metric);assert.doesNotMatch(sampler.html(),/class="care-sample-card"/);
  assert.match(sampler.html(),/이슬골 정원 · 1번 칸 · 뿌리층 7.4 cm · 현재 다른 식물/);
  sampler.slot('b');await sampler.sample({site:address},false);sampler.pickKept('measurement-1');
  assert.ok(sampler.load());const html=sampler.html();
  assert.match(html,/1일 08:17/);assert.match(html,/2일 09:17/);assert.match(html,/비교 포기의 값이 기준보다 0.6 높습니다/);
  assert.equal(sampler.next,'b');assert.equal(calls,1);assert.equal(saved.length,1);assert.deepEqual(sampler.site(),address);
  sampler.close(true);sampler.open({...metric,id:'temperature'});assert.doesNotMatch(sampler.html(),/일지에서 기준값/);assert.equal(sampler.load(),false);
});


test('closing with held Return blocks its repeat on the restored world button until release',()=>{
  const box=new EventTarget(),doc=new EventTarget(),win=new EventTarget(),abort=new AbortController();
  const close=guardClosingKey(box,doc,win,{signal:abort.signal});
  function key(target,type,code,repeat=false){
    const event=Object.assign(new Event(type,{cancelable:true}),{code,repeat});
    return target.dispatchEvent(event);
  }
  key(box,'keydown','Enter');close();
  assert.equal(key(doc,'keydown','Enter',true),false);assert.equal(key(doc,'keydown','KeyF'),true);
  assert.equal(key(doc,'keyup','Enter'),false);assert.equal(key(doc,'keydown','Enter'),true);
  key(box,'keydown','Space');key(doc,'keyup','Space');close();assert.equal(key(doc,'keydown','Space'),true);
  key(box,'keydown','Escape');close();win.dispatchEvent(new Event('blur'));assert.equal(key(doc,'keydown','Escape',true),true);
  abort.abort();
});


test('keyboard remeasurement reports real core contact only for the same plant, depth and soil layer',async()=>{
  const address={...site,cell:0},m={id:'ph',label:'토양 pH',unit:'pH',precision:1,ideal:[5.8,7.2]},
    layer={id:'root',label:'뿌리층',depth:[3,14],metricIds:['ph']};
  const row={address,key:'here',name:'노을당근',label:'첫 칸',layers:[layer]},view={targets:[row],candidates:[row]};
  const previous={...row,metric:m,layer,id:'note',regionLabel:'이슬골',value:6.2,at:120,day:1,hour:13,minute:2,depthCm:7.58,occupant:'same'};
  const live={...row,metric:m,layer,ok:true,value:6.1,at:242,day:2,hour:9,minute:0},played=[];
  let hit={site:address,part:'soil',soilFace:'sample',soilLayer:'root',depthCm:7.581,point:{x:0,y:.45,z:0}},requests=0;
  const sampler=createFieldSampler({readAt:()=>live,getView:()=>view,paint(){},announce(){},preview:p=>played.push(p),keptReadings:()=>[previous],
    coreHit:(a,cm)=>{requests++;assert.deepEqual(a,address);assert.equal(cm,7.58);return hit;}});
  sampler.open(m);sampler.modeTo('core');assert.ok(sampler.load('note'));await sampler.sampleHere();
  assert.equal(requests,1);assert.equal(played.at(-1).hit.depthCm,7.581);assert.match(sampler.html(),/뿌리층 7.6 cm.*2일 09:00/s);
  hit=null;await sampler.sampleHere();assert.equal(requests,2);assert.equal(played.at(-1).hit.point,undefined);assert.match(sampler.html(),/비교 밭흙[\s\S]*뿌리층 3–14 cm/);
  row.layers=[{...layer,label:'새 화분 배양토'}];await sampler.sampleHere();assert.equal(requests,2);
  row.layers=[layer];previous.occupant='changed';sampler.load('note');await sampler.sampleHere();assert.equal(requests,2);
});


test('forest observations distinguish stored root stress from current water and expose the actual gate only on request',()=>{
  const metrics=[{id:'moisture',label:'뿌리 수분',unit:'%',precision:0},{id:'waterlogging',label:'누적 과습',unit:'%',precision:1},
    {id:'rootGrowth',label:'과습에 따른 생장 배율',unit:'%',precision:1}];
  const view={metrics,targets:[{readings:{moisture:69},mistRoots:{waterlogging:86,rootGrowth:68,drainLabel:'살살 흘려보내기',trendLabel:'회복 중'}}]};
  const html=mistRootContext(view,true);
  for(const text of ['69%','86.0%','68.0%','회복 중','살살 흘려보내기','숲 배수 수문으로 걷기'])assert.ok(html.includes(text));
  assert.doesNotMatch(mistRootContext(view),/data-care="mist-drain"/);assert.equal(mistRootContext({metrics,targets:[{}]},true),'');
});

test('a graft and its original trunk are two named parts with one root treatment or two canopy treatments',()=>{
  const parts=['graft','tree'].map(kind=>({name:kind==='tree'?'반달자두':'아침자두',address:{kind,regionId:'meadow',slot:0}}));
  assert.equal(targetTitle({targets:parts}),'원줄기와 접가지');
  assert.equal(targetTitle({targets:[parts[0],{...parts[1],address:{...parts[1].address,slot:1}}]}),'과수원 2부위');
  assert.equal(targetUnit(parts),'부위');
  assert.equal(applicationFootprint({affected:2,applicationUnits:1,unitKind:'soil'}),'뿌리 흙 1곳');
  assert.equal(applicationFootprint({affected:2,applicationUnits:2,unitKind:'plant'}),'부위별 손질 2회');
  assert.equal(applicationFootprint({affected:2}),'');
  assert.equal(sharedWaterLabel([{...parts[1],kind:'water'}]),'같은 나무의 수분');
});

test('the condition preview keeps a visible distinction between a limit and a reading just outside it',()=>{
  const action=CARE_ACTIONS.pruneSick,view={targets:[{address:{kind:'tree'}},{address:{kind:'graft'}}],
    metrics:[{id:'disease',label:'병반 부담',unit:'점',precision:0}]};
  const quote=(value)=>({affectedTargets:[{key:'tree/highland/0',label:'원줄기',name:'사과',ideal:[0,20],reason:'apply',
    reading:value,primaryBefore:value,primaryAfter:value-15,delta:value-20}],excludedTargets:[]});
  assert.match(scopeControl(view,action,'needed',quote(20.1)),/20.1 점 → 5.1 점/);
  assert.match(scopeControl(view,action,'needed',quote(20.001)),/20 점 초과 → 5 점/);
  assert.match(scopeControl(view,action,'needed',quote(24.2)),/24 점 → 9 점/);
});

test('cottage climate labels distinguish the window sampling time from the current canopy reading and habitat preference',()=>{
  const travelCase={window:{hour:6,minute:0,temperature:20,humidity:58},lid:'closed',preferredLid:'closed',origin:'mist',
    originLabel:'비안개숲',stageName:'잎이 퍼지는 중',optimalMoisture:80,lidDrying:26,lidGrowth:113};
  const climate={day:3,hour:9,minute:12,season:'봄',weather:'맑음',temperature:20,humidity:58};
  const metrics=[{id:'temperature',value:23.5,precision:1,label:'잎 주변 온도',unit:'°C'}];
  const plant={name:'첫이슬토란',growth:.75,fruitProgress:0,indoor:true,climate,travelCase,address:{kind:'case',regionId:'meadow'}};
  const cottage=climateContext({targets:[plant],metrics});
  assert.match(cottage,/유리 뚜껑 닫힘/);assert.match(cottage,/06:00에 들어온 창가 공기/);assert.match(cottage,/20.0°C/);assert.match(cottage,/23.5°C/);
  assert.match(cottage,/모주 생장 75%/);assert.match(cottage,/비안개숲/);assert.match(cottage,/26.0%/);assert.match(cottage,/113%/);
  const exhibit={...plant,travelCase:null,address:{kind:'hall',wing:'coast',regionId:'highland',slot:0}};
  const greenhouse=climateContext({targets:[exhibit],metrics});
  assert.match(greenhouse,/모래 화단의 온난 해안 바람/);assert.match(greenhouse,/파도곶 정원에서 들어온 공기/);
  assert.doesNotMatch(greenhouse,/유리 뚜껑/);
});

test('same-tick readings may be kept for changed equipment or a new occupant, and a held copy stays identifiable',async()=>{
  const address={kind:'mist',regionId:'mist',slot:0},row={key:'mist/mist/0',address,name:'우산잎토란',label:'샘안 두둑'};
  const metric={id:'moisture',label:'뿌리 수분',unit:'%',ideal:[60,95]},view={targets:[row],candidates:[row]};
  const original={...row,ok:true,metric,value:75,day:2,at:276,hour:12,minute:0,cropId:'taro',varietyId:'standard',
    setting:{kind:'mist',drain:'hold'},contextLabel:'돌물꼬 · 물 가두기'};
  const saved=[{...original,id:'a',occupant:'same'}];let current=original,writes=0;
  const sampler=createFieldSampler({getView:()=>view,readAt:()=>current,paint(){},announce(){},keptReadings:()=>saved,
    keepReading:s=>{const id='b'+(++writes);saved.push({...s,id,occupant:'same'});return {ok:true,id};}});
  sampler.open(metric);await sampler.sampleHere();await sampler.keep('a');assert.equal(writes,0);
  current={...original,setting:{kind:'mist',drain:'soft-drain'},contextLabel:'돌물꼬 · 살살 흘려보내기'};
  await sampler.sampleHere();assert.match(sampler.html(),/돌물꼬 · 살살 흘려보내기/);await sampler.keep('b');assert.equal(writes,1);
  sampler.close(true);for(const old of saved)old.occupant='changed';current=original;
  sampler.open(metric);assert.ok(sampler.load('a'));await sampler.keep('a');assert.equal(writes,1);
  await sampler.sampleHere();await sampler.keep('b');assert.equal(writes,2);
});

test('wet-weather surface readings distinguish the native canopy from additional treatment and retain both pot positions',()=>{
  const pot={address:{kind:'pot'},label:'1번 토분',climate:{weatherId:'rain'},precipitationAccess:.68,physiology:{rainRate:94}};
  const open={...pot,label:'2번 토분',precipitationAccess:1};
  const wet=groundPrecipitation({targets:[pot,open]});assert.match(wet,/1번 토분 · 갈대발 아래.*68%/);assert.match(wet,/2번 토분 · 하늘에 열린 자리.*100%/);assert.doesNotMatch(wet,/94%/);
  assert.match(groundPrecipitation({targets:[{...pot,indoor:true,address:{kind:'hall'},precipitationAccess:0}]}),/지붕 아래.*0%/);
  assert.equal(groundPrecipitation({targets:[{...pot,climate:{weatherId:'clear'}}]}),'');
});

test('runner root completion and a tray growth limit refer to the transferred plant rather than its mother',()=>{
  const runner={key:'cup',label:'1번 번식컵',name:'봄빛딸기',propagation:{kind:'runner',stage:'rooted',stageName:'뿌리내림 완료',progress:1,limit:1,liftAt:1,transplantGrowth:.18}};
  const mother={key:'mother',label:'1번 밭',name:'봄빛딸기'},view={targets:[mother,runner]};
  assert.match(propagationObservation(view),/뿌리내림 100%.*18%인 딸기 모종/s);assert.equal(propagationObservation(view,'mother'),'');
  const tray={...runner,propagation:{kind:'tray',stage:'full',stageName:'상자 생장 한도',progress:.42,limit:.42,liftAt:.12,transplantGrowth:.42}};
  assert.match(propagationObservation({targets:[tray]}),/모종 생장 42%.*12%부터/s);
  const cup={key:'cup',runnerRoots:100,propagation:runner.propagation},original={key:'mother',growth:86};
  const point={treated:{runnerRoots:100,growth:86},untreated:{runnerRoots:100,growth:86},treatedByTarget:[cup,original],untreatedByTarget:[cup,original]};
  const f={metrics:[{id:'growth'},{id:'runnerRoots'}],points:[point]};
  assert.deepEqual(forecastMetricsFor(f).map(m=>m.id),['growth','runnerRoots']);
  assert.deepEqual(forecastMetricsFor(f,'mother').map(m=>m.id),['growth']);assert.deepEqual(forecastMetricsFor(f,'cup').map(m=>m.id),['runnerRoots']);
  assert.match(propagationForecast(point,'','runnerRoots'),/선택 2포기 중 1포기.*18%/);
});

test('a transplanted leaf reading follows the living seedling and distinguishes its original plot from a replacement',async()=>{
  const old={key:'runner/meadow/3/0',address:{kind:'runner',regionId:'meadow',bed:3,cell:0},label:'4번 밭 번식컵'};
  const destination={key:'bed/coast/0/1',address:{kind:'bed',regionId:'coast',bed:0,cell:1},label:'1번 밭 2번 칸'};
  const metric={id:'pests',label:'해충',unit:'점',precision:1},plant={name:'첫눈딸기',cropId:'strawberry',varietyId:'early'};
  const reading={...old,...plant,ok:true,at:20,day:1,hour:8,minute:0,value:5,metric};
  const stored={...reading,id:'cup-note',occupant:'same',regionLabel:'이슬골 정원',currentKey:destination.key,currentLabel:'파도곶 정원 · 1번 밭 2번 칸'};
  const view={targets:[{...destination,...plant}],candidates:[{...destination,...plant}]},kept=[stored];let live={...reading,...destination,value:4},writes=0;
  const sampler=createFieldSampler({getView:()=>view,readAt:()=>live,keptReadings:()=>kept,paint(){},announce(){},
    keepReading:()=>{writes++;return {ok:true,id:'new-note'};}});
  sampler.open(metric);assert.ok(sampler.load(stored.id));assert.deepEqual(sampler.site(),destination.address);
  await sampler.sampleHere();let html=sampler.html();
  assert.match(html,/측정한 곳 · 이슬골 정원 · 4번 밭 번식컵/);assert.match(html,/현재 위치 · 파도곶 정원 · 1번 밭 2번 칸/);
  assert.match(html,/옮긴 포기에서 다시 잰 값이 기준보다 1.0 점 낮습니다/);
  await sampler.keep('a');assert.equal(writes,0);
  live={...reading};await sampler.sampleHere();assert.doesNotMatch(sampler.html(),/옮긴 포기에서 다시 잰 값이/);
  await sampler.keep('b');assert.equal(writes,1);
  for(const [occupant,expected] of [['carried','현재 위치 · 운반 화분'],['ended','옮긴 포기의 재배 종료']]){
    stored.occupant=occupant;stored.currentLabel=occupant==='carried'?'운반 화분':null;
    sampler.open(metric);sampler.load(stored.id);assert.ok(sampler.html().includes(expected));
    assert.match(readingDifference(stored,{...reading,...destination,value:4}),/비교 포기/);
  }
});


test('field locations identify the two native cottage cases and compare their measured air',()=>{
  assert.equal(readingPlace({kind:'case',regionId:'meadow'}),'이슬골 오두막');
  assert.equal(readingPlace({kind:'case',regionId:'coast'}),'파도곶 오두막');
  assert.equal(readingPlace({kind:'bed',regionId:'coast'}),'파도곶 정원');
  const leaf={id:'pests',unit:'점',precision:0};
  const relative=readingDifference({key:'cup',currentKey:'field',occupant:'same',value:19.58},{key:'field',value:19.45,metric:leaf});
  assert.match(relative,/1 점 미만 낮습니다/);assert.doesNotMatch(relative,/0 점 낮습니다/);
  const metric={id:'temperature',label:'잎 주변 온도',unit:'°C',precision:1};
  assert.equal(readingDifference({key:'case/meadow',value:20,occupant:'empty'},{key:'case/coast',value:22,metric}),
    '비교 자리에서 잰 값이 기준보다 2.0°C 높습니다.');
});
test('the harvest ledger explains only bonuses recorded at harvest and retains older total-only receipts',()=>{
  const key='bed/meadow/0/0',ctx={farm:createFarm()};
  const observed={key,originKey:key,since:0,lastAt:1,actions:1,observations:1,rootMin:42,rootMax:44,dry:0,wet:0,balanced:1,diseaseFirst:2,diseaseAfterLast:2};
  const base={key,cropId:'pumpkin',varietyId:'standard',quantity:3,at:10,plants:[observed]};
  const render=receipt=>harvestCards(ctx,[{row:{...base,...receipt},index:0}],0,{when:()=>'',place:()=>''});
  assert.match(render({quantity:2,bonuses:{pollination:1}}),/기본 1개 · 꽃가루받이 \+1개/);
  assert.match(render({cropId:'tomato',quantity:2,bonuses:{trellis:1}}),/기본 1개 · 지지대 \+1개/);
  const treeKey='tree/meadow/0',tree={key:treeKey,cropId:'plum',varietyId:'early',plants:[{...observed,key:treeKey,originKey:treeKey}]};
  assert.match(render({...tree,bonuses:{pruning:1}}),/기본 2개 · 가지 다듬기 \+1개/);
  assert.match(render({...tree,varietyId:'standard',bonuses:{}}),/기본 3개/);
  assert.doesNotMatch(render({...tree,varietyId:'standard'}),/기본 3개|꽃가루받이|지지대|가지 다듬기/);
});

test('rotation compares the old crop and successor at the original measured centimetre of the same bed soil',async()=>{
  const address={kind:'bed',regionId:'meadow',bed:0,cell:1},key='bed/meadow/0/1',layer={id:'root',label:'뿌리층',depth:[3,14],metricIds:['ph']};
  const metric={id:'ph',label:'토양 pH',unit:'pH',precision:1,ideal:[5.8,7.2]};
  const carrot={ok:true,key,address,label:'1번 밭 2번 칸',name:'아침당근',cropId:'carrot',varietyId:'early',metric,value:6.1,at:20,day:1,hour:8,minute:0,layer,depthCm:7.6,
    coreOffsetMm:{x:25,z:-109},occupant:'changed',canRevisitSoil:true,id:'previous-carrot'};
  const tomato={ok:true,key,address,label:carrot.label,name:'홍등토마토',cropId:'tomato',varietyId:'standard',metric,value:6.5,at:260,day:2,hour:8,minute:0,layers:[layer]};
  const view={targets:[tomato],candidates:[tomato]},depths=[];let contact=true,calls=0,physical=7.602;
  const sampler=createFieldSampler({getView:()=>view,readAt:()=>tomato,paint(){},announce(){},keptReadings:()=>[carrot],coreOffset:()=>({x:70,z:90}),
    keepReading:s=>{depths.push(s.depthCm);return {ok:true,id:'tomato-'+depths.length};},
    coreHit:(site,cm)=>{calls++;assert.deepEqual(site,address);assert.equal(cm,7.6);return contact?{site,part:'soil',soilFace:'sample',soilLayer:'root',depthCm:physical}:null;}});
  sampler.open(metric);sampler.modeTo('core');sampler.load(carrot.id);assert.equal(sampler.referenceDepth(),7.6);assert.match(sampler.html(),/기준 깊이는 7.6 cm/);
  assert.deepEqual(sampler.referenceOffset(),carrot.coreOffsetMm);assert(sampler.place(true));
  assert(sampler.accepts({site:address,part:'soil',soilFace:'ground'}));
  assert(!sampler.accepts({site:{...address,cell:0},part:'soil',soilFace:'ground'}));
  assert(!sampler.accepts({site:address,part:'leaf'}));
  assert.equal(await sampler.sampleHere(true),null);assert.equal(calls,0);
  assert(sampler.place(false));assert.equal(sampler.referenceDepth(),7.6);
  await sampler.sampleHere();assert.equal(calls,1);let html=sampler.html();
  assert.match(html,/기준 밭흙/);assert.match(html,/이전 작물 · 아침당근/);assert.match(html,/비교 밭흙/);assert.match(html,/후작 · 홍등토마토/);
  assert.match(html,/같은 밭흙에서 다시 잰 값이 기준보다 0.4 높습니다/);assert.doesNotMatch(html,/같은 포기/);
  assert.match(readingDifference(carrot,{...tomato,depthCm:10.1}),/같은 밭의 다른 깊이에서 잰 값/);
  assert.match(readingDifference(carrot,{...tomato,depthCm:7.6,coreOffsetMm:{x:70,z:90}}),/같은 밭의 다른 자리에서/);
  await sampler.keep('b');assert.equal(depths.at(-1),7.602);
  physical=7.6+1.02e-12;await sampler.sampleHere();await sampler.keep('b');assert.equal(depths.at(-1),carrot.depthCm);
  physical=7.6+2e-7;await sampler.sampleHere();await sampler.keep('b');assert.equal(depths.at(-1),physical);
  contact=false;await sampler.sampleHere();assert.equal(calls,4);assert.match(sampler.html(),/비교 밭흙[\s\S]*뿌리층 3–14 cm/);
  view.targets[0]={...tomato,layers:[{...layer,depth:[3,16]}]};assert.equal(sampler.referenceDepth(),null);
  view.targets[0]=tomato;sampler.close(true);carrot.canRevisitSoil=false;sampler.open(metric);sampler.modeTo('core');sampler.load(carrot.id);assert.equal(sampler.referenceDepth(),null);
});

test('the field notebook names the locations in picker options only when readings would otherwise have identical names',()=>{
  const metric={id:'temperature',label:'잎 주변 온도',unit:'°C',precision:1};
  const common={name:'홍등토마토',metric,day:1,hour:8,minute:0,value:20,regionLabel:'이슬골 정원',occupant:'same'};
  const rows=[1,2,3].map(i=>({...common,id:String(i),key:'bed/meadow/0/'+i,address:{...site,cell:i},label:i+'번 칸',value:i===3?22:20}));
  const sampler=createFieldSampler({getView:()=>({targets:[rows[0]],candidates:rows}),readAt(){},paint(){},announce(){},keptReadings:()=>rows});
  sampler.open(metric);const picker=sampler.html().match(/name="care-sample-kept">([\s\S]*?)<\/select>/)[1];
  assert.match(picker,/20.0°C · 이슬골 정원 · 1번 칸<\/option>/);assert.match(picker,/20.0°C · 이슬골 정원 · 2번 칸<\/option>/);
  assert.match(picker,/22.0°C<\/option>/);
});

test('a cover crop shows the shared water entering all roots even when the selected tuft was not sprinkled',()=>{
  const watered={infiltration:{pending:22,duration:45,sharedPending:22/27,sharedDuration:45}};
  const neighbour={infiltration:{pending:0,duration:0,sharedPending:22/27,sharedDuration:45}};
  for(const targets of [[watered],[neighbour],[watered,neighbour]]){
    const text=waterTransit(targets);
    assert.match(text,/풋거름 밭 공동 수분 \+0.8%p/);assert.match(text,/약 45초/);
  }
  assert.match(waterTransit([{infiltration:{pending:22,duration:45}}]),/남은 수분 \+22\.0%p/);
  assert.equal(waterTransit([{infiltration:{pending:0,duration:0,sharedPending:0,sharedDuration:0}}]),'');
});

test('native presses survive a delayed tap and release on scroll cancellation, lost mouseup, or leaving the window',()=>{
  const events=()=>{
    const listeners=new Map();
    return {addEventListener(type,fn){listeners.set(type,fn);},fire(type,event={}){listeners.get(type)?.(event);}};
  };
  const dialog=events(),win=events(),timers=[],native={closest(){return this;}};
  let openPicker=false,resumed=0;
  dialog.querySelector=selector=>openPicker&&selector.includes('select:open')?native:null;
  win.CSS={supports:()=>true};win.setTimeout=fn=>timers.push(fn);
  const guard=bindCareControlHold(dialog,win,{},()=>resumed++);
  const down=(id,target=native)=>dialog.fire('pointerdown',{button:0,pointerId:id,target});
  down(1);down(2);win.fire('pointerup',{pointerId:1,pointerType:'touch'});
  assert.equal(guard.active(),true);
  dialog.fire('click',{pointerId:1});assert.equal(guard.active(),true);
  win.fire('pointercancel',{pointerId:2});assert.equal(guard.active(),false);
  down(1);timers.shift()();assert.equal(guard.active(),true);
  win.fire('pointermove',{pointerId:1,pointerType:'mouse',buttons:0});assert.equal(guard.active(),false);
  down(3);win.fire('blur');assert.equal(guard.active(),false);
  down(4,{closest:()=>null});assert.equal(guard.active(),false);
  openPicker=true;assert.equal(guard.active(),true);openPicker=false;dialog.fire('change');
  assert.equal(guard.active(),false);assert.ok(resumed>0);
});

test('the optional surface map shows the nine simultaneous readings and marks only the exact chosen site',async()=>{
  const {inspectPlantCare,applyPlantCare}=await import('../src/plant-care.js');
  const {BED_SURFACE_POINTS}=await import('../src/soil-water-spots.js');
  const {localSurfaceMoisture}=await import('../src/plant-care-water.js');
  const ctx={farm:createFarm()},key='bed/meadow/0/0',east=BED_SURFACE_POINTS[5];
  assert(applyPlantCare(ctx,key,'sprinkle',1,{waterSpot:{key,...east}}).ok);
  const view=inspectPlantCare(ctx,key),row=view.targets[0],metric=view.metrics.find(m=>m.id==='surfaceMoisture');
  const sampler=createFieldSampler({getView:()=>view,readAt(){},coreOffset:()=>east,coreHit(){},paint(){},announce(){}});
  sampler.open(metric);assert(!sampler.html().includes('sample-map-site'));assert(sampler.modeTo('core'));
  const markup=sampler.html(),points=[...markup.matchAll(/data-care="sample-map-site" data-id="(\d+)" aria-pressed="(true|false)"/g)];
  assert.equal(points.length,9);
  assert.equal((markup.match(/tabindex="0"/g)??[]).length,1);
  assert.match(markup,/data-id="5" aria-pressed="true" tabindex="0"/);
  const cells=points.map(([,i,pressed])=>{
    assert.equal(pressed,Number(i)===5?'true':'false');
    const number={textContent:''};
    return {dataset:{id:i,care:'sample-map-site'},querySelector:()=>number,setAttribute(name,v){this[name]=v;}};
  });
  const time={},basis={},map={querySelector:selector=>selector==='time'?time:basis,querySelectorAll:()=>cells};
  syncSurfaceMap(map,row);assert.match(time.textContent,/일/);
  cells.forEach((cell,i)=>assert(cell['aria-label'].includes(Math.round(localSurfaceMoisture(row,BED_SURFACE_POINTS[i]))+'%')));
  const later={...row,climate:{...row.climate,minute:row.climate.minute+1}};
  syncSurfaceMap(map,later);assert.equal(sampler.html(),markup);
  const projection=BED_SURFACE_POINTS.map(o=>({before:localSurfaceMoisture(row,o),after:93}));
  syncSurfaceMap(map,row,projection);assert.match(basis.textContent,/현재 → 적용 직후/);
  assert.match(cells[5]['aria-label'],/현재 .*%, 적용 직후 93%/);assert.equal(cells[5].dataset.wet,'4');
  assert(localSurfaceMoisture(row,east)>localSurfaceMoisture(row,BED_SURFACE_POINTS[3])+20);
  assert(sampler.place(true));assert(!sampler.html().includes('sample-map-site'));
});
