import {ArrowLeft,Focus,Minus,Plus,Scissors,createIcons} from 'lucide';
import {DAY_SECONDS} from './garden-weather.js';
import {createOrganViewport} from './plant-organ-viewport.js';
import {plantPartName} from './plant-organ-growth.js';
import {glyph} from './plant-care-display.js';
import './plant-organ-workbench.css';

const conditionLabel={fresh:'싱싱함',yellow:'황변',rot:'부패'};
function stateLabel(organ,cropId){
  if(organ.retained===0)return '잘린 밑동';
  if(organ.kind==='branch')return organ.cut?'절단면 있음':organ.maturity<.7?'생장 중':'성숙';
  const tissue=organ.kind==='leaf'&&organ.condition==='fresh'&&organ.maturity<.45?(cropId==='cactus'?'어린 마디':'어린잎'):conditionLabel[organ.condition];
  return [tissue,organ.cut?'절단면 있음':''].filter(Boolean).join(' · ');
}
function organLabel(organ,cropId){
  return plantPartName(organ,cropId)+' '+organ.number+' · '+stateLabel(organ,cropId);
}
function visibleState(model){
  // Keep an unchanged specimen still while the underlying garden clock ticks.
  // Quantize only for comparison. The renderer always receives the actual model.
  return JSON.stringify([model.development?.stage,model.fruitCount,Math.round((model.fruitProgress??0)*100),
    model.organs.map(o=>[o.id,o.condition,Math.round(o.maturity*100),o.retained,
      Math.round(o.yellow*100),Math.round(o.rot*100),o.cut?Math.floor((model.elapsed-o.cut.time)/DAY_SECONDS*8):0])]);
}
function optionsFor(select,items){
  if(select.options.length===items.length&&items.every(([value,label],i)=>
    select.options[i].value===value&&select.options[i].text===label))return;
  const previous=select.value;
  select.replaceChildren(...items.map(([value,label])=>new Option(label,value)));
  if(items.some(([value])=>value===previous))select.value=previous;
}
const button=(cmd,label,icon)=>`<button type="button" data-organ="${cmd}" aria-label="${label}" title="${label}">${glyph(icon)}</button>`;

export function createOrganWorkbench(parent,handlers){
  const dialog=document.createElement('dialog');
  dialog.className='organ-workbench';dialog.setAttribute('aria-label','잎과 가지 확대');
  dialog.innerHTML=`<section class="organ-view" aria-label="식물 확대 장면">
    <div class="organ-canvas"></div>
    <header class="organ-view-head"><button type="button" class="organ-return" data-organ="close" data-cmd="close">${glyph('arrow-left')}<span></span></button><output class="organ-scale" aria-label="현재 배율">1×</output></header>
    <div class="organ-view-foot"><span class="organ-hint">눌러서 선택 · 끌어서 회전</span><div class="organ-optics" role="group" aria-label="확대 조절">
      ${button('far','축소','minus')}${button('near','확대','plus')}${button('fit','식물 전체 보기','focus')}
    </div></div>
  </section>
  <section class="organ-panel" aria-label="선택과 가위질">
    <header><small class="organ-place"></small><h2 class="organ-name"></h2>
      <label class="organ-plant-picker" hidden>관찰할 포기<select aria-label="관찰할 포기"></select></label>
    </header>
    <label class="organ-picker">잎·가지 선택<select aria-label="관찰할 잎이나 가지"></select></label>
    <p class="organ-empty">식물에서 살필 부위를 누르거나 목록에서 골라 주세요.</p>
    <div class="organ-detail" hidden><div class="organ-heading"><h3></h3><span class="organ-condition"></span></div>
      <p class="organ-scar" hidden></p>
      <button type="button" class="organ-resume" data-organ="resume" hidden>${glyph('scissors')}이 부위 다시 손질하기</button>
      <div class="organ-tools" hidden>
        <div class="organ-method" role="group" aria-label="가위 사용 방법"><button type="button" data-organ="trim"></button><button type="button" data-organ="remove"></button></div>
        <label class="organ-level">절단 위치 <output></output><input type="range" min="1" step="1" aria-label="밑동에서 잰 절단 위치"></label>
        <p class="organ-impact"></p>
        <button type="button" class="organ-cut" data-organ="cut">${glyph('scissors')}<span>가위로 자르기</span></button>
      </div>
    </div>
    <p class="organ-result" role="status" aria-live="polite"></p>
  </section>`;
  parent.append(dialog);
  createIcons({root:dialog,nameAttr:'data-care-icon',icons:{ArrowLeft,Focus,Minus,Plus,Scissors}});
  const q=selector=>dialog.querySelector(selector);
  q('.organ-return span').textContent=handlers.returnLabel??'돌보기로';
  const host=q('.organ-canvas'),plantSelect=q('.organ-plant-picker select'),partSelect=q('.organ-picker select');
  const range=q('input[type=range]'),cutButton=q('.organ-cut'),notice=q('.organ-result'),scale=q('.organ-scale');
  let viewport=null,rows=[],plantKey='',model=null,selected=null,method='trim',armed=false,nextUpdate=0,signature='',enteredThroughZoom=false;
  const row=()=>rows.find(r=>r.key===plantKey);
  const maxPercent=o=>Math.max(0,Math.floor(o.retained*100-1+1e-6));
  const fraction=()=>method==='remove'?0:range.valueAsNumber/100;

  function updatePreview(){
    const adjustable=Boolean(selected&&selected.cuttable!==false&&selected.retained>=.01-1e-9);
    q('.organ-tools').hidden=!adjustable||!armed;
    q('.organ-resume').hidden=!adjustable||armed;
    if(!adjustable||!armed){viewport?.previewCut(null,0);return;}
    const leaf=selected.kind==='leaf',pad=leaf&&model.cropId==='cactus',full=method==='remove';
    const trim=q('[data-organ=trim]'),remove=q('[data-organ=remove]');
    trim.textContent=pad?'마디 다듬기':leaf?'잎몸 다듬기':'가지치기';
    remove.textContent=pad?'마디 떼기':leaf?'잎 떼기':'가지 밑동 자르기';
    trim.disabled=maxPercent(selected)<1;
    trim.setAttribute('aria-pressed',String(!full));remove.setAttribute('aria-pressed',String(full));
    q('.organ-level').hidden=full;
    const position=range.value+'%';
    range.setAttribute('aria-valuetext','밑동에서 '+position);
    q('.organ-level output').textContent='밑동에서 '+position;
    q('.organ-impact').textContent=full?(leaf?'잎자루를 잘라 이 잎을 뗍니다.':'가지를 밑동에서 잘라 달린 잎과 곁가지를 함께 뗍니다.'):
      (leaf?'표시한 선에서 잎 끝까지 잘라냅니다.':'표시한 선 너머의 가지와 거기에 달린 잎을 함께 잘라냅니다.');
    if(pad)q('.organ-impact').textContent=full?'연결 부위에서 이 마디를 뗍니다.':'표시한 선에서 마디 끝까지 잘라냅니다.';
    cutButton.disabled=!armed;
    viewport?.previewCut(armed?selected.id:null,fraction());
  }
  function showPart(id,at,{focus=true,afterCut=false}={}){
    selected=model?.organs.find(o=>o.id===id)??null;
    partSelect.value=selected?.id??'';
    q('.organ-empty').hidden=!!selected;q('.organ-detail').hidden=!selected;
    viewport.set(model,selected?.id??null);
    if(selected){
      q('.organ-heading h3').textContent=plantPartName(selected,model.cropId)+' '+selected.number;
      const condition=q('.organ-condition');condition.textContent=stateLabel(selected,model.cropId);condition.dataset.condition=selected.kind==='leaf'?selected.condition:'branch';
      const scar=q('.organ-scar');scar.hidden=!selected.cut&&selected.cuttable!==false;
      scar.textContent=selected.cut?selected.retained===0?'밑동에 남은 절단면을 관찰할 수 있어요.':'원래 길이의 '+Math.round(selected.retained*100)+'%가 남았어요.':
        '포기를 지탱하는 원줄기입니다.';
      range.max=String(maxPercent(selected));
      const target=Number.isFinite(at)?at:selected.retained*.68;
      range.value=String(Math.min(maxPercent(selected),Math.max(1,Math.round(target*100))));
      method=maxPercent(selected)>0?'trim':'remove';
    }
    armed=!!selected&&!selected.cut&&!afterCut;
    updatePreview();
    if(focus)viewport.focus(selected?.id??null);
  }
  function listParts(){
    const organs=[...model.organs].sort((a,b)=>(a.kind==='leaf'?0:1)-(b.kind==='leaf'?0:1)||a.number-b.number);
    optionsFor(partSelect,[['','식물 전체 보기'],...organs.map(o=>[o.id,organLabel(o,model.cropId)])]);
    partSelect.value=selected?.id??'';
  }
  function loadPlant(key){
    const next=handlers.readOrgans(key);
    if(!next)return false;
    plantKey=key;model=next;signature=visibleState(next);selected=null;notice.textContent='';
    plantSelect.value=key;
    q('.organ-name').textContent=row().name;q('.organ-place').textContent=row().label;
    listParts();showPart(null);return true;
  }
  function refreshPlants(targets){
    const changed=targets.length!==rows.length||targets.some((r,i)=>r.key!==rows[i]?.key||r.name!==rows[i]?.name);
    rows=targets;
    if(changed)optionsFor(plantSelect,rows.map(r=>[r.key,r.label+' · '+r.name]));
    q('.organ-plant-picker').hidden=rows.length<2;
  }
  function refresh(targets){
    if(!dialog.open)return;
    refreshPlants(targets);
    if(!rows.length){close();return;}
    if(!row()){if(!loadPlant(rows[0].key))close();return;}
    if(performance.now()<nextUpdate)return;
    nextUpdate=performance.now()+1800;
    const next=handlers.readOrgans(plantKey);
    if(!next){close();return;}
    if(next.seed!==model.seed){loadPlant(plantKey);return;}
    const stamp=visibleState(next);
    if(stamp===signature)return;
    signature=stamp;model=next;
    if(selected)selected=model.organs.find(o=>o.id===selected.id)??null;
    listParts();
    if(!selected){showPart(null,undefined,{focus:false});return;}
    // Keep the chosen cut, magnification and camera pose while growth proceeds.
    q('.organ-condition').textContent=stateLabel(selected,model.cropId);q('.organ-condition').dataset.condition=selected.kind==='leaf'?selected.condition:'branch';
    viewport.set(model,selected.id);updatePreview();
  }
  function close(){
    if(!dialog.open)return;
    viewport?.dispose();viewport=null;host.replaceChildren();dialog.close();
    selected=null;model=null;rows=[];plantKey='';enteredThroughZoom=false;
    handlers.onOrganView?.(false);handlers.onClose?.();
  }
  function open(targets,key,closeUp=false){
    if(dialog.open)return true;
    refreshPlants(targets);enteredThroughZoom=closeUp;
    const canvas=document.createElement('canvas');
    canvas.tabIndex=0;canvas.setAttribute('aria-label','확대한 식물. 방향키로 회전하고 더하기와 빼기로 배율을 조절합니다.');
    host.replaceChildren(canvas);dialog.showModal();scale.textContent='1×';
    try{
      handlers.onOrganView?.(true);
      viewport=createOrganViewport(canvas,{
        onSelect(id,hit){notice.textContent='';showPart(id,hit?.fraction);},
        onZoom(value){
          scale.textContent=Number(value.toFixed(1))+'×';
          if(enteredThroughZoom&&value<.95)close();
        },
      });
      if(!loadPlant(key)){close();return false;}
      if(closeUp){
        const leaves=model.organs.filter(o=>o.kind==='leaf'&&o.retained>0);
        const subject=leaves.find(o=>o.condition==='rot')??leaves.find(o=>o.condition==='yellow')??
          leaves.sort((a,b)=>b.length*b.width-a.length*a.width)[0]??model.organs[0];
        if(subject)showPart(subject.id);
      }
      nextUpdate=performance.now()+1800;
      partSelect.focus({preventScroll:true});return true;
    }catch(error){close();console.error('식물 확대 화면을 열 수 없습니다.',error);return false;}
  }
  plantSelect.addEventListener('change',()=>{if(!loadPlant(plantSelect.value)){plantSelect.value=plantKey;notice.textContent='이 포기를 다시 선택해 주세요.';}});
  partSelect.addEventListener('change',()=>{notice.textContent='';showPart(partSelect.value);});
  range.addEventListener('input',()=>{notice.textContent='';armed=true;updatePreview();});
  dialog.addEventListener('click',event=>{
    const control=event.target.closest('button[data-organ]');
    if(!control||control.disabled)return;
    const cmd=control.dataset.organ;
    if(cmd==='close'){close();return;}
    if(cmd==='near'||cmd==='far'){viewport.zoomBy(cmd==='near'?1.38:1/1.38);return;}
    if(cmd==='fit'){notice.textContent='';showPart(null);return;}
    if(!selected)return;
    if(cmd==='resume'){armed=true;notice.textContent='';updatePreview();q('[data-organ=trim]').focus({preventScroll:true});return;}
    if(cmd==='trim'||cmd==='remove'){method=cmd;armed=true;notice.textContent='';updatePreview();return;}
    if(cmd==='cut'&&armed){
      const {id}=selected,result=handlers.cutOrgan(plantKey,{seed:model.seed,id,at:fraction()});
      if(result.ok){
        viewport.snip?.();
        const next=handlers.readOrgans(plantKey);
        if(!next){close();return;}
        model=next;signature=visibleState(next);
        listParts();showPart(id,undefined,{afterCut:true});
      }
      notice.textContent=result.message;
    }
  });
  dialog.addEventListener('cancel',event=>{event.preventDefault();event.stopPropagation();close();});
  dialog.addEventListener('keydown',event=>{
    event.stopPropagation();
    if(event.key==='Escape'){event.preventDefault();if(!event.repeat)close();return;}
    if(event.target.tagName!=='CANVAS')return;
    const arrows={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]};
    if(arrows[event.key]){event.preventDefault();viewport.orbit(...arrows[event.key]);}
    else if(['+','=','-','_'].includes(event.key)){event.preventDefault();viewport.zoomBy(['+','='].includes(event.key)?1.25:.8);}
    else if(event.key==='Home'){event.preventDefault();showPart(null);}
  });
  return {open,refresh,close,get showing(){return dialog.open;}};
}
