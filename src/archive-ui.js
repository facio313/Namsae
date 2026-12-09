import {specimenImage} from './specimen-image.js';
import {REGIONS,CROPS,getConditions,varietyAvailable} from './farm.js';
import {seedLending,borrowSeed,returnSeed,loanCanReturn} from './seed-lending.js';
import {archiveTotal,offersFor,donateSeed,withdrawSeeds,STAGES,stageOf,noteKey} from './seed-archive.js';

export function archivePanel(archive,farm,journal){
  let mode='collection',region=farm.regionId;
  function tabs(){
    return `<div class="tabs archive-tabs">${[['collection','보전 씨앗'],['lending','씨앗 빌리기'],['notes','관찰장']].map(([id,title])=>`<button data-cmd="archive-mode" aria-pressed="${mode===id}" class="${mode===id?'active':''}" data-id="${id}">${title}</button>`).join('')}</div>`;
  }
  function regionPicker(){
    return `<div class="tabs archive-regions">${Object.values(REGIONS).map(r=>`<button data-cmd="archive-region" aria-pressed="${region===r.id}" data-id="${r.id}" class="${region===r.id?'active':''}">${r.name.replace(' 정원','')}</button>`).join('')}</div>`;
  }
  function book(){
    const notes=Object.values(archive.observations).filter(n=>n.regionId===region)
      .sort((a,b)=>b.day-a.day||b.hour-a.hour||b.minute-a.minute);
    return `<p>관찰 렌즈로 기록한 품종과 성장 단계입니다.</p>`+
      (notes.length?notes.map(n=>{
        const crop=CROPS[n.cropId],v=crop.varieties[n.varietyId];
        return `<article class="entry"><img class="note-pic" src="${specimenImage(crop.id,v.id)}" alt=""><div class="entry-body"><strong>${v.name} · ${STAGES[stageOf(n.growth)]}</strong><small>${n.day}일째 ${String(n.hour).padStart(2,'0')}:${String(n.minute).padStart(2,'0')} · ${n.b+1}번 재배상자</small><small>성장 ${Math.round(n.growth*100)}% · 수분 ${Math.round(n.moisture*100)}%</small></div><button class="chip" data-cmd="archive-observe" data-id="${noteKey(n)}">3D 표본 열기</button></article>`;
      }).join(''):'<div class="specimen"><p>이 지역에 남긴 관찰이 아직 없습니다. 재배상자의 한 포기를 살펴보고 ‘관찰 렌즈’에서 기록을 남겨 보세요.</p></div>');
  }
  function lending(offers,active){
    const book=seedLending(archive);
    if(!book)return '<p>이 대출 기록을 작성한 버전의 남새에서 열어 주세요.</p>';
    const loan=book.active,ticket=region+':'+book.revision;
    const walk=region===farm.regionId&&!active?'<button class="action alt" data-cmd="visit-seed-lending">이 정원 종자 선반으로 걷기</button>':'';
    const returns=Object.entries(book.returns).filter(([key])=>key.startsWith(region+'/')).map(([key,day])=>{
      const [,crop,variety]=key.split('/');
      return '<li>'+CROPS[crop].varieties[variety].name+' · '+day+'일차에 반납</li>';
    });
    const history=returns.length?'<details><summary>돌려준 씨앗 '+returns.length+'종</summary><ul>'+returns.join('')+'</ul></details>':'';
    if(loan){
      const name=CROPS[loan.crop].varieties[loan.variety].name,here=loan.region===region&&active;
      const grown=journal.harvests[loan.region][loan.crop][loan.variety]>loan.harvests;
      const hold=here&&!grown&&farm.seeds[loan.crop]>0?'<button class="action" data-cmd="equip-loaned-seed" data-id="'+ticket+'">'+name+' 씨앗 들기</button>':'';
      const returnButton=here&&grown?'<button class="action" data-cmd="archive-return" data-id="'+ticket+'" '+(loanCanReturn(loan,farm,journal)?'':'disabled')+'>수확한 씨 한 알 돌려주기</button>':'';
      const giveBack=here&&!grown?'<button class="action alt" data-cmd="archive-give-back" data-id="'+ticket+'" '+(farm.seeds[loan.crop]>0?'':'disabled')+'>씨 한 알 돌려주고 대출 끝내기</button>':'';
      return '<div class="specimen"><h3>빌린 씨앗 · '+name+'</h3><p>'+REGIONS[loan.region].name+'에서 '+loan.day+'일차에 빌렸어요. '+
        (grown?'같은 품종을 수확했어요. 빌린 정원에 씨 한 알을 돌려주면 보전 품종에 기록됩니다.':'빌린 정원에서 '+name+'을 수확해 보세요. 반납 기한은 없어요.')+
        '</p>'+hold+returnButton+giveBack+(loan.region===region?walk:'')+'</div>'+history;
    }
    const candidates=offers.filter(o=>!o.day&&varietyAvailable(farm,o.cropId,o.varietyId));
    const cards=candidates.map(o=>'<article class="archive-sample"><img alt="" width="52" height="52" src="'+specimenImage(o.cropId,o.varietyId)+'"><div><strong>'+o.name+'</strong><small>씨앗 한 알</small></div>'+
      (active?'<button class="chip" data-cmd="archive-borrow" data-id="'+ticket+':'+o.key+'">빌리기</button>':'')+'</article>').join('');
    return '<h3>'+REGIONS[region].name+' 씨앗 대출</h3><p>아직 보전하지 않은 품종 한 가지를 골라 씨 한 알을 무료로 빌려요. 이 정원에서 같은 품종을 수확하고 씨 한 알을 돌려주면 보전 씨앗이 됩니다.</p>'+
      (cards?'<div class="archive-grid">'+cards+'</div>':'<p>지금 빌릴 수 있는 품종을 모두 보전했어요.</p>')+walk+history;
  }
  function render(atCottage){
    const here=region===farm.regionId,active=atCottage&&here;
    const day=getConditions(farm).day,claimed=archive.gardens[region].lastWithdrawal>=day;
    const offers=offersFor(archive,farm,journal,region);
    const total=archiveTotal(archive,region),loan=seedLending(archive)?.active;
    return '<section class="seed-archive-sheet">'+tabs()+regionPicker()+(mode==='notes'?book():mode==='lending'?lending(offers,active):`<div class="archive-summary"><div><h3>${REGIONS[region].name} 종자 보관소</h3><p>이곳에서 키워 수확한 품종의 씨앗 한 알을 오두막에 기증합니다.</p></div><strong>${total}<small> / 6</small></strong></div>
      <div class="archive-grid">${offers.map(o=>{
        let desc=o.day?o.day+'일째 보전':o.grown?'수확 기록 있음':'이 정원에서 수확 필요';
        let button='';
        if(active && o.day)button=`<button class="chip" data-cmd="archive-withdraw" data-id="${o.key}" ${claimed?'disabled':''}>${claimed?'오늘 수령 완료':'씨앗 2알 받기'}</button>`;
        if(active && !o.day&&loan?.region===region&&o.cropId===loan.crop&&o.varietyId===loan.variety)button='<button class="chip" data-cmd="archive-mode" data-id="lending">빌린 씨앗 보기</button>';
        else if(active && !o.day)button=`<button class="chip" data-cmd="archive-donate" data-id="${o.key}" ${o.canDonate?'':'disabled'}>한 알 기증</button>`;
        return `<article class="archive-sample ${o.day?'donated':''}"><img alt="" width="52" height="52" src="${specimenImage(o.cropId,o.varietyId)}"><div>
          <strong>${o.name}</strong><small>${desc}</small></div>${button}</article>`;
      }).join('')}</div><p class="sub">보전한 품종 중 한 가지를 골라 하루 한 번씩 씨앗을 받을 수 있어요.</p>${total===6?'<div class="specimen"><strong>이 정원의 여섯 품종을 모두 보전했습니다.</strong><p>이제 재배상자를 살펴보고 보전 온실을 설치할 수 있어요.</p></div>':''}${here&&!atCottage?'<button class="action archive-walk" data-cmd="walk-landmark" data-id="cottage">오두막으로 걷기</button>':''}`)+'</section>';
  }
  function handle(cmd,id,ctx){
    if(!cmd.startsWith('archive-'))return false;
    if(cmd==='archive-observe'&&mode==='notes'){
      const n=archive.observations[id];
      if(n?.regionId===region)ctx.observe(n);
      return true;
    }
    if(cmd==='archive-mode'){if(['notes','collection','lending'].includes(id))mode=id;}
    else if(cmd==='archive-region'){if(Object.hasOwn(REGIONS,id))region=id;}
    else if(ctx.atCottage&&region===farm.regionId){
      let result;
      if(mode==='lending'&&['archive-borrow','archive-return','archive-give-back'].includes(cmd)){
        const [r,revision,key]=(id??'').split(':'),[crop,variety]=(key??'').split('/');
        if(r===region)result=cmd==='archive-borrow'?borrowSeed(archive,farm,journal,r,crop,variety,Number(revision)):
          returnSeed(archive,farm,journal,r,Number(revision),cmd==='archive-return');
      }else{
        const [crop,variety]=(id??'').split('/');
        result=cmd==='archive-donate'?donateSeed(archive,farm,journal,crop,variety):cmd==='archive-withdraw'?withdrawSeeds(archive,farm,crop,variety):null;
      }
      if(result){if(result.ok)ctx.changed();ctx.hint(result.message);}
    }
    ctx.refresh();return true;
  }
  return {render,handle,focus(r,m='collection'){region=r;mode=m;}};
}
