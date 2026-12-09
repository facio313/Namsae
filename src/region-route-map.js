import {specimenImage} from './specimen-image.js';
import {REGIONS,getConditions} from './farm.js';
import {getVolcanicConditions} from './volcanic-garden.js';
import {getMistConditions} from './mist-garden.js';
import {TRAIL_SPECS,trailSpec} from './trail-world-paths.js';
import {worldJourneySteps} from './world-journey.js';
import './region-route-map.css';

export const REGION_PINS={
  meadow:{x:.229,y:.400,label:'이슬골'},mist:{x:.155,y:.737,label:'비안개숲'},highland:{x:.563,y:.212,label:'구름재'},
  coast:{x:.551,y:.700,label:'파도곶'},island:{x:.846,y:.550,label:'검은모래섬'},
};
const places=['meadow','coast','highland','mist','island'];
const far={
  mist:{name:'비안개숲',climate:'습한 대숲 골짜기',crops:'토란 · 생강',passage:'샘가 모종원으로',cmd:'walk-mist'},
  island:{name:'검은모래섬',climate:'건조한 화산섬',crops:'부채선인장 · 포도',passage:'조수 선착장으로',cmd:'walk-ferry'},
};
const nativeCrops={meadow:'당근 · 완두 · 상추',coast:'토마토 · 딸기 · 가지 · 올리브',highland:'단호박 · 라벤더 · 찰옥수수 · 공동 경작지의 당근'};
const paths=[
  ...Object.values(TRAIL_SPECS).map(s=>({from:s.regions[0],to:s.regions[1],kind:'trail'})),
  {from:'meadow',to:'mist',kind:'stairs'},{from:'coast',to:'island',kind:'ferry'}
];
export function paintWorldRoutes(canvas){
  if(!canvas)return;
  const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
  g.clearRect(0,0,w,h);g.lineCap='round';g.lineJoin='round';
  for(const edge of paths){
    const a=REGION_PINS[edge.from],b=REGION_PINS[edge.to];
    const dx=b.x-a.x,dy=b.y-a.y,bend=edge.kind==='ferry'?.12:edge.kind==='stairs'?-.08:-.085;
    const cx=(a.x+b.x)*.5-dy*bend,cy=(a.y+b.y)*.5+dx*bend*1.6;
    g.beginPath();g.moveTo(a.x*w,a.y*h);g.quadraticCurveTo(cx*w,cy*h,b.x*w,b.y*h);
    g.setLineDash([]);g.strokeStyle='rgba(58,65,49,.63)';g.lineWidth=5.2;g.stroke();
    g.strokeStyle=edge.kind==='ferry'?'#cae7e3':edge.kind==='stairs'?'#d1e5ad':'#f9ecc7';g.lineWidth=2.9;
    g.setLineDash(edge.kind==='ferry'?[6,8]:edge.kind==='stairs'?[2,4]:[]);g.stroke();
  }
  g.setLineDash([]);
}
export function regionRouteMap({farm,scene={},rounds,islet,mist,button}){
  let selected=farm.regionId;
  const location=()=>scene.outdoorKind??farm.regionId;
  function choose(id){if(Object.hasOwn(REGION_PINS,id))selected=id;}
  function action(id,label){
    if(scene.outdoorKind){
      if(id===location())return button(label??'현지 지도 열기',id+'-guide','',true);
      return button(label??'이 경로로 출발','world-travel','data-id="'+id+'"',true);
    }
    if(far[id])return button(label??far[id].passage,far[id].cmd,'',true);
    const local=id===farm.regionId;
    return button(label??(local?'지역 지도 열기':'이 정원으로 이동'),local?'open-atlas':'travel',local?'':'data-id="'+id+'"',true);
  }
  function draw(){
    const here=location();
    const marks=Object.entries(REGION_PINS).map(([id,p],index)=>
      `<button type="button" class="route-pin${id===here?' route-here':''}" style="--east:${p.x};--south:${p.y}" data-cmd="world-peek" data-id="${id}"
        ${id===here?'aria-current="location"':''} aria-pressed="${selected===id}" aria-controls="world-destination" aria-label="${p.label} 지역 정보${id===here?' · 현재 위치':''}">
        <i aria-hidden="true">${index+1}</i><span><b aria-hidden="true">${index+1}</b>${p.label}</span></button>`).join('');
    const place=far[selected]??REGIONS[selected],current=selected===here;
    const c=selected==='mist'?getMistConditions(farm):selected==='island'?getVolcanicConditions(farm):getConditions(farm,selected);
    const summary=selected==='mist'?mist.summary():selected==='island'?islet.summary():rounds.summary(selected);
    const journey=worldJourneySteps(here,selected).map(s=>{
      if(s.kind==='trail')return trailSpec(s.from,s.to).name;
      if(s.site==='mist')return s.kind==='leave'?'샘가 돌계단 오르기':'숲 돌계단 내려가기';
      return s.kind==='leave'?'파도곶행 도선':'검은모래섬행 도선';
    }).join(' → ');
    const others=places.filter(id=>id!==selected).map(id=>{
      const name=REGION_PINS[id].label;
      if(scene.outdoorKind)return action(id,name+(id===here?' 현지 지도':'까지 걷기'));
      if(far[id])return action(id,name+' 입구');
      return action(id,name+(id===here?' 지역 지도':' 이동'));
    }).join('');
    const nativeArt=far[selected]?'<img src="'+specimenImage(selected==='mist'?'ginger-standard':'cactus-standard')+'" alt="">':'';
    return '<div class="world-route-overview"><figure class="route-figure"><div class="route-painting" role="group" aria-label="다섯 지역의 기후와 이동 경로"><canvas width="1000" height="500" aria-hidden="true" class="world-routes"></canvas>'+marks+'</div>'+
      '<figcaption class="map-route-legend"><span class="legend-land">산책길</span><span class="legend-stair">숲 돌계단</span><span class="legend-sea">뱃길</span></figcaption></figure>'+
      '<article id="world-destination" class="route-destination" data-region="'+selected+'" aria-live="polite"><div class="route-place-art" aria-hidden="true">'+nativeArt+'</div>'+
      '<div class="route-place-text">'+(current?'<small>현재 위치</small>':'')+'<h3>'+place.name+'</h3><p>'+place.climate+' · '+c.weather+' '+c.temperature+'°C</p>'+
      '<dl><div><dt>작물</dt><dd>'+(far[selected]?.crops??nativeCrops[selected])+'</dd></div><div><dt>밭 상태</dt><dd>'+summary+'</dd></div>'+
      (journey?'<div><dt>가는 길</dt><dd>'+journey+'</dd></div>':'')+'</dl><div class="route-depart">'+action(selected)+(selected==='highland'?button('공동 경작지까지 걷기','map-ox','',true):'')+(selected==='coast'?button('해풍 올리브밭까지 걷기','map-olive','',true):'')+'</div></div></article></div>'+
      '<section class="world-links"><h3>빠른 이동</h3><div class="world-direct" aria-label="다른 지역으로 이동">'+others+(scene.outdoorKind?'':button('정원 돌보기','open-rounds','',true))+'</div></section>';
  }
  return {choose,draw,get selected(){return selected;}};
}
