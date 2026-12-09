import {readPlantOrgans,cutPlantOrgan} from './plant-organs.js';
import {REGIONS} from './farm.js';
import {BED_SURFACE_POINTS} from './soil-water-spots.js';
import {localSurfaceMoisture,readingAtSoilDepth} from './plant-care-water.js';
import {volcanicWaterSupply} from './volcanic-garden.js';
import {greenhouseStatus} from './greenhouse.js';
import {coverBlocksPlanting} from './cover-crops.js';
import {emptyPlantCare,careOccupantRevision} from './plant-care-state.js';
import {readingRecord,readingPlantKey,readingPlace,keepCareReading,savedReadingId,savedReadingView,fieldReadingSetting,fieldReadingSettingLabel} from './care-observations.js';
import {careAddress,careSiteKey,resolveCareSite,resolveReadingPlant,careVarietyName} from './care-sites.js';
import {careSelection,inspectPlantCare,previewPlantCare,applyPlantCare,forecastPlantCare} from './plant-care.js';

function inScene(scene,ctx,address){
  if(!address||scene.trail||scene.sailing)return false;
  if(scene.outdoorKind)return address.kind===scene.outdoorKind;
  if(ctx.farm.regionId!==address.regionId)return false;
  if(scene.building==='conservatory')return address.kind==='hall';
  if(scene.building==='cottage')return ['case','tray'].includes(address.kind);
  return !['island','mist','hall','case','tray'].includes(address.kind);
}
const answer=(ok,message)=>({ok,message});
const workbenches={rice:'논 수문으로 가기',pot:'토분 작업대로 가기',tree:'원줄기 작업대로 가기',graft:'접가지 작업대로 가기',
  runner:'번식 화분 작업대로 가기',tray:'육묘상자 작업대로 가기',hall:'온실 화단 작업대로 가기',case:'유리상자 작업대로 가기',
  island:'섬 돌담밭 작업대로 가기',mist:'숲 두둑 작업대로 가기'};
const disconnected=()=>answer(false,'떨어진 포기 사이에 있는 식물도 함께 골라 주세요.');

export function setupCareSession({ctx,scene,createUI,available,enter,leave,changed,notebook,forecastClient,persist,workbench}){
  const proof=Symbol('현장 측정 원본'),issued=new WeakMap();
  let selection=null,view=null,ui=null,elapsed=-1,viewport=null;
  const siteOf=value=>careAddress(value?.site??value?.address??value);
  function read(){
    view=inspectPlantCare(ctx,selection);
    selection=view.selection;
    const first=view.targets[0],a=first?.address;
    if(a){
      const region=a.kind==='mist'?'비안개숲':a.kind==='island'?'검은모래섬':REGIONS[a.regionId].name;
      view.placeLabel=view.targets.length===1?region+' · '+first.label:region;
      view.workbenchLabel=workbench?workbenches[a.kind]??null:null;
      const island=ctx.volcanicGarden??ctx.extensions?.volcanicGarden;
      if(a.kind==='island'&&island)view.islandWater=volcanicWaterSupply(island);
      const archive=ctx.archive??ctx.extensions?.archive;
      if(archive&&['bed','border','runner'].includes(a.kind)&&!coverBlocksPlanting(ctx.cover??ctx.extensions?.cover,a.regionId,a.bed))
        view.greenhouse=greenhouseStatus(ctx.farm,archive,a.regionId);
    }
    elapsed=ctx.farm.elapsed;
    return view;
  }
  const targets=()=>view.targets.map(row=>({...row,site:row.address,metrics:row.readings}));
  const options=()=>({candidates:view.candidates});
  function addNeighbors(addresses,limit){
    const anchor=resolveCareSite(ctx,selection.anchor),held=new Set(selection.targets.map(careSiteKey));
    const candidates=addresses.map(a=>resolveCareSite(ctx,a)).filter(s=>s&&s.zone===anchor.zone&&!held.has(s.key));
    const distance=s=>Math.hypot(s.position.x-anchor.position.x,s.position.z-anchor.position.z);
    candidates.sort((a,b)=>distance(a)-distance(b)||a.key.localeCompare(b.key));
    let next=selection;
    while(next.targets.length<limit){
      let added=false;
      for(const plant of candidates){
        if(held.has(plant.key))continue;
        const group=[...next.targets,plant.address],attempt=careSelection(ctx,selection.anchor,group.length,group);
        if(attempt.targets.length!==group.length)continue;
        next=attempt;held.add(plant.key);added=true;break;
      }
      if(!added)break;
    }
    return next;
  }
  function refresh(full=false){
    if(!selection)return;
    if(!full&&ctx.farm.elapsed===elapsed)return;
    read();
    if(!view.targets.length){ui.close();return;}
    scene.updateCareLens(targets(),options());
    ui.refresh();
  }
  function select(command){
    const {kind}=command,old=selection.targets,site=siteOf(command.site),key=careSiteKey(site);
    let next;
    if(kind==='single'){
      if(!inScene(scene,ctx,site)||!resolveCareSite(ctx,site))return answer(false,'현재 장면에서 자라는 포기를 골라 주세요.');
      next=careSelection(ctx,site);
    }else if(kind==='nearby'){
      const count=Math.min(view.skill.capacity,Math.max(1,Math.trunc(command.count)||1));
      next=count>old.length?addNeighbors(view.candidates.map(c=>c.address),count):
        careSelection(ctx,selection.anchor,count,old.slice(0,count));
    }else{
      const batch=kind==='addMany'||kind==='removeMany';
      if(!batch&&!['toggle','add','remove'].includes(kind))return answer(false,'식물을 다시 골라 주세요.');
      const hits=batch?(command.sites??[]).map(siteOf).filter(Boolean):site?[site]:[];
      const hitKeys=new Set(hits.map(careSiteKey));
      const keys=new Set(old.map(careSiteKey));
      const remove=kind==='remove'||kind==='removeMany'||kind==='toggle'&&keys.has(key);
      const requested=remove?old.filter(a=>!hitKeys.has(careSiteKey(a))):[...old,...hits.filter(a=>!keys.has(careSiteKey(a)))];
      if(!requested.length)return answer(false,'적어도 한 포기를 남겨 주세요.');
      if(!remove&&keys.size===view.skill.capacity&&hits.some(a=>!keys.has(careSiteKey(a)))){
        return answer(false,'지금은 최대 '+view.skill.capacity+'포기까지 함께 돌볼 수 있어요.');
      }
      next=remove?careSelection(ctx,requested[0],requested.length,requested):addNeighbors(hits,view.skill.capacity);
      if(remove&&next.targets.length!==requested.length||!remove&&!batch&&key&&!next.targets.some(a=>careSiteKey(a)===key))return disconnected();
      if(batch&&!remove&&next.targets.length===old.length&&hits.some(a=>!keys.has(careSiteKey(a))))return disconnected();
    }
    if(!next.targets.length)return answer(false,'이 자리에서 관리할 포기를 찾지 못했어요.');
    selection=next;read();scene.updateCareLens(targets(),options());
    return answer(true);
  }
  function end(){
    if(!selection)return;
    forecastClient?.cancel();selection=null;view=null;elapsed=-1;viewport=null;scene.closeCareLens();leave();
  }
  function organTarget(site){
    const address=siteOf(site);
    if(!selection||!inScene(scene,ctx,address))return null;
    return view.targets.find(row=>row.key===careSiteKey(address))??null;
  }
  function getUI(){
    return ui??=createUI({
      getView:()=>view,key:careSiteKey,select,
      readOrgans(site){
        const row=organTarget(site);
        if(!row)return null;
        const previous=ctx.farm.specimens?.[row.key];
        const model=readPlantOrgans(ctx,row.address,row);
        if(model&&ctx.farm.specimens?.[row.key]!==previous)persist?.();
        return model;
      },
      cutOrgan(site,cut){
        const row=organTarget(site);
        if(!row)return answer(false,'손질할 포기를 다시 골라 주세요.');
        const result=cutPlantOrgan(ctx,row.address,cut);
        if(result.ok){
          changed('pruneSick',result,{dose:1,pan:0,moisture:row.moisture});
          read();scene.updateCareLens(targets(),options());
        }
        return result;
      },
      readAt(site,metricId,depthCm=null){
        const address=siteOf(site),key=careSiteKey(address);
        if(!selection||!inScene(scene,ctx,address)||!view.candidates.some(c=>c.key===key))
          return answer(false,'확대 중인 재배지에서 측정할 포기를 골라 주세요.');
        const single=inspectPlantCare(ctx,address),row=single.targets[0],metric=single.metrics.find(m=>m.id===metricId);
        if(!row||!metric)return answer(false,'이 자리에서 읽을 수 있는 측정 항목을 골라 주세요.');
        const {day,hour,minute}=row.climate;
        const band=row.layers.find(layer=>layer.metricIds.includes(metric.id));
        if(depthCm!==null&&(!band||!Number.isFinite(depthCm)||depthCm<band.depth[0]||depthCm>band.depth[1]))
          return answer(false,'측정할 흙층 안에 측정봉을 대 주세요.');
        const coreOffsetMm=depthCm!==null&&address.kind==='bed'?scene.careCoreOffset?.(address):null;
        const pointMoisture=readingAtSoilDepth(row,metric.id,depthCm,coreOffsetMm);
        const setting=fieldReadingSetting(row,metric.id);
        const sample={ok:true,address:row.address,key:row.key,label:row.label,regionLabel:readingPlace(row.address),name:row.name,cropId:row.cropId,varietyId:row.varietyId,
          metric:{id:metric.id,label:metric.label,precision:metric.precision,unit:metric.unit,ideal:metric.ideal},
          layer:band?{id:band.id,label:band.label,depth:[...band.depth]}:null,
          value:pointMoisture??row.readings[metric.id],...(pointMoisture!==null?{pointMoisture:true}:{}),
          ...(depthCm!==null?{depthCm}:{}),...(coreOffsetMm?{coreOffsetMm}:{}),at:ctx.farm.elapsed,day,hour,minute,...(setting?{setting,contextLabel:fieldReadingSettingLabel(setting)}:{})};
        const native=resolveCareSite(ctx,address),ticket={};
        issued.set(ticket,{sample,plant:native.plant,revision:careOccupantRevision(native.plant)});
        return {...sample,[proof]:ticket};
      },
      keepReading(value){
        if(!selection)return answer(false,'재배지에서 측정을 다시 열어 주세요.');
        const known=ctx.farm.plantCare?.readings?.find(r=>savedReadingId(r)===value?.id);
        if(known)return {ok:true,id:value.id,alreadyKept:true,message:'이미 일지에 남긴 측정값입니다.'};
        const old=issued.get(value?.[proof]),now=old&&resolveCareSite(ctx,old.sample.key);
        if(!old||!now||!view.candidates.some(c=>c.key===old.sample.key)||now.plant!==old.plant||
          careOccupantRevision(now.plant)!==old.revision)return answer(false,'이 자리의 포기가 바뀌었습니다. 지금 값을 다시 재어 주세요.');
        const cm=old.sample.depthCm??value.depthCm;
        if(old.sample.depthCm!==undefined&&value.depthCm!==undefined&&value.depthCm!==cm)
          return answer(false,'측정한 깊이에서 다시 재어 주세요.');
        const row=readingRecord(old.sample,cm),state=ctx.farm.plantCare??emptyPlantCare();
        const result=keepCareReading(state,row,ctx.farm.elapsed);
        if(result.ok&&!result.alreadyKept){ctx.farm.plantCare=state;persist?.();}
        return result;
      },
      keptReadings(metricId){
        if(!selection)return [];
        return (ctx.farm.plantCare?.readings??[]).filter(r=>r.metric===metricId).map(r=>{
          const current=resolveReadingPlant(ctx,readingPlantKey(r)),name=careVarietyName(r.cropId,r.varietyId)??'식물';
          return savedReadingView(r,current,{name});
        }).reverse().sort((a,b)=>b.at-a.at);
      },
      preview:(id,dose,options)=>previewPlantCare(ctx,selection,id,dose,options),
      async forecast(id,dose,token,options={}){
        const requested=selection;
        await new Promise(resolve=>setTimeout(resolve,0));
        if(!selection||selection!==requested&&selection.targets.map(careSiteKey).join('|')!==requested.targets.map(careSiteKey).join('|')){
          return answer(false,'비교할 포기를 다시 골라 주세요.');
        }
        return (forecastClient?.forecast??forecastPlantCare)(ctx,selection,id,dose,{...options,token});
      },
      apply(id,dose,token,hit,scope){
        if(!selection||!inScene(scene,ctx,selection.anchor))return answer(false,'현재 재배지를 다시 선택해 주세요.');
        if(hit&&!selection.targets.some(s=>careSiteKey(s)===careSiteKey(hit.site)))return answer(false,'선택한 포기에 도구를 대 주세요.');
        if(hit&&scope?.scope==='needed'){
          const quote=previewPlantCare(ctx,selection,id,dose,scope);
          if(quote.token!==token)return answer(false,'포기 상태가 바뀌었어요. 새 작업 범위를 확인해 주세요.');
          if(!quote.affectedTargets.some(t=>t.key===careSiteKey(hit.site)))return answer(false,'이번 손질이 필요한 포기에 도구를 대 주세요.');
        }
        const result=applyPlantCare(ctx,selection,id,dose,token,scope);
        if(result.ok){
          const plant=view.targets.find(t=>t.key===careSiteKey(hit?.site))??view.targets[0];
          changed(id,result,{dose,pan:hit?.pan??0,moisture:plant.moisture});read();
          if(id==='sprinkle'&&view.targets.length===1&&view.targets[0].address.kind==='bed'){
            const row=view.targets[0],{day,hour,minute}=row.climate;
            result.surfaceReceipt={time:{day,hour,minute},values:BED_SURFACE_POINTS.map(offset=>localSurfaceMoisture(row,offset))};
          }
          scene.updateCareLens(targets(),options());
          const at=result.waterSpot?{site:plant.address,waterSpot:result.waterSpot}:hit??(scope?.scope==='needed'&&result.affectedTargets?.[0]?{site:result.affectedTargets[0].address}:undefined);
          scene.careFeedback(id,dose/3,at,result.affectedTargets.map(target=>target.address));
        }
        return result;
      },
      coreHit(site,depthCm){
        const address=siteOf(site),key=careSiteKey(address);
        if(!selection||!Number.isFinite(depthCm)||!inScene(scene,ctx,address)||!selection.targets.some(a=>careSiteKey(a)===key))return null;
        const hit=scene.careCoreHit?.(address,depthCm);
        return hit&&careSiteKey(siteOf(hit.site))===key?hit:null;
      },
      coreOffset:site=>selection?scene.careCoreOffset?.(siteOf(site))??null:null,
      hit(x,y){
        const hit=scene.careHit(x,y);
        return hit&&viewport?{...hit,pan:2*(x-viewport.left)/Math.max(1,viewport.width)-1}:hit;
      },
      orbit:(yaw,pitch)=>scene.careOrbit(yaw,pitch),zoom:(n,openDetail)=>scene.careZoom(n,openDetail),
      northIndicator:observer=>scene.careNorthIndicator?.(observer),
      watchGround:observer=>scene.careWatchGroundView?.(observer),
      framing(rect){viewport=rect;return scene.careViewport(rect);},focus:(layer,spot)=>scene.careFocus(layer,spot),
      sitesInRect:rect=>scene.careSitesInRect?.(rect)??[],
      toolPreview(cmd){
        if(cmd?.probeCore&&cmd.hit?.soilFace==='sample'){
          const row=view?.targets.find(r=>r.key===careSiteKey(cmd.hit.site));
          const value=readingAtSoilDepth(row,cmd.metricId,cmd.hit.depthCm,scene.careCoreOffset?.(cmd.hit.site));
          if(value!==null)cmd={...cmd,value};
        }
        scene.careToolPreview?.(cmd);
      },
      scope:on=>scene.careScope?.(on),
      metric:id=>scene.careMetric?.(id),locate:(site,id)=>scene.careLocate?.(site,id),
      workbench(station=null,metricId=null,tool=null){
        const row=view?.targets[0];
        if(!row||!workbench)return;
        if(station===null){
          if(workbenches[row.address.kind]){ui.close();workbench(row);}
          return;
        }
        const allowed=station==='greenhouse'&&Boolean(view.greenhouse)||
          station==='mist-drain'&&row.address.kind==='mist'||station==='isle-net'&&row.address.kind==='island';
        if(!allowed)return;
        const inspection={group:[...selection.targets],metricId};
        if(station==='isle-net'&&tool)inspection.tool=tool;
        ui.close();workbench(row,station,inspection);
      },
      notebook(){const row=view?.targets[0];if(row){ui.close();notebook(row);}},
      onOrganView(open){scene.setCareOrganView?.(open);},
      close:end,
    });
  }
  return {
    open(value,group,inspection=null){
      const site=siteOf(value);
      if(!available()||!inScene(scene,ctx,site)||!resolveCareSite(ctx,site))return false;
      if(selection){const success=select({kind:'single',site});ui.refresh();return success.ok;}
      selection=careSelection(ctx,site,Array.isArray(group)?group.length:1,group);read();enter();
      try{
        const note=inspection?.id&&ctx.farm.plantCare?.readings?.find(r=>savedReadingId(r)===inspection.id);
        const key=careSiteKey(site),startAtCore=site.kind==='bed'&&view.targets.length===1&&
          (inspection?.waterSpot?.key===key||note?.key===key&&Number.isFinite(note.depthCm));
        if(scene.openCareLens(targets(),{...options(),startAtCore})&&getUI().open(inspection?.metricId,inspection?.tool)){
          if(inspection?.id)ui.openReading?.(inspection.id,inspection.metricId,inspection.basis);
          else if(inspection?.waterSpot)ui.openWaterSpot?.(inspection.waterSpot);
          return true;
        }
      }catch(error){end();throw error;}
      end();return false;
    },
    refresh,close(){ui?.close();},get showing(){return Boolean(selection);},
  };
}
