import {REGIONS,getConditions} from './farm.js';
import {PIGMENTS} from './field-signs.js';
import {TRAIL_SPECS} from './trail-world-paths.js';
import {escapeText} from './panel-text.js';

export function signEditor(signs,regionId,b) {
  const sign=signs.gardens[regionId][b];
  const options=Object.entries(PIGMENTS).filter(([id])=>id==='original'||signs.pigments[id]).map(([id,p])=>
    '<option value="'+id+'" '+(sign.pigment===id?'selected':'')+'>'+p.name+'</option>').join('');
  return '<details class="specimen sign-editor"><summary>내 텃밭 팻말 꾸미기</summary><div class="sign-fields">'+
    '<label>팻말 이름 <input id="field-sign-name" maxlength="24" value="'+escapeText(sign.name)+'" placeholder="'+(b+1)+'번 재배상자"></label>'+
    '<label>안료 <select id="field-sign-pigment">'+options+'</select></label>'+
    '<button class="action" data-cmd="apply-sign">팻말 바꾸기</button></div>'+
    '<small class="sub">이름은 열 글자까지 적을 수 있어요. 산책길 다리의 표본함을 들르면 안료를 더 사용할 수 있습니다.</small></details>';
}

export function trailSampleCard(farm,signs,trip) {
  const spec=TRAIL_SPECS[trip.world.id],sample=PIGMENTS[spec.id],found=signs.pigments[spec.id];
  const readings=[trip.from??spec.regions[0],trip.to??spec.regions[1]].map((id,index)=>{
    const air=getConditions(farm,id);
    return `<tr><th scope="row"><small>${index?'도착':'출발'}</small>${REGIONS[id].name}</th><td>${air.weather}</td><td>${air.temperature}°C</td><td>${air.humidity}%</td></tr>`;
  }).join('');
  return `<article class="trail-specimen">
    <header class="trail-specimen-heading"><p>${spec.name} · ${spec.middle.name}</p><h3>${sample.name}</h3></header>
    <div class="trail-pigment" role="group" aria-label="${sample.name} 색 견본"><figure><i style="--sample:${sample.sample}"></i><figcaption>안료 원색</figcaption></figure><figure><i style="--sample:${sample.color}"></i><figcaption>팻말에 칠한 색</figcaption></figure></div>
    <section class="trail-material"><h4>${sample.material}</h4><p>${sample.note}</p>
    ${found?`<p class="trail-collected"><i data-lucide="check" aria-hidden="true"></i> 정원 ${found}일째 채집 · 팻말에 사용 가능</p>`:'<button class="action" type="button" data-cmd="take-pigment">팻말 안료 챙기기</button>'}</section>
    <table class="trail-climate"><caption>다리가 잇는 두 정원</caption><thead><tr><th scope="col">정원</th><th scope="col">날씨</th><th scope="col">기온</th><th scope="col">습도</th></tr></thead><tbody>${readings}</tbody></table>
    </article>`;
}
