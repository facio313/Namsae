import {DAY_SECONDS,START_SECONDS,REGIONS} from './farm.js';
import {careAddress,careSiteKey,careSiteLabel,careVarietyName,resolveCareSite} from './care-sites.js';
import {inspectPlantCare,careSelection} from './plant-care.js';
import {CARE_ACTIONS,CARE_METRICS} from './plant-care-catalog.js';
import {activeCultivarSites} from './cultivar-sites.js';
import {harvestsForSite,harvestCards} from './care-harvest-journal.js';
import {forgetSavedReading,savedReadingId,savedReadingView} from './care-observations.js';
import {observationCards,observedPlant} from './care-observation-journal.js';
import {localSurfaceMoisture} from './plant-care-water.js';
import {bedOffsetLabel} from './care-soil-position.js';
import {targetUnit} from './plant-care-display.js';
import {escapeText} from './panel-text.js';

const clock=new Intl.NumberFormat('ko-KR',{minimumIntegerDigits:2,useGrouping:false});
function when(at){
  const total=at+START_SECONDS,minute=Math.floor((total%DAY_SECONDS)*1440/DAY_SECONDS);
  return (1+Math.floor(total/DAY_SECONDS))+'일째 '+clock.format(Math.floor(minute/60))+':'+clock.format(minute%60);
}
function reading(value,metric){
  if(!Number.isFinite(value))return '기록 없음';
  return metric.unit==='pH'?'pH '+value.toFixed(metric.precision??1):value.toFixed(metric.precision??0)+metric.unit;
}
function place(a){
  return a.regionId==='island'?'검은모래섬':a.regionId==='mist'?'비안개숲':REGIONS[a.regionId].name;
}
function sameOccupant(current,specimen){
  return Boolean(current&&specimen&&specimen.endedAt===undefined&&specimen.cropId===current.cropId&&specimen.varietyId===current.varietyId);
}
// Older conditional receipts recorded the selected addresses, but only
// sampled the treated plants. A still-open earlier sample proves that an
// occupant was already here before this action, including same-clock work.
function priorSpecimen(ctx,row,key){
  const history=ctx.farm.plantCare,log=history?.log??[],index=log.indexOf(row);
  // Harvest removes the whole vegetable from a garden cell or pot. Orchard
  // fruit can be picked while its tree remains, so that is not an exit.
  if((key.startsWith('bed/')||key.startsWith('pot/'))&&history?.harvests?.some(h=>h.key===key&&h.at>=row.at))return null;
  const limit=index<0?log.length:index;
  for(let i=limit-1;i>=0;i--){
    const other=log[i];
    if(other.at>row.at||index<0&&other.at===row.at)continue;
    const specimen=other.samples?.[other.targets.indexOf(key)]??other.skipped?.find(s=>s.key===key);
    if(specimen&&(specimen.endedAt===undefined||specimen.endedAt>=row.at))return specimen;
  }
  // Soil, water and air notes stay at the sampled site and end at a lift.
  // Health notes may follow a plant away and back to the same address.
  return history?.readings?.find(note=>note.key===key&&note.at<row.at&&note.endedAt===undefined&&
    !note.currentKey&&CARE_METRICS[note.metric]?.group!=='health');
}
function skippedMembers(ctx,row){
  if(!row.selection)return [];
  return row.selection.flatMap(key=>{
    if(row.targets.includes(key))return [];
    const specimen=row.skipped?.find(s=>s.key===key)??priorSpecimen(ctx,row,key);
    const current=resolveCareSite(ctx,key);
    return sameOccupant(current,specimen)?[{key,address:current.address,current}]:[];
  });
}
function members(ctx,row){
  return row.targets.flatMap((key,i)=>{
    const address=careAddress(key);
    if(!address)return [];
    const current=resolveCareSite(ctx,address),sample=row.samples?.[i];
    const specimen=sample??(row.scope==='needed'?priorSpecimen(ctx,row,key):null);
    const same=specimen?sameOccupant(current,specimen):Boolean(current&&row.scope!=='needed');
    const name=sample?careVarietyName(sample.cropId,sample.varietyId):current?.name;
    return [{key,address,current,sample,same,name:name??'식물'}];
  });
}

// Walking uses the same doors, stations and pathfinding as the cultivar
// notebook. Resolve again on arrival in case a crop was lifted in the meantime.
export function careRevisitGroup(ctx,row){
  if(!row)return null;
  const group=members(ctx,row).filter(m=>m.same);
  const skipped=skippedMembers(ctx,row),anchors=group.length?group:skipped;
  if(!anchors.length)return null;
  // A healthy middle plant can connect two treated ends of the row.
  const living=new Set(group.map(m=>m.key)),selected=[...living,...skipped.map(m=>m.key)];
  let best=null,first=null,bestCount=-1;
  for(const member of anchors){
    const selection=careSelection(ctx,member.address,selected.length,selected);
    const count=selection.targets.filter(a=>living.has(careSiteKey(a))).length;
    if(count>bestCount||count===bestCount&&selection.targets.length>best.targets.length){best=selection;first=member;bestCount=count;}
    if(selection.targets.length===selected.length)break;
  }
  const {key,current,address}=first;
  // A terrace has one walkable sluice and many individual transplants.
  const navigationKey=address.kind==='rice'&&address.hill!=null?'rice/'+address.regionId+'/'+address.slot:key;
  const station=['border','cover'].includes(address.kind)?{id:key,label:current.label,cropId:current.cropId}:
    activeCultivarSites(ctx,current.cropId,current.varietyId).find(s=>s.id===navigationKey);
  return station?{destination:{...station,...address},addresses:best.targets}:null;
}
export function careJournalPanel(ctx){
  let details=null,scope=null,yieldDetails=null,openReading=null,tab='actions';
  const readings=()=>(ctx.farm.plantCare?.readings??[]).filter(r=>!scope||r.key===scope||r.currentKey===scope).reverse().sort((a,b)=>b.at-a.at);
  const readingById=id=>readings().find(r=>savedReadingId(r)===id);
  const rows=()=>ctx.farm.plantCare?.log??[];
  const log=()=>rows().map((row,index)=>({row,index})).filter(({row})=>!scope||row.targets.includes(scope)||row.shared?.includes(scope)).reverse();
  function detailRows(items,metric){
    return items.map(m=>{
      const {current,sample,same}=m;
      const now=same&&sample?inspectPlantCare(ctx,current.address).targets[0]?.readings[metric.id]:null;
      const label=current?.label??careSiteLabel(ctx,m.address)+' · 현재 빈 자리';
      return '<article class="care-log-plant"><h4>'+escapeText(m.name)+'</h4><small>'+escapeText(place(m.address)+' · '+label)+'</small>'+
        (sample?'<dl>'+[['작업 전',sample.before],['직후',sample.after],['현재',now]].map(([name,value])=>'<div><dt>'+name+'</dt><dd>'+(name==='현재'&&!same?(current?'후작 재배 중':'빈 자리'):reading(value,metric))+'</dd></div>').join('')+'</dl>':'')+
        (!same&&current?'<small>현재 이 자리의 품종 · '+escapeText(current.name)+'</small>':'')+'</article>';
    }).join('');
  }
  return {
    open(key,preferred){
      scope=careSiteKey(key);details=log()[0]?.index??null;yieldDetails=harvestsForSite(ctx,scope)[0]?.index??null;
      const latest=readings()[0];openReading=latest?savedReadingId(latest):null;
      tab=preferred==='readings'?'readings':preferred==='harvests'||details===null&&yieldDetails!==null?'harvests':
        details===null&&latest?'readings':'actions';
    },
    tab(id){if(['actions','harvests','readings'].includes(id))tab=id;},
    toggleReading(id){if(readingById(id))openReading=openReading===id?null:id;},
    removeReading(id){return Boolean(readingById(id)&&forgetSavedReading(ctx.farm.plantCare,id));},
    readingDestination(id,basis='plant'){
      const r=readingById(id);if(!r)return null;
      if(basis==='soil'){
        const current=resolveCareSite(ctx,r.key);
        if(!savedReadingView(r,current,{name:r.label}).canRevisitSoil)return null;
        return {row:{targets:[r.key]},metricId:r.metric,id,basis};
      }
      return {row:observedPlant(r),metricId:r.metric,id};
    },
    toggleHarvest(id){
      const index=Number(id);if(harvestsForSite(ctx,scope).some(x=>x.index===index))yieldDetails=yieldDetails===index?null:index;
    },
    toggle(id){const index=Number(id);if(log().some(x=>x.index===index))details=details===index?null:index;},
    row(id){const index=Number(id);return log().find(x=>x.index===index)?.row;},
    waterDestination(id){
      const row=log().find(x=>x.index===Number(id))?.row,spot=row?.waterSpot;
      if(!spot||!resolveCareSite(ctx,spot.key))return null;
      return {row:{targets:[spot.key]},inspection:{metricId:'surfaceMoisture',waterSpot:{...spot}}};
    },
    render(){
      const list=log(),harvests=harvestsForSite(ctx,scope);
      const clear=scope?'<button class="chip" data-cmd="care-log-all">모든 자리 보기</button>':'';
      const notes=readings(),tabs=[['actions','손질',list.length],['harvests','수확',harvests.length],['readings','현장 측정',notes.length]];
      const navigation=harvests.length||notes.length||tab!=='actions'?'<div class="care-log-tabs" role="group" aria-label="돌봄 기록 종류">'+
        tabs.map(([id,name,count])=>'<button class="chip" data-cmd="care-log-tab" data-id="'+id+
          '" aria-pressed="'+(tab===id)+'">'+name+' '+count+'</button>').join('')+'</div>':'';
      if(tab==='readings')return clear+navigation+observationCards(ctx,notes,openReading,{when,reading});
      if(tab==='harvests')return clear+navigation+harvestCards(ctx,harvests,yieldDetails,{when,place});
      if(!list.length)return clear+navigation+'<p>확대 돌보기에서 처음 손질하면 이곳에 날짜, 작업량과 포기별 측정값이 남습니다.</p>';
      const cards=list.map(({row,index})=>{
        const action=CARE_ACTIONS[row.action],metric={...CARE_METRICS[action.metricId],id:action.metricId};
        if(row.scope==='needed'&&!metric.precision&&row.samples?.some(s=>!Number.isInteger(s.before)||!Number.isInteger(s.after)))metric.precision=1;
        const items=members(ctx,row),first=items[0],open=details===index;
        if(!first)return '';
        const chosen=row.selection?.length??items.length,unit=targetUnit(items),sharedHere=scope&&row.shared?.includes(scope);
        const title=action.label+' · '+(row.scope==='needed'?chosen+unit+' 중 ':'')+items.length+unit+(sharedHere?' · 공동 영향':''),region=place(first.address),dose=action.doses.find(d=>d.value===row.dose)?.label??'';
        const receipt=[dose,row.cost?'동전 '+row.cost+'개':'',row.water?'안개물 '+row.water+'바가지':'',row.xp?'숙련 +'+row.xp:''].filter(Boolean).join(' · ');
        const now=open&&row.spotSurface&&first.current?localSurfaceMoisture(inspectPlantCare(ctx,first.address).targets[0],row.waterSpot):null;
        const spot=row.spotSurface?'<p>'+escapeText(bedOffsetLabel(row.waterSpot))+' · 이 자리 겉수분 '+reading(row.spotSurface.before,{unit:'%'})+' → '+reading(row.spotSurface.after,{unit:'%'})+
          (Number.isFinite(now)?' · 현재 '+reading(now,{unit:'%'})+'</p><button class="action" data-cmd="care-log-water-spot" data-id="'+index+'">물 준 흙자리 다시 재기</button>':'</p>'):'';
        const canVisit=open&&(items.some(m=>m.same)||skippedMembers(ctx,row).length>0);
        const skipped=chosen-items.length;
        const range=skipped?'<p>조건에 맞은 '+items.length+unit+'에 투입하고 '+skipped+unit+'는 건너뛰었습니다.</p>':'';
        const shared=row.shared?.length?'<details class="care-log-shared"><summary>'+(unit==='부위'?'뿌리를 함께 쓰는 ':'물이나 흙을 함께 쓰는 ')+row.shared.length+unit+'도 영향받음</summary><ul>'+
          row.shared.map(key=>'<li>'+escapeText(careSiteLabel(ctx,key))+'</li>').join('')+'</ul></details>':'';
        return '<article class="care-log-entry"><button class="care-log-heading" data-cmd="care-log-toggle" data-id="'+index+'" aria-expanded="'+open+'"><span><small>'+when(row.at)+' · '+escapeText(region)+'</small><b>'+escapeText(title)+'</b></span><span class="care-log-toggle-mark" aria-hidden="true"></span></button>'+
          (open?'<section><p>'+escapeText(receipt)+'</p>'+spot+range+shared+'<h3>'+escapeText(row.spotSurface?'밭 한 칸 평균 겉수분':metric.label)+'</h3>'+detailRows(items,metric)+
            (canVisit&&!row.waterSpot?'<button class="action" data-cmd="care-log-walk" data-id="'+index+'">'+(chosen===1?'이 '+unit+'로 걷기':'이 모둠으로 걷기')+'</button>':'')+'</section>':'')+'</article>';
      });
      return clear+navigation+'<div class="care-log">'+cards.join('')+'</div>';
    }
  };
}
