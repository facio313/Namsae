import {escapeText} from '../panel-text.js';
import {potSoilConditions as conditions,potNotePrefix,validPotEntry,potWaterBalance,readPotNotes} from './pot-note-store.js';

const dateLabel=new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const volume=n=>n.toLocaleString('ko-KR')+' mL';

function downloadNotes(contents,type,filename){
  const url=URL.createObjectURL(new Blob([contents],{type}));
  const link=document.createElement('a');link.href=url;link.download=filename;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}

function noteRow(note){
  const retained=potWaterBalance(note.poured,note.drained);
  const drainage=note.drained===null?'':' · 빠진 물 '+volume(note.drained);
  const balance=retained===null?'':' · 화분에 남은 물 약 '+volume(retained);
  return '<li><time datetime="'+new Date(note.at).toISOString()+'">'+dateLabel.format(note.at)+'</time>'+
    (note.pot?' <b>'+escapeText(note.pot)+'</b>':'')+'<p>속흙이 '+conditions[note.soil]+' · '+
    (note.poured?'준 물 '+volume(note.poured):'물주기 건너뜀')+drainage+balance+'</p><button class="bp-pot-delete" type="button" data-remove="'+escapeText(note.key)+'" aria-label="'+dateLabel.format(note.at)+' 관찰 삭제">삭제</button></li>';
}

export function renderPotNotebook(panel,plant,signal){
  panel.innerHTML=`<section class="bp-pot-notebook"><div><h2>내 ${plant.name} 화분</h2>
    <p>${plant.care}</p><p>손가락으로 흙 안쪽을 만져 보고 화분을 들어 보세요. 지난번 물을 주고 배수가 끝났을 때보다 가벼워졌나요?</p>
    <form class="bp-pot-form">
      <label class="bp-pot-field">화분 이름 (선택)<input name="pot" maxlength="40" list="bp-pot-names" placeholder="예) 부엌 창가"></label>
      <datalist id="bp-pot-names"></datalist>
      <small data-last-water aria-live="polite" hidden></small>
      <fieldset><legend>오늘 만져 본 속흙</legend>${Object.entries(conditions).map(([id,label])=>`<label><input type="radio" name="soil" value="${id}" required> ${label}</label>`).join('')}</fieldset>
      <p data-soil-hint aria-live="polite"></p>
      <label class="bp-pot-field">실제로 준 물 (mL)<input name="poured" type="number" min="0" step="1" inputmode="numeric" required placeholder="건너뛰었다면 0"></label>
      <details><summary>배수량도 기록하기</summary>
        <label class="bp-pot-field">밑으로 빠진 물 (mL)<input name="drained" type="number" min="0" step="1" inputmode="numeric" placeholder="쟀을 때만 입력"></label>
      </details>
      <button type="submit" class="bp-primary">오늘 관찰 저장</button><p role="status" aria-live="polite" data-pot-status></p>
    </form></div>
    <aside><h3>지난 관찰</h3><small>이 브라우저에 저장됩니다.</small><div data-pot-list></div>
    <details class="bp-pot-source" data-transfer><summary>다른 기기와 관찰 합치기</summary>
      <p>함께 돌보는 사람에게 이 식물의 기록 파일을 건네세요. 받은 사람은 같은 식물의 ‘내 화분’에서 파일을 열 수 있어요.</p>
      <button class="bp-outline" type="button" data-backup>합치기용 파일 내려받기</button>
      <button class="bp-outline" type="button" data-open-backup>받은 기록 파일 열기</button>
      <input type="file" accept=".json,application/json" hidden aria-label="받은 화분 기록 파일">
      <p role="status" aria-live="polite" data-transfer-status></p></details>
    <details class="bp-pot-source"><summary>물의 양을 읽는 법</summary><p>배수구가 있는 화분에 물을 주었다면, 배수가 끝난 뒤 받침의 물을 재고 비우세요. 준 양에서 빠진 양을 빼면 이번에 화분에 남은 물을 어림할 수 있어요. 같은 화분의 기록을 비교해 보세요.</p>
    <a href="https://www.pubs.ext.vt.edu/content/pubs_ext_vt_edu/en/SPES/SPES-128/SPES-128.html" target="_blank" rel="noreferrer">버지니아공대의 화분 배수량 측정법</a></details></aside></section>`;
  const form=panel.querySelector('form'),list=panel.querySelector('[data-pot-list]'),hint=panel.querySelector('[data-soil-hint]'),status=form.querySelector('[role=status]');
  const transfer=panel.querySelector('[data-transfer]'),transferStatus=transfer.querySelector('[data-transfer-status]');
  const backup=transfer.querySelector('[data-backup]'),fileInput=transfer.querySelector('input');
  const potNames=form.querySelector('datalist'),lastWater=form.querySelector('[data-last-water]');
  const lastWaterByPot=new Map();
  let visible=5;
  function showLastWater(){
    const name=form.pot.value.trim(),note=lastWaterByPot.get(name);
    lastWater.hidden=!note;
    lastWater.textContent=note?name+'에 마지막으로 물을 준 기록 · '+dateLabel.format(note.at)+' · 준 물 '+volume(note.poured)+
      (note.drained===null?'':' · 빠진 물 '+volume(note.drained)):'';
  }
  form.pot.addEventListener('input',showLastWater);
  function refresh(restoreName=false){
    try{
      const {entries,unreadable}=readPotNotes(localStorage,plant.id);
      backup.disabled=!entries.length;
      const names=new Set();
      lastWaterByPot.clear();
      for(const note of entries){
        const name=note.pot.trim();
        names.add(name);
        if(name&&note.poured>0&&!lastWaterByPot.has(name))lastWaterByPot.set(name,note);
      }
      potNames.replaceChildren(...Array.from(names).filter(Boolean).map(name=>new Option(name,name)));
      if(restoreName&&names.size===1)form.pot.value=names.values().next().value;
      showLastWater();
      list.innerHTML=(entries.length?'<ol>'+entries.slice(0,visible).map(noteRow).join('')+'</ol>':'<p>첫 관찰을 남겨 보세요.</p>')+
        (entries.length>visible?'<button type="button" class="bp-outline" data-more>이전 관찰 더 보기</button>':'')+
        (entries.length?'<button type="button" class="bp-outline" data-export>관찰 기록 내려받기</button>':'')+
        (unreadable?'<p>읽을 수 없는 기록 '+unreadable+'건이 있어요.</p>':'');
    }catch{
      backup.disabled=true;potNames.replaceChildren();lastWaterByPot.clear();showLastWater();
      list.textContent='브라우저 저장공간에서 관찰을 읽을 수 없어요.';
    }
  }
  let pendingRefresh;
  window.addEventListener('storage',({key})=>{
    if(pendingRefresh||(key!==null&&!key.startsWith(potNotePrefix(plant.id))))return;
    // An imported notebook emits one storage event per observation in other tabs.
    pendingRefresh=setTimeout(()=>{pendingRefresh=undefined;refresh();},80);
  },{signal});
  signal.addEventListener('abort',()=>clearTimeout(pendingRefresh),{once:true});
  list.addEventListener('click',e=>{
    if(e.target.closest('[data-more]')){visible+=5;refresh();return;}
    const key=e.target.closest('[data-remove]')?.dataset.remove;
    if(key&&key.startsWith(potNotePrefix(plant.id))&&window.confirm('선택한 화분 관찰 한 건을 지울까요?')){
      try{localStorage.removeItem(key);status.textContent='관찰 한 건을 지웠어요.';refresh();}
      catch{status.textContent='관찰을 지우지 못했어요. 브라우저 저장공간을 확인해 주세요.';}
    }
    if(e.target.closest('[data-export]')){
      try{
        const {entries}=readPotNotes(localStorage,plant.id);
        const lines=entries.map(n=>[dateLabel.format(n.at),n.pot,n.soil&&'속흙이 '+conditions[n.soil],
          n.poured?'준 물 '+volume(n.poured):'물주기 건너뜀',n.drained===null?'':'배수 '+volume(n.drained)].filter(Boolean).join(' · '));
        downloadNotes(plant.name+' 화분 관찰\n\n'+lines.join('\n'),'text/plain;charset=utf-8',plant.name+'-화분-관찰.txt');
      }catch{status.textContent='관찰 기록을 내려받지 못했어요.';}
    }
  });
  backup.addEventListener('click',async()=>{
    try{
      const {exportPotNotes}=await import('./pot-note-transfer.js');
      if(signal.aborted)return;
      downloadNotes(exportPotNotes(localStorage,plant.id),'application/json',plant.name+'-화분-기록.json');
    }catch(error){transferStatus.textContent=error.message||'기록 파일을 만들지 못했어요.';}
  });
  transfer.querySelector('[data-open-backup]').addEventListener('click',()=>fileInput.click());
  fileInput.addEventListener('change',async()=>{
    const file=fileInput.files?.[0];if(!file)return;
    try{
      const {mergePotNotes,POT_NOTES_MAX_BYTES}=await import('./pot-note-transfer.js');
      if(file.size>POT_NOTES_MAX_BYTES){transferStatus.textContent='1 MiB 이하의 화분 기록 파일을 골라 주세요.';return;}
      const contents=await file.text();if(signal.aborted)return;
      const merge=()=>signal.aborted?null:mergePotNotes(localStorage,plant.id,contents);
      const result=navigator.locks?await navigator.locks.request(potNotePrefix(plant.id)+'import',merge):merge();
      if(!result||signal.aborted)return;
      const {added,duplicate,conflicts,remaining}=result;
      const counts=['새로 추가한 관찰 '+added+'건'];
      if(duplicate)counts.push('이미 있는 관찰 '+duplicate+'건');
      if(conflicts)counts.push('기존 기록과 내용이 달라 보류한 관찰 '+conflicts+'건');
      if(remaining)counts.push('저장하지 못한 관찰 '+remaining+'건. 저장공간을 확인한 뒤 같은 파일을 다시 열어 주세요.');
      transferStatus.textContent=counts.join(' · ');refresh();
    }catch(error){transferStatus.textContent=error.message||'이 파일의 관찰을 읽지 못했어요.';}
    finally{fileInput.value='';}
  });
  form.addEventListener('change',e=>{
    if(e.target.name!=='soil')return;
    const dry=e.target.value==='dry';
    hint.textContent=dry?'이 식물에 물이 필요하면 흙에 천천히 주고 배수구를 확인하세요.':'오늘은 물을 쉬고 다음 관찰 때 속흙을 다시 확인해 보세요.';
    if(!form.poured.value&&!dry)form.poured.value='0';
    else if(form.poured.value==='0'&&dry)form.poured.value='';
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    const note={at:Date.now(),pot:form.pot.value.trim(),soil:form.soil.value,poured:form.poured.valueAsNumber,
      drained:form.drained.value===''?null:form.drained.valueAsNumber};
    if(!validPotEntry(note)){status.textContent='물의 양은 0 이상의 정수 mL로 적어 주세요.';return;}
    try{
      // A key per observation also preserves simultaneous entries from different tabs.
      const bytes=crypto.getRandomValues(new Uint32Array(2));
      localStorage.setItem(potNotePrefix(plant.id)+note.at+'.'+bytes.join('-'),JSON.stringify(note));
    }catch{status.textContent='저장하지 못했어요. 브라우저 저장공간을 확인한 뒤 다시 눌러 주세요.';return;}
    form.reset();form.pot.value=note.pot;hint.textContent='';
    status.textContent='오늘 관찰을 저장했어요.';refresh();
  });
  refresh(true);
}
