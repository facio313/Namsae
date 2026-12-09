import {coverApproachCell,coverPlantCount,coverPlantPosition} from './cover-layout.js';
import {BEDS} from './navigation.js';
import {COVER_SPECIES,getCoverBeds,coverBlocksPlanting,sowCoverCrop,waterCoverCrop,turnCoverCrop,clearCoverCrop} from './cover-crops.js';
import {previewCoverSoilTransfer} from './plant-care-state.js';
import {wateringAdvice} from './watering-dose.js';
import {CARE_METRICS} from './plant-care-catalog.js';
import {bedTitle} from './field-signs.js';
import {escapeText} from './panel-text.js';

const pct=n=>Math.round(n*100)+'%';
const stages={empty:'비어 있는 밭',sprout:'싹이 트는 중',leaf:'잎이 자라는 중',stand:'흙에 돌려줄 수 있어요',ripe:'충분히 자랐어요',stubble:'잘라낸 줄기와 뿌리'};
const action=(label,cmd,id='',disabled=false,alt=false)=>`<button class="action${alt?' alt':''}" data-cmd="${cmd}" data-id="${id}" ${disabled?'disabled':''}>${label}</button>`;
function soilReturnCard(result){
  const changes=result.cells.filter(row=>row.changes.length||row.streams?.length);
  if(!result.managed&&!changes.length)return '';
  const readings=changes.map(row=>{
    const list=row.changes.map(change=>{
      const metric=CARE_METRICS[change.id],unit=metric.unit==='pH'?'':metric.unit;
      const digits=metric.unit==='pH'?2:1,amount=Number(change.delta.toFixed(digits));
      return Math.abs(amount)>0?metric.label+' '+(amount>0?'+':'')+amount+unit:null;
    }).filter(Boolean);
    if(row.streams?.length){
      const points=row.streams.reduce((total,[seconds,rate])=>total+seconds*rate*100,0);
      const duration=Math.max(...row.streams.map(([seconds])=>seconds));
      list.push('뿌리로 스며드는 물 '+(points<.05?'0.1%p 미만':Number(points.toFixed(1))+'%p')+' · 남은 '+duration+'초');
    }
    return list.length?'<li><b>'+(row.cell+1)+'번 칸</b> · '+list.join(', ')+'</li>':'';
  }).join('');
  return '<details class="specimen"><summary>풋거름을 거둔 뒤의 흙'+(result.managed?' · 손질한 '+result.managed+'포기':'')+'</summary>'+
    (readings?'<ul>'+readings+'</ul>':'<p>여섯 칸의 흙 측정값은 표시 정밀도 안에서 같습니다.</p>')+
    '<p>각 포기의 흙은 가장 가까운 재배 칸에 섞입니다. 풋거름에 설치한 덮개와 바람막이도 함께 걷습니다.</p></details>';
}
export function nearCoverBed(scene,bed){
  if(!scene||scene.building||scene.trail||!BEDS[bed])return false;
  const p=scene.position(),[x,z]=BEDS[bed];
  return Math.hypot(Math.max(0,Math.abs(p.x-x)-2.15),Math.max(0,Math.abs(p.z-z)-1.10))<=1.55;
}
function closestCoverPlant(bed,species,position){
  let nearest=null,distance=Infinity;
  for(let tuft=0;tuft<coverPlantCount(species);tuft++){
    const p=coverPlantPosition(bed,species,tuft),d=(p.x-position.x)**2+(p.z-position.z)**2;
    if(d<distance){nearest=tuft;distance=d;}
  }
  return nearest;
}
export function coverCropPanel({farm,cover,fieldSigns,scene,changed,hint,openCare}){
  let removing=null;
  const row=b=>getCoverBeds(cover,farm,farm.regionId)[b];
  const active=b=>coverBlocksPlanting(cover,farm.regionId,b);
  function title(b){return bedTitle(fieldSigns,farm.regionId,b)+' · 풋거름';}
  function summary(b){
    const r=row(b);return r?.species?COVER_SPECIES[r.species].name+' · '+stages[r.stage]:'';
  }
  function render(b,preferred=null){
    const r=row(b),name=escapeText(bedTitle(fieldSigns,farm.regionId,b)),near=nearCoverBed(scene,b);
    if(!r)return '';
    const species=COVER_SPECIES[r.species],ordinary=farm.regions[farm.regionId].beds[b].filter(c=>c.cropId).length;
    const greenhouse=farm.regions[farm.regionId].greenhouseBed===b;
    const compost=r.compostHarvests;
    const go=near?'':action(name+' 앞으로 걷기','cover-walk',b);
    if(removing?.b===b){
      return `<section class="specimen"><h3>${species?.name??'풋거름'}을 걷어낼까요?</h3><p>밭 여섯 칸을 바로 비웁니다. 이 방법으로 거두면 퇴비 효과는 생기지 않습니다.</p><div class="actions">${action('포기 걷어내기','cover-clear-yes',removing.rev)}${action('계속 기르기','cover-cancel','',false,true)}</div></section>`;
    }
    if(active(b)){
      const uses=r.turnCharges||2;
      const tuft=coverPlantPosition(b,r.species,preferred)?preferred:closestCoverPlant(b,r.species,scene.position());
      const range=r.tufts&&Math.max(...r.tufts)-Math.min(...r.tufts)>=.005
        ?' · 가장 느린 포기 '+pct(Math.min(...r.tufts))+' / 빠른 포기 '+pct(Math.max(...r.tufts)):'';
      const patch=coverPlantCount(r.species)+'포기 · 평균 성장 '+pct(r.growth)+range;
      return `<section class="specimen"><small class="sub">${name}</small><h3>${species.name}</h3><p>${stages[r.stage]} · ${patch}</p>
        <div class="moisture"><span>뿌리의 물기</span><meter min="0" max="1" value="${r.moisture}"></meter><b>${pct(r.moisture)}</b></div></section>
        ${soilReturnCard(previewCoverSoilTransfer(farm,farm.regionId,b,r.species))}
        <p>성장 65%부터 흙에 갈아넣을 수 있습니다. 무성할 때는 다음 두 번, 다 자라면 세 번 수확할 때까지 같은 재배상자에서 작물이 더 빨리 자랍니다.</p>
        <div class="actions">${go}${action('풋거름 한 포기 확대 돌보기','cover-inspect',tuft,false,true)}${action(r.waterPlan?wateringAdvice(r.waterPlan)+(r.canWater?' 주기':''):'물 주기','cover-water',r.revision,!near||!r.canWater,true)}${action('갈아넣기 · 퇴비 '+uses+'회','cover-turn',r.revision,!near||!r.canTurn)}${action('일찍 걷어내기','cover-clear',r.revision,!near,true)}</div>`;
    }
    if(ordinary||greenhouse){
      return `<section class="specimen"><h3>${name}</h3><p>${greenhouse?'온실을 걷으면 이 밭에 풋거름 씨를 뿌릴 수 있어요.':'지금 '+ordinary+'칸에 작물이 자라고 있어요. 여섯 칸의 수확을 모두 마치면 풋거름을 심을 수 있습니다.'}</p></section>`;
    }
    const stubble=r.stage==='stubble'&&species?`<p>${species.name}을 갈아넣은 밭입니다. 일반 씨앗을 심거나 다른 풋거름을 다시 뿌릴 수 있어요.</p>`:'';
    return `<section class="specimen"><h3>${name}</h3>${stubble}<p>빈 재배상자 여섯 칸에 풀씨 한 종류를 뿌립니다. 다 자란 풀을 베어 흙에 섞으면 다음 작물을 위한 퇴비가 됩니다. 씨앗은 무료입니다.</p><small class="sub">현재 퇴비 효과 · 수확 ${compost}회 남음</small></section>
      ${go}`+Object.values(COVER_SPECIES).map(s=>`<div class="entry"><div class="entry-body"><strong>${s.name}</strong><small>${s.description}</small></div>${action('씨 뿌리기','cover-sow',s.id,!near)}</div>`).join('');
  }
  function handle(cmd,id,b,{close,open,render:refresh}){
    if(!cmd.startsWith('cover-')||!BEDS[b])return false;
    if(cmd==='cover-walk'){
      close();scene.walkBedEdge(b,()=>open('cover',null,{b}));return true;
    }
    if(cmd==='cover-inspect'){
      const current=row(b),species=current?.species,tuft=Number(id),regionId=farm.regionId;
      const cell=coverApproachCell(b,species,tuft);
      if(cell==null||!active(b))return true;
      const revision=current.plantedRevision;
      const arrive=()=>{
        const now=row(b);
        if(regionId===farm.regionId&&now.species===species&&now.plantedRevision===revision&&scene.nearBedCell(b,cell)&&active(b))
          openCare({kind:'cover',regionId,bed:b,tuft});
      };
      close();
      if(scene.nearBedCell(b,cell))arrive();
      else if(!scene.walkBedCell(b,cell,arrive))hint('이 풋거름 밭으로 향하는 길을 다시 골라 주세요.');
      return true;
    }
    if(!nearCoverBed(scene,b)){hint('이 재배상자 곁에 서서 작업해 주세요.');return true;}
    const r=row(b);
    if(cmd==='cover-clear'){
      if(active(b)&&r.revision===Number(id))removing={b,rev:r.revision};
      refresh();return true;
    }
    if(cmd==='cover-cancel'){removing=null;refresh();return true;}
    let result;
    if(cmd==='cover-sow')result=sowCoverCrop(cover,farm,b,id,r.revision);
    if(cmd==='cover-water')result=waterCoverCrop(cover,farm,b,Number(id));
    if(cmd==='cover-turn')result=turnCoverCrop(cover,farm,b,Number(id));
    if(cmd==='cover-clear-yes'&&removing?.rev===Number(id)&&removing.b===b){
      result=clearCoverCrop(cover,farm,b,removing.rev);removing=null;
    }
    if(result){if(result.ok){scene.coverWork(cmd,b,id,r.species);changed('cover',cmd.slice(6));}refresh();hint(result.message);}
    return true;
  }
  return {row,active,summary,title,render,handle,reset(){removing=null;}};
}
