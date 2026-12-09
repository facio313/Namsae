import {fitRegionalMap,regionalStationAt} from './regional-map-labels.js';
import {plantingChoice,plotReadings,regionalGuide,regionalJournal} from './region-notebook.js';
import {travelPlantPicture} from './travel-plant-picture.js';
import {weatherReading,daybookRows} from './weather-reading.js';
import {harvestLabel} from './basket-ui.js';
import {ISLAND_STATIONS,ISLAND_PITS,islandCanWalk} from './island-layout.js';
import {drawIslandMap,islandMapPoint} from './island-map.js';
import {getVolcanicForecast} from './volcanic-forecast.js';
import {VOLCANIC_FRUITS,VOLCANIC_WATER,getVolcanicConditions,getVolcanicPlots,volcanicWaterSupply,collectVolcanicDew,waterVolcanicPlot,plantVolcanicFruit,harvestVolcanicFruit} from './volcanic-garden.js';

const percentage=n=>Math.round(n*100)+'%';
const button=(name,cmd,id='',disabled=false,alt=false)=>`<button class="action${alt?' alt':''}" data-cmd="${cmd}" data-id="${id}" ${disabled?'disabled':''}>${name}</button>`;
const varieties=Object.values(VOLCANIC_FRUITS).flatMap(f=>Object.values(f.varieties).map(v=>({f,v})));
const stockTitle=p=>p.fruitId?VOLCANIC_FRUITS[p.fruitId].varieties[p.varietyId].name:'빈 돌담밭';
const mapLink=()=>button('섬 지도','island-guide','',false,true);
export function islandPanel({farm,volcanicGarden:island,basket,scene,changed,hint,sailHome}){
  let proposed=null;
  const rows=()=>getVolcanicPlots(island,farm);
  const tank=()=>`물통 ${island.tank}/${VOLCANIC_WATER.tankCapacity}바가지`;
  function summary(){
    if(!island.visited)return '파도곶에서 배로 건너갑니다.';
    const planted=rows().filter(p=>p.fruitId);
    return '돌담밭 '+planted.length+'/3 · 수확 가능 '+planted.filter(p=>p.canHarvest).length+'곳';
  }
  function book(){
    const plots=rows();
    return regionalJournal({area:'island',title:'내 돌담밭',conditions:getVolcanicConditions(farm),
      stats:[['심은 밭',plots.filter(p=>p.fruitId).length+' / '+plots.length],['물통',island.tank+' / '+VOLCANIC_WATER.tankCapacity+'바가지']],
      beds:ISLAND_PITS,describe:s=>{
        const plot=plots[ISLAND_PITS.indexOf(s)];
        return plot.fruitId?stockTitle(plot)+' · '+plot.stageName:'비어 있음';
      },
      stockLabel:'모종',stocks:varieties.map(({f,v})=>({crop:f,variety:v,count:island.saplings[f.id][v.id]+'포기',harvests:island.harvests[f.id][v.id]+'개'}))});
  }
  function guide(){
    const plots=rows();
    return regionalGuide({area:'island',stations:ISLAND_STATIONS,
      map:'<canvas class="map-card island-map" width="510" height="450" role="img" aria-label="검은모래섬의 돌담밭과 선창, 안개 그물, 전망대"></canvas>',
      caption:'지도 위 길이나 장소를 누르면 그곳까지 걸어갑니다.',
      describe:s=>{
        const i=ISLAND_PITS.findIndex(p=>p.id===s.id);
        if(i>=0)return plots[i].fruitId?stockTitle(plots[i])+' · '+plots[i].stageName:'모종을 심을 수 있는 빈 돌담밭';
        return s.id==='isle-net'?tank():s.id==='isle-lookout'?'섬 날씨와 다음 수확 시기':'파도곶행 배';
      }});
  }
  function paintMap(canvas){fitRegionalMap(canvas);drawIslandMap(canvas,scene.position());}
  function bindMap(canvas,close){
    paintMap(canvas);
    canvas.addEventListener('click',e=>{
      const point=islandMapPoint(canvas,e);if(!point)return;
      const station=regionalStationAt(canvas,e)??ISLAND_STATIONS.find(s=>Math.hypot(point.x-s.x,point.z-s.z)<2.1)
        ??ISLAND_PITS.find(s=>Math.hypot(point.x-s.x,point.z-s.z)<s.r+.15);
      if(station){close();scene.walkRoom(station.id,true);return;}
      if(!islandCanWalk(point.x,point.z)){hint('모래사장 안쪽의 길을 골라 주세요.');return;}
      close();scene.walkLocalPoint(point);
    });
  }
  function pit(i){
    const p=rows()[i];if(!p)return '';
    if(proposed?.i===i){
      const replacement=VOLCANIC_FRUITS[proposed.f].varieties[proposed.v].name;
      return '<section class="site-confirm"><h3>모종을 교체할까요?</h3><p>'+stockTitle(p)+'의 현재 성장과 열매는 사라집니다. 이 포기는 모종으로 회수하고 새 품종('+replacement+')을 심습니다.</p><div class="actions">'+
        button('모종 회수하고 교체','island-replace')+button('그대로 키우기','island-cancel','',false,true)+'</div></section>';
    }
    const saplings=varieties.filter(({f,v})=>island.saplings[f.id][v.id]>0).map(({f,v})=>plantingChoice({
      cmd:'island-plant',id:f.id+'/'+v.id,crop:f,variety:v,detail:'보관 '+island.saplings[f.id][v.id]+'포기 · 수확당 '+v.quantity+'개 · 개당 '+v.unitValue+'동전',verb:p.fruitId?'교체':'심기'
    })).join('');
    const available=saplings||'<p class="sub">보관 중인 모종이 없어요.</p>';
    const choose=p.fruitId?'<details class="site-replace"><summary>다른 모종으로 교체</summary>'+available+'</details>':'<section class="site-stock-list"><h3>심을 모종</h3>'+available+'</section>';
    const growth=p.fruitId?p.stageName+' · '+(p.maturity<1?'포기 성장 '+percentage(p.maturity):'열매 익기 '+percentage(p.ripeness)):'둥근 돌담이 바람을 막아 어린 모종을 지켜 줍니다.';
    const harvest=p.fruitId?button(p.canHarvest?harvestLabel(basket,'열매 '+p.quantity+'개 따서',p.coins):'열매가 익는 중','island-harvest',String(p.revision),!p.canHarvest):'';
    return '<div class="regional-work"><section class="site-plant"><div class="site-identity"><div><h3>'+stockTitle(p)+'</h3><p>'+growth+'</p></div>'+
      (p.fruitId?travelPlantPicture(p.fruitId,p.varietyId,true):'')+'</div>'+
      plotReadings([['흙 수분',percentage(p.moisture)],['섬 물통',island.tank+' / '+VOLCANIC_WATER.tankCapacity+'바가지']])+
      '<div class="actions">'+button('물 한 바가지 주기','island-water',String(p.revision),!p.canWater,true)+harvest+'</div></section>'+
      '<div class="site-work-options">'+choose+'</div></div><div class="site-map-return">'+mapLink()+'</div>';
  }
  function net(){
    const {dew,collectable}=volcanicWaterSupply(island);
    return '<section class="site-water"><h3>새벽에 모은 안개물</h3>'+
      plotReadings([['안개 그물',dew.toFixed(1)+' / '+VOLCANIC_WATER.netCapacity+'바가지'],['섬 물통',island.tank+' / '+VOLCANIC_WATER.tankCapacity+'바가지']])+
      '<p>매일 새벽 5시부터 9시까지 그물이 물을 모읍니다. 안개 낀 새벽에는 물방울이 더 많이 맺혀요. 한 바가지가 차면 물통에 담을 수 있습니다.</p>'+
      '<div class="actions">'+button('그물에서 물 받기','island-collect','',collectable<1)+mapLink()+'</div></section>';
  }
  function weather(){
    const c=getVolcanicConditions(farm),forecast=getVolcanicForecast(island,farm);
    const day=d=>d.season+' '+d.seasonDay+'일',clock=d=>day(d)+' '+String(d.hour).padStart(2,'0')+':'+String(d.minute).padStart(2,'0');
    const days=forecast.days.map(d=>({date:day(d)+' 새벽',weatherId:d.dawnWeatherId,weather:d.dawnWeather,
      readings:[['받을 물',d.collected+'바가지'],['물통',d.tankAfter+'/'+VOLCANIC_WATER.tankCapacity]]}));
    const harvest=forecast.plots.filter(p=>p.fruitId).map(p=>{
      const variety=VOLCANIC_FRUITS[p.fruitId].varieties[p.varietyId];
      const maturity=p.ripeNow?'지금 수확 가능':p.withoutWater?'비와 이슬만 받으면 '+clock(p.withoutWater):'1년 안의 수확 시점 미정';
      const watered=p.withWater?'지금 물 한 바가지 주면 '+clock(p.withWater):'';
      return `<div class="entry"><div class="entry-body"><strong>${ISLAND_PITS[p.index].name} · ${variety.name}</strong><small>${maturity}</small>${watered?'<small>'+watered+'</small>':''}</div></div>`;
    }).join('');
    return '<section class="excursion-weather">'+weatherReading(c)+'<h3>앞으로 네 번의 새벽</h3>'+
      '<p>매일 아침 9시에 받을 수 있는 물을 모아 둘 때의 예상량입니다. 밭에 물을 주면 남은 양으로 다시 계산합니다.</p>'+daybookRows(days)+
      (harvest?'<h3>다음 열매가 익을 때</h3>'+harvest:'')+
      '<p>부채선인장은 건조한 흙을 잘 견딥니다. 포도는 물을 주면 새 열매를 더 빨리 맺어요.</p></section>';
  }
  function lookout(){
    return weather()+'<div class="actions">'+button('품종별 수확 기록','island-book','',false,true)+mapLink()+'</div>';
  }
  function dock(){return '<p>나룻배가 파도곶 조수 선착장으로 돌아갑니다. 섬을 떠나는 동안에도 돌담밭의 열매는 자랍니다.</p><div class="actions">'+button('파도곶으로 배 타기','island-return')+mapLink()+'</div>';}
  function handle(cmd,id,page,detail,{open,close,render}){
    if(!scene.island||!cmd?.startsWith('island-'))return false;
    if(['island-guide','island-save','island-book','island-basket'].includes(cmd)){open(cmd);return true;}
    if(['island-guide','island-book'].includes(page)&&cmd==='island-walk'&&ISLAND_STATIONS.some(s=>s.id===id)){close();scene.walkRoom(id,true);return true;}
    if(!detail||scene.place?.id!==detail.id)return true;
    let result,kind,before,index;
    if(page==='island-dock'&&cmd==='island-return'){close();void sailHome();return true;}
    if(page==='island-net'&&cmd==='island-collect')result=collectVolcanicDew(island,farm);
    if(page==='island-pit'){
      const i=ISLAND_PITS.findIndex(s=>s.id===detail.id);
      if(i<0)return true;
      index=i;before=rows()[i];
      kind=({'island-water':'water','island-harvest':'harvest','island-plant':'plant','island-replace':'plant'})[cmd];
      if(cmd==='island-water')result=waterVolcanicPlot(island,farm,i,Number(id));
      if(cmd==='island-harvest')result=harvestVolcanicFruit(island,farm,i,Number(id),basket);
      if(cmd==='island-plant'){
        const [f,v]=id.split('/');result=plantVolcanicFruit(island,farm,i,f,v);
        if(result.needsConfirmation)proposed={i,f,v,token:result.replaceToken};
      }
      if(cmd==='island-replace'&&proposed?.i===i){result=plantVolcanicFruit(island,farm,i,proposed.f,proposed.v,proposed.token);proposed=null;}
      if(cmd==='island-cancel'){proposed=null;render();return true;}
    }
    if(result){
      if(result.ok){
        if(kind&&kind!=='plant')scene.islandWork(kind,index,before);
        changed('island',kind??'collect');
        if(kind==='plant')scene.islandWork(kind,index,rows()[index]);
      }
      render();hint(result.message);
    }
    return true;
  }
  return {guide,book,summary,pit,net,lookout,weather,dock,handle,bindMap,paintMap,reset(){proposed=null;}};
}
