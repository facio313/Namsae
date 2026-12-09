import './save-register.css';
import {createSaveSlot,SAVE_KEY,MAX_SAVE_BYTES,parseGameFile,exportGame} from './save-game.js';
import SaveWorker from './save-worker.js?worker&inline';
import {REGIONS,getConditions} from './farm.js';
import springHarvest from './gardens/spring-harvest.json' with {type:'json'};

export const slot=createSaveSlot({makeWorker:()=>new SaveWorker()});
export let initialSave;
export function openGarden(){
  const opening=slot.openAfterDeparture();
  function play(save){initialSave=save;return import('./main.js');}
  return opening instanceof Promise?opening.then(play):play(opening);
}
export function setupSaveUI(snapshot,notify,redraw){
  // Load the writer between startup tasks so the first photo or field action can use it immediately.
  const warmWriter=()=>{if(!document.hidden)slot.warmWriter();};
  if(window.requestIdleCallback)window.requestIdleCallback(warmWriter);
  else requestAnimationFrame(()=>setTimeout(warmWriter,0));
  let stopped=false,status=initialSave,proposal=null,proposalText='',notified='';
  const springPhotos=springHarvest.extensions.photoAlbum.entries;
  const springCover=springPhotos[0].image;
  let returnControl='';
  const confirmButtons='<div class="actions"><button class="action" data-cmd="import-confirm">이 정원 열기</button><button class="action alt" data-cmd="import-cancel">취소</button></div>';
  function showProposal(result,text,selector){
    proposal=result;proposalText=text;returnControl=selector;redraw();
    document.querySelector('#panel .save-preview-title')?.focus();
  }
  function cancelProposal(){
    proposal=null;proposalText='';redraw();
    if(returnControl)document.querySelector('#panel '+returnControl)?.focus();
    returnControl='';
  }
  function harvestPreview(){
    const pictures=[
      [springPhotos.find(photo=>photo.ratio==='4:5'&&!photo.showAvatar),'이슬골 텃밭의 익은 작물'],
      [springPhotos.find(photo=>photo.pose.focus?.kind==='gardener'),'숲속의 정원사'],
      [springPhotos.find(photo=>photo.site.regionId==='highland'),'구름재 고원의 돌길']
    ];
    return `<article class="save-preview">
      <h3 class="save-preview-title" tabindex="-1">봄 수확 정원</h3>
      <figure class="save-photos">${pictures.map(([photo,alt])=>`<img src="${photo.image}" alt="${alt}">`).join('')}</figure>
      <p>세 지역의 밭 72칸과 다랑논 두 곳이 익은 이슬골의 봄 아침입니다. 사진일지에는 다시 찾아갈 수 있는 네 촬영 자리가 있습니다.</p>
      <p class="save-note">지금 가꾸던 정원은 ‘가져오기 직전의 정원’에 보관합니다.</p>${confirmButtons}</article>`;
  }
  function remember(result){
    status=result;
    if(result.ok)notified='';
    else if(result.status!==notified){notified=result.status;notify(result.message);}
    return result;
  }
  // Keep a failed initial load protected. A later rejected snapshot or quota
  // failure can be retried using the next live garden and the same checked head.
  function canSave(){return !stopped&&initialSave.ok&&status.status!=='conflict';}
  async function saveIfAvailable(write){
    if(!canSave())return status;
    return remember(await write());
  }
  let hiddenSave,exitPhoto;
  function save({immediate=document.hidden}={}){
    if(immediate){const photo=exitPhoto||slot.finishPhoto();if(photo){exitPhoto=photo;return photo;}}
    const saving=saveIfAvailable(()=>slot.save(snapshot(),{immediate}));
    if(immediate&&document.hidden){
      const attempt={done:false};hiddenSave=attempt;
      void saving.then(result=>{attempt.done=result.ok;});
    }
    return saving;
  }
  function savePhoto(read,attach){
    return slot.stageSave(read,async write=>{
      const added=attach();
      if(!added.ok)return added;
      const written=await saveIfAvailable(write);
      return written.ok?added:{ok:true,needsExport:true,message:'이 탭의 사진일지에 담았어요. '+written.message};
    },{immediate:document.hidden});
  }
  function reload(){stopped=true;location.reload();}
  function gardenStamp(farm){
    const when=getConditions(farm),picked=Object.values(farm.harvests).reduce((a,b)=>a+b,0);
    return `<p class="save-place">${REGIONS[farm.regionId].name} · ${when.year}년차 ${when.season} ${when.seasonDay}일</p>
      <dl class="save-counts"><div><dt>누적 수확</dt><dd>${picked.toLocaleString('ko-KR')}주</dd></div><div><dt>보유 동전</dt><dd>${farm.coins.toLocaleString('ko-KR')}개</dd></div></dl>`;
  }
  function html(farm){
    if(proposal?.harvest)return harvestPreview();
    if(proposal?.data?.farm)return `<article class="save-preview"><h3 class="save-preview-title" tabindex="-1">가져올 정원</h3>
      ${gardenStamp(proposal.data.farm)}<p class="save-note">이 파일을 열면 지금 가꾸던 정원은 ‘가져오기 직전의 정원’에 보관합니다.</p>${confirmButtons}</article>`;
    return `<div class="save-register-shell"><div class="save-register"><section class="save-ledger"><h3>현재 정원</h3>${gardenStamp(farm)}
      <p class="save-state">${status.status==='empty'?'첫 작업을 마치면 이 브라우저에 자동으로 저장합니다.':status.message}</p>
      <div class="save-section"><h4>정원 파일</h4><p>작물, 정원사의 위치, 일지와 사진을 JSON 파일 하나에 담습니다.</p>
      <div class="actions"><button class="action" data-cmd="export-file">내보내기</button><label class="action alt file-label">파일 선택<input type="file" data-save-file accept="application/json,.json" aria-label="정원 파일 선택"></label></div></div>
      ${slot.hasBeforeImport()?'<div class="save-section"><h4>가져오기 직전의 정원</h4><button class="action alt" data-cmd="restore-backup">다시 열기</button></div>':''}
      ${status.status==='conflict'?'<div class="save-section"><h4>다른 탭의 기록</h4><p>이 탭의 진행을 보관하려면 먼저 파일로 내보내세요.</p><button class="action alt" data-cmd="reload-file">저장된 정원 열기</button></div>':''}
      </section><section class="save-spring"><img src="${springCover}" alt="이슬골의 나무 재배상자에서 자란 토마토와 완두"><div>
      <h3>봄 수확 정원</h3><p>수확철을 맞은 세 지역의 밭과 다랑논을 거닐어 보세요.</p><button class="action alt" data-cmd="preview-harvest">정원 둘러보기</button>
      </div></section></div></div>`;
  }
  async function command(cmd){
    if(cmd==='preview-harvest'){
      const text=JSON.stringify(springHarvest),result=parseGameFile(text);
      if(!result.ok){notify(result.message);return;}
      showProposal({...result,harvest:true},text,'[data-cmd="preview-harvest"]');return;
    }
    if(cmd==='export-file'){
      const result=exportGame(snapshot());if(!result.ok){notify(result.message);return;}
      const url=URL.createObjectURL(new Blob([result.text],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='남새-정원-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
      notify('정원 파일을 내보냈어요.');return;
    }
    if(cmd==='reload-file'){reload();return;}
    if(cmd==='import-cancel'){cancelProposal();return;}
    if(cmd==='restore-backup'){
      const entry=slot.readBeforeImport();if(!entry.data){notify(entry.message);return;}
      showProposal(entry,entry.text,'[data-cmd="restore-backup"]');return;
    }
    if(cmd==='import-confirm'&&proposal){
      stopped=true;const result=await slot.importFile(proposalText,snapshot());
      if(result.ok)reload();
      else{stopped=false;remember(result);proposal=null;redraw();}
    }
  }
  document.addEventListener('change',async e=>{
    if(!e.target.matches('[data-save-file]'))return;
    const file=e.target.files[0];if(!file)return;
    e.target.value='';
    if(file.size>MAX_SAVE_BYTES){notify('정원 파일은 1 MiB까지 열 수 있어요.');return;}
    try{
      const text=await file.text(),result=parseGameFile(text);
      if(!result.ok){notify(result.message);return;}
      showProposal(result,text,'[data-save-file]');
    }catch{notify('선택한 파일을 읽을 수 없어요.');}
  });
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){hiddenSave=undefined;exitPhoto=undefined;}});
  window.addEventListener('pagehide',()=>{
    if(!canSave()||hiddenSave?.done)return;
    exitPhoto??=slot.finishPhoto();
    if(!exitPhoto)slot.stageDeparture(snapshot());
  });
  window.addEventListener('pageshow',e=>{if(e.persisted){hiddenSave=undefined;exitPhoto=undefined;slot.resumePage();}});
  window.addEventListener('storage',e=>{
    if(e.key===SAVE_KEY || e.key===null){const check=slot.check();if(check.status==='conflict'){remember(check);redraw();}}
  });
  return {save,savePhoto,html,command,backStep:()=>proposal?{cmd:'import-cancel',label:'저장 화면으로 돌아가기'}:null,initialNotice(){if(initialSave.status==='recovered'||!initialSave.ok)notify(initialSave.message);}};
}
