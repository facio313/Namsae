import {escapeText as safe} from './panel-text.js';
import {BED_SURFACE_POINTS} from './soil-water-spots.js';
import {isCoreMoisture,localSurfaceMoisture} from './plant-care-water.js';
import {bedOffsetLabel,sameBedOffset} from './care-soil-position.js';
import {CARE_METRICS} from './plant-care-catalog.js';
import {isBedSoilMetric,readingPlantKey,sameFieldSetting} from './care-observations.js';
import {glyph,matchesSite,measure,measureRange,targetUnit} from './plant-care-display.js';

const clock=s=>s.day+'일 '+String(s.hour).padStart(2,'0')+':'+String(s.minute).padStart(2,'0');
const layerText=layer=>layer.label+' '+measureRange(...layer.depth,'cm',0);
const location=s=>[s.regionLabel,s.label].filter(Boolean).join(' · ');
function occupancy(s){
  if(s.occupant==='ended')return '옮긴 포기의 재배 종료';
  if(s.occupant==='carried'||(s.occupant==='same'&&s.currentKey))return s.currentLabel?'현재 위치 · '+s.currentLabel:'';
  if(s.occupant==='changed')return s.canRevisitSoil?'현재 후작이 자라는 밭':'현재 다른 식물';
  return s.occupant==='empty'?'현재 빈 자리':'';
}
const sampleLocation=s=>(s.currentKey?'측정한 곳 · ':'')+location(s);
const measuresPlace=m=>m&&CARE_METRICS[m.id]&&CARE_METRICS[m.id].group!=='health';
const liveOccupant=s=>!s.occupant||s.occupant==='same';
const bedSoil=(row,metric)=>row?.address?.kind==='bed'&&isBedSoilMetric(metric?.id);
function sameBedSoil(reference,row,metric){
  return bedSoil(reference,metric)&&bedSoil(row,metric)&&reference.key===row.key&&reference.metric?.id===metric.id&&
    !reference.currentKey&&(liveOccupant(reference)||reference.canRevisitSoil===true);
}
const depthText=s=>s.layer&&(Number.isFinite(s.depthCm)?s.layer.label+' '+measure(s.depthCm,'cm',1):layerText(s.layer));
function sameReading(a,b){
  if(!liveOccupant(a)||a.currentKey||a.cropId!==b.cropId||a.varietyId!==b.varietyId)return false;
  if(!sameFieldSetting(a.setting,b.setting)||a.pointMoisture!==b.pointMoisture||!sameBedOffset(a.coreOffsetMm,b.coreOffsetMm))return false;
  return a.key===b.key&&a.at===b.at&&a.value===b.value&&a.metric.id===b.metric.id&&a.layer?.id===b.layer?.id&&
    (a.depthCm??null)===(b.depthCm??null);
}
export function readingDifference(reference,comparison){
  const m=comparison.metric,delta=comparison.value-reference.value;
  if(Boolean(reference.pointMoisture)!==Boolean(comparison.pointMoisture)){
    return reference.pointMoisture?'기준은 측정봉이 닿은 깊이의 수분이고, 비교값은 흙층의 대표 수분입니다.':'기준은 흙층의 대표 수분이고, 비교값은 측정봉이 닿은 깊이의 수분입니다.';
  }
  const samePlant=liveOccupant(reference)&&liveOccupant(comparison)&&readingPlantKey(reference)===readingPlantKey(comparison);
  const moved=samePlant&&Boolean(reference.currentKey||comparison.currentKey);
  const soil=sameBedSoil(reference,comparison,m);
  const otherDepth=soil&&Number.isFinite(reference.depthCm)&&Number.isFinite(comparison.depthCm)&&
    measure(reference.depthCm,'',1)!==measure(comparison.depthCm,'',1);
  const otherSpot=soil&&reference.coreOffsetMm&&comparison.coreOffsetMm&&!sameBedOffset(reference.coreOffsetMm,comparison.coreOffsetMm);
  const repeated=otherSpot?(otherDepth?'같은 밭의 다른 자리와 깊이에서 잰 값이':'같은 밭의 다른 자리에서 잰 값이'):
    soil?(otherDepth?'같은 밭의 다른 깊이에서 잰 값이':'같은 밭흙에서 다시 잰 값이'):moved?'옮긴 포기에서 다시 잰 값이':'';
  if(measure(reference.value,'',m.precision)===measure(comparison.value,'',m.precision))return repeated?repeated+' 기준과 같습니다.':'두 측정값이 같습니다.';
  const unit=m.unit==='%'?'%p':m.unit==='pH'?'':m.unit;
  const other=reference.key!==comparison.key&&measuresPlace(m)?'비교 자리에서 잰 값이':'비교 '+targetUnit([comparison])+'의 값이';
  const magnitude=Math.abs(delta),display=measure(magnitude,'',m.precision);
  const amount=display===measure(0,'',m.precision)?measure(10**-(m.precision??0),unit,m.precision)+' 미만':measure(magnitude,unit,m.precision);
  return (repeated||(samePlant?'다시 잰 값이':other))+' 기준보다 '+amount+' '+(delta<0?'낮습니다.':'높습니다.');
}
const mapDirections=['북서','북쪽','북동','서쪽','포기 중심','동쪽','남서','남쪽','남동'];
export function surfaceMap(position,watering=false,picking=false){
  const spacing=Math.abs(BED_SURFACE_POINTS[0].x)/10,command=watering?'tool-map-site':'sample-map-site';
  const verb=watering?'물 줄 자리로 선택':'단면 열기';
  const selected=BED_SURFACE_POINTS.findIndex(at=>sameBedOffset(at,position)),tabStop=selected<0?4:selected;
  const cells=BED_SURFACE_POINTS.map((_,i)=>'<button type="button" data-care="'+command+'" data-id="'+i+
    '" aria-pressed="'+(i===selected)+'" tabindex="'+(i===tabStop?0:-1)+'"><small>'+mapDirections[i]+'</small><b></b></button>').join('');
  const heading=watering?'물 줄 범위 · '+(position?'선택한 흙자리':'밭 한 칸'):'겉흙 수분 지도';
  const pick=watering?'<button type="button" class="care-water-whole" data-care="tool-pick-ground" aria-pressed="'+picking+'">'+(picking?'자리 선택 취소':'화면에서 흙자리 찍기')+'</button>':'';
  const whole=watering?'<button type="button" class="care-water-whole" data-care="tool-whole-bed" aria-pressed="'+!position+'">밭 한 칸에 고르게</button>':'';
  return '<details class="care-sampler-places care-water-map" data-care-disclosure="'+(watering?'water-placement':'surface-map')+'"><summary>'+heading+'</summary>'+
    '<p><time></time>가로·세로 '+spacing+'cm 간격 · '+verb+(watering?'<span class="care-map-basis"></span>':'')+'</p>'+
    '<div role="group" aria-label="포기 주변 아홉 자리의 겉수분. 방향키로 이동하고 Enter로 선택">'+cells+'</div>'+pick+whole+'</details>';
}

// The garden clock can advance during a swipe or a screen-reader gesture.
// Update the nine values in place to preserve the controls being operated.
export function syncSurfaceMap(map,row,projection){
  if(!map||!row)return;
  const time=map.querySelector('time'),now=row.climate?clock(row.climate)+' · ':'';
  if(time.textContent!==now)time.textContent=now;
  const forecast=projection?.length===BED_SURFACE_POINTS.length?projection:null;
  const basis=map.querySelector('.care-map-basis');
  if(basis){
    const description=forecast?'겉수분 · 현재 → 적용 직후':'현재 겉수분';
    if(basis.textContent!==description)basis.textContent=description;
  }
  for(const cell of map.querySelectorAll('button[data-id]')){
    const i=Number(cell.dataset.id),change=forecast?.[i],value=change?.before??localSurfaceMoisture(row,BED_SURFACE_POINTS[i]);
    const label=change?measure(value)+' → '+measure(change.after,'%'):measure(value,'%');
    const number=cell.querySelector('b'),wet=String(Math.max(0,Math.min(4,Math.floor((change?.after??value)/20))));
    if(number.textContent!==label){
      number.textContent=label;
      const verb=cell.dataset.care==='tool-map-site'?'물 줄 자리로 선택':'단면 열기';
      const amount=change?'현재 '+measure(value,'%')+', 적용 직후 '+measure(change.after,'%'):label;
      cell.setAttribute('aria-label',mapDirections[i]+' 겉수분 '+amount+' '+verb);
    }
    if(cell.dataset.wet!==wet)cell.dataset.wet=wet;
  }
}
export function surfaceReceiptMap(estimate,actual){
  if(estimate?.values?.length!==BED_SURFACE_POINTS.length||actual?.values?.length!==BED_SURFACE_POINTS.length)return '';
  const cells=actual.values.map((value,i)=>{
    const wet=Math.max(0,Math.min(4,Math.floor(value/20))),expected=measure(estimate.values[i].after);
    return '<span class="care-map-reading" data-wet="'+wet+'"><small>'+mapDirections[i]+'</small><b>'+expected+' → '+measure(value,'%')+'</b></span>';
  }).join('');
  return '<details class="care-sampler-places care-water-map" data-care-disclosure="surface-receipt"><summary>아홉 자리의 겉수분 결과</summary>'+
    '<p>예상 '+clock(estimate.time)+' · 작업 '+clock(actual.time)+'<br>예상 겉수분 → 작업 직후</p>'+
    '<div aria-label="흙자리별 겉수분 결과">'+cells+'</div></details>';
}
function sampleCard(data,slot,next,keep,unit,successor=false){
  const object=data?(bedSoil(data,data.metric)?'밭흙':measuresPlace(data.metric)?'자리':targetUnit([data])):unit;
  const title=(slot==='a'?'기준 ':'비교 ')+object;
  if(!data)return `<button type="button" class="care-sample-slot is-empty" data-care="sample-slot" data-id="${slot}" aria-pressed="${next===slot}"><small>${title}</small>${glyph('crosshair')}<span>여기에 측정</span></button>`;
  const m=data.metric,status=occupancy(data);
  const basis=isCoreMoisture(data.address?.kind,m.id)?(data.pointMoisture?' · 이 깊이의 수분':' · 층 대표 수분'):'';
  const depth=[(depthText(data)??'')+basis,bedOffsetLabel(data.coreOffsetMm)].filter(Boolean).join(' · ');
  const name=(data.canRevisitSoil?'이전 작물 · ':successor?'후작 · ':'')+data.name;
  return `<div class="care-sample-card"><button type="button" class="care-sample-slot" data-care="sample-slot" data-id="${slot}" aria-pressed="${next===slot}" aria-label="${safe([title,name,sampleLocation(data),measure(data.value,m.unit,m.precision),depth,clock(data),data.contextLabel,status,'다음 측정을 이 칸에 담기'].filter(Boolean).join(', '))}">
    <small>${title}</small><strong>${safe(measure(data.value,m.unit,m.precision))}</strong><b>${safe(name)}</b><span>${safe(sampleLocation(data))}</span>${status?'<span>'+safe(status)+'</span>':''}
    ${m.ideal?'<span>적정 '+safe(measureRange(...m.ideal,m.unit,m.precision))+'</span>':''}
    ${depth?'<span>'+safe(depth)+'</span>':''}<small>${safe(clock(data))}</small>${data.contextLabel?'<small>'+safe(data.contextLabel)+'</small>':''}</button>${keep}</div>`;
}
export function createFieldSampler({readAt,getView,paint,announce,preview,keyOf,keepReading,keptReadings,coreHit,coreOffset}){
  let state=null,opened=false,generation=0,busy=false,saving=false,kept=[],pickedId=null;
  function refreshKept(rows=keptReadings?.(state.metric.id)??[]){
    kept=rows;
    if(!kept.some(item=>item.id===pickedId))pickedId=kept[0]?.id??null;
  }
  function isKept(data){return kept.some(item=>data.id!=null&&item.id===data.id||sameReading(item,data));}
  function keepButton(data,slot){
    if(!data||!keepReading)return '';
    const stored=isKept(data),label=stored?'일지에 남김':'일지에 남기기';
    return '<button type="button" class="care-sample-keep" data-care="sample-keep" data-id="'+slot+'" aria-disabled="'+(stored||saving)+'" aria-label="'+(slot==='a'?'기준':'비교')+' 측정값 '+label+'">'+glyph(stored?'check':'book-open')+label+'</button>';
  }
  function keptPanel(){
    if(!kept.length)return '';
    const selected=kept.find(row=>row.id===pickedId)??kept[0];
    const format=s=>[clock(s),s.name,measure(s.value,s.metric.unit,s.metric.precision),depthText(s),s.contextLabel].filter(Boolean).join(' · ');
    const labels=kept.map(format),counts=new Map();
    for(const label of labels)counts.set(label,(counts.get(label)??0)+1);
    const options=kept.map((s,i)=>{
      const label=counts.get(labels[i])>1?[labels[i],location(s),occupancy(s)].filter(Boolean).join(' · '):labels[i];
      return '<option value="'+safe(s.id)+'" '+(s.id===selected.id?'selected':'')+'>'+safe(label)+'</option>';
    });
    const previous=occupancy(selected);
    return `<details class="care-sampler-places care-sample-kept" data-care-disclosure="kept-readings"><summary>일지에서 기준값 불러오기 · ${kept.length}개</summary>
      <div><label>남겨 둔 ${safe(state.metric.label)}<select name="care-sample-kept">${options.join('')}</select></label>
      <button type="button" data-care="sample-load">${glyph('book-open')}기준값으로</button></div>
      <p>${safe([sampleLocation(selected),depthText(selected),bedOffsetLabel(selected.coreOffsetMm),selected.contextLabel,previous].filter(Boolean).join(' · '))}</p></details>`;
  }
  async function keep(slot){
    if(!opened||saving||!keepReading||!['a','b'].includes(slot)||!state[slot])return;
    const value=state[slot],seq=generation;
    if(isKept(value)){announce('이미 일지에 남긴 측정값입니다.');return;}
    saving=true;paint();
    try{
      const result=await keepReading(value);
      if(!opened||seq!==generation)return;
      refreshKept();
      if(result?.ok&&result.id&&state[slot]===value)state[slot]={...value,id:result.id};
      announce(result?.message??(result?.ok?'측정값을 일지에 남겼습니다.':'일지에 남기지 못했습니다.'));
    }catch(error){
      if(seq===generation){console.error('현장 계측 기록 실패',error);announce('측정값을 일지에 남기지 못했습니다.');}
    }finally{if(seq===generation){saving=false;paint();}}
  }
  function load(id=pickedId){
    if(!opened||busy||saving)return false;
    const value=kept.find(s=>s.id===id);
    if(!value||value.metric.id!==state.metric.id)return false;
    state.a={...value};state.next='b';state.chosenCm=null;pickedId=id;paint();
    const origin=value.canRevisitSoil?'이전 작물 '+value.name+' · 밭흙':value.name;
    announce(clock(value)+'에 잰 '+origin+'의 '+measure(value.value,value.metric.unit,value.metric.precision)+'를 기준으로 불러왔습니다.');
    return true;
  }
  function open(metric,preferredKey,rows){
    if(!readAt||!metric)return;
    const area=getView().candidates.map(c=>c.key);
    if(state?.metric.id!==metric.id||!state.area.some(key=>area.includes(key)))state={metric,a:null,b:null,next:'a',siteKey:'',area};
    else state.metric=metric;
    const first=getView().targets[0];
    if(!getView().candidates.some(c=>c.key===state.siteKey))state.siteKey=first.key;
    state.mode='area';state.placing=false;state.chosenCm=null;state.coreKey=getView().targets.find(t=>t.key===preferredKey)?.key??first.key;
    opened=true;generation++;saving=false;refreshKept(rows);
  }
  function close(erase=false){
    if(opened)preview?.({actionId:'measure',metricId:state.metric.id,dose:1,phase:'clear',hit:null});
    opened=false;generation++;busy=false;saving=false;kept=[];pickedId=null;if(erase)state=null;
  }
  function coreTarget(){return getView().targets.find(t=>t.key===state?.coreKey)??getView().targets[0];}
  function metricLayer(row){return row?.layers?.find(l=>l.metricIds.includes(state?.metric.id));}
  function canPlace(){return opened&&state.mode==='core'&&coreTarget()?.address?.kind==='bed'&&!!coreOffset;}
  function referenceOffset(){
    const ref=state?.a;
    return canPlace()&&ref&&sameBedSoil(ref,coreTarget(),state.metric)?ref.coreOffsetMm??null:null;
  }
  function place(on){
    if(!canPlace()||busy||saving)return false;
    state.placing=on;return true;
  }
  function accepts(hit){
    if(!opened||!hit?.site)return false;
    const view=getView(),candidate=view.candidates.find(c=>matchesSite(c,hit.site,keyOf));
    if(!candidate)return false;
    if(state.placing)return candidate.key===coreTarget()?.key&&hit.part==='soil'&&hit.soilFace==='ground';
    if(state.mode!=='core')return true;
    return candidate.key===coreTarget()?.key&&hit.part==='soil'&&hit.soilLayer===metricLayer(coreTarget())?.id;
  }
  function site(){
    const view=getView();if(state?.mode==='core')return coreTarget()?.address;return view.candidates.find(c=>c.key===state?.siteKey)?.address??view.targets[0]?.address;
  }
  function referenceDepth(){
    if(!opened||state.mode!=='core'||state.next!=='b')return null;
    const reference=state.a,row=coreTarget(),layer=metricLayer(row);
    if(!reference||reference.key!==row?.key||reference.metric.id!==state.metric.id||reference.currentKey||
      !(liveOccupant(reference)||sameBedSoil(reference,row,state.metric))||
      !layer||reference.layer?.id!==layer.id||reference.layer.label!==layer.label||
      !reference.layer.depth.every((cm,i)=>cm===layer.depth[i])||!Number.isFinite(reference.depthCm))return null;
    return reference.depthCm>=layer.depth[0]&&reference.depthCm<=layer.depth[1]?reference.depthCm:null;
  }
  function chosenDepth(){
    if(!opened||state.mode!=='core'||!coreHit)return null;
    const layer=metricLayer(coreTarget());if(!layer)return null;
    return state.chosenCm??referenceDepth()??(layer.depth[0]+layer.depth[1])/2;
  }
  function chooseDepth(cm){
    const layer=opened&&state.mode==='core'&&metricLayer(coreTarget());
    if(!layer||!Number.isFinite(cm)||cm<layer.depth[0]||cm>layer.depth[1])return false;
    state.chosenCm=cm;return true;
  }
  function sampleHere(atDepth=false){
    if(state?.placing){announce('선택한 포기 곁의 흙을 누르거나 시료를 뜰 방향을 고르세요.');return null;}
    const address=site(),cm=atDepth?chosenDepth():state?.chosenCm??referenceDepth();
    if(cm!==null&&coreHit){
      const hit=coreHit(address,cm);
      if(hit?.soilFace==='sample'&&accepts(hit)&&Number.isFinite(hit.depthCm)&&Math.abs(hit.depthCm-cm)<.05){
        // Reprojecting the same triangle can introduce floating-point noise in a saved depth.
        const measured=Math.abs(hit.depthCm-cm)<1e-7?{...hit,depthCm:cm}:hit;
        return sample(measured,true);
      }
      if(state.chosenCm!==null&&state.chosenCm!==undefined||atDepth){
        announce('그 깊이의 흙이 보이도록 단면을 돌리거나 다른 깊이를 고르세요.');return null;
      }
    }
    return sample({site:address},false);
  }
  async function sample(hit,point){
    if(!opened||busy||saving||state.placing)return null;
    if(!hit?.site){announce('재배지에서 실제로 보이는 포기나 주변 흙을 눌러 주세요.');return null;}
    if(point&&state.mode==='core'&&!accepts(hit)){
      const l=metricLayer(coreTarget());announce(l?layerText(l)+'에 측정봉을 대 주세요.':'측정할 포기의 단면을 골라 주세요.');return null;
    }
    const seq=generation,metricId=state.metric.id,slot=state.next;busy=true;
    try{
      const cm=point&&state.mode==='core'&&Number.isFinite(hit.depthCm)?hit.depthCm:null;
      const value=await readAt(hit.site,metricId,cm);
      if(seq!==generation||!opened)return null;
      if(!value?.ok){announce(value?.message??'이 자리의 값을 읽지 못했습니다.');return null;}
      const layer=value.layer??metricLayer(getView().targets.find(t=>t.key===value.key))??null;
      const depthCm=point&&state.mode==='core'&&layer?.id===hit.soilLayer&&Number.isFinite(hit.depthCm)?hit.depthCm:null;
      state[slot]={...value,layer,depthCm};state.siteKey=value.key;state.next='b';
      if(slot==='a')state.chosenCm=null;
      preview?.({actionId:'measure',metricId,dose:1,phase:'read',hit,layer,value:value.value});
      const result=(slot==='a'?'기준':'비교')+' · '+value.name+' · '+measure(value.value,value.metric.unit,value.metric.precision);
      announce(result,false);paint();return result;
    }catch(error){if(seq===generation){console.error('현장 계측 실패',error);announce('이 자리의 측정값을 불러오지 못했습니다.');}return null;}
    finally{if(seq===generation)busy=false;}
  }
  function html(){
    const {metric,a,b,next,siteKey,mode}=state,view=getView(),core=coreTarget(),layer=metricLayer(core);
    const candidates=mode==='core'?view.targets:view.candidates,unit=targetUnit(view.targets);
    const cardUnit=view.targets.every(t=>bedSoil(t,metric))?'밭흙':measuresPlace(metric)?'자리':unit;
    const selectedCm=chosenDepth();
    const position=canPlace()?coreOffset(core.address):null;
    const wetSpot=position&&!state.placing&&view.targets.length===1&&['moisture','surfaceMoisture'].includes(metric.id);
    const spotControl=canPlace()?`<label class="care-core-spot">시료를 뜰 흙자리
      <select name="care-core-spot"><option value="current">${safe(bedOffsetLabel(position)||'현재 흙자리')}</option>
      <option value="pick" ${state.placing?'selected':''}>3D 화면에서 고르기</option>
      ${referenceOffset()?'<option value="reference">기준 측정의 흙자리</option>':''}
      <option value="north">포기 북쪽 흙</option><option value="east">포기 동쪽 흙</option>
      <option value="south">포기 남쪽 흙</option><option value="west">포기 서쪽 흙</option></select></label>`:'';
    const control=selectedCm===null?'':`<label class="care-probe-depth">측정봉 깊이 <output>${safe(measure(selectedCm,'cm',1))}</output>
      <input type="range" name="care-probe-depth" min="${layer.depth[0]}" max="${layer.depth[1]}" step="0.1" value="${selectedCm}" aria-label="측정봉 깊이" aria-valuetext="${safe(measure(selectedCm,'cm',1))}"></label>`;
    const successor=a?.canRevisitSoil&&b&&sameBedSoil(a,b,metric);
    let message=a&&b?readingDifference(a,b):a?'다음 '+unit+'를 눌러 기준값과 비교하세요.':'재배지에서 첫 '+unit+'나 곁의 흙을 눌러 기준값을 재세요.';
    if(mode==='core'&&a&&!b)message='비교할 깊이의 흙을 누르거나 측정봉으로 다시 재세요.';
    if(a?.canRevisitSoil&&!b&&next==='b'){
      const cm=referenceDepth();
      message=cm!==null?'기준 깊이는 '+measure(cm,'cm',1)+'입니다. 측정봉을 대거나 ‘재기’로 같은 깊이를 짚으세요.':
        '후작이 자라는 같은 칸에서 밭흙을 다시 재세요.';
    }
    return `<section class="care-sampling"><div class="care-subhead"><h3>${glyph('pipette')}${safe(metric.label)} 계측</h3><button type="button" data-care="sample-close" class="care-return-tool">${glyph('chevron-left')}관찰로</button></div>
      ${layer?`<div class="care-sample-modes" role="group" aria-label="측정할 자리"><button type="button" data-care="sample-mode" data-id="area" aria-pressed="${mode==='area'}">${glyph('grid-2-x-2')}이웃 ${unit}</button><button type="button" data-care="sample-mode" data-id="core" aria-pressed="${mode==='core'}">${glyph('layers')}선택 ${unit} 단면</button></div>`:''}
      ${mode==='core'&&layer?'<p class="care-sample-layer">'+safe(core.label+' · '+layerText(layer))+'</p>':''}
      <p class="care-sampler-note">${safe(state.placing?'시료를 뜰 흙을 화면에서 눌러 주세요.':mode==='core'&&!a?'단면에서 해당 층을 눌러 기준값을 재세요.':message)}${state.placing?' <button type="button" data-care="sample-spot-cancel">취소</button>':''}</p>
      ${a||b?`<div class="care-sample-pair" role="group" aria-label="다음에 갱신할 측정값">${sampleCard(a,'a',next,keepButton(a,'a'),cardUnit)}${sampleCard(b,'b',next,keepButton(b,'b'),cardUnit,successor)}</div>`:''}
      <details class="care-sampler-places" data-care-disclosure="sampling-places"><summary>${mode==='core'?'선택한 자리에서 재기':'자리 이름으로 재기'}</summary>
        ${spotControl}${state.placing?'':control}<div><label>측정할 ${unit}<select name="care-sample-site">${candidates.map(c=>`<option value="${safe(c.key)}" ${c.key===siteKey?'selected':''}>${safe(c.label+' · '+c.name)}</option>`).join('')}</select></label>
          <button type="button" data-care="sample-here" ${state.placing?'disabled':''}>${glyph('pipette')}${control?'이 깊이에서 재기':'재기'}</button></div>
        ${wetSpot?'<button class="care-spot-water" type="button" data-care="sample-wet-spot">'+glyph('droplets')+'이 흙자리 적시기</button>':''}</details>
      ${wetSpot&&Number.isFinite(core.readings?.surfaceMoisture)?surfaceMap(position):''}
      ${keptPanel()}
      ${a&&b?'<button class="care-sample-reset" type="button" data-care="sample-reset">두 측정값 비우기</button>':''}</section>`;
  }
  return {open,close,sample,sampleHere,referenceDepth,chooseDepth,chosenDepth,referenceOffset,place,site,html,accepts,coreTarget,keep,load,
    pickKept(id){const row=kept.find(s=>String(s.id)===id);if(row){pickedId=row.id;paint();}},get layer(){return opened?metricLayer(coreTarget()):null;},
    get mode(){return opened?state.mode:null;},get placing(){return opened&&state.placing;},
    modeTo(id){
      if(!opened||!['area','core'].includes(id)||id===state.mode||id==='core'&&!metricLayer(coreTarget()))return false;
      generation++;busy=false;saving=false;state.mode=id;state.placing=false;state.chosenCm=null;if(id==='core')state.siteKey=coreTarget().key;return true;
    },
    get showing(){return opened;},get metric(){return opened?state.metric:null;},get next(){return state?.next;},
    setSite(key){if(!opened)return;const view=getView(),core=state.mode==='core';
      if((core?view.targets:view.candidates).some(c=>c.key===key)){state.siteKey=key;if(core){state.coreKey=key;state.placing=false;state.chosenCm=null;}}
    },
    slot(id){if(opened&&['a','b'].includes(id)){state.next=id;paint();}},
    clear(){if(opened){state.a=null;state.b=null;state.next='a';state.chosenCm=null;paint();}},
  };
}
