import {REGIONS} from './garden-weather.js';
import {specimenImage} from './specimen-image.js';
import {BASIL,basilWindowView,tendWindowBasil} from './window-basil.js';

const percent=value=>Math.round(value*100)+'%';
const place=id=>REGIONS[id].name.replace(/ 정원$/,'');
function button(cmd,id,label,disabled=false){
  return '<button type="button" class="action alt" data-cmd="'+cmd+'" data-id="'+id+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
}
export function windowBasilPanel({windowBasil,farm,basket}){
  function render(){
    const view=basilWindowView(windowBasil,farm);
    if(view.locked)return '<p>이 바질 창가의 저장 기록을 읽을 수 없어요.</p>';
    const token=view.regionId+'/'+view.revision+'/',rooted=view.cutting?.rooted;
    const buttons=(cmd,slot,label,disabled)=>button('basil-'+cmd,token+slot,label,disabled);
    const pick=basket.mode==='store'?'잎 한 묶음 바구니에 담기':'잎 한 묶음 판매 · '+BASIL.varieties.standard.unitValue+'동전';
    const hydro=view.hydro,options=BASIL.hydro;
    const cards=view.slots.map((p,slot)=>{
      const name=(slot+1)+'번 토분';
      if(!p){
        const buy=buttons('buy',slot,'모종 구입해 심기 · '+BASIL.seedlingPrice+'동전',farm.coins<BASIL.seedlingPrice);
        const move=rooted?buttons('transplant',slot,'병에서 꺼내 심기'):'';
        return '<article class="basil-pot" tabindex="-1" id="basil-pot-'+slot+'"><h3>'+name+' · 빈 흙자리</h3><div class="actions">'+move+buy+'</div></article>';
      }
      const origin=p.source==='gift'?place(p.originRegion)+'에서 온 나눔 모종':p.source==='cutting'?'이 창가에서 물꽂이한 포기':'모종원에서 온 포기';
      const dry=p.waterMl<=BASIL.dryMl,canPick=p.growth===1,canCut=p.growth>=BASIL.cutAt/100;
      const status=canPick?'잎을 딸 수 있어요':dry?'흙이 말라 생장을 쉬고 있어요':canCut?'물꽂이할 곁순이 자랐어요':'새 잎이 자라고 있어요';
      return '<article class="basil-pot" tabindex="-1" id="basil-pot-'+slot+'"><small>'+origin+'</small><h3>'+name+' · '+status+'</h3>'+
        '<div class="basil-reading"><span>새잎 생장 <strong>'+percent(p.growth)+'</strong></span><span>흙에 남은 물 <strong>'+p.waterMl+' mL</strong></span></div>'+
        '<div class="actions">'+buttons('water',slot,'물 주기 · '+(BASIL.potMl-p.waterMl)+' mL',p.waterMl===BASIL.potMl)+
        buttons('harvest',slot,pick,!canPick)+buttons('cut',slot,'곁순 하나 물꽂이',!canCut||!!view.cutting||!!hydro?.plant)+'</div></article>';
    }).join('');
    let jar;
    if(hydro?.plant){
      const {growth}=hydro.plant,waterLow=hydro.waterMl<=options.minWaterMl;
      const status=growth===1?'잎이 다 자랐어요.':waterLow?'수위가 낮아 생장이 멈췄어요. 물을 보충해 주세요.':
        hydro.feed===0?'양분을 모두 사용해 새잎이 쉬고 있어요. 양분을 보충해 주세요.':'뿌리가 물과 양분을 흡수해 새잎이 자라고 있어요.';
      jar='<h3>물재배 병</h3><p>'+status+'</p><div class="basil-reading"><span>새잎 <strong>'+percent(growth)+'</strong></span>'+
        '<span>남은 물 <strong>'+hydro.waterMl+' / '+options.maxWaterMl+' mL</strong></span><span>양분 <strong>'+percent(hydro.feed/options.maxFeed)+'</strong></span></div>'+
        '<div class="actions">'+buttons('hydro-harvest','jar',pick,growth<1)+buttons('hydro-water','jar','물 보충 · '+(options.maxWaterMl-hydro.waterMl)+' mL',hydro.waterMl===options.maxWaterMl)+
        buttons('hydro-feed','jar','양분 보충 · '+options.feedPrice+'동전',hydro.feed===options.maxFeed||farm.coins<options.feedPrice)+'</div>'+
        '<p>새 곁순을 꽂으려면 이 포기를 먼저 옮겨야 해요. 뚜껑을 풀어도 자란 잎과 뿌리는 남아요.</p>'+buttons('hydro-release','jar','뚜껑 풀고 이식·나눔 준비');
    }else{
      const note=view.cutting?(rooted?'흰 뿌리가 충분히 자랐어요. 토분에 심거나 친구에게 나누거나, 이 병에서 잎을 계속 기를 수 있어요.':
        '곁순의 뿌리가 자라고 있어요. 뿌리내림 '+percent(view.cutting.progress)+' · 앞으로 게임 시간 약 '+Math.ceil((1-view.cutting.progress)*BASIL.rootSeconds/10)+'시간. 창가를 닫고 정원에서 시간을 보내세요.'):
        '병이 비어 있어요. 새잎이 '+BASIL.cutAt+'% 자란 어미포기에서 곁순 하나를 잘라 꽂을 수 있어요.';
      jar='<h3>물꽂이 병</h3><p>'+note+'</p>';
      if(rooted){
        jar+='<p>물재배를 하면 뿌리를 물에 담근 채 잎을 여러 번 따요. 물은 무료로, 양분은 '+options.feedPrice+'동전으로 보충해요. 이 포기가 병을 쓰는 동안 새 곁순은 꽂을 수 없어요.</p>'+
          buttons('hydro-grow','jar',hydro?'보관한 뚜껑으로 물재배 시작':'물재배 뚜껑과 첫 양액 · '+options.lidPrice+'동전',!hydro&&farm.coins<options.lidPrice);
      }
    }
    return '<section class="basil-page"><header class="basil-header"><img alt="" src="'+specimenImage('basil')+'"><div><small>'+place(view.regionId)+' 오두막</small>'+
      '<h3>스위트바질</h3><p>아랫잎을 남기고 따면 같은 포기에서 다시 자라요. 곁순을 잘라 물꽂이하면 어미포기의 다음 수확은 늦어져요.</p></div></header>'+
      '<div class="basil-pots">'+cards+'</div><section class="basil-jar" tabindex="-1" id="basil-pot-jar">'+jar+
      ((view.cutting||hydro?.plant)?button('inspect-basil-jar','','병 가까이 보기'):'')+
      '<p>새잎이 100% 자란 포기는 나눔창에서 뿌리째 포장해 자리를 비울 수도 있어요.</p>'+button('open-seedling-post','','친구와 바질 나누기')+'</section>'+
      '<footer class="basil-bench"><span>창가 '+view.slots.length+' / 3자리 · 보유 '+farm.coins+'동전</span>'+
      (view.extensionPrice===null?'':buttons('extend',0,'화분 자리 늘리기 · '+view.extensionPrice+'동전',farm.coins<view.extensionPrice))+'</footer>'+button('specialty-cultivar','basil/standard','스위트바질 품종 도감 보기')+'</section>';
  }
  function act(cmd,id){
    const [actionRegion,revision,slot]=(id??'').split('/');
    if(actionRegion!==farm.regionId||!/^\d+$/.test(revision)||(slot!=='jar'&&!/^\d+$/.test(slot)))return {ok:false,message:'이 정원의 화분을 다시 골라 주세요.'};
    return tendWindowBasil(windowBasil,farm,basket,cmd.slice('basil-'.length),slot==='jar'?slot:Number(slot),Number(revision));
  }
  return {render,act};
}
