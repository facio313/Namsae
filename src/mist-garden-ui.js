import {fitRegionalMap,regionalStationAt} from './regional-map-labels.js';
import {plantingChoice,plotReadings,regionalGuide,regionalJournal} from './region-notebook.js';
import {travelPlantPicture} from './travel-plant-picture.js';
import {weatherReading,daybookRows} from './weather-reading.js';
import {harvestLabel} from './basket-ui.js';
import {DAY_SECONDS,START_SECONDS} from './farm.js';
import {MIST_BEDS,MIST_STATIONS,mistCanWalk} from './mist-layout.js';
import {drawMistMap,mistMapPoint} from './mist-map.js';
import {MIST_CROPS,getMistConditions,getMistPlots,plantMistRoot,harvestMistRoot,setMistShade,setMistDrain} from './mist-garden.js';

const pct=v=>Math.round(v*100)+'%';
const names={empty:'빈 두둑',sprout:'싹이 트는 중',leaf:'잎을 펼치는 중',bulking:'땅속줄기가 굵어지는 중',ripe:'뿌리를 캘 때'};
const button=(label,cmd,id='',disabled=false,primary=false)=>'<button class="action'+(primary?'':' alt')+'" data-cmd="'+cmd+'" data-id="'+id+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
const cropName=row=>row.cropId?MIST_CROPS[row.cropId].varieties[row.varietyId].name:'빈 두둑';

export function mistGardenPanel({farm,mistGarden:garden,basket,scene,hint,changed}){
  const rows=()=>getMistPlots(garden,farm);
  const mapButton=()=>button('숲 지도','mist-guide');
  const held=()=>Object.values(MIST_CROPS).flatMap(c=>Object.values(c.varieties).map(v=>({crop:c,kind:v})));
  function summary(){
    if(!garden.visited)return '이슬골 샘가 모종원의 돌계단으로 내려갑니다.';
    const live=rows();return '재배 중 '+live.filter(r=>r.cropId).length+'/3 · 캘 수 있는 두둑 '+live.filter(r=>r.canHarvest).length+'곳';
  }
  function guide(){
    const live=rows();
    return regionalGuide({area:'mist',stations:MIST_STATIONS,
      map:'<canvas class="map-card mist-map" width="550" height="480" role="img" aria-label="물길과 다리, 두둑이 있는 비안개숲 지도"></canvas>',
      caption:'갈래진 물길 사이에 세 두둑이 있습니다. 지도에서 길이나 장소를 누르면 걸어갑니다.',
      describe:s=>{
        const i=MIST_BEDS.findIndex(b=>b.id===s.id);
        if(i>=0)return live[i].cropId?cropName(live[i])+' · '+names[live[i].stage]:'씨뿌리를 심을 수 있는 빈 두둑';
        return s.id==='mist-drain'?(garden.drain==='hold'?'물을 머금는 중':'물이 빠지는 중'):s.id==='mist-lookout'?'폭포 위 숲 날씨':'이슬골 샘가 모종원으로';
      }});
  }
  function paintMap(canvas){fitRegionalMap(canvas);drawMistMap(canvas,scene.position());}
  function bindMap(canvas,close){
    paintMap(canvas);
    canvas.addEventListener('click',e=>{
      const p=mistMapPoint(canvas,e);if(!p)return;
      const mark=regionalStationAt(canvas,e)??MIST_STATIONS.find(s=>Math.hypot(s.x-p.x,s.z-p.z)<1.8)??MIST_BEDS.find(b=>Math.abs(b.x-p.x)<b.width*.57&&Math.abs(b.z-p.z)<b.depth*.66);
      if(mark){close();scene.walkRoom(mark.id,true);return;}
      if(!mistCanWalk(p.x,p.z)){hint('돌계단과 다리, 두둑 사이의 길을 골라 주세요.');return;}
      close();scene.walkLocalPoint(p);
    });
  }
  function book(){
    const plots=rows();
    return regionalJournal({area:'mist',title:'내 숲 두둑',conditions:getMistConditions(farm),
      stats:[['심은 두둑',plots.filter(r=>r.cropId).length+' / '+plots.length],['돌물꼬',garden.drain==='hold'?'물 가두기':'물 빼기']],
      beds:MIST_BEDS,describe:s=>{
        const plot=plots[MIST_BEDS.indexOf(s)];
        return plot.cropId?cropName(plot)+' · '+names[plot.stage]:'비어 있음';
      },
      stockLabel:'씨뿌리',stocks:held().map(({crop,kind})=>({crop,variety:kind,count:garden.seeds[crop.id][kind.id]+'개',harvests:garden.harvests[crop.id][kind.id]+'개'}))});
  }
  function bed(i){
    const r=rows()[i];if(!r)return '';
    const stats=plotReadings([['흙 수분',pct(r.moisture)],['과습 정도',pct(r.waterlogging)],['돌물꼬',garden.drain==='hold'?'물 가두기':'물 빼기']]);
    const shade='<section class="site-shade"><h3>갈대발 <small>'+(r.shade?'펼쳐짐':'걷힘')+'</small></h3><p>갈대발을 펼치면 햇빛과 빗줄기가 줄고 흙이 마르는 속도가 달라집니다.</p>'+
      button(r.shade?'갈대발 걷기':'갈대발 펼치기','mist-shade',Number(!r.shade)+'/'+r.revision)+'</section>';
    const harvest=r.cropId?button(r.canHarvest?harvestLabel(basket,cropName(r)+' '+r.quantity+'개 캐서',r.coins):'뿌리가 자라는 중','mist-harvest',r.revision,!r.canHarvest,true):'';
    const stocks=r.cropId?'':'<section class="site-stock-list"><h3>심을 씨뿌리</h3>'+held().map(({crop,kind})=>plantingChoice({
      cmd:'mist-plant',id:crop.id+'/'+kind.id+'/'+r.revision,crop,variety:kind,detail:'보관 중 '+garden.seeds[crop.id][kind.id]+'개',verb:'심기',disabled:garden.seeds[crop.id][kind.id]<1
    })).join('')+'</section>';
    return '<div class="regional-work"><section class="site-plant"><div class="site-identity"><div><h3>'+cropName(r)+'</h3>'+
      (r.cropId?'<p>'+names[r.stage]+' · 성장 '+pct(r.growth)+'</p>':'')+'</div>'+(r.cropId?travelPlantPicture(r.cropId,r.varietyId,true):'')+'</div>'+stats+harvest+'</section>'+
      '<div class="site-work-options">'+stocks+shade+'</div></div><div class="site-map-return">'+mapButton()+'</div>';
  }
  function drain(){
    const hold=garden.drain==='hold';
    const details=rows().map((r,i)=>'<tr><th scope="row">'+MIST_BEDS[i].name+'</th><td>'+cropName(r)+'</td><td>'+pct(r.moisture)+'</td></tr>').join('');
    return '<section class="site-water"><h3>'+ (hold?'물을 가두는 중':'물이 빠지는 중')+'</h3>'+
      '<p>'+(hold?'돌물꼬가 닫혀 토란이 좋아하는 촉촉한 흙을 오래 유지해요.':'수문이 열려 있습니다. 비가 이어져도 생강 뿌리 곁에 고인 물이 빠집니다.')+'</p>'+
      '<table class="sluice-plots"><thead><tr><th scope="col">두둑</th><th scope="col">재배 중</th><th scope="col">흙 수분</th></tr></thead><tbody>'+details+'</tbody></table>'+
      '<div class="actions">'+button(hold?'수문 열어 물 빼기':'수문 닫아 물 가두기','mist-set-drain',(hold?'soft-drain':'hold')+'/'+garden.revision,false,true)+mapButton()+'</div></section>';
  }
  function weather(){
    const c=getMistConditions(farm),base=Math.floor((farm.elapsed+START_SECONDS)/DAY_SECONDS)*DAY_SECONDS-START_SECONDS;
    const forecasts=Array.from({length:4},(_,i)=>getMistConditions({elapsed:Math.max(0,base+DAY_SECONDS*(i+.5))}));
    const days=forecasts.map(d=>({date:d.season+' '+d.seasonDay+'일',weatherId:d.weatherId,weather:d.weather,
      readings:[['기온',d.temperature+'°C'],['습도',d.humidity+'%']]}));
    return '<section class="excursion-weather">'+weatherReading(c)+'<h3>나흘간의 한낮 날씨</h3>'+daybookRows(days)+
      '<p>토란은 촉촉한 두둑에서 자라고, 생강은 땅속에 물이 고이면 더디게 굵어져요.</p></section>';
  }
  function lookout(){
    return '<div class="actions">'+button('폭포 바라보기','mist-face-falls','',false,true)+'</div>'+weather()+mapButton();
  }
  function entry(){return '<p>나무계단을 오르면 이슬골 샘가 모종원으로 돌아갑니다. 숲에 둔 토란과 생강은 떠난 뒤에도 자랍니다.</p><div class="actions">'+button('이슬골로 올라가기','mist-leave','',false,true)+mapButton()+'</div>';}
  function handle(cmd,id,page,detail,{open,close,render}){
    if(!cmd?.startsWith('mist-')||!scene.mist)return false;
    if(['mist-guide','mist-book','mist-save','mist-basket'].includes(cmd)){open(cmd);return true;}
    const place=scene.place;
    if(cmd==='mist-walk'&&['mist-guide','mist-book'].includes(page)&&MIST_STATIONS.some(s=>s.id===id)){close();scene.walkRoom(id,true);return true;}
    if(cmd==='mist-leave'&&page==='mist-entry'&&place?.id==='mist-entry'){close();scene.leaveRoom();return true;}
    if(cmd==='mist-face-falls'&&page==='mist-lookout'&&place?.id==='mist-lookout'){close();scene.faceFalls();return true;}
    let result,action=null,index=-1,chosen;
    if(page==='mist-bed'&&detail?.id===place?.id){
      index=MIST_BEDS.findIndex(b=>b.id===detail.id);
      if(index<0)return true;
      if(cmd==='mist-plant'){const [cropId,varietyId,rev]=String(id).split('/');chosen={cropId,varietyId};result=plantMistRoot(garden,farm,index,cropId,varietyId,Number(rev));action='plant';}
      if(cmd==='mist-harvest'){chosen=rows()[index];result=harvestMistRoot(garden,farm,index,Number(id),basket);action='harvest';}
      if(cmd==='mist-shade'){const [on,rev]=String(id).split('/');if(on==='0'||on==='1'){result=setMistShade(garden,farm,index,on==='1',Number(rev));action='shade';}}
    }
    if(page==='mist-drain'&&place?.id==='mist-drain'&&cmd==='mist-set-drain'){
      const [val,rev]=String(id).split('/');result=setMistDrain(garden,farm,val,Number(rev));action='drain';
    }
    if(result){if(result.ok){scene.mistWork(action,index,chosen);changed('mist',action==='drain'?garden.drain:action);}render();hint(result.message);}
    return true;
  }
  return {guide,bindMap,paintMap,book,bed,drain,lookout,weather,entry,summary,handle};
}
