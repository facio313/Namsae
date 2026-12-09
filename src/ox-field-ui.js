import {CROPS,SEEDS_PER_PACKET} from './farm.js';
import {OX_LAND_PRICE,OX_HAND_STROKES,OX_ROW_PLANTS,oxFieldView,workOxField} from './ox-field.js';
import {specimenImage} from './specimen-image.js';

const button=(cmd,id,label,off=false)=>'<button type="button" class="action alt" data-cmd="ox-'+cmd+'" data-id="'+id+'"'+(off?' disabled':'')+'>'+label+'</button>';
const carrot=CROPS.carrot;
export function oxFieldPanel({farm,basket,oxField:state,scene,home}){
  function render(){
    const v=oxFieldView(state),token=v.revision;
    if(v.locked)return '<p>이 경작지를 기록한 판의 남새에서 열어 주세요.</p>';
    if(!v.owned){
      const owed=Math.max(0,OX_LAND_PRICE-farm.coins);
      return '<p>구름재 남쪽 고원에 있는 당근밭 세 고랑이에요. 땅을 산 뒤에는 한 고랑을 세 구간씩 직접 갈거나, 빈 고랑을 모아 이웃 일소에게 맡길 수 있어요.</p>'+
        '<div class="entry"><div class="entry-body"><strong>세 고랑의 땅 · '+OX_LAND_PRICE+'동전</strong><small>보유 '+farm.coins+'동전'+(owed?' · '+owed+'동전 더 필요':'')+'</small></div>'+
        button('buy',token,'경작지 매입',!!owed)+'</div>';
    }
    function rowCard(r,i){
      const ticket=token+'/'+i;
      let status,actions;
      if(r.crop){
        const label=carrot.varieties[r.crop.varietyId].name;
        status=label+' 세 포기 · 생장 '+r.progress+'% · 흙 수분 '+r.moisture+'%';
        const pick=basket.mode==='store'?'세 뿌리 바구니에 담기':'세 뿌리 판매 · '+(3*carrot.varieties[r.crop.varietyId].value)+'동전';
        actions=(r.readyToHarvest?button('harvest',ticket,pick):button('water',ticket,'고랑에 물 주기',r.moisture===100))+
          '<button type="button" class="book-text-link" data-cmd="furrow-cultivar" data-id="'+i+'">'+label+' 도감</button>';
      }else if(r.ready){
        status='밭갈이를 마친 흙 · 파종 가능';
        actions=['standard','early'].map(id=>button('sow',ticket+'/'+id,carrot.varieties[id].name+' 세 알 심기',farm.seeds.carrot<OX_ROW_PLANTS)).join('');
      }else if(r.queued){
        status=v.job.row===i&&!v.job.turning?'일소가 이 고랑을 갈고 있어요.':'일소 작업 순서를 기다리고 있어요.';actions='';
      }else{
        status=r.worked?'손으로 간 구간 '+r.worked+' / '+OX_HAND_STROKES:'갈지 않은 맨흙';
        actions=button('hand',ticket,(r.worked+1)+'번째 구간 손으로 갈기 · 무료');
      }
      return '<article class="basil-pot" id="ox-row-'+i+'" tabindex="-1"><h3>'+(i+1)+'번 고랑</h3><p>'+status+'</p><div class="actions">'+actions+'</div></article>';
    }
    const job=v.job,service=job?'<p>'+job.targets.map(i=>i+1).join('·')+'번 고랑 의뢰 중 · '+job.done+' / '+job.targets.length+'고랑 완료 · 게임 시간 약 '+Math.ceil(job.remaining/10)+'시간 남음</p>'+
      '<div class="actions">'+button('watch',token,'정원에서 밭갈이 보기')+button('cancel',token,'남은 작업 취소 · '+job.refund+'동전 돌려받기')+'</div>':
      '<p>이웃이 일소와 쟁기를 데려와 갈지 않은 고랑을 차례로 갈아요. 두 고랑부터 맡길 수 있고, 한 고랑에 1동전이에요.</p>'+
      button('hire',token,v.bare.length>=2?'빈 '+v.bare.length+'고랑 의뢰 · '+v.hirePrice+'동전':'일소에 의뢰하기',v.bare.length<2||farm.coins<v.hirePrice);
    return '<section class="basil-page"><header class="basil-header"><img alt="" src="'+specimenImage('carrot')+'"><div><h3>구름재 당근밭</h3><p>갈아 놓은 고랑마다 당근 씨앗 세 알을 심어요. 캐낸 자리에는 다음 파종 전에 흙을 다시 일궈 주세요.</p></div></header>'+
      '<div class="basil-pots">'+v.rows.map(rowCard).join('')+'</div><section class="basil-jar"><h3>이웃 일소와 밭갈이</h3>'+service+'</section>'+
      '<footer class="basil-bench"><span>보유 '+farm.coins+'동전 · 당근 씨앗 '+farm.seeds.carrot+'알</span>'+button('seed-pack',token,'씨앗 '+SEEDS_PER_PACKET+'알 구입 · '+carrot.price+'동전',farm.coins<carrot.price)+'</footer></section>';
  }
  function handle(cmd,id,{changed,refresh,hint,close}){
    if(!cmd.startsWith('ox-'))return false;
    if(scene.indoor||scene.trail||scene.place?.id!=='oxField'||farm.regionId!=='highland')return true;
    if(cmd==='ox-watch'){close();scene.watchOxWork?.();return true;}
    const [rev,row,variety]=(id??'').split('/');
    if(!/^\d+$/.test(rev)||row!==undefined&&!/^[0-2]$/.test(row))return true;
    const action=cmd.slice(3),res=workOxField(state,farm,basket,action,Number(row),Number(rev),variety,home);
    if(res.ok){
      if(['water','sow','harvest','hand'].includes(action))scene.quickWork?.({kind:'ox-field',action,row:Number(row)});
      changed('ox-field',action==='sow'?'plant':action==='hand'?'harvest':action);
    }
    if(res.ok&&action==='hire'){close();scene.watchOxWork?.();}else refresh();
    hint(res.message);return true;
  }
  return {render,handle};
}
