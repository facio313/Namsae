import {icon} from './icons.js';
import {travelPlantPicture} from './travel-plant-picture.js';

function stopButton(cmd,place,state){
  return '<button type="button" class="regional-stop" data-cmd="'+cmd+'" data-id="'+place.id+'" aria-label="'+place.name+'까지 걷기">'+
    '<span><strong>'+place.name+'</strong><small>'+state+'</small></span>'+icon('chevron-right')+'</button>';
}

export function regionalGuide({area,map,caption,stations,describe}){
  return '<div class="regional-atlas"><figure>'+map+'<figcaption>'+caption+'</figcaption></figure>'+
    '<div class="regional-destinations"><h3>걸어갈 곳</h3>'+
    stations.map(s=>stopButton(area+'-walk',s,describe(s))).join('')+
    '<button class="book-text-link" type="button" data-cmd="open-world-map">세계 지도 펼치기'+icon('chevron-right')+'</button></div></div>';
}

export function regionalJournal({area,title,conditions,stats,beds,describe,stocks,stockLabel}){
  const facts=stats.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('');
  const ledger=stocks.map(({crop,variety,count,harvests})=>'<tr><th scope="row"><span>'+travelPlantPicture(crop.id,variety.id)+
    '<span><strong>'+variety.name+'</strong><small>'+crop.name+'</small></span></span></th><td>'+count+'</td><td>'+harvests+'</td></tr>').join('');
  const links=[
    [area+'-guide',area==='island'?'섬 지도':'숲 지도'],[area+'-basket','수확 바구니'],['open-care-log','돌봄 기록'],
    ['open-cultivars','내 품종 도감'],['wildlife-book','생물 관찰'],['open-photos','사진일지'],[area+'-save','저장']
  ];
  return '<div class="regional-notebook"><section class="regional-plots"><header><h3>'+title+'</h3><p>'+conditions.weather+' · '+conditions.temperature+'°C · 습도 '+conditions.humidity+'%</p></header>'+
    '<dl class="regional-facts">'+facts+'</dl>'+beds.map(p=>stopButton(area+'-walk',p,describe(p))).join('')+'</section>'+
    '<section class="regional-collection"><h3>품종별 기록</h3><table><thead><tr><th scope="col">품종</th><th scope="col">'+stockLabel+'</th><th scope="col">수확</th></tr></thead><tbody>'+ledger+'</tbody></table></section>'+
    '<div class="regional-links" role="group" aria-label="수첩에서 열기">'+links.map(([cmd,label])=>'<button class="book-text-link" type="button" data-cmd="'+cmd+'">'+label+icon('chevron-right')+'</button>').join('')+'</div></div>';
}

export function plantingChoice({cmd,id,crop,variety,detail,verb,disabled=false}){
  return '<button type="button" class="site-stock" data-cmd="'+cmd+'" data-id="'+id+'" '+(disabled?'disabled':'')+'>'+
    travelPlantPicture(crop.id,variety.id)+'<span><strong>'+variety.name+'</strong><small>'+detail+'</small></span>'+
    '<b>'+verb+'</b>'+icon('chevron-right')+'</button>';
}

export function plotReadings(pairs){
  return '<dl class="site-readings">'+pairs.map(([term,value])=>'<div><dt>'+term+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
}
