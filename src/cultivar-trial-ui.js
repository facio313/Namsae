import {CROPS,REGIONS,DAY_SECONDS,getConditions} from './farm.js';
import {STAGES,stageOf} from './seed-archive.js';
import {registerTrialPlant,clearTrialSlot,archiveTrialPair,removeTrialPage} from './cultivar-trial.js';
import {specimenImage} from './specimen-image.js';
import './cultivar-trial.css';

const labels=['A','B'];
const pct=n=>Math.round(n*100)+'%';
const name=r=>CROPS[r.cropId].varieties[r.varietyId].name;
const place=r=>REGIONS[r.regionId].name+' · '+(r.b+1)+'번 상자 '+(r.c+1)+'번 칸';
const button=(text,cmd,id='',primary=false)=>'<button type="button" class="action'+(primary?'':' alt')+'" data-cmd="trial-'+cmd+'" data-id="'+id+'">'+text+'</button>';
const badge=k=>'<span class="trial-letter trial-'+k+'" aria-label="관찰 포기 '+k+'">'+k+'</span>';
function moment(t,regionId){
  const c=getConditions({elapsed:t},regionId);
  return c.year+'년 '+c.season+' '+c.seasonDay+'일 '+String(c.hour).padStart(2,'0')+':'+String(c.minute).padStart(2,'0');
}
function interval(stage,record,i){
  if(!stage)return i<stageOf(record.startGrowth)?'등록하기 전 단계':record.end?'관찰 중 기록 없음':'아직 도달 전';
  if(stage.from===null)return '등록할 때 이미 도달';
  const end=moment(stage.to,record.regionId),start=moment(stage.from,record.regionId);
  return start===end?end:start+' ~ '+end;
}
function span(seconds){
  const hours=Math.round(seconds*24/DAY_SECONDS*10)/10;
  return hours<24?hours+'시간':Math.floor(hours/24)+'일 '+Math.round((hours%24)*10)/10+'시간';
}
function maturityComparison(pair){
  if(!pair.A||!pair.B)return '';
  const bounds=r=>{const stage=r.stages[3];return stage?.from==null?null:[stage.from-r.startAt,stage.to-r.startAt];};
  const a=bounds(pair.A),b=bounds(pair.B);if(!a||!b)return '';
  const faster=a[1]<b[0]?'A':b[1]<a[0]?'B':null;
  const gap=faster==='A'?b[0]-a[1]:faster==='B'?a[0]-b[1]:0;
  const line=faster?faster+' 포기는 등록 후 성숙까지 최소 '+span(gap)+' 덜 걸렸어요.':'두 포기의 성숙을 관찰한 시간 구간이 겹쳐요.';
  return '<p class="trial-result">'+line+' 등록 당시 성장률은 A '+pct(pair.A.startGrowth)+', B '+pct(pair.B.startGrowth)+'였습니다.</p>';
}
function status(record,frozen){
  if(!record.end)return frozen?'보관 당시 '+pct(record.growth):'관찰 중 · '+pct(record.growth);
  if(record.end.kind==='archived')return '보관 당시 '+pct(record.growth);
  if(record.end.kind==='harvest')return '수확 완료 · '+record.end.quantity+'개';
  return ['lift','transplant'].includes(record.end.kind)?'포기 옮김':'이 칸의 관찰 종료';
}
export function cultivarTrialPanel({trial,farm,scene,hint,changed,visitTrialPlot}){
  let page=null,confirmation=null;
  const active=()=>!scene.sailing&&!scene.trail&&!scene.island;
  function bed(b,c){
    const cell=farm.regions[farm.regionId].beds[b]?.[c];
    if(!cell?.cropId)return '';
    const tracked=labels.find(k=>{const r=trial.slots[k];return r&&!r.end&&r.regionId===farm.regionId&&r.b===b&&r.c===c;});
    const empty=labels.filter(k=>!trial.slots[k]);
    const near=scene.nearBedCell(b,c);
    const token=[farm.regionId,b,c,trial.revision].join('/');
    const actions=tracked?'':near&&!trial.readOnly?empty.map(k=>button(k+'로 관찰 시작','register',k+'/'+token)).join(''):
      !near&&!trial.readOnly&&empty.length?button('이 포기 곁으로 걷기','walk-cell',token):'';
    return '<section class="specimen"><h3>비교 재배 기록</h3><p>'+(tracked?tracked+' 표식으로 이 포기의 성장을 기록하고 있어요.':'같은 품종 두 포기에 서로 다른 양의 물을 주고, 어느 쪽이 먼저 여무는지 살펴보세요.')+'</p><div class="actions">'+actions+button('비교 기록 열기','open')+'</div></section>';
  }
  function candidates(){
    if(!active()||scene.outdoorKind||trial.readOnly)return '';
    const region=farm.regionId;
    const beds=farm.regions[region].beds.map((cells,b)=>{
      const plants=cells.flatMap((cell,c)=>{
        if(!cell.cropId||labels.some(k=>{const r=trial.slots[k];return r&&!r.end&&r.regionId===region&&r.b===b&&r.c===c;}))return [];
        const title=CROPS[cell.cropId].varieties[cell.varietyId].name;
        return ['<li><button type="button" class="trial-candidate" data-cmd="trial-find" data-id="'+[region,b,c].join('/')+
          '"><span>'+(c+1)+'번 칸 · '+title+'</span><small>'+pct(cell.growth)+' · 걸어가기</small></button></li>'];
      });
      if(!plants.length)return '';
      return '<details class="trial-bed"><summary>'+(b+1)+'번 재배상자 · '+plants.length+'포기</summary><ul>'+plants.join('')+'</ul></details>';
    }).join('');
    if(!beds)return '<p>이 정원에 새로 관찰할 포기가 없습니다.</p>';
    return '<details class="trial-finder"><summary>관찰할 포기 찾기</summary><p>'+REGIONS[region].name+'에서 곁으로 걸어갈 포기를 고르세요. 도착한 자리에서 A나 B 표식을 세울 수 있습니다.</p>'+beds+'</details>';
  }
  function wateringRecord(r){
    if(!r.waters)return '0회';
    if(!r.measuredWaters)return r.waters+'회 · 물의 양 미기록';
    const total=r.waterMl.toLocaleString('ko-KR')+' mL';
    return r.measuredWaters===r.waters?r.waters+'회 · '+total:r.waters+'회 중 '+r.measuredWaters+'회 측정 · '+total;
  }
  function card(k,r,frozen){
    if(!r)return '<article class="trial-record trial-empty"><header>'+badge(k)+'<strong>빈 관찰 자리</strong></header></article>';
    return '<article class="trial-record"><header>'+badge(k)+'<div><strong>'+name(r)+'</strong><small>'+place(r)+'</small></div></header>'+
      '<img class="trial-art" alt="" src="'+specimenImage(r.cropId,r.varietyId)+'" width="128" height="108">'+
      '<strong class="trial-status">'+status(r,frozen)+'</strong>'+
      '<div class="trial-bar" role="meter" aria-label="관찰한 생장률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+Math.round(r.growth*100)+'"><i style="width:'+pct(r.growth)+'"></i></div>'+
      '<dl class="trial-facts"><div><dt>관찰 시작</dt><dd>'+moment(r.startAt,r.regionId)+' · '+pct(r.startGrowth)+'</dd></div>'+
      (r.end?'<div><dt>관찰 종료</dt><dd>'+interval(r.end,r,0)+'</dd></div>':'')+
      '<div><dt>흙 수분</dt><dd>'+pct(r.minMoisture)+' ~ '+pct(r.maxMoisture)+'</dd></div><div><dt>직접 물주기</dt><dd>'+wateringRecord(r)+'</dd></div></dl>'+
      (frozen?'':'<div class="actions">'+(!r.end&&active()?button('이 포기로 걷기','visit',k):'')+(!trial.readOnly?button('관찰 자리 비우기','ask-clear',k):'')+'</div>')+'</article>';
  }
  function render(){
    const saved=trial.pages.find(p=>p.id===page),pair=saved?.slots??trial.slots,has=labels.some(k=>pair[k]),both=labels.every(k=>pair[k]);
    if(!saved)page=null;
    if(confirmation){
      const {kind,id}=confirmation;
      const text=kind==='clear'?id+' 포기의 현재 기록을 지우고 관찰 자리를 비울까요?':kind==='page'?'이전에 보관한 비교 한 장을 지울까요?':'지금까지 관찰한 두 포기를 한 장에 보관하고 A와 B 자리를 비울까요?';
      return '<section class="specimen"><h3>'+text+'</h3><div class="actions">'+button('그대로 두기','cancel')+button(kind==='archive'?'두 포기 기록 보관':'선택한 기록 지우기','confirm','',true)+'</div></section>';
    }
    const head=saved?button('현재 관찰로 돌아가기','current')+'<h3>보관한 비교 · '+moment(saved.archivedAt,'meadow')+'</h3>':
      '<p>직접 표식을 세운 두 포기의 물주기와 성장을 나란히 봅니다. 밭을 살펴볼 때 절반량과 권장량 중에서 골라 보세요.</p>';
    const rows=has?'<table class="trial-stages"><caption>처음 확인한 성장 단계</caption><thead><tr><th scope="col">단계</th><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody>'+
      STAGES.map((s,i)=>'<tr><th scope="row">'+s+'</th>'+labels.map(k=>'<td>'+(pair[k]?interval(pair[k].stages[i],pair[k],i):'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table><p class="trial-explain">잠든 동안 단계를 넘으면 마지막으로 본 때부터 다시 확인한 때까지 표시합니다.</p>':'';
    const controls=trial.readOnly?'<p>이 저장의 비교 기록은 읽기 전용입니다.</p>':saved?button('보관한 기록 지우기','ask-page',saved.id):both&&trial.pages.length<6?button('두 포기 기록 보관','ask-archive','',true):'';
    const shelf=!saved&&trial.pages.length?'<h3>보관한 비교 '+trial.pages.length+'/6</h3>'+trial.pages.map(s=>'<div class="entry"><div class="entry-body"><strong>'+name(s.slots.A)+' · '+name(s.slots.B)+'</strong><small>'+moment(s.archivedAt,'meadow')+'</small></div>'+button('펼쳐보기','page',s.id)+'</div>').join(''):'';
    return '<section class="trial-page">'+head+'<div class="trial-records">'+labels.map(k=>card(k,pair[k],!!saved)).join('')+'</div>'+(!both&&!saved?candidates():'')+maturityComparison(pair)+rows+controls+shelf+'</section>';
  }
  function handle(cmd,id,current,detail,{open,close,render:refresh}){
    if(!cmd?.startsWith('trial-'))return false;
    const act=cmd.slice(6);
    if(act==='open'){open('trials');return true;}
    if(current==='bed'&&['register','walk-cell'].includes(act)){
      const parts=String(id).split('/'),label=act==='register'?parts.shift():null;
      const [region,b,c,revision]=parts;
      if(region!==farm.regionId||Number(b)!==detail.b||Number(c)!==detail.c)return true;
      if(act==='walk-cell'){close();visitTrialPlot({regionId:region,b:+b,c:+c},true);return true;}
      if(!scene.nearBedCell(+b,+c)){hint('표식을 세울 포기 곁으로 걸어가 주세요.');return true;}
      const res=registerTrialPlant(trial,farm,label,+b,+c,+revision,region);if(res.ok)changed();
      refresh();hint(res.message);return true;
    }
    if(current!=='trials')return true;
    if(act==='find'&&active()&&!scene.outdoorKind&&!trial.readOnly&&labels.some(k=>!trial.slots[k])){
      const [region,b,c]=String(id).split('/');
      if(region===farm.regionId&&/^\d$/.test(b)&&/^\d$/.test(c)&&farm.regions[region].beds[+b]?.[+c]?.cropId){
        close();visitTrialPlot({regionId:region,b:+b,c:+c},true);
      }
      return true;
    }
    if(act==='cancel'||act==='current'){confirmation=null;page=null;refresh();return true;}
    if(act==='page'){page=Number(id);confirmation=null;refresh();return true;}
    if(act==='visit'&&labels.includes(id)&&trial.slots[id]&&active()){close();visitTrialPlot(trial.slots[id],true);return true;}
    if(act==='ask-clear'||act==='ask-page'||act==='ask-archive'){confirmation={kind:act.slice(4),id,revision:trial.revision};refresh();return true;}
    if(act==='confirm'&&confirmation){
      const {kind,id:target,revision}=confirmation;confirmation=null;
      const out=kind==='clear'?clearTrialSlot(trial,target,revision):kind==='page'?removeTrialPage(trial,Number(target),revision):archiveTrialPair(trial,farm,revision);
      if(out.ok){changed();page=null;}refresh();hint(out.message);
    }
    return true;
  }
  return {bed,render,handle,reset(){page=null;confirmation=null;}};
}
