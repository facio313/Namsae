import {COVER_COLS,coverPlantCount,coverPlantGrid} from './cover-layout.js';
import {RICE_COLS,RICE_ROWS,riceHillLabel} from './rice-paddy-layout.js';
import {escapeText as safe} from './panel-text.js';
import {glyph,targetUnit} from './plant-care-display.js';

export function plantingGrid(view){
  const anchor=view.selection?.anchor,species=view.targets[0]?.cropId;
  if(anchor?.kind==='rice'&&view.candidates?.some(c=>Number.isInteger(c.address?.hill)))return {kind:'rice',title:'논 자리판',columns:RICE_COLS,rows:RICE_ROWS};
  if(anchor?.kind==='cover'&&coverPlantCount(species)>0)return {kind:'cover',title:'풋거름 밭 자리판',species,columns:COVER_COLS,rows:(coverPlantCount(species)+1)/COVER_COLS};
  return null;
}
function gridPosition(grid,a){
  if(grid.kind==='rice')return a.hill;
  const at=coverPlantGrid(grid.species,a.tuft);
  return at?at.row*grid.columns+at.col:null;
}
function cellLabel(grid,pos){
  return grid.kind==='rice'?riceHillLabel(pos):(1+Math.floor(pos/grid.columns))+'줄 '+(1+pos%grid.columns)+'번째 포기';
}
function candidateState(c,mode,count,cap,unit){
  if(mode!=='group')return '';
  if(c.selected&&count===1)return '한 '+unit+'는 남겨 주세요.';
  if(!c.selected&&count>=cap)return '숙련 한도 '+cap+unit+'가 모두 선택됐습니다.';
  if(!c.selected&&c.reachable===false)return '이 자리까지 이어지는 이웃 '+unit+'를 먼저 골라 주세요.';
  return '';
}
export function candidatePanel(view,options){
  const {mode,cap,showAll,focusedPosition}=options,count=view.targets.length,unit=targetUnit(view.targets);
  const candidates=view.candidates.map((c,i)=>({c,i,reason:candidateState(c,mode,count,cap,unit)}));
  const grid=options.grid??plantingGrid(view);
  if(grid){
    const anchor=view.selection.anchor,positions=new Map();
    for(const cell of candidates){
      const a=cell.c.address;
      if(a.kind!==grid.kind||(grid.kind==='cover'?a.bed!==anchor.bed:a.slot!==anchor.slot))continue;
      const pos=gridPosition(grid,a);if(Number.isInteger(pos))positions.set(pos,cell);
    }
    const anchorPos=gridPosition(grid,anchor);
    const focused=positions.has(focusedPosition)?focusedPosition:positions.has(anchorPos)?anchorPos:positions.keys().next().value;
    return `<div class="care-site-grid" data-grid-kind="${grid.kind}" data-rows="${grid.rows}" data-cols="${grid.columns}" role="group" aria-label="${grid.title}, ${grid.rows}줄 ${grid.columns}칸. 방향키로 이동한 뒤 Enter로 고릅니다.">
      ${Array.from({length:grid.rows},(_,row)=>`<div class="care-grid-row" role="group" aria-label="${row+1}줄"><span aria-hidden="true">${row+1}줄</span>${Array.from({length:grid.columns},(_,col)=>{
        const pos=row*grid.columns+col,item=positions.get(pos);
        if(!item)return grid.kind==='cover'&&row===grid.rows-1&&col===0?'<span class="care-grid-sign" aria-label="풋거름 밭 번호판, 포기가 없는 자리" title="풋거름 밭 번호판">번호판</span>':'<span class="care-grid-empty" aria-label="빈 자리">·</span>';
        const {c,i,reason}=item,status=c.selected?'선택됨':reason||'선택 가능',hint=cellLabel(grid,pos)+' · '+c.name+' · '+status;
        const key=grid.kind==='rice'?'data-hill="'+c.address.hill+'"':'data-tuft="'+c.address.tuft+'"';
        return `<button type="button" class="care-grid-cell ${grid.kind==='rice'?'care-rice-hill':'care-cover-tuft'}" tabindex="${focused===pos?0:-1}" data-position="${pos}" ${key} data-care="candidate" data-id="${i}" data-hint="${safe(hint)}" data-reason="${safe(reason)}" aria-label="${safe(hint)}" aria-disabled="${Boolean(reason)}" aria-pressed="${c.selected}" title="${safe(hint)}">${col+1}</button>`;
      }).join('')}</div>`).join('')}<p class="care-grid-focus">${safe(focused===undefined?'':cellLabel(grid,focused)+' · '+positions.get(focused).c.name)}</p></div>`;
  }
  const sorted=candidates.sort((a,b)=>(a.c.selected?0:a.c.reachable===false?2:1)-(b.c.selected?0:b.c.reachable===false?2:1)||a.i-b.i);
  const visible=showAll?sorted:sorted.slice(0,8);
  return `<div class="care-candidates" role="group" aria-label="${unit}별 선택">${visible.map(({c,i,reason})=>
    `<button class="care-candidate" type="button" data-care="candidate" data-id="${i}" aria-pressed="${c.selected}" ${reason?'aria-disabled="true" data-reason="'+safe(reason)+'" title="'+safe(reason)+'"':''}>
      <span class="care-check">${c.selected?glyph('check'):''}</span><span><b>${safe(c.name)}</b><small>${safe(c.label??'')}</small></span></button>`).join('')}</div>
    ${sorted.length>8?`<button type="button" class="care-list-toggle" data-care="all-candidates" aria-expanded="${showAll}">${glyph(showAll?'chevron-up':'chevron-down')}${showAll?'가까운 자리만 보기':'나머지 '+(sorted.length-8)+'자리 보기'}</button>`:''}`;
}
export function nextGridCell(position,key,exists,columns,rows){
  const row=Math.floor(position/columns),column=position%columns,first=row*columns,last=first+columns-1;
  let start,step,min,max;
  switch(key){
    case 'Home':start=first;step=1;min=first;max=last;break;
    case 'End':start=last;step=-1;min=first;max=last;break;
    case 'ArrowLeft':start=position-1;step=-1;min=first;max=last;break;
    case 'ArrowRight':start=position+1;step=1;min=first;max=last;break;
    case 'ArrowUp':start=position-columns;step=-columns;min=column;max=columns*rows-1;break;
    case 'ArrowDown':start=position+columns;step=columns;min=column;max=columns*rows-1;break;
    default:return null;
  }
  for(let h=start;h>=min&&h<=max;h+=step)if(exists(h))return h;
  return position;
}

export const nextRiceHill=(hill,key,exists)=>nextGridCell(hill,key,exists,RICE_COLS,RICE_ROWS);
