import {PROJECTS,projectAdvice,trackGardenProject} from './garden-projects.js';
import {pauseFirstWalk} from './first-garden-walk.js';
import {escapeText} from './panel-text.js';

export function projectPanel(ctx){
  function entry(id,initial){
    const plan=projectAdvice(id,ctx),tracked=ctx.prefs.project===id,completed=plan.count===plan.total;
    const title=completed?'완료':tracked?'화면에 표시 중':'';
    const herbarium=id==='collection'&&completed?'<button type="button" class="action alt" data-cmd="open-herbarium">완성한 표본첩 펼치기</button>':'';
    const clear=tracked?'<button type="button" class="chip" data-cmd="project-clear">추적 해제</button>':'';
    const active=tracked?'<button type="button" class="action" data-cmd="project-act" data-id="'+id+'">'+plan.button+'</button>':
      '<button type="button" class="action alt" data-cmd="project-track" data-id="'+id+'">화면에 표시</button>';
    return `<details class="garden-project" name="garden-projects" ${initial?'open':''}><summary><span><strong>${plan.name}</strong>${title?'<small>'+title+'</small>':''}</span>
      <span class="project-tally">${plan.count} / ${plan.total} ${plan.unit}</span></summary><div class="project-body"><p>${completed&&id==='potato'?escapeText(plan.hint):plan.purpose}</p>
      <progress max="${plan.total}" value="${plan.count}" aria-label="${plan.name} 진행도"></progress>
      ${tracked&&!completed?'<p>'+escapeText(plan.hint)+'</p>':''}<div class="actions">${completed?herbarium:active}${clear}</div></div></details>`;
  }
  return {
    render(){
      const keys=ctx.scene?.outdoorKind&&ctx.prefs.project==='potato'?['potato']:Object.keys(PROJECTS);
      if(keys.includes(ctx.prefs.project))keys.splice(0,0,...keys.splice(keys.indexOf(ctx.prefs.project),1));
      return '<section class="project-register">'+keys.map((id,i)=>entry(id,i===0)).join('')+
        '<button type="button" class="action alt" data-cmd="open-tutorial">처음 정원 일지 보기</button></section>';
    },
    choose(id){
      if(!Object.hasOwn(PROJECTS,id))return;
      if(id==='potato'&&ctx.firstWalk?.active)pauseFirstWalk(ctx.firstWalk);
      trackGardenProject(ctx.prefs,id);
    },
  };
}
