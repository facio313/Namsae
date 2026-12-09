import {CROPS} from './farm.js';
import {getRunnerCup,runnerWateringPlan,runnerWork,RUNNER_MOTHER_GROWTH} from './strawberry-runners.js';
import {wateringAdvice} from './watering-dose.js';

const names={rooting:'뿌리내리는 중',rooted:'옮겨 심을 수 있어요',wilted:'시든 기는줄기'};
const button=(label,action,rev,disabled=false)=>'<button type="button" class="action alt" data-cmd="runner-'+action+'" data-id="'+rev+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const pct=n=>Math.round(n*100)+'%';
export function runnerCupPanel(context){
  const {farm,runners,transplant,scene}=context;
  function card(b,c){
    const cup=getRunnerCup(runners,farm,farm.regionId,b),cell=farm.regions[farm.regionId].beds[b][c],mother=cell.cropId==='strawberry';
    if(cup.locked||(!mother&&(cup.stage==='empty'||c!==cup.anchorCell)))return '';
    if(cup.stage!=='empty'&&cup.anchorCell!==c)return '<section class="specimen"><h3>딸기 번식 화분</h3>'+
      '<p>이 상자의 번식 화분은 '+(cup.anchorCell+1)+'번 칸 옆에 있어요.</p>'+button('번식 화분으로 걷기','approach',cup.revision)+'</section>';
    const near=scene.nearBedCell(b,c),v=CROPS.strawberry.varieties[cup.varietyId??cell.varietyId],rev=cup.revision;
    let body,actions='';
    if(cup.stage==='empty'){
      const ready=cup.eligibleMothers.some(row=>row.c===c);
      body=ready?'모주에서 옆으로 뻗은 줄기를 작은 흙 화분에 고정하면 같은 품종의 새 포기가 뿌리내려요.':
        '이 딸기가 '+pct(RUNNER_MOTHER_GROWTH)+'까지 자라면 기는줄기를 작은 흙 화분에 고정할 수 있어요.';
      if(ready)actions=button('기는줄기 고정하기','pin',rev,!near);
    }else{
      body=(v?.name??'딸기')+' · '+names[cup.stage];
      if(cup.stage==='rooting'){
        body+=' · 뿌리 '+pct(cup.roots)+'. 뿌리가 내리기 전에 모주를 수확하면 줄기가 시들어요.';
      }else if(cup.stage==='rooted'){
        body+='.'+(transplant.held?' 운반 화분에 든 모종을 먼저 심어 주세요.':
          cup.attached?' 모주를 남기고 이 포기를 다른 밭이나 토분에 심을 수 있어요.':' 모주에서 분리된 새 포기를 다른 밭이나 토분에 심을 수 있어요.');
        actions=button('새 포기를 운반 화분에 담기','lift',rev,!near||!!transplant.held);
      }else{
        body+=' · 모주와 떨어지기 전에 뿌리가 다 내리지 못했어요.';
        actions=button('시든 줄기 치우기','clear',rev,!near);
      }
      const plan=runnerWateringPlan(farm,farm.regionId,b,cup);
      if(plan){
        body+=' 흙 수분 '+pct(cup.moisture)+' · '+wateringAdvice(plan)+'.';
        actions+=button(plan.recommendedMl?'권장량 물 주기':'이번 물 건너뛰기','water',rev,!near||!plan.recommendedMl)
          +button('흠뻑 물 주기','soak',rev,!near||cup.moisture>=.98);
      }
    }
    if(!near)actions+=button('화분 곁으로 걷기','approach',rev);
    return '<section class="specimen runner-cup"><h3>딸기 번식 화분</h3><p>'+body+'</p><div class="actions">'+actions+'</div></section>';
  }
  function link(b){
    const cup=getRunnerCup(runners,farm,farm.regionId,b);
    return cup&&!cup.locked&&cup.stage!=='empty'?button('가장자리의 딸기 번식 화분으로 걷기','visit',b):'';
  }
  function handle(cmd,id,b,c,{walk,render}){
    if(!['runner-approach','runner-pin','runner-water','runner-soak','runner-lift','runner-clear'].includes(cmd))return false;
    const cup=getRunnerCup(runners,farm,farm.regionId,b),origin=cup.anchorCell??c;
    if(cup.locked||String(cup.revision)!==id){render();return true;}
    if(cmd==='runner-approach'){walk(farm.regionId,b,origin);return true;}
    if(!scene.nearBedCell(b,origin)||c!==origin){context.hint('번식 화분이 있는 칸으로 걸어가 주세요.');return true;}
    const action=cmd==='runner-soak'?'water':cmd.slice(7);
    const result=runnerWork(runners,{farm,transplant},action,b,action==='pin'?c:null,cup.revision,cmd==='runner-soak'?'full':'recommended');
    if(result.ok){scene.runnerWork(action,b,origin);context.changed('runner',action);}
    render();context.hint(result.message);return true;
  }
  return {card,handle,link};
}
