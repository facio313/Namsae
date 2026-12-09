import {RAIN_GARDEN_PRICE,RAIN_FLOWERS,rainGardenView,workRainGarden,cutStemView,workFlowerVase,flowerPressView} from './rain-garden.js';

const stages={sprout:'어린 싹',leaf:'잎이 자라는 중',clump:'잎이 우거진 포기',bud:'꽃봉오리',bloom:'개화',dormant:'겨울 휴면'};
function stemLabel(stem){
  return `이슬골 빗물정원 · ${stem.source}에서 ${stem.date}에 자름 · ${stem.status==='wilted'?'시든 줄기':'시들 때까지 정원 시간 '+stem.hoursLeft+'시간'}`;
}
export function flowerVaseCard(state,farm){
  if(!state||!farm||rainGardenView(state,farm).locked)return '';
  const displayed=cutStemView(state.vaseStem,farm),held=cutStemView(state.carriedStem,farm);
  const button=(cmd,text)=>`<button type="button" class="action alt" data-cmd="vase-${cmd}" data-id="${state.revision}">${text}</button>`;
  const actions=(held?button('arrange',displayed?displayed.name+' 거두고 '+held.name+' 꽂기':held.name+' 한 줄기 꽂기'):'')+
    (displayed&&!held?button('clear',displayed.name+' 거두고 화병 비우기'):'');
  const press=flowerPressView(state,farm),drying=press.active;
  const board=state.owned?`<section class="specimen"><h3>압화 말림판</h3>${drying?
    `<p>${drying.name} · ${drying.source}에서 ${drying.date}에 자름 · ${drying.ready?'표본첩에 붙일 수 있어요.':'회수까지 정원 시간 '+drying.hoursLeft+'시간'}</p>`:
    '<p>손에 든 싱싱한 꽃 한 줄기를 종이 사이에 눌러요. 정원 시간 하루 뒤에 꺼내 이 종의 첫 압화를 수확 표본첩에 붙일 수 있어요.</p>'}
    ${press.reason?`<p>${press.reason}</p>`:''}<div class="actions">${drying?.ready?button('collect-press',drying.name+' 압화 꺼내 표본첩에 붙이기'):''}${press.canPress?button('press',held.name+' 한 줄기 눌러 말리기'):''}</div></section>`:'';
  return `<section class="specimen"><h3>한 송이 화병</h3>${displayed?`<strong>${displayed.name}</strong><p>${stemLabel(displayed)}</p>`:
    '<p>빈 화병이에요. 이슬골 빗물정원에서 활짝 핀 꽃창포나 구절초를 한 줄기 잘라 와 꽂을 수 있어요.</p>'}
    ${held?`<p>손에 든 ${held.name} · ${stemLabel(held)}</p>`:''}${actions?`<div class="actions">${actions}</div>`:''}</section>${board}`;
}
export function rainGardenPanel({farm,borders,rainGarden,scene,goShelf}){
  const state=rainGarden;
  function render(){
    const view=rainGardenView(state,farm);
    if(view.locked)return '<p>이 빗물정원을 기록한 게임 버전에서 열어 주세요.</p>';
    const button=(label,cmd,index=0,id='',disabled=false)=>
      `<button type="button" class="action alt" data-cmd="rain-${cmd}" data-id="${index}/${id}/${state.revision}" ${disabled?'disabled':''}>${label}</button>`;
    if(!state.owned){
      return `<p>물받이에는 비가 모이고 볕 드는 둑에서는 물이 빨리 빠집니다. 두 자리를 조성하면 꽃창포와 구절초 모종을 한 포기씩 받아요.</p><p>보유 ${farm.coins}동전</p>${button(RAIN_GARDEN_PRICE+'동전 · 빗물정원 조성','build',0,'',farm.coins<RAIN_GARDEN_PRICE)}`;
    }
    const beds=view.beds.map((b,i)=>{
      let actions='',status;
      if(b.plant){
        const f=RAIN_FLOWERS[b.plant.species];
        status=f.name+' · '+stages[b.stage]+' · 생장 '+b.percent+'% · '+f.bloom+'에 개화';
        if(b.stage==='bloom'&&state.flowerPress?.specimens?.[b.plant.species])status+=' · 이 종의 압화는 표본첩에 있어요. 새 절화는 화병에 꽂을 수 있어요.';
        if(b.stage==='bloom')actions+=button(f.name+' 한 줄기 자르기','cut',i,'',!b.canCut);
        if(view.expanded){
          for(const [target,dest] of view.beds.entries()){
            if(target===i)continue;
            if(b.canDivide&&!dest.plant)actions+=button('바깥 포기 나눠 '+dest.name+'에 심기','divide-into',i,target);
            actions+=button(dest.plant?dest.name+' 포기와 자리 바꾸기':dest.name+'에 옮겨 심기','move',i,target);
          }
        }else actions+=button(view.beds[1-i].plant?'옆 포기와 자리 바꾸기':'옆자리로 옮겨 심기','move',i);
        if(!state.bench)actions+=button('대기 화분에 옮기기','lift',i);
        if(b.canDivide)actions+=button(f.name+' 캐서 모종 두 포기로 나누기','divide',i);
      }else{
        status='빈 자리';
        actions+=button('꽃창포 심기','plant',i,'iris',state.irises<1)+button('구절초 심기','plant',i,'daisy',borders.seedlings.daisy<1);
        if(state.bench)actions+=button('대기 화분의 '+RAIN_FLOWERS[state.bench.species].name+' 옮겨 심기','replant',i);
      }
      if(b.plant&&b.canWater)actions+=button('흙에 물 주기','water',i);
      return `<section class="specimen" aria-label="${b.name}"><h3>${b.name}</h3><small class="sub">${b.light} · ${b.drainage} · 흙 수분 ${b.moisture}%</small><p>${status}</p><div class="actions">${actions}</div></section>`;
    }).join('');
    const bench=state.bench?' · 대기 화분 '+RAIN_FLOWERS[state.bench.species].name+' '+Math.floor(state.bench.growth/10)+'%':'';
    const stem=cutStemView(state.carriedStem,farm);
    const carried=stem?`<section class="specimen"><h3>손에 든 ${stem.name}</h3><p>${stemLabel(stem)}</p>${button('오두막 화병으로 걸어가기','vase-walk')}</section>`:'';
    const price=view.extensionPrice;
    const expansion=price===null?'':`<section class="specimen"><h3>북쪽 화단 넓히기</h3><p>돌단 하나를 더 쌓아 오후에 그늘이 드는 자리를 만들어요. 원래 포기를 남겨 두고 바깥 포기만 나눠 새 자리에 심을 수 있어요.</p><p>보유 ${farm.coins}동전</p>${button(price+'동전 · 반그늘 돌단 확장','expand',0,'',farm.coins<price)}</section>`;
    return `<p>${view.season} · ${view.weather} · 꽃창포 모종 ${state.irises}포기 · 구절초 모종 ${borders.seedlings.daisy}포기${bench}</p>${carried}${beds}${expansion}<small class="sub">꽃창포는 촉촉한 물받이를, 구절초는 배수와 볕이 좋은 둑을 좋아해요. 꽃이 피면 한 줄기를 잘라 화병에 꽂거나 포기를 나눌 수 있어요. 줄기를 자르면 잎이 남아 다시 자랍니다. 구절초 모종은 재배상자 가장자리 화단과 함께 씁니다.</small>`;
  }
  function handle(cmd,id,{changed,refresh,hint,close}){
    if(['vase-arrange','vase-clear','vase-press','vase-collect-press'].includes(cmd)){
      if(scene.indoor&&scene.building==='cottage'&&scene.place?.id==='cottage-exhibit'&&/^\d+$/.test(id)){
        const result=workFlowerVase(state,farm,cmd.slice(5),Number(id));
        if(result.ok)changed();hint(result.message);refresh();
      }
      return true;
    }
    if(!cmd.startsWith('rain-'))return false;
    if(scene.place?.id!=='rainGarden'||scene.indoor||scene.trail)return true;
    if(cmd==='rain-vase-walk'){
      if(state.carriedStem&&farm.regionId==='meadow'){close();goShelf(true,'cottage-exhibit');}
      return true;
    }
    const [index,species,revision]=String(id).split('/');
    const result=workRainGarden(state,farm,borders,cmd.slice(5),Number(index),species,Number(revision));
    if(result.ok)changed();
    hint(result.message);refresh();return true;
  }
  return {render,handle};
}
