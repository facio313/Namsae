import {CROPS,REGIONS,SEEDS_PER_PACKET,getConditions} from './farm.js';
import {PRODUCE} from './harvest-basket.js';
import {produceArt} from './basket-ui.js';
import {
  SHELVES,DRYING_CROPS,shelfCount,dryingTrays,expandProduceStore,moveStoredProduce,startDryingSeeds,collectDriedSeeds,
} from './produce-store.js';
import './produce-store.css';

function button(label,cmd,id,disabled=false){
  return `<button type="button" class="action alt" data-cmd="store-${cmd}" data-id="${id}"${disabled?' disabled':''}>${label}</button>`;
}
export function produceStorePanel(context){
  const {produceStore:store,basket,farm,scene}=context;
  const onSite=()=>scene.building==='cottage'&&scene.place?.id==='cottage-shelf';
  const shelf=()=>store.gardens[farm.regionId];
  function link(){
    return '<button class="action alt" data-cmd="open-produce-store">오두막 보관 선반 · '+shelfCount(shelf())+'개</button>';
  }
  function render(){
    if(store.readOnly)return '<p>이 보관 기록을 읽으려면 작성한 버전의 남새에서 정원을 열어 주세요.</p>';
    const s=shelf(),{capacity}=SHELVES[s.level],next=SHELVES[s.level+1],used=shelfCount(s),room=capacity-used,local=onSite();
    const revision=[farm.regionId,s.revision].join(':'),lots=[];
    const trays=dryingTrays(s,farm.elapsed),hasRoom=trays.some(t=>!t.job);
    for(const [id,p] of Object.entries(PRODUCE))for(const [v,item] of Object.entries(p.varieties)){
      const key=id+'/'+v,held=basket.stock[id]?.[v]??0,stored=s.stock[key]??0;
      if(!held&&!stored)continue;
      const ticket=[revision,basket.revision,id,v].join(':'),actions=[];
      if(local){
        if(held)actions.push(button('1개 남기기','reserve',ticket+':1',!room));
        const batch=Math.min(held,room);
        if(batch>1)actions.push(button(batch+'개 남기기','reserve',ticket+':'+batch));
        if(stored)actions.push(button('1개 꺼내기','withdraw',ticket+':1'));
        if(stored>1)actions.push(button(stored+'개 모두 꺼내기','withdraw',ticket+':'+stored));
        if(stored&&hasRoom&&DRYING_CROPS.has(id))actions.push(button('1개로 씨 받기','dry',ticket));
      }
      lots.push(`<li class="store-lot"><img src="${produceArt(id,v)}" alt="" width="52" height="52"><div><strong>${item.name}</strong>
        <small>바구니 ${held}개 · 선반 ${stored}개</small></div>${actions.length?'<div class="actions">'+actions.join('')+'</div>':''}</li>`);
    }
    const dishes=trays.map(({slot,job,progress,ready})=>{
      const label=(slot+1)+'번 채반';
      if(!job)return '<li><strong>'+label+'</strong><span>비어 있어요.</span></li>';
      const name=PRODUCE[job.cropId].varieties[job.varietyId].name,when=getConditions({elapsed:job.readyAt},farm.regionId);
      const clock=String(when.hour).padStart(2,'0')+':'+String(when.minute).padStart(2,'0');
      const status=ready?'다 말랐어요.':Math.floor(progress*100)+'% 말랐어요. '+when.year+'년차 '+when.season+' '+when.seasonDay+'일 '+clock+'에 마릅니다.';
      const ticket=slot===0?revision:revision+':'+slot;
      return '<li><strong>'+label+' · '+name+'에서 받은 씨</strong><span>'+status+'</span>'+
        (local&&ready?button(CROPS[job.cropId].name+' 씨앗 '+SEEDS_PER_PACKET+'알 담기','collect',ticket):'')+'</li>';
    }).join('');
    const navigate=!local&&!scene.outdoorKind&&!scene.trail?button('보관 선반으로 걷기','walk',farm.regionId):'';
    const upgrade=local&&next?button('선반 넓히기 · '+next.capacity+'칸 · '+next.price+'동전','expand',revision,farm.coins<next.price):'';
    return `<article class="produce-store"><header><small>${REGIONS[farm.regionId].name} 오두막</small>
      <h3>남겨 둔 수확물 <span>${used} / ${capacity}개</span></h3>
      <p>이곳에 둔 수확물은 판매와 꾸러미에서 빠집니다. 팔거나 이웃에게 건네려면 바구니로 다시 꺼내세요.</p>
      ${navigate}${upgrade}${local&&next?'<small>확장하면 씨앗 채반 '+next.trays+'칸 · 보유 '+farm.coins+'동전</small>':''}</header>
      ${lots.length?'<ul class="store-lots" aria-label="바구니와 선반의 수확물">'+lots.join('')+'</ul>':'<p>수확 바구니에서 ‘바구니에 담기’를 고른 뒤 수확하면 선반에 남길 수 있어요.</p>'}
      <section><h3>씨앗 말림 채반 · ${trays.filter(t=>t.job).length} / ${trays.length}칸</h3>
        <p>선반에 남긴 토마토나 단호박 한 개로 씨를 받으세요. 채반마다 시작한 시각부터 하루가 지나면 그 작물의 씨앗 ${SEEDS_PER_PACKET}알을 담을 수 있어요.</p>
        <ul class="store-dishes" aria-label="채반별 씨앗 건조 상태">${dishes}</ul></section></article>`;
  }
  function handle(cmd,id,{render,walk}){
    if(cmd==='store-walk'){
      if(id===farm.regionId)walk();
      return true;
    }
    if(!cmd.startsWith('store-'))return false;
    if(!onSite()){context.hint('이 정원 오두막의 종자 선반 앞으로 와 주세요.');return true;}
    const [region,rev,bRev,cropId,varietyId,n]=(id??'').split(':'),revision=Number(rev);
    let result;
    if(cmd==='store-expand')result=expandProduceStore(store,farm,region,revision);
    if(cmd==='store-dry')result=startDryingSeeds(store,farm,region,revision,cropId,varietyId);
    if(cmd==='store-collect')result=collectDriedSeeds(store,farm,region,revision,bRev===undefined?0:Number(bRev));
    if(cmd==='store-reserve'||cmd==='store-withdraw'){
      result=moveStoredProduce(store,basket,farm,{region,revision,basketRevision:Number(bRev),cropId,varietyId,amount:Number(n),direction:cmd.slice(6)});
    }
    if(result?.ok)context.changed();
    render();if(result)context.hint(result.message);
    return true;
  }
  return {link,render,handle};
}
