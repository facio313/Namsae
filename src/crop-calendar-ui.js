import {CROPS,REGIONS,getConditions,varietyAvailable,varietyLabel} from './farm.js';
import {PLACES} from './fieldwork.js';
import {getCropCalendar} from './crop-calendar.js';
import {coverBlocksPlanting} from './cover-crops.js';
import {specimenImage} from './specimen-image.js';
import {CROSS_FROM,CROSS_UNTIL,LOCAL_SEASON_BONUS} from './seed-selection.js';
import './crop-calendar.css';

const clock=t=>String(t.hour).padStart(2,'0')+':'+String(t.minute).padStart(2,'0');
const gain=n=>n===0?'0%':n<.0005?'&lt;0.1%':'+'+Number((100*n).toFixed(1))+'%';

function choice(cmd,id,text,selected,disabled=false,label='') {
  return `<button type="button" class="cc-choice" data-cmd="calendar-${cmd}" data-id="${id}"
    aria-pressed="${selected}" ${label?'aria-label="'+label+'"':''} ${disabled?'disabled':''}>${text}</button>`;
}

export function cropCalendarPanel(farm,prefs={},facilities={}) {
  let b=null,c=null,waterMode='soil',expanded=null,conditionsOpen=false;
  function focus(selection={}) {
    b=selection.b??null;c=selection.c??null;waterMode='soil';
    conditionsOpen=globalThis.matchMedia?.('(min-width:800px)').matches??false;
    const id=selection.cropId??prefs.cropId;
    expanded=Object.hasOwn(CROPS,id)?id:null;
  }
  function equipButton(cropId,v) {
    if(!varietyAvailable(farm,cropId,v.id)||farm.seeds[cropId]<1)return '';
    const held=prefs.tool==='plant'&&prefs.cropId===cropId&&prefs.varietyId===v.id;
    return `<button type="button" class="cc-equip" data-cmd="calendar-equip" data-id="${cropId}/${v.id}"
      aria-label="${v.name} 씨앗 들기">${held?'든 씨앗으로 돌아가기':'이 품종 들기'}</button>`;
  }
  function localVariety(row,trial) {
    if(!row.heirloom)return '';
    const crop=CROPS[row.cropId],v=crop.varieties.heirloom,home=REGIONS[v.regionId].name;
    const peak=row.heirloom.bestSeasons.map(s=>s.name).join('·');
    const field=trial.conditions.sheltered?'이 온실에서는 계절별 차이가 없어요.':
      '이 노지에서 가장 빠른 계절은 '+peak+'입니다.';
    const status=row.heirloom.localFactor>1?' · 지금 적용 중':'';
    const unlock=row.heirloom.available?equipButton(crop.id,v):`<p>${home}의 같은 상자에서 기본·조생 두 포기를 기르세요.
      둘 다 성장 ${CROSS_FROM*100}% 이상 ${CROSS_UNTIL*100}% 미만일 때 밭을 살펴 꽃가루를 나누고, 표식 단 포기를 익혀 수확하세요.</p>`;
    return `<section class="cc-heirloom"><div class="cc-heirloom-title"><img width="39" height="39" alt="" src="${specimenImage(crop.id+'-heirloom')}"><div><small>${varietyLabel(v.id)} · 수확물 1개 ${v.value}동전</small>
      <h4>${v.name}</h4></div><div><small>한 시간 성장</small><b>${gain(row.gains.heirloom)}</b></div></div>
      <p>${home}의 ${v.seasonName} 노지에서 성장 +${Math.round((LOCAL_SEASON_BONUS-1)*100)}%${status}. ${field}</p>${unlock}</section>`;
  }
  function detail(row,trial) {
    const crop=CROPS[row.cropId];
    const seasonalTitle=trial.conditions.sheltered?'온실에서는 네 계절의 성장 조건이 같아요.':
      (row.heirloom?'기본·조생 품종은 ':'계절만 비교하면 ')+row.bestSeasons.map(s=>s.name).join('·')+'에 가장 빨리 자랍니다.';
    const largest=Math.max(...row.seasons.map(season=>season.factor));
    const bars=row.seasons.map(s=>`<li style="--season-length:${Math.round(s.factor/largest*100)}%" ${row.bestSeasons.some(best=>best.id===s.id)?'class="peak"':''}>
      <span>${s.name}</span><b>×${s.factor.toFixed(2)}</b></li>`).join('');
    const source=row.available?(!row.seeds?`<p>씨앗 수첩에서 동전 ${crop.price}개로 씨앗 3알을 받을 수 있어요.</p>`:''):
      `<p>${REGIONS[crop.regionId].name}의 <strong>${PLACES[crop.discovery].name}</strong>에서 두 품종을 배우고 씨앗 3알을 받아요.</p>`;
    const cultivars=[crop.varieties.standard,crop.varieties.early].map(v=>
      `<div><small>${varietyLabel(v.id)} · 수확물 1개 ${v.value}동전</small><strong>${v.name}</strong>
        ${equipButton(crop.id,v)}</div>`).join('');
    const rotation=trial.previous?` · 돌려짓기 ${row.rotation?'+'+row.rotation+'%':'기본'}`:'';
    return `<tr><td colspan="3" class="cc-detail" id="cc-detail-${crop.id}"><div class="cc-detail-inner">
      <p><strong>${REGIONS[crop.regionId].climate}</strong>에 맞는 ${row.family} 작물${rotation}</p>
      <p>${seasonalTitle}</p>
      <ul class="cc-seasons" aria-label="봄과 비교한 계절별 성장 배율">${bars}</ul>
      <div class="cc-varieties">${cultivars}</div>${localVariety(row,trial)}${source}</div></td></tr>`;
  }
  function render(){
    const trial=getCropCalendar(farm,{b,c,waterMode},facilities);
    b=trial.b;c=trial.c;
    const {conditions,regionId}=trial,region=REGIONS[regionId],garden=farm.regions[regionId];
    const beds=choice('bed','field','노지 기준',b===null)+garden.beds.map((_,i)=>
      choice('bed',i,(i+1)+'번 밭',b===i)).join('');
    const cells=b===null?'':`<fieldset class="cc-field"><legend>파종할 칸</legend><div class="cc-controls">${garden.beds[b].map((cell,i)=>
      choice('cell',i,(i+1)+'칸',c===i,!trial.empty.includes(i),(i+1)+'번 칸 · '+(trial.coverCrop?trial.coverCrop+' 재배 중':cell.cropId?CROPS[cell.cropId].name+' 재배 중':'빈 자리'))).join('')}</div></fieldset>`;
    const watering=c===null?'':`<fieldset class="cc-field"><legend>파종 직후 물주기</legend><div class="cc-controls">
      ${choice('water','soil','현재 흙 '+Math.round(100*trial.soilMoisture)+'%',waterMode==='soil')}
      ${choice('water','recommended','작물별 권장량',waterMode==='recommended')}
      ${choice('water','full','흠뻑 주기',waterMode==='full')}</div></fieldset>`;
    const soil=[];
    if(b===null)soil.push('물 준 흙','퇴비·윤작 없음');
    else{
      soil.push(conditions.sheltered?'온실 '+conditions.temperature+'°C':'노지');
      if(trial.coverCrop)soil.push(trial.coverCrop+' 재배 중 · 채소를 심을 자리가 없어 물 준 기준흙으로 비교');
      else if(c===null)soil.push('빈 칸이 없어 물 준 흙·윤작 없음으로 비교');
      else soil.push(trial.previous?'직전 수확 '+CROPS[trial.previous].name:'첫 파종');
      if(trial.compost)soil.push('퇴비 '+trial.compost+'회 남음');
      if(trial.mulched)soil.push('짚 덮개');
      if(trial.drip)soil.push('점적관 연결');
      if(trial.managed)soil.push('이 칸의 정밀 흙·설비 반영');
    }
    const amount=n=>`<td><span class="cc-gain" style="--growth:${Math.min(100,n*100)}%">${gain(n)}</span></td>`;
    const rows=trial.rows.map(row=>{
      const crop=CROPS[row.cropId],open=expanded===row.cropId;
      return `<tr class="cc-row ${open?'cc-open':''}"><th scope="row"><button type="button" class="cc-crop"
        data-cmd="calendar-crop" data-id="${crop.id}" aria-expanded="${open}" ${open?'aria-controls="cc-detail-'+crop.id+'"':''}>
        <img alt="" src="${specimenImage(crop.id)}" width="33" height="33"><span>${crop.name}<small>${trial.waterMode==='recommended'?(row.doses.standard?row.doses.standard.toLocaleString('ko-KR')+' mL':'이번 물 건너뜀'):(row.available?'씨앗 '+row.seeds+'알':'발견 장소 보기')}</small></span>
        <i aria-hidden="true">${open?'▾':'▸'}</i></button></th>${amount(row.gains.standard)}${amount(row.gains.early)}</tr>${open?detail(row,trial):''}`;
    }).join('');
    const field=b===null?'노지 기준':(b+1)+'번 밭'+(c===null?'':' · '+(c+1)+'칸');
    queueMicrotask(()=>{
      const sheet=document.querySelector('.crop-calendar .cc-conditions');
      if(sheet)sheet.ontoggle=()=>{if(sheet.isConnected)conditionsOpen=sheet.open;};
    });
    return `<section class="crop-calendar"><header><span>${region.name} · ${conditions.season} ${conditions.seasonDay}일</span>
      <h3>파종 뒤 첫 한 시간</h3><p>${clock(conditions)}부터 ${trial.end.day>conditions.day?'내일 ':''}${clock(trial.end)}까지 새싹이 자랄 정도를 비교합니다.</p></header>
      <div class="cc-layout"><aside class="cc-setup"><details class="cc-conditions" ${conditionsOpen?'open':''}>
        <summary><strong>비교 조건</strong><span>${field}</span></summary><fieldset class="cc-field"><legend>비교할 밭</legend>
        <div class="cc-controls cc-beds">${beds}</div></fieldset>${cells}${watering}</details>
        <p class="cc-soil">${conditions.sheltered?'바깥 '+getConditions(farm,regionId).weather:conditions.weather+' '+conditions.temperature+'°C'} · ${soil.join(' · ')}</p></aside>
      <table><caption>작물별 파종 직후 성장률</caption><thead><tr><th scope="col">작물</th><th scope="col">기본 품종</th><th scope="col">조생 품종</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }
  function handle(cmd,id,{refresh,equip}) {
    if(!cmd?.startsWith('calendar-'))return false;
    if(cmd==='calendar-bed'){
      if(id!=='field'&&!/^[0-3]$/.test(id))return true;
      b=id==='field'?null:Number(id);c=null;waterMode='soil';
    }else if(cmd==='calendar-cell'){
      if(b===null||coverBlocksPlanting(facilities.cover,farm.regionId,b)||!/^\d$/.test(id)||farm.regions[farm.regionId].beds[b][Number(id)]?.cropId!==null)return true;
      c=Number(id);waterMode='soil';
    }else if(cmd==='calendar-water'){
      if(c===null||!['soil','recommended','full'].includes(id))return true;
      waterMode=id;
    }else if(cmd==='calendar-crop'&&Object.hasOwn(CROPS,id)){
      expanded=expanded===id?null:id;
    }else if(cmd==='calendar-equip'){
      const [cropId,varietyId]=String(id).split('/');
      if(varietyAvailable(farm,cropId,varietyId)&&farm.seeds[cropId]>0)equip(cropId,varietyId);
      return true;
    }else return false;
    refresh();return true;
  }
  focus();
  return {focus,render,handle};
}
