import {escapeText} from './panel-text.js';
import './first-walk-ui.css';

const steps=[
  {phase:'harvest',name:'수확',title:'익은 포기 수확하기',sprite:2,tool:'수확 바구니'},
  {phase:'plant',name:'심기',title:'같은 칸에 씨앗 심기',sprite:0,tool:'씨앗 봉투'},
  {phase:'water',name:'첫물 확인',title:'새싹의 첫물 확인하기',sprite:1,tool:'물뿌리개'},
];

function button(command,label,secondary=false){
  return '<button type="button" class="action'+(secondary?' alt':'')+'" data-cmd="first-walk-'+command+'">'+label+'</button>';
}
function route(index,complete){
  return '<ol class="fw-steps" aria-label="첫 밭일 세 단계">'+steps.map(({name,sprite},i)=>{
    const done=complete||i<index,now=i===index&&!complete;
    return '<li'+(now?' aria-current="step"':'')+(done?' class="fw-done"':'')+'>'+
      '<i class="item item-'+sprite+'" aria-hidden="true"></i><span>'+(done?'<b aria-label="완료">✓</b> ':'')+name+'</span></li>';
  }).join('')+'</ol>';
}

export function firstWalkCard(walk,step,{local}){
  const initial=walk.phase==='off',complete=walk.phase==='complete',paused=!initial&&!complete&&!walk.active;
  const index=steps.findIndex(s=>s.phase===walk.phase),current=steps[index];
  const outside=!local||step.phase==='away';
  const cardStatus=complete?'완료':initial?'':paused?'잠시 멈춤':(index+1)+' / 3단계';
  const heading=complete?'첫 밭일을 마쳤어요':initial?'한 칸에서 배우는 밭일':current.title;
  const controls=[];
  let text,help='';
  if(complete){
    text=step.text;
    if(!outside){
      if(step.plantName)controls.push(button('care','이 칸의 '+escapeText(step.plantName)+' 확대 돌보기'));
      controls.push(button('restart','다른 포기에서 다시 하기',true));
    }
    else help='이슬골 야외에서 다른 포기로 한 번 더 해 볼 수 있어요.';
  }else if(outside){
    text=initial?'이슬골 정원의 야외에서 익은 포기를 찾아 첫 밭일을 시작해요.':
      '이슬골 정원 야외로 돌아오면 안내하던 칸에서 이어갈 수 있어요.';
    if(!initial&&walk.active)controls.push(button('pause','잠시 멈추기',true));
  }else if(initial){
    text='익은 포기를 수확하고, 그 자리에 새 씨앗을 심고 첫물이 필요한지 살펴봐요.';
    controls.push(button('begin','바구니 들고 시작'));
  }else if(paused){
    text=(walk.b+1)+'번 재배상자 '+(walk.c+1)+'번째 칸에서 '+current.name+'부터 이어갈 수 있어요.';
    controls.push(button('begin','같은 칸에서 이어하기'));
  }else{
    text=step.text;
    if(step.canWork){
      controls.push(button('go',current.tool+' 들고 밭으로'));
      help='도착하면 표시된 밭 칸을 누르세요. <span class="fw-key-hint">키보드에서는 <kbd>E</kbd>로 작업할 수 있어요.</span>';
    }else if(step.reason==='seeds')controls.push(button('seeds','씨앗 수첩 열기'));
    else if(['cover','changed','occupied'].includes(step.reason))controls.push(button('restart','다른 익은 포기 찾기'));
    controls.push(button('pause','잠시 멈추기',true));
  }
  return '<section class="first-walk-card" aria-label="첫 텃밭 길잡이"><header><h3>'+heading+'</h3>'+
    (cardStatus?'<span>'+cardStatus+'</span>':'')+'</header>'+route(index,complete)+'<p>'+escapeText(text)+'</p>'+
    (help?'<small>'+help+'</small>':'')+(controls.length?'<div class="fw-actions">'+controls.join('')+'</div>':'')+'</section>';
}
