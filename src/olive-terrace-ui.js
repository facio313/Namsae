import {oliveProfile} from './botanical/olive-profile.js';
import {OLIVE,OLIVE_LAND_PRICE,OLIVE_YIELD,oliveView,workOliveTerrace} from './olive-terrace.js';
import {OLIVE_PLOT} from './olive-terrace-layout.js';
import {specimenImage} from './specimen-image.js';

const stages={land:'해풍 드는 빈 부지',rest:'새 꽃눈',flowers:'연한 크림색 꽃',green:'청과를 딸 때',ripe:'완숙과를 딸 때'};
const button=(label,action,id,disabled=false)=>'<button class="action" type="button" data-cmd="olive-'+action+'" data-id="'+id+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
const prices=Object.fromEntries(Object.entries(OLIVE.varieties).map(([id,lot])=>[id,OLIVE_YIELD*lot.unitValue]));
export function oliveTerracePanel({oliveTerrace:state,farm,basket,scene}){
  function render(){
    const v=oliveView(state,farm),stage=v.stage;
    if(v.locked)return '<p>이 올리브밭을 저장한 판에서 기록을 열어 주세요.</p>';
    if(farm.regionId!=='coast')return '<p>파도곶 밀감 과수원 동쪽의 해풍 올리브밭으로 걸어가세요.</p>';
    const harvest=stage==='green'||stage==='ripe',store=basket.mode==='store';
    const text=stage==='land'?'낮은 돌을 둘러 놓은 한 그루 자리예요. 땅과 함께 결실할 나이가 된 미션올리브를 들일 수 있어요.':
      stage==='green'?'지금 따면 이 가지에서 바로 다음 꽃눈이 자라요. '+v.remaining+'초 더 익히면 같은 열매가 진한 자주색으로 물들어요.':
      stage==='ripe'?'열매가 진한 자주색으로 물들었어요. 따면 다음 결실을 시작해요.':
      v.dormant?'겨울 동안 새 꽃눈은 쉬어요. 봄이 오면 이 자리에서 이어서 자라요.':
      (stage==='flowers'?'잎겨드랑이에 꽃이 모였어요.':'나무가 가느다란 가지에 새 꽃눈을 내고 있어요.')+' 청과까지 생장 시간 '+v.remaining+'초예요.';
    let actions='';
    if(stage==='land')actions=button('부지와 결실묘 매입 · '+OLIVE_LAND_PRICE+'동전','buy',state.revision,farm.coins<OLIVE_LAND_PRICE);
    else if(harvest){
      const label=stage==='green'?'청과':'완숙과';
      actions=button(label+' '+OLIVE_YIELD+'개 '+(store?'바구니에 담기':'가공장에 납품 · '+prices[stage]+'동전'),'pick-'+stage,state.revision)+
        '<button type="button" class="action alt" data-cmd="basket-mode" data-id="'+(store?'sell':'store')+'">수확 방법을 '+(store?'바로 판매로':'바구니에 담기로')+' 바꾸기</button>';
    }else if(v.canWater)actions=button('마른 겉흙에 물주기','water',state.revision);
    const art=specimenImage('olive-'+(harvest?stage:'standard'));
    return '<section class="specimen"><div class="entry"><img src="'+art+'" width="88" height="88" alt="미션올리브 가지와 열매"><div class="entry-body"><h3>'+(v.dormant?'겨울을 나는 꽃눈':stages[stage])+'</h3><small>미션올리브 · '+oliveProfile.latin+'</small></div></div><p>'+text+'</p>'+
      '<div class="actions">'+actions+'</div></section><div class="entry"><div class="entry-body"><strong>가공장 납품가</strong><small>청과 '+OLIVE_YIELD+'개 '+prices.green+'동전 · 완숙과 '+OLIVE_YIELD+'개 '+prices.ripe+'동전</small>'+
      '<small>보유 '+farm.coins+'동전'+(state.owned?' · 지금까지 청과 '+state.harvests.green+'개, 완숙과 '+state.harvests.ripe+'개 수확':'')+'</small></div></div>'+
      '<details class="specimen"><summary>잎과 재배지 살펴보기</summary><p>'+oliveProfile.look+' '+oliveProfile.care+'</p></details>'+
      '<div class="actions"><button type="button" class="action alt" data-cmd="specialty-cultivar" data-id="olive/standard">미션올리브 품종 도감 보기</button></div>';
  }
  function handle(cmd,id,{changed,refresh,hint}){
    if(!cmd.startsWith('olive-'))return false;
    if(scene.place?.id!==OLIVE_PLOT.id||scene.indoor||scene.trail)return true;
    const action=cmd.slice(6),reply=workOliveTerrace(state,farm,basket,action,Number(id));
    if(reply.ok){
      const gesture=action==='buy'?'plant':action==='water'?'water':'harvest';
      scene.quickWork?.({kind:'olive',action:gesture});changed('olive',gesture);
    }
    hint(reply.message);refresh();return true;
  }
  return {render,handle};
}
