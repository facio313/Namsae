import {escapeText as safe} from './panel-text.js';
import {flowerForecast} from './plant-care-pollination-ui.js';
import {propagationForecast} from './plant-care-propagation-ui.js';
import {windAtPoint} from './plant-care-wind-ui.js';
import {glyph,measure} from './plant-care-display.js';

const number=(v,d=1)=>Number(v.toFixed(d));
const timeOf=p=>p.day+'일 '+String(p.hour).padStart(2,'0')+':'+String(p.minute).padStart(2,'0');
const valueOf=(point,caseId,metric,targetKey)=>{
  const row=targetKey?(point[caseId+'ByTarget']??[]).find(r=>r.key===targetKey):point[caseId];
  return row?.[metric.id];
};
function trajectories(result,metric,targetKey){
  return result.points.map(point=>({point,a:valueOf(point,'untreated',metric,targetKey),b:valueOf(point,'treated',metric,targetKey)}));
}
export function forecastMetricsFor(result,key=''){
  return result.metrics.filter(m=>result.points.some(point=>Number.isFinite(valueOf(point,'treated',m,key))&&Number.isFinite(valueOf(point,'untreated',m,key))));
}
export function forecastDefaultMetric(result,action){
  const available=forecastMetricsFor(result);
  const priority=['localSurfaceMoisture',action.metricId,'growth','graftUnion','fruitProgress','moisture','disease'];
  // Show a changed reading first, including slow growth changes below a rounded
  // whole percent. Players can also inspect unchanged readings using the menu.
  return priority.map(id=>available.find(m=>m.id===id)).find(m=>m&&result.points.some(p=>Math.abs(p.treated[m.id]-p.untreated[m.id])>10**-(m.precision??0)/2))??
    available.find(m=>m.id===action.metricId)??available[0];
}
export function forecastDomain(rows,metric){
  const values=rows.flatMap(r=>[r.a,r.b]).filter(Number.isFinite);
  const lo=Number.isFinite(metric.min)?metric.min:0,hi=Number.isFinite(metric.max)?metric.max:100;
  if(!values.length||!(hi>lo))return [lo,Math.max(lo+1,hi)];
  const min=Math.min(...values),max=Math.max(...values),span=Math.max(max-min,(hi-lo)*.12);
  let bottom=Math.max(lo,min-span*.12),top=Math.min(hi,bottom+span*1.24);
  if(top-bottom<span)bottom=Math.max(lo,top-span);
  if(top<=bottom)top=bottom+1;
  return [bottom,top];
}
function graph(rows,metric,index){
  const n=rows.length,w=282,h=93,l=29,r=11,t=10,b=76,[low,high]=forecastDomain(rows,metric);
  const origin=rows[0].point.offset,duration=Math.max(1,rows[n-1].point.offset-origin);
  const x=point=>number(l+(point.offset-origin)*(w-l-r)/duration),y=v=>number(b-(v-low)*(b-t)/(high-low));
  function pathFor(key){
    let last=false;
    return rows.map(row=>{
      const v=row[key];if(!Number.isFinite(v)){last=false;return '';}
      const segment=(last?'L':'M')+x(row.point)+' '+y(v);last=true;return segment;
    }).join(' ');
  }
  const chosen=rows[index],cx=x(chosen.point),ay=Number.isFinite(chosen.a)?y(chosen.a):null,by=Number.isFinite(chosen.b)?y(chosen.b):null;
  return `<svg class="care-forecast-plot" viewBox="0 0 ${w} ${h}" role="img" aria-label="${safe(metric.label+'의 하루 변화. 점선과 마름모는 그대로 둘 때, 실선과 원은 손질할 때입니다.')}">
    ${[0,.5,1].map(f=>`<line class="care-chart-grid" x1="${l}" x2="${w-r}" y1="${number(t+(b-t)*f)}" y2="${number(t+(b-t)*f)}"/>`).join('')}
    <text x="${l-4}" y="${t+3}" text-anchor="end">${safe(measure(high,'',metric.precision))}</text><text x="${l-4}" y="${b+3}" text-anchor="end">${safe(measure(low,'',metric.precision))}</text>
    <path class="care-untreated-line" d="${pathFor('a')}"/><path class="care-treated-line" d="${pathFor('b')}"/>
    <line class="care-time-rule" x1="${cx}" x2="${cx}" y1="${t-3}" y2="${b+1}"/>
    ${ay===null?'':`<path class="care-no-point" d="M${cx} ${ay-4}l4 4 -4 4 -4 -4z"/>`}
    ${by===null?'':`<circle class="care-yes-point" cx="${cx}" cy="${by}" r="2.8"/>`}
    <text x="${l}" y="${h-2}">시작</text><text x="${w-r}" y="${h-2}" text-anchor="end">하루 뒤</text>
  </svg>`;
}
function cells(row,metric){
  return [row.a,row.b].map(v=>'<td>'+safe(measure(v,metric.unit,metric.precision))+'</td>').join('');
}
function orchardForecast(result,point,key,metric){
  if(!['growth','graftUnion','fruitProgress'].includes(metric.id)||
    !result.targets?.some(t=>['tree','graft'].includes(t.address?.kind)))return '';
  const parts=(point.treatedByTarget??[]).filter(t=>(!key||t.key===key)&&Number.isFinite(t[metric.id]));
  const coverage=!key&&parts.length<result.targets.length?'선택 '+result.targets.length+'부위 중 '+parts.length+'부위의 '+metric.label+'입니다.':'';
  const part=parts.length===1&&parts[0],before=part&&(point.untreatedByTarget??[]).find(t=>t.key===part.key)?.development;
  const after=part?.development;
  const phase=before&&after?(before.stage===after.stage?after.stageName:'그대로 두면 '+before.stageName+' · 손질하면 '+after.stageName):'';
  return coverage||phase?'<p class="care-rate-note">'+safe([coverage,phase].filter(Boolean).join(' '))+'</p>':'';
}
function readings(result,state,metric){
  const rows=trajectories(result,metric,state.targetKey),index=Math.max(0,Math.min(rows.length-1,state.index));
  const r=rows[index],values=v=>safe(measure(v,metric.unit,metric.precision));
  return `${graph(rows,metric,index)}
    <div class="care-forecast-date"><strong>${safe(timeOf(r.point))}</strong><span>${safe(r.point.weather??'')}</span></div>
    <div class="care-forecast-values"><span><i class="care-series-a"></i>그대로 둘 때 <b>${values(r.a)}</b></span><span><i class="care-series-b"></i>손질할 때 <b>${values(r.b)}</b></span></div>
    ${state.toolId==='screen'&&metric.id==='wind'?windAtPoint(r.point,state.targetKey):''}
    ${flowerForecast(r.point,state.targetKey,metric.id)}
    ${orchardForecast(result,r.point,state.targetKey,metric)||propagationForecast(r.point,state.targetKey,metric.id)}
    <details class="care-forecast-table" data-care-disclosure="forecast-table"><summary>모든 시점의 측정값</summary><table><thead><tr><th scope="col">시각</th><th scope="col">그대로</th><th scope="col">손질함</th></tr></thead><tbody>
    ${rows.map(row=>'<tr><th scope="row">'+safe(timeOf(row.point))+'</th>'+cells(row,metric)+'</tr>').join('')}</tbody></table></details>`;
}

export function createForecastPanel({forecast,context,paint,markup}){
  let state=null,generation=0;
  function reset(){state=null;generation++;}
  function signature(current){
    return JSON.stringify([current.action?.id,current.dose,current.scope,current.facing,current.quote?.token,current.targets.map(t=>t.key??t.address)]);
  }
  function stale(current=context()){
    if(!state?.result)return false;
    const day=current.targets[0]?.climate?.day;
    return state.key!==signature(current)||Number.isFinite(day)&&day!==state.result.points[0].day;
  }
  const button=(cmd,label,icon='sun',disabled='')=>`<button type="button" class="care-forecast-button" data-care="${cmd}" ${disabled}>${glyph(icon)}${safe(label)}${glyph('chevron-right')}</button>`;
  function launcher(){
    if(!forecast)return '';
    return button('forecast',state?.result&&!stale()?'하루 뒤 비교 다시 보기':'하루 뒤 비교','sun',context().quote?.ok?'':'disabled');
  }
  async function open(force=false){
    const current=context();if(!forecast||!current.action||!current.quote?.ok)return;
    const key=signature(current);
    if(!force&&state?.key===key&&(state.status==='loading'||state.result&&!stale(current))){state.open=true;paint();return;}
    const seq=++generation,action=current.action,dose=current.dose,token=current.quote.token;
    const previous=state?.toolId===action.id&&state.result?state:null;
    state={open:true,key,toolId:action.id,status:'loading',result:null,metricId:'',targetKey:'',index:0,message:''};paint();
    try{
      await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
      if(seq!==generation)return;
      const result=await forecast(action.id,dose,token,{scope:current.scope,...(current.facing?{facing:current.facing}:{}),...(current.waterSpot?{waterSpot:current.waterSpot}:{})});
      if(seq!==generation)return;
      if(!result?.ok||!result.points?.length){
        state.status='failed';state.message=result?.message??'이 작업의 하루 뒤 결과를 계산할 수 없습니다.';
      }else{
        const metric=forecastDefaultMetric(result,action);
        if(!metric){state.status='failed';state.message='두 재배 상태를 함께 비교할 측정값이 없습니다.';}
        else{
          state.result=result;state.status='ready';
          const priorTarget=previous?.targetKey&&result.targets?.some(t=>t.key===previous.targetKey)?previous.targetKey:'';
          const targetChoices=priorTarget?forecastMetricsFor(result,priorTarget):[];
          if(targetChoices.length)state.targetKey=priorTarget;
          const choices=targetChoices.length?targetChoices:forecastMetricsFor(result);
          state.metricId=(choices.find(m=>m.id===previous?.metricId)??choices.find(m=>m.id===metric.id)??choices[0]).id;
          state.index=Math.min(previous?.index??result.points.length-1,result.points.length-1);
        }
      }
    }catch(error){
      if(seq!==generation)return;
      console.error('정밀관리 하루 예측 실패',error);state.status='failed';state.message='비교 값을 불러오지 못했습니다.';
    }
    if(state.open)paint();
  }
  function frame(){
    const data=state?.result;
    let inside='';
    if(state.status==='loading')inside='<p class="care-forecast-notice" role="status">그대로 둔 포기와 손질한 포기의 하루를 계산하고 있습니다.</p>';
    else if(!data)inside='<p class="care-forecast-notice" role="status">'+safe(state.message)+'</p>'+button('forecast-again','다시 비교');
    else{
      const choices=forecastMetricsFor(data,state.targetKey);
      inside=`<div class="care-forecast-origin"><span>${safe(timeOf(data.points[0]))} 기준</span><button type="button" data-care="forecast-again">지금 다시 계산</button></div>
        <p class="care-forecast-notice" data-forecast-stale hidden>현재 정원과 다른 조건에서 계산한 예측입니다.</p>
        <div class="care-forecast-controls"><label>측정값<select name="care-forecast-metric">${choices.map(m=>`<option value="${safe(m.id)}">${safe(m.label)}</option>`).join('')}</select></label>
          ${data.targets?.length>1?`<label>범위<select name="care-forecast-target"><option value="">선택 평균</option>${data.targets.map(t=>`<option value="${safe(t.key)}">${safe(t.label+' · '+t.name)}</option>`).join('')}</select></label>`:''}</div>
        <div class="care-forecast-live"></div>
        <label class="care-forecast-time"><span>시점 이동</span><input type="range" name="care-forecast-time" aria-label="비교할 시점" min="0" max="${data.points.length-1}" step="1"></label>`;
    }
    return `<section class="care-forecast"><div class="care-subhead"><h3>${glyph('sun')}하루 뒤 비교</h3><button class="care-return-tool" type="button" data-care="forecast-close">${glyph('chevron-left')}도구로</button></div>${inside}</section>`;
  }
  function sync(root){
    const data=state?.result;if(!data||!state.open)return;
    const metric=data.metrics.find(m=>m.id===state.metricId),display=root.querySelector('.care-forecast-live'),range=root.querySelector('[name="care-forecast-time"]');
    if(!metric||!display||!range)return;
    const current=context(),notice=root.querySelector('[data-forecast-stale]'),again=root.querySelector('[data-care="forecast-again"]');
    if(notice)notice.hidden=!stale(current);
    if(again)again.disabled=!current.quote?.ok;
    root.querySelector('[name="care-forecast-metric"]').value=state.metricId;
    const target=root.querySelector('[name="care-forecast-target"]');if(target)target.value=state.targetKey;
    const point=data.points[state.index],reading=kind=>measure(valueOf(point,kind,metric,state.targetKey),metric.unit,metric.precision);
    range.value=state.index;
    range.setAttribute('aria-valuetext',timeOf(point)+' · '+metric.label+' · 그대로 둘 때 '+reading('untreated')+', 손질할 때 '+reading('treated'));
    markup(display,readings(data,state,metric));
  }
  function change(field,root){
    const data=state?.result;if(!state?.open||!data)return false;
    if(field.name==='care-forecast-time')state.index=Math.min(data.points.length-1,Math.max(0,Number(field.value)||0));
    else if(field.name==='care-forecast-metric'&&data.metrics.some(m=>m.id===field.value))state.metricId=field.value;
    else if(field.name==='care-forecast-target'&&(!field.value||data.targets.some(t=>t.key===field.value))){
      const choices=forecastMetricsFor(data,field.value);if(!choices.length)return false;
      state.targetKey=field.value;
      if(!choices.some(m=>m.id===state.metricId))state.metricId=(choices.find(m=>['runnerRoots','graftUnion','growth'].includes(m.id))??choices[0]).id;
      paint();return true;
    }
    else return false;
    sync(root);return true;
  }
  return {reset,open,launcher,frame,sync,change,close(){if(state){state.open=false;paint();}},get showing(){return Boolean(state?.open);}};
}
