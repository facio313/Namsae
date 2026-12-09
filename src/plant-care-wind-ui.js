import {WIND_SIDES} from './garden-wind.js';
import {escapeText as safe} from './panel-text.js';
import {glyph,measure} from './plant-care-display.js';

const snap=v=>Math.round(((v%360)+360)%360)%360;
const label=side=>WIND_SIDES[side]?.label??'포기마다 다름';
const mean=values=>values.reduce((sum,v)=>sum+v,0)/values.length;
const pct=value=>measure(value*100,'%',0);
const setting=(level,side)=>level===0?'걷음':level+'단 · '+label(side);
function plantSettings(targets,rows,dose){
  if(targets.length<2)return '';
  return '<details class="care-wind-plants" data-care-disclosure="facing-plants"><summary>포기별 바람막이 '+targets.length+'</summary><ul>'+targets.map(t=>{
    const level=t.settings?.screen??0,change=rows.find(r=>r.key===t.key);
    const before=setting(level,t.wind?.facing),after=change?setting(change.reason==='apply'?dose:level,change.windAfter.facing):before;
    return '<li><span>'+safe(t.label)+' · '+safe(t.name)+'</span><b>'+safe(before===after?before:before+' → '+after)+'</b></li>';
  }).join('')+'</ul></details>';
}

function compass(wind,facing,dose){
  const bearing=snap(wind.bearing),wall=facing==='auto'?bearing:WIND_SIDES[facing]?.bearing;
  return `<svg class="care-wind-compass" viewBox="0 0 76 76" role="img" aria-label="${safe(wind.from+'쪽에서 부는 바람과 바람막이의 위치')}">
    <circle class="care-wind-ring" cx="38" cy="38" r="23"/>
    <text x="38" y="10" text-anchor="middle">북</text><text x="70" y="41" text-anchor="middle">동</text><text x="38" y="72" text-anchor="middle">남</text><text x="6" y="41" text-anchor="middle">서</text>
    ${dose>0&&Number.isFinite(wall)?`<g transform="rotate(${snap(wall)} 38 38)"><path class="care-compass-wall" d="M28 19h20"/></g>`:''}
    <g transform="rotate(${bearing} 38 38)"><path class="care-compass-stream" d="M38 12v22m-4-4 4 5 4-5"/></g>
    <circle class="care-compass-hub" cx="38" cy="40" r="2.8"/></svg>`;
}
export function windControl(view,quote,dose,chosen){
  const winds=view.targets.map(t=>t.wind).filter(w=>Number.isFinite(w?.bearing));if(!winds.length)return '';
  const wind=winds[0],current=[...new Set(winds.map(w=>w.facing))],common=current.length===1?current[0]:null;
  const proposed=chosen??common,levels=[...new Set(view.targets.map(t=>t.settings?.screen).filter(Number.isFinite))];
  const rows=[...(quote?.affectedTargets??[]),...(quote?.excludedTargets??[])].filter(r=>r.windBefore&&r.windAfter);
  const shield=rows.length?pct(mean(rows.map(r=>r.windBefore.shelter)))+' → '+pct(mean(rows.map(r=>r.windAfter.shelter))):pct(mean(winds.map(w=>w.shelter)));
  const actual=levels.length===1?setting(levels[0],common):levels.length?Math.min(...levels)+'–'+Math.max(...levels)+'단 · '+label(common):'포기마다 다름';
  const instruction=dose===0?'해제':chosen?label(chosen):common?label(common)+' 유지':'포기별 방향 유지';
  return `<details class="care-wind-choice" data-care-disclosure="facing"><summary><span>바람막이 방향</span><b>${safe(wind.from)}풍 · ${safe(instruction)}</b></summary>
    <div class="care-wind-reading">${compass(wind,proposed,dose)}<div><strong>바람이 오는 쪽 · ${safe(wind.from)} ${snap(wind.bearing)}°</strong><span>현재 설치 ${safe(actual)}</span><span>${rows.length>1?'평균 ':''}차폐율 ${safe(shield)}</span></div></div>
    <div class="care-wind-sides" role="group" aria-label="바람막이를 세울 방향">${Object.entries(WIND_SIDES).map(([id,side])=>`<button type="button" data-care="facing" data-id="${safe(id)}" ${dose===0?'disabled':''} aria-pressed="${proposed===id&&dose>0}">${safe(side.label)}</button>`).join('')}</div>
    ${plantSettings(view.targets,rows,dose)}
    ${chosen&&dose>0?'<button class="care-wind-restore" type="button" data-care="facing-preserve">'+glyph('rotate-ccw')+'기존 방향 유지</button>':''}
  </details>`;
}
export function windAtPoint(point,targetKey){
  const pick=name=>{
    const list=point[name+'ByTarget']??[],subset=targetKey?list.filter(r=>r.key===targetKey):list;
    return subset.map(r=>r.windDirection).filter(w=>Number.isFinite(w?.shelter));
  };
  const untreated=pick('untreated'),treated=pick('treated');if(!untreated.length||!treated.length)return '';
  const dirs=[...new Set(treated.map(w=>w.from))].join('·');
  return `<p class="care-forecast-wind">${glyph('wind')}바람이 오는 쪽 ${safe(dirs)} · ${treated.length>1?'평균 ':''}차폐율 ${safe(pct(mean(untreated.map(w=>w.shelter))))} → ${safe(pct(mean(treated.map(w=>w.shelter))))}</p>`;
}
