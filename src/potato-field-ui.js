import {POTATO,SEED_POTATO_PRICE,POTATO_LAND_PRICE,potatoView,workPotatoes} from './potato-field.js';
import {POTATO_PLOTS} from './potato-field-layout.js';
import {specimenImage} from './specimen-image.js';

const stageTitles={land:'말뚝 친 빈 땅',empty:'빈 이랑',buried:'싹눈이 트는 중',sprout:'어린 싹',leaves:'잎이 퍼지는 중',filling:'알 굵는 중',ripe:'캘 때가 된 감자'};
const button=(text,action,revision,disabled=false,alt=false)=>
  '<button type="button" class="action'+(alt?' alt':'')+'" data-cmd="potato-'+action+'" data-id="'+revision+'"'+(disabled?' disabled':'')+'>'+text+'</button>';
function readings(view){
  const row=(name,value)=>'<div class="paddy-reading"><span>'+name+'</span><b>'+value+'%</b><meter class="paddy-meter" aria-label="'+name+'" min="0" max="100" value="'+value+'"></meter></div>';
  return '<div class="paddy-readings">'+row('생장',view.growth)+(view.stage==='ripe'?'':row('흙 수분',view.moisture))+'</div>';
}
export function potatoPanel({potatoes,farm,basket,scene,prefs,home}){
  function render(index){
    const view=potatoView(potatoes,index);
    if(!view||farm.regionId!=='meadow')return '<p>이슬골 화분 마당 동쪽의 씨감자밭으로 걸어가세요.</p>';
    if(view.locked)return '<p>이 씨감자밭의 저장 기록을 현재 판에서 읽을 수 없어요.</p>';
    const {stage}=view,rev=potatoes.revision,seeds=potatoes.seeds;
    const at=stage==='land'?'풀밭의 네 말뚝 안이 곁이랑이에요. 이 땅을 사면 첫이랑 옆에서 한 줄을 더 가꿀 수 있어요.':
      stage==='empty'?'씨감자 한 알을 싹눈 따라 나누어 심어요. 자라난 줄기 밑에 흙을 모으면 캘 수 있는 알이 늘어요.':
      stage==='ripe'?'잎이 누렇게 누웠어요. '+view.quantity+'알 중 하나를 남겨 다음 씨감자로 쓸 수 있어요.':
      view.dry?'흙이 말라 성장이 멈췄어요. 골에 물을 주거나 비를 기다리세요.':
      view.hilled?'북돋운 흙이 덩이줄기에 닿는 햇빛을 막아 줘요. 잎이 누렇게 마르면 캐세요.':
      stage==='leaves'?'잎이 퍼졌어요. 지금 북주기를 하면 흙 아래에서 감자 네 알이 굵어요.':
      stage==='filling'?'알이 굵고 있어요. 잎이 누렇게 마르면 두 알을 캘 수 있어요.':'잎이 퍼질 때 줄기 밑동에 흙을 모아 주세요.';
    let actions='';
    if(stage==='land')actions=button('곁이랑 매입 · '+POTATO_LAND_PRICE+'동전','buy-land',rev,farm.coins<POTATO_LAND_PRICE);
    else if(stage==='empty')actions=button('씨감자 한 알 심기','plant',rev,!seeds);
    else if(stage==='ripe'){
      const price=POTATO.varieties.standard.unitValue;
      const route=count=>basket.mode==='store'?count+'알 담기':count+'알 판매 · '+price*count+'동전';
      actions=button('씨감자 1알 남기고 '+route(view.quantity-1),'reserve',rev)+button(route(view.quantity),'harvest',rev,false,true);
    }else{
      actions=button('골에 물주기','water',rev,!view.canWater);
      if(!view.hilled&&stage!=='filling')actions+=button('흙 북주기','hill',rev,!view.canHill,true);
    }
    const method=basket.mode==='store'?'바구니에 담기':'바로 판매';
    const change=basket.mode==='store'?'sell':'store';
    const destination=stage!=='ripe'?'':'<div class="actions"><button type="button" class="action alt" data-cmd="basket-mode" data-id="'+change+'">수확 방법을 '+(change==='store'?'바구니에 담기로':'바로 판매로')+' 바꾸기</button></div>';
    const tubers=basket.stock.potato.standard;
    const sprouting=potatoes.sproutReadyAt!==null;
    const stockNote=sprouting?'싹틔움 상자 1알 · 정원 시간 '+Math.max(0,potatoes.sproutReadyAt-farm.elapsed)+'초 뒤 씨감자에 더해져요.':
      tubers?'바구니 감자 '+tubers+'알 · 한 알을 상자에 두면 게임 하루 뒤 씨감자가 돼요.':'두 이랑에서 함께 쓰는 파종용 감자';
    const sprout=tubers&&!sprouting?button('바구니 감자 1알 싹틔우기','sprout',[rev,basket.revision].join(':'),false,true):'';
    const seedStock=view.owned?'<div class="entry"><img src="'+specimenImage('potato-standard')+'" width="60" height="60" alt=""><div class="entry-body"><strong>수미 씨감자 '+seeds+'알</strong><small>'+stockNote+'</small><div class="actions">'+button('1알 구입 · '+SEED_POTATO_PRICE+'동전','buy-seed',rev,farm.coins<SEED_POTATO_PRICE,true)+sprout+'</div></div></div>':'';
    const holding=stage==='land'?'파종용 씨감자 '+seeds+'알'+(sprouting?' · 싹틔우는 중 1알':''):
      potatoes.ownsAnnex?'두 이랑 소유':'첫이랑 사용 중 · 곁이랑 '+POTATO_LAND_PRICE+'동전';
    return '<section class="specimen"><h3>'+stageTitles[stage]+'</h3><p>'+at+'</p>'+
      (stage==='empty'||stage==='land'?'':readings(view))+'<div class="actions">'+actions+'</div>'+
      (stage==='ripe'?'<small class="sub">현재 수확 방법 · '+method+'</small>'+destination:'')+
      '</section>'+seedStock+'<small class="sub">보유 '+farm.coins+'동전 · '+holding+'</small><div class="actions"><button class="action alt" type="button" data-cmd="specialty-cultivar" data-id="potato/standard">수미감자 품종 도감 보기</button><button class="action alt" type="button" data-cmd="track-potato-plan">'+(prefs?.project==='potato'?'두 이랑 가꾸기 계획 보기':'두 이랑 가꾸기 계획 추적')+'</button></div>';
  }
  function handle(cmd,id,index,{changed,hint,refresh}){
    if(!cmd.startsWith('potato-'))return false;
    if(scene.place?.id!==POTATO_PLOTS[index]?.id||scene.indoor||scene.trail)return true;
    const action=cmd.slice(7);
    const [revision,basketRevision]=String(id).split(':');
    const reply=workPotatoes(potatoes,farm,basket,index,action,Number(revision),Number(basketRevision),home);
    if(reply.ok){
      const gesture=action==='reserve'?'harvest':action;
      if(['plant','harvest','water','hill'].includes(gesture))scene.quickWork?.({kind:'potato',action:gesture,id:index});
      changed('potato',gesture);
    }
    hint(reply.message);refresh();return true;
  }
  return {render,handle};
}
