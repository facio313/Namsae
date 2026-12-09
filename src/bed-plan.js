import {wateringAdvice} from './watering-dose.js';
import {rotationBonus} from './crop-rotation.js';
import {specimenImage} from './specimen-image.js';
import {getWateringPlan,CROPS,cropAvailable,varietyAvailable,varietyLabel} from './farm.js';
import {availableWork,WORK_LABELS} from './work-orders.js';

const fieldOrder=[0,1,2,5,4,3];

export function bedPlan(farm,prefs){
  let bed=0,kind='plant',crop='carrot',variety='standard',browsing=null;
  // Insertion order is the gardener's route. Replacing the seed assigned to a
  // cell preserves its position in the route and releases its old reservation.
  const selected=new Map();
  const rows=()=>farm.regions[farm.regionId].beds[bed];

  const cellKey=c=>'bed/'+farm.regionId+'/'+bed+'/'+c;
  const canWork=(c,task)=>availableWork(rows()[c],task,farm,cellKey(c));

  function reserved(cropId,except){
    let count=0;
    for(const [c,seed] of selected)if(c!==except && seed?.cropId===cropId)count++;
    return count;
  }
  const remaining=(cropId,except)=>farm.seeds[cropId]-reserved(cropId,except);

  function suggested(){
    const cells=fieldOrder.filter(c=>{
      const cell=rows()[c];
      return canWork(c,kind) && (kind!=='water'||cell.cropId);
    });
    if(kind==='inspect')return cells.slice(0,1);
    if(kind!=='plant')return cells;
    return cells.filter(c=>!selected.has(c))
      .sort((a,b)=>rotationBonus(rows()[b].lastCropId,crop)-rotationBonus(rows()[a].lastCropId,crop))
      .slice(0,Math.max(0,remaining(crop)));
  }

  function plantCell(c,ctx){
    const current=selected.get(c);
    if(current && (current.cropId===crop && current.varietyId===variety || !canWork(c,'plant'))){
      selected.delete(c);return;
    }
    if(!canWork(c,'plant'))return;
    if(remaining(crop,c)<1){
      ctx.hint(CROPS[crop].name+' 씨앗이 부족해요. 다른 작물을 고르거나 배정한 칸을 해제해 주세요.');return;
    }
    selected.set(c,{c,cropId:crop,varietyId:variety});
  }

  function seedChooser(){
    const current=CROPS[crop];
    const choice=`<button type="button" class="plan-seed-choice" data-cmd="plan-seeds" aria-expanded="${browsing!==null}">
      <img alt="" src="${specimenImage(crop,variety)}"><span><strong>${current.varieties[variety].name}</strong><small>${current.name} 씨앗 ${farm.seeds[crop]}알 · 배정 가능 ${Math.max(0,remaining(crop))}알</small></span>
      <b>${browsing?'닫기':'씨앗 바꾸기'}</b></button>`;
    if(!browsing)return choice;
    const options=Object.values(CROPS).filter(c=>cropAvailable(farm,c.id));
    const species=options.map(c=>`<button type="button" class="plan-crop-choice" aria-pressed="${browsing===c.id}" data-cmd="plan-crop" data-id="${c.id}">
      <img alt="" src="${specimenImage(c.id)}"><span>${c.name}<small>잔여 ${Math.max(0,remaining(c.id))}알</small></span></button>`).join('');
    const varieties=Object.values(CROPS[browsing].varieties).filter(v=>varietyAvailable(farm,browsing,v.id)).map(v=>`<button type="button" class="plan-variety" data-cmd="plan-variety" data-id="${v.id}" aria-pressed="${crop===browsing&&variety===v.id}">
      <strong>${v.name}</strong><small>${varietyLabel(v.id)} · 생장 ${v.growSeconds}초</small></button>`).join('');
    return choice+`<section class="plan-picker" aria-label="심을 씨앗 선택"><div class="plan-crops" role="group" aria-label="작물">${species}</div>
      <div class="plan-varieties" role="group" aria-label="${CROPS[browsing].name} 품종">${varieties}</div></section>`;
  }

  function summary(){
    if(kind==='inspect')return '자세히 볼 한 칸을 선택하세요.';
    if(kind!=='plant')return '직접 이동하면 남은 작업을 멈춥니다.';
    const counts=new Map();
    for(const seed of selected.values())counts.set(seed.cropId,(counts.get(seed.cropId)??0)+1);
    return counts.size?[...counts].map(([id,n])=>CROPS[id].name+' '+n+'알').join(' · '):'씨앗을 고르고 빈 칸을 누르세요.';
  }

  function render(){
    const sequence=[...selected.keys()];
    return `<section class="plan-sheet"><div class="plan-spread"><div class="plan-setup"><p class="plan-intro">${kind==='plant'?'씨앗을 바꾸어 칸마다 다른 품종을 지정할 수 있어요. 같은 품종으로 다시 누르면 선택이 풀립니다.':'돌볼 칸을 고르세요. 정원사가 선택한 순서대로 걸어가 작업합니다.'}</p>
      <div class="plan-tools" role="group" aria-label="밭에서 할 작업">${Object.entries(WORK_LABELS).map(([id,name])=>`<button class="chip ${kind===id?'active':''}" aria-pressed="${kind===id}" data-cmd="plan-tool" data-id="${id}">${name}</button>`).join('')}</div>
      ${kind==='plant'?seedChooser():''}</div>
      <div class="plan-work"><div class="plan-grid" role="group" aria-label="재배상자 여섯 칸">${rows().map((p,c)=>{
        const rank=sequence.indexOf(c),seed=kind==='plant'?selected.get(c):null;
        const cropId=p.cropId??seed?.cropId,displayed=cropId?CROPS[cropId]:null;
        const shownVariety=p.cropId?p.varietyId:seed?.varietyId;
        const tag=displayed?displayed.varieties[shownVariety].name:'빈 자리';
        const can=canWork(c,kind)||rank>=0;
        const state=p.growth===1?'수확 가능':p.cropId?'성장 '+Math.round(p.growth*100)+'%':seed?'심기 예약':'심기 가능';
        const advice=kind==='water'?'<span>'+wateringAdvice(getWateringPlan(p,farm,cellKey(c)))+'</span>':'';
        const bonus=rotationBonus(p.lastCropId,p.cropId??seed?.cropId??crop);
        const rotation=p.lastCropId?`<span class="plan-soil">직전 ${CROPS[p.lastCropId].name}${bonus&&(!p.cropId||p.growth<1)?' · 성장 +'+bonus+'%':''}</span>`:'';
        return `<button class="plan-cell ${rank>=0?'chosen':''}" data-cmd="plan-cell" data-id="${c}" aria-pressed="${rank>=0}" ${!can?'disabled':''}><small>${c+1}번 칸</small>${rank>=0?'<b class="plan-rank" aria-label="작업 순서 '+(rank+1)+'">'+(rank+1)+'</b>':''}${displayed?`<img src="${specimenImage(cropId,shownVariety)}" alt="">`:'<i class="empty-soil" aria-hidden="true"></i>'}<strong>${tag}</strong><span>${state} · 수분 ${Math.round(p.moisture*100)}%</span>${advice}${rotation}</button>`;
      }).join('')}</div>
      <div class="plan-summary" aria-live="polite"><strong>${WORK_LABELS[kind]} ${selected.size}칸</strong><small>${summary()}</small></div>
      <div class="actions"><button class="action" data-cmd="plan-start" ${selected.size?'':'disabled'}>${kind==='inspect'?'걸어가서 살펴보기':'돌보기 시작'}</button><button class="action alt" data-cmd="plan-suggest" ${suggested().length?'':'disabled'}>${kind==='plant'&&selected.size?'남은 칸 자동 선택':'대상 칸 선택'}</button></div></div></div></section>`;
  }

  function start(ctx){
    if(!selected.size)return;
    if(kind==='plant'){
      for(const seed of selected.values()){
        if(!canWork(seed.c,kind)){
          ctx.hint((seed.c+1)+'번 칸에 이미 작물이 있어요. 선택을 해제해 주세요.');return;
        }
        if(!varietyAvailable(farm,seed.cropId,seed.varietyId)||remaining(seed.cropId)<0){
          ctx.hint(CROPS[seed.cropId].name+' 씨앗이 부족해요. 배정한 칸을 확인해 주세요.');return;
        }
      }
      ctx.start(bed,[...selected.values()].map(seed=>({...seed})),kind);
    }else ctx.start(bed,[...selected.keys()],kind);
  }

  return {
    enter(b){
      bed=b;kind=Object.hasOwn(WORK_LABELS,prefs.tool)?prefs.tool:'plant';
      crop=cropAvailable(farm,prefs.cropId)?prefs.cropId:'carrot';
      variety=varietyAvailable(farm,crop,prefs.varietyId)?prefs.varietyId:'standard';
      selected.clear();browsing=null;
    },
    get name(){return (bed+1)+'번 재배도';},render,
    handle(cmd,id,ctx){
      if(!cmd.startsWith('plan-'))return false;
      if(cmd==='plan-tool'&&id!==kind&&Object.hasOwn(WORK_LABELS,id)){kind=id;selected.clear();browsing=null;}
      if(kind==='plant'){
        if(cmd==='plan-seeds')browsing=browsing?null:crop;
        if(cmd==='plan-crop'&&browsing&&cropAvailable(farm,id)){
          browsing=id;
          if(crop!==id){crop=id;variety='standard';}
        }
        if(cmd==='plan-variety'&&browsing&&varietyAvailable(farm,browsing,id)){
          crop=browsing;variety=id;browsing=null;
        }
      }
      if(cmd==='plan-suggest'){
        browsing=null;
        const cells=suggested();
        if(kind!=='plant')selected.clear();
        for(const c of cells)selected.set(c,kind==='plant'?{c,cropId:crop,varietyId:variety}:null);
      }
      if(cmd==='plan-cell'){
        const c=Number(id);
        if(!Number.isInteger(c)||!rows()[c])return true;
        if(kind==='plant'){plantCell(c,ctx);browsing=null;}
        else if(selected.has(c))selected.delete(c);
        else if(canWork(c,kind)){if(kind==='inspect')selected.clear();selected.set(c,null);}
      }
      if(cmd==='plan-start'){start(ctx);return true;}
      ctx.refresh();return true;
    },
  };
}
