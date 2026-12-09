import {REGIONS} from './farm.js';
import {basilWindowView,firstBasilHarvests} from './window-basil.js';
import {basilHarvestPng,describeBasilHarvest} from './seedling-harvest-card.js';
import {MAX_PARCEL_BYTES,packBasil,packPottedBasil,parcelFor,parcelIssue,postLocked,readSeedlingParcel,receiveBasil} from './seedling-post.js';

export function seedlingPostPanel(context){
  const {farm,scene,windowBasil:basil,seedlingPost:post}=context;
  let draft=null,selected=null,pendingPot=null,fileRequest=0;
  let selectedCard=null,cachedCard=null;
  const cardKey=r=>[r.regionId,r.slot,r.edition??1].join(':');
  function newsSection(harvests){
    if(!harvests.length)return '';
    const options=harvests.map(r=>{
      const key=cardKey(r);
      return '<option value="'+key+'" '+(key===selectedCard?'selected':'')+'>'+REGIONS[r.regionId].name+' · '+(r.slot+1)+'번 토분 · '+r.day+'일차 · '+(r.edition??1)+'번째 소식 ('+REGIONS[r.originRegion].name+')</option>';
    }).join('');
    return '<section data-post-news><h3>첫 수확 소식</h3>'+
      (harvests.length>1?'<label>소식을 전할 포기 <select data-post-news-choice>'+options+'</select></label>':'')+
      '<p data-post-news-caption></p><img data-post-news-picture alt="" width="380" height="210" hidden>'+
      '<span data-post-news-status role="status"></span><a class="action alt" data-post-news-file hidden>첫 수확 카드 PNG 내려받기</a></section>';
  }
  async function mount(body){
    const section=body.querySelector('[data-post-news]');if(!section)return;
    const records=firstBasilHarvests(basil);
    const choice=section.querySelector('select'),picture=section.querySelector('img'),
      link=section.querySelector('a'),status=section.querySelector('[data-post-news-status]');
    async function show(){
      const r=records.find(record=>cardKey(record)===choice?.value)??records[0];
      if(!r)return;
      selectedCard=cardKey(r);
      const {from,where,when}=describeBasilHarvest(r);
      section.querySelector('[data-post-news-caption]').textContent=from+'에서 받은 바질 · '+where+' · '+when;
      picture.hidden=true;link.hidden=true;link.removeAttribute('href');status.textContent='카드를 그리고 있어요.';
      // Only one prepared image stays in memory. A download link works on the user's own tap.
      const key=[cardKey(r),r.originRegion,r.day].join(':');
      if(cachedCard?.key!==key)cachedCard={key,png:basilHarvestPng(r)};
      const pending=cachedCard;
      try{
        const png=await pending.png;
        if(!section.isConnected||selectedCard!==cardKey(r))return;
        picture.src=png;picture.hidden=false;link.href=png;
        link.download='남새-바질-첫수확-'+REGIONS[r.regionId].name+'-'+(r.slot+1)+'번-'+r.day+'일차'+(r.edition?'-'+r.edition+'번째':'')+'.png';
        link.hidden=false;status.textContent='카드를 내려받아 모종을 건넨 친구에게 보내세요.';
      }catch{
        if(cachedCard===pending)cachedCard=null;
        if(section.isConnected&&selectedCard===cardKey(r))status.textContent='카드를 그리지 못했어요. 나눔창을 다시 열어 주세요.';
      }
    }
    choice?.addEventListener('change',()=>void show());
    await show();
  }
  const onsite=()=>scene.building==='cottage'&&scene.place?.id==='cottage-basil';
  const view=()=>basilWindowView(basil,farm);
  function reset(){draft=null;pendingPot=null;selectedCard=null;fileRequest++;}
  function pottedChoices(win,ticket){
    const pots=win.slots.flatMap((plant,slot)=>plant?.growth===1?[{plant,slot}]:[]);
    if(!pots.length)return win.slots.some(Boolean)?'<p>토분에서 키운 포기는 새잎 생장 100%에 뿌리째 나눌 수 있어요.</p>':'';
    const chosen=pots.find(({slot})=>pendingPot===ticket+':'+slot);
    if(chosen){
      const label=REGIONS[win.regionId].name+' 창가 '+(chosen.slot+1)+'번 토분';
      const origin=chosen.plant.source==='gift'?REGIONS[chosen.plant.originRegion].name+'에서 받은 모종':chosen.plant.source==='cutting'?'이 창가에서 물꽂이한 모종':'모종원에서 산 모종';
      return '<div class="post-preview" role="group" aria-label="모주 포장 확인"><strong>'+label+'의 바질을 보낼까요?</strong>'+
        '<p>'+origin+'이에요. 아랫잎과 뿌리를 남겨 포장하면 모주 전체가 떠나고 '+(chosen.slot+1)+'번 토분이 비어요.</p>'+
        '<div class="actions"><button type="button" class="action alt" data-cmd="post-keep" data-id="'+pendingPot+'">이 토분에 남겨 두기</button>'+
        '<button type="button" class="action" data-cmd="post-pot-confirm" data-id="'+pendingPot+'">'+(chosen.slot+1)+'번 모주를 봉투에 담기</button></div></div>';
    }
    return '<div><p>키운 포기를 뿌리째 나누면 그 토분에 다른 모종을 심을 수 있어요.</p><div class="actions">'+
      pots.map(({slot})=>'<button type="button" class="action alt" data-cmd="post-pot" data-id="'+ticket+':'+slot+'">'+(slot+1)+'번 포기를 나눔 모종으로 포장</button>').join('')+'</div></div>';
  }
  function render(){
    const win=view(),ticket=farm.regionId+':'+win.revision;
    if(postLocked(post)||win.locked)return '<p>이 나눔 기록을 작성한 버전의 남새에서 열어 주세요.</p>';
    if(!onsite())return '<p>바질이 있는 오두막 창가에서 봉투를 열어 주세요.</p>';
    const recent=post.outgoing.length;
    const chosen=selected??recent;
    const downloads=recent?`<div class="actions">${recent>1?
      '<label>포장한 봉투 <select data-post-outgoing>'+post.outgoing.map((p,i)=>'<option value="'+(i+1)+'" '+(i+1===chosen?'selected':'')+'>'+(i+1)+'호 · '+REGIONS[p.originRegion].name+' · '+p.day+'일차</option>').reverse().join('')+'</select></label>':''}
      <button class="action alt" data-cmd="post-download" data-id="${chosen}">${chosen}호 봉투 내려받기</button></div>`:'';
    const note=win.hydro?.plant?'병 속 바질을 나누려면 창가에서 먼저 물재배 뚜껑을 풀어 주세요.':win.cutting?.rooted?'병에 있는 모종 한 포기를 포장합니다. 모주는 창가에서 계속 자라요.':
      '창가에서 곁순을 잘라 물꽂이하고 뿌리가 내리면 봉투에 담을 수 있어요.';
    let preview='';
    if(draft){
      const issue=parcelIssue(post,draft),empty=win.slots.flatMap((p,i)=>p?[]:[i]);
      preview='<div class="post-preview"><strong>'+REGIONS[draft.originRegion].name+'에서 온 스위트바질</strong><p>'+
        (issue||('보낸 정원의 '+draft.day+'일차에 포장한 한 포기예요. '+(empty.length?'심을 빈 화분을 고르세요.':'빈 화분이 필요해요. 새잎이 100% 자란 포기를 뿌리째 나누면 그 자리에 심을 수 있어요.')))+'</p>'+
        (issue?'':empty.map(i=>'<button class="action" data-cmd="post-plant" data-id="'+ticket+':'+i+':'+fileRequest+'">'+(i+1)+'번 화분에 심기</button>').join(''))+'</div>';
    }
    return `<article class="seedling-post"><section><h3>친구에게 줄 모종</h3><p>${note}</p>
      <button class="action" data-cmd="post-pack" data-id="${ticket}" ${win.cutting?.rooted?'':'disabled'}>병에서 한 포기 꺼내 포장하기</button>
      ${pottedChoices(win,ticket)}${downloads}${recent?'<small>내려받은 봉투 파일을 친구에게 건네세요. 같은 봉투는 각 정원에서 한 번씩 심을 수 있어요.</small>':''}</section>
      <section><h3>친구에게 받은 모종</h3><p>모종 봉투 파일을 열면 보낸 정원과 심을 자리를 확인할 수 있어요.</p>
      <label class="action alt file-label">받은 봉투 열기<input type="file" data-post-file accept=".json,application/json" aria-label="받은 모종 봉투 파일"></label>${preview}</section>${newsSection(firstBasilHarvests(basil))}</article>`;
  }
  async function readFile(field,active,refresh){
    const file=field.files?.[0];field.value='';
    if(!file)return;
    const token=++fileRequest;draft=null;
    let result;
    try{result=file.size>MAX_PARCEL_BYTES?{ok:false,message:'모종 봉투 파일은 2 KiB까지 열 수 있어요.'}:readSeedlingParcel(await file.text());}
    catch{result={ok:false,message:'선택한 봉투 파일을 읽을 수 없어요.'};}
    if(token!==fileRequest||!active()||!onsite())return;
    if(result.ok)draft=result.parcel;
    else context.hint(result.message);
    refresh();
  }
  function choose(field,refresh){
    const n=Number(field.value);
    if(parcelFor(post,n)){selected=n;refresh();}
  }
  function focusPost(cmd,id){
    const el=globalThis.document?.querySelector?.('.seedling-post [data-cmd="'+cmd+'"][data-id="'+id+'"]');
    el?.focus();
  }
  function handle(cmd,id,refresh){
    if(!cmd.startsWith('post-'))return false;
    if(!onsite())return true;
    const [region,rev,slot,file]=(id??'').split(':');
    if(cmd==='post-download'){
      const parcel=parcelFor(post,Number(id));if(!parcel)return true;
      const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(parcel)],{type:'application/json'}));
      a.href=url;a.download='남새-바질-모종-'+parcel.number+'호.json';a.click();
      setTimeout(()=>URL.revokeObjectURL(url),2000);return true;
    }
    let res;
    if(cmd==='post-pot'){
      const win=view();
      if(!win.locked&&!postLocked(post)&&region===win.regionId&&id===win.regionId+':'+win.revision+':'+Number(slot)&&win.slots[Number(slot)]?.growth===1){
        pendingPot=id;refresh();focusPost('post-keep',id);
      }
      return true;
    }
    if(cmd==='post-keep'){
      if(pendingPot&&id===pendingPot){pendingPot=null;refresh();focusPost('post-pot',id);}
      return true;
    }
    if(cmd==='post-pot-confirm'){
      if(!pendingPot||id!==pendingPot)return true;
      pendingPot=null;
      res=packPottedBasil(post,basil,farm,region,Number(slot),Number(rev));
      if(res.ok)selected=res.number;
    }else if(cmd==='post-pack'){
      res=packBasil(post,basil,farm,region,Number(rev));
      if(res.ok)selected=res.number;
    }
    if(cmd==='post-plant'&&draft&&file===String(fileRequest)){
      res=receiveBasil(post,basil,farm,draft,region,Number(slot),Number(rev));
      if(res.ok)reset();
    }
    if(res?.ok)context.changed();
    if(res){
      refresh();context.hint(res.message);
      if(res.ok&&res.number)focusPost('post-download',res.number);
    }
    return true;
  }
  return {render,mount,readFile,choose,reset,handle};
}
