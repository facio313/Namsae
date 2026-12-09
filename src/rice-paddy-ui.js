import { RICE_VARIETIES, PADDY_GATES, PADDY_ANNEX_PRICE, getPaddyPlots, plantRice, setPaddyGate, harvestRice, collectPaddyStraw, workPaddyLand } from './rice-paddy.js';
import {PADDY_HEADING_GROWTH} from './rice-water-rules.js';
import {RICE_COLS,RICE_HILLS} from './rice-paddy-layout.js';
import { harvestLabel } from './basket-ui.js';
import { travelPlantPicture } from './travel-plant-picture.js';
import './rice-paddy-ui.css';

const plotNames=['아랫논','윗논','동쪽 곁논'];
const nearMessage='이슬골 다랑논에서 돌보려는 논의 둑으로 걸어가세요.';
const isPlot=i=>Number.isInteger(i)&&i>=0&&i<plotNames.length;
const commands=new Set(['rice-plant','rice-gate','rice-harvest','rice-straw','rice-buy','rice-prepare']);

function meter(label,percent,kind){
  return '<div class="paddy-reading"><span>'+label+'</span><b>'+percent+'%</b>'+
    '<meter class="paddy-meter '+kind+'" aria-label="'+label+'" min="0" max="100" value="'+percent+'">'+percent+'%</meter></div>';
}

function seedChoice(v,paddy,canPlant){
  const count=paddy.seeds[v.id],seconds=v.vegetativeSeconds+v.ripeningSeconds;
  return '<button class="paddy-seed" type="button" data-cmd="rice-plant" data-id="'+v.id+'"'+
    (!canPlant||!count?' disabled':'')+'>'+travelPlantPicture('rice',v.id)+'<strong>'+v.name+' 모내기</strong><small>씨나락 '+count+'개 · 벼 한 단 값 '+v.coins+'동전</small>'+
    '<small>봄 생육 약 '+Math.floor(seconds/60)+'분 '+seconds%60+'초</small></button>';
}

export function ricePaddyPanel({paddy,farm,basket,field,scene}){
  function render(index){
    if(farm.regionId!=='meadow'||!isPlot(index))return '<p>'+nearMessage+'</p>';
    if(paddy.annex?.phase==='locked')return '<p>이 다랑논을 기록한 게임 버전에서 열어 주세요.</p>';
    if(index===2&&paddy.annex.phase!=='ready'){
      const {phase,revision}=paddy.annex;
      if(phase==='owned')return '<h3>매입한 곁논 터</h3><p>말뚝 안쪽의 흙을 고르고 물을 가둘 낮은 둑을 쌓으면 벼 28포기를 심을 수 있어요.</p>'+
        '<button class="action" data-cmd="rice-prepare" data-id="'+revision+'">바닥 고르고 논둑 쌓기</button>';
      return '<h3>아랫논 동쪽 풀밭</h3><p>이 땅을 사서 논 한 배미를 새로 만들 수 있어요. 개울 물레방아에서 오는 물을 곁논 수문으로 받아요.</p>'+
        '<p>보유 '+farm.coins+'동전</p><button class="action" data-cmd="rice-buy" data-id="'+revision+'"'+(farm.coins<PADDY_ANNEX_PRICE?' disabled':'')+'>'+PADDY_ANNEX_PRICE+'동전 · 곁논 터 매입</button>';
    }
    const plot=getPaddyPlots(paddy,farm)[index],rice=RICE_VARIETIES[plot.varietyId];
    // The displayed integer must agree with the active 30%/35% water threshold.
    const draining=plot.stage==='heading'||plot.stage==='ripening';
    const water=draining?Math.ceil(plot.water*100):Math.floor(plot.water*100);
    const hills=plot.hills;
    const progress=hills?RICE_HILLS+'포기 중 이삭이 여문 포기 '+hills.filter(g=>g===1).length+'개':'';
    const stages=hills?' · 가장 느린 포기 '+Math.floor(Math.min(...hills)*100)+'%, 가장 빠른 포기 '+Math.floor(Math.max(...hills)*100)+'%':'';
    const gates=Object.entries(PADDY_GATES).map(([id,name])=>
      '<button type="button" data-cmd="rice-gate" data-id="'+id+'" aria-pressed="'+(id===plot.gate)+'">'+name+'</button>').join('');
    const actions=rice
      ?(plot.canHarvest?'<button class="action" type="button" data-cmd="rice-harvest" data-id="'+plot.revision+'">'+harvestLabel(basket,rice.name+' 베어',rice.coins)+'</button>':'')
      :'<fieldset class="paddy-seeds"><legend>모내기할 품종</legend>'+
        Object.values(RICE_VARIETIES).map(v=>seedChoice(v,paddy,plot.canPlant)).join('')+'</fieldset>';
    const straw=plot.strawBundles?'<div class="entry"><div class="entry-body"><strong>논둑의 볏짚 '+plot.strawBundles+'단</strong><small>본토 텃밭에 덮으면 마르는 속도가 느려져요.</small></div>'+
      '<button class="action alt" type="button" data-cmd="rice-straw" data-id="'+plot.revision+'">볏짚 거두기</button></div>':'';
    const grains=Array.from({length:RICE_HILLS},(_,i)=>{
      const g=hills?.[i]??plot.growth;
      const stage=rice?(g===1?'ripe':g>=PADDY_HEADING_GROWTH?'grain':'leaf'):plot.stubble?'stubble':'empty';
      return '<i class="rice-mark" data-stage="'+stage+'"></i>';
    }).join('');
    return '<div class="paddy-panel"><section class="paddy-state" aria-label="현재 논 상태"><div class="paddy-title"><h3>'+
      (rice?rice.name:plot.stubble?'벼를 벤 논':'모내기 전')+'</h3><span>'+plotNames[index]+(rice?' · '+plot.stageName:'')+'</span></div>'+
      '<div class="paddy-field" style="--rice-columns:'+RICE_COLS+';--water:'+Math.round(plot.water*100)+'%" aria-hidden="true">'+grains+'</div>'+
      '<div class="paddy-readings">'+meter('수위',water,'water')+(rice?meter(hills?'평균 성장':'성장',Math.floor(plot.growth*100+1e-10),'growth'):'')+'</div>'+
      (hills?'<p>'+progress+stages+'</p>':'')+'<p>'+plot.advice+'</p></section>'+
      '<div class="paddy-work"><fieldset class="paddy-gates"><legend>수문</legend><div>'+gates+'</div><small>창을 닫으면 정원 시간이 흐르고 수위가 변해요.</small></fieldset>'+actions+straw+'</div></div>';

  }
  function handle(cmd,id,index,{changed,refresh,hint}){
    if(!commands.has(cmd))return false;
    if(farm.regionId!=='meadow'||!isPlot(index)){hint(nearMessage);return true;}
    if(cmd==='rice-buy'||cmd==='rice-prepare'){
      if(index!==2||scene?.place?.id!=='riceAnnex'||scene.indoor||scene.trail){hint(nearMessage);return true;}
      const receipt=workPaddyLand(paddy,farm,cmd.slice(5),Number(id));
      if(receipt.ok)changed();hint(receipt.message);refresh();return true;
    }
    const result=cmd==='rice-straw'?collectPaddyStraw(paddy,farm,field,index,Number(id)):cmd==='rice-gate'?setPaddyGate(paddy,farm,index,id):cmd==='rice-plant'?plantRice(paddy,farm,index,id):harvestRice(paddy,farm,index,Number(id),basket);
    if(result.ok){
      const action=cmd==='rice-gate'?id:cmd.slice(5);
      if(action==='straw')scene?.quickWork({kind:'paddy',id:index,action});
      if(action==='harvest')scene?.quickWork({kind:'paddy',id:index,action,varietyId:result.varietyId});
      changed('paddy',action);
    }
    hint(result.message);refresh();return true;
  }
  return {render,handle};
}
