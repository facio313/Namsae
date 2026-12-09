import {isCoreMoisture,readingAtSoilDepth} from './plant-care-water.js';
import {careVarietyName,resolveReadingPlant} from './care-sites.js';
import {readingPlantKey,savedReadingId,savedReadingView} from './care-observations.js';
import {inspectPlantCare} from './plant-care.js';
import {escapeText as safe} from './panel-text.js';
import {bedOffsetLabel} from './care-soil-position.js';

export function observedPlant(row){
  return {targets:[readingPlantKey(row)],samples:[{cropId:row.cropId,varietyId:row.varietyId,endedAt:row.endedAt}]};
}

export function observationCards(ctx,rows,open,{when,reading}){
  if(!rows.length)return '<p>확대 화면의 현장 계측기로 잰 값을 여기에 최대 12개까지 남길 수 있습니다.</p>';
  return '<div class="care-log">'+rows.map(row=>{
    const id=savedReadingId(row),expanded=open===id,nowKey=readingPlantKey(row),current=resolveReadingPlant(ctx,nowKey);
    const saved=savedReadingView(row,current,{name:careVarietyName(row.cropId,row.varietyId)??'식물'});
    const m=saved.metric,layer=saved.layer,depth=layer?' · '+layer.label+' '+
      (Number.isFinite(saved.depthCm)?Number(saved.depthCm.toFixed(1)):layer.depth.join('–'))+'cm':'';
    const basis=isCoreMoisture(saved.address.kind,m.id)?(saved.pointMoisture?' · 이 깊이의 수분':' · 층 대표 수분'):'';
    const title=saved.name+' · '+m.label,value=reading(row.value,m),isSame=saved.occupant==='same';
    let detail='';
    if(expanded){
      const site=isSame||saved.canRevisitSoil?inspectPlantCare(ctx,nowKey).targets[0]:null;
      const now=saved.pointMoisture?readingAtSoilDepth(site,row.metric,saved.depthCm,saved.coreOffsetMm):site?.readings[row.metric];
      let status=Number.isFinite(now)?'현재 '+reading(now,m)+' · 측정 당시 '+value:
        current?'이 자리는 새 포기가 자라고 있습니다.':'측정한 포기가 떠난 자리입니다.';
      if(saved.occupant==='carried')status=saved.currentLabel+'에 있습니다. 심은 뒤 같은 포기에서 다시 잴 수 있습니다.';
      if(saved.occupant==='ended')status='옮겨 심은 포기의 재배가 끝났습니다.';
      if(saved.canRevisitSoil)status='이 밭흙에서 자라는 새 포기는 '+current.name+'입니다. 현재 '+reading(now,m)+' · 측정 당시 '+value;
      const moved=isSame&&saved.currentLabel?'<p>옮겨 심은 곳 · '+safe(saved.currentLabel)+'</p>':'';
      const setting=saved.contextLabel?'<p>측정 당시 '+safe(saved.contextLabel)+'</p>':'';
      const spot=saved.coreOffsetMm?'<p>'+safe(bedOffsetLabel(saved.coreOffsetMm))+'</p>':'';
      detail='<section><p>'+safe(status)+'</p><p>'+(row.currentKey?'측정한 곳 · ':'')+safe(saved.regionLabel+' · '+saved.label+depth+basis)+'</p>'+spot+moved+setting+'<div class="actions">'+
        (isSame?'<button class="action" data-cmd="care-reading-walk" data-id="'+safe(id)+'">같은 포기에서 다시 재기</button>':'')+
        (saved.canRevisitSoil?'<button class="action" data-cmd="care-reading-soil" data-id="'+safe(id)+'">같은 밭흙에서 다시 재기</button>':'')+
        '<button class="action alt" data-cmd="care-reading-remove" data-id="'+safe(id)+'">측정 기록 지우기</button></div></section>';
    }
    return '<article class="care-log-entry"><button class="care-log-heading" data-cmd="care-reading-toggle" data-id="'+safe(id)+'" aria-expanded="'+expanded+'">'+
      '<span><small>'+safe(when(row.at)+' · '+saved.regionLabel+depth+basis)+'</small><strong>'+safe(title)+'</strong></span><b class="care-log-value">'+safe(value)+'</b><span class="care-log-toggle-mark" aria-hidden="true"></span></button>'+detail+'</article>';
  }).join('')+'</div>';
}
