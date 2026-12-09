const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const liquids=new Set(['water','sprinkle','mist','rinse']);
const tilling=new Set(['drain','loosen','clean']);
export function toolGesture(tool){
  if(!tool)return null;
  if(tool.settings)return 'height';
  if(liquids.has(tool.id))return 'pour';
  if(tilling.has(tool.id)||tool.id==='removePests')return 'stroke';
  return 'tap';
}
export function toolPartHint(tool){
  if(tool?.id==='loosen')return '흙 표면';
  if(tilling.has(tool?.id))return '흙';
  if(tool?.id==='removePests')return '잎이나 해충';
  if(tool?.id==='pruneSick')return '병든 잎이나 줄기';
  return '';
}
export function acceptsToolHit(tool,hit){
  if(!tool||!hit?.site)return false;
  if(tool.id==='loosen')return hit.part==='soil'&&(!hit.soilLayer||hit.soilLayer==='surface');
  if(tilling.has(tool.id))return hit.part==='soil';
  if(tool.id==='removePests')return hit.part==='pest'||hit.part==='leaf';
  if(tool.id==='pruneSick')return hit.organ!=='calyx'&&['leaf','pest','stem'].includes(hit.part);
  return true;
}
export function gestureHint(tool,unit='포기'){
  const mode=toolGesture(tool);
  if(mode==='pour')return '짧게 눌러 적용 · 길게 눌러 양 조절';
  if(mode==='height')return unit+' 위에서 위아래로 끌어 설치 단계 조절';
  if(mode==='stroke')return toolPartHint(tool)+' 위를 쓸어 작업량 조절';
  return tool?.id==='pruneSick'?'정리할 잎이나 줄기를 누르세요.':tool.label+' · 선택한 '+unit+'를 누르세요.';
}
export function boxBetween(x1,y1,x2,y2){
  return {left:Math.min(x1,x2),top:Math.min(y1,y2),width:Math.abs(x2-x1),height:Math.abs(y2-y1)};
}
export function dragDose(press,y,doses,stageHeight){
  if(press.kind==='height'){
    const origin=doses.findIndex(choice=>choice.value===press.initialDose);
    const step=clamp(stageHeight*.12,24,48);
    return doses[clamp(origin+Math.round((press.y-y)/step),0,doses.length-1)];
  }
  const interval=clamp(stageHeight*.1,22,40);
  return doses[clamp(Math.floor(press.travel/interval),0,doses.length-1)];
}

// Return activates a native button on keydown. If the dialog closes then,
// the same held key can click the world button that just regained focus.
export function guardClosingKey(dialog,doc,win,options){
  let held='',closing='';
  const code=e=>e.code||e.key;
  const controls=new Set(['Enter','NumpadEnter','Space','Escape']);
  const capture={...options,capture:true};
  dialog.addEventListener('keydown',e=>{if(controls.has(code(e)))held=code(e);},capture);
  doc.addEventListener('keydown',e=>{
    if(closing!==code(e))return;
    if(!e.repeat){closing='';return;}
    e.preventDefault();e.stopImmediatePropagation();
  },capture);
  doc.addEventListener('keyup',e=>{
    const key=code(e);if(held===key)held='';
    if(closing!==key)return;
    closing='';e.preventDefault();e.stopImmediatePropagation();
  },capture);
  win.addEventListener('blur',()=>{held='';closing='';},options);
  return ()=>{closing=held;held='';};
}

// Native controls need the same DOM node from press through their default
// click/change action. A touch scroll cancels the press without activating it.
export function bindCareControlHold(dialog,win,options,resume){
  const presses=new Map(),capture={...options,capture:true};
  const selector='button:active,summary:active,input:active,label:active,select:active'+
    (win.CSS.supports('selector(select:open)')?',select:open':'');
  function finish(id){if(presses.delete(id))resume();}
  dialog.addEventListener('pointerdown',e=>{
    const control=e.target.closest('button,summary,input,select,label');
    if(e.button===0&&control)presses.set(e.pointerId,{control});
  },capture);
  win.addEventListener('pointerup',e=>{
    const press=presses.get(e.pointerId);if(!press)return;
    // A native tap can deliver its click after pointerup.
    win.setTimeout(()=>{if(presses.get(e.pointerId)===press)finish(e.pointerId);},e.pointerType==='touch'?350:0);
  },capture);
  win.addEventListener('pointercancel',e=>finish(e.pointerId),capture);
  win.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&e.buttons===0)finish(e.pointerId);},capture);
  win.addEventListener('blur',()=>{presses.clear();resume();},options);
  dialog.addEventListener('click',e=>finish(e.pointerId),capture);
  for(const type of ['focusout','change','keyup'])dialog.addEventListener(type,resume,options);
  return {active:()=>presses.size>0||Boolean(dialog.querySelector(selector)),reset:()=>presses.clear()};
}

// The stage owns pointer capture, including pending gestures. A tool changes the
// simulation once on release. Pointer cancellation restores the armed amount.
export function bindCareStage(stage,handlers,ui,options){
  const pointers=new Map(),tip=stage.querySelector('.care-field-tip'),box=stage.querySelector('.care-drag-box');
  let press=null,pinch=null,timers=[],tipTimer=0,hoverFrame=0,hoverPoint=null;
  const hitAt=(x,y)=>handlers.hit?.(x,y)??null;
  const inStage=(x,y)=>{
    const r=stage.getBoundingClientRect();
    return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
  };
  function toolPreview(phase,hit){
    const {tool,dose,probe,probeCore,facing,waterSpot}=ui.state();
    if(probe)handlers.toolPreview?.({actionId:'measure',metricId:probe.id,dose:1,phase,hit,probeCore});
    else if(tool)handlers.toolPreview?.({actionId:tool.id,dose,phase,hit,...(tool.id==='screen'&&facing?{facing}:{}),...(tool.id==='sprinkle'&&waterSpot?{waterSpot}:{})});
  }
  function showTip(x,y,text){
    clearTimeout(tipTimer);
    const r=stage.getBoundingClientRect();tip.textContent=text;tip.hidden=false;
    const left=clamp(x-r.left-tip.offsetWidth/2,3,Math.max(3,r.width-tip.offsetWidth-3));
    const top=clamp(y-r.top-tip.offsetHeight-22,3,Math.max(3,r.height-tip.offsetHeight-3));
    tip.style.left=left+'px';tip.style.top=top+'px';
  }
  function stopTimers(restore=false){
    timers.forEach(clearTimeout);timers=[];
    if(restore&&press?.adjusting){ui.setDose(press.initialDose);press.adjusting=false;}
  }
  function cancel(restore=false){
    stopTimers(restore);toolPreview('clear',null);
    clearTimeout(tipTimer);cancelAnimationFrame(hoverFrame);hoverFrame=0;hoverPoint=null;
    tip.hidden=true;box.hidden=true;press=null;pinch=null;pointers.clear();
  }
  function doseAt(choice,x,y,hit){
    if(!choice)return;
    press.adjusting=true;ui.setDose(choice.value);
    const current=ui.state();
    toolPreview('press',hit);
    showTip(x,y,choice.label+(current.quote?.ok?' · 손을 떼면 적용':' · '+(current.quote?.message??'적용할 수 없음')));
  }
  function startHold(tool){
    const original=press;
    tool.doses.forEach((choice,i)=>timers.push(setTimeout(()=>{
      if(press!==original||press.moved||pinch||ui.state().tool?.id!==tool.id)return;
      doseAt(choice,press.x,press.y,press.hit);
    },400+i*570)));
  }
  function mark(site){
    if(!site||!press||press.op==='add'&&!ui.candidate(site))return;
    const selected=ui.owns(site);
    if(press.op==='add'&&selected||press.op==='remove'&&!selected)return;
    const key=handlers.key?.(site)??JSON.stringify(site);press.sites.set(key,site);
  }
  function brushAt(x,y,previous){
    if(!inStage(x,y)){tip.hidden=true;return;}
    if(press.shape==='box'){
      const extent=boxBetween(press.x,press.y,x,y),r=stage.getBoundingClientRect();
      Object.assign(box.style,{left:(extent.left-r.left)+'px',top:(extent.top-r.top)+'px',width:extent.width+'px',height:extent.height+'px'});
      box.hidden=false;press.sites.clear();
      for(const site of handlers.sitesInRect?.(extent)??[])mark(site);
    }else{
      const distance=previous?Math.hypot(x-previous.x,y-previous.y):0,steps=clamp(Math.ceil(distance/22),1,8);
      for(let i=1;i<=steps;i++){
        const px=previous?previous.x+(x-previous.x)*i/steps:x,py=previous?previous.y+(y-previous.y)*i/steps:y;
        const exact=hitAt(px,py)?.site;
        if(exact)mark(exact);else for(const site of handlers.sitesInRect?.({left:px-6,top:py-6,width:12,height:12})??[])mark(site);
      }
    }
    if(press.sites.size){
      const count=press.sites.size,room=ui.state().room;
      const hint=press.op==='add'&&count>room?'후보 '+count+'포기 · 최대 '+room+'포기 담기':count+'포기 '+(press.op==='add'?'담기':'빼기');
      showTip(x,y,hint);
    }
    else tip.hidden=true;
  }
  function fingerDistance(){
    const [a,b]=pointers.values();return b?Math.hypot(a.x-b.x,a.y-b.y):0;
  }
  function hover(x,y){
    if(!handlers.toolPreview&&!ui.aimAtGround)return;
    hoverPoint={x,y};
    if(hoverFrame)return;
    hoverFrame=requestAnimationFrame(()=>{
      hoverFrame=0;const pt=hoverPoint;hoverPoint=null;
      const {tool,probe,active,scopeOpen,pickingGround}=ui.state();if(!pt||!active||scopeOpen||press)return;
      if(pickingGround){ui.aimAtGround?.(pt.x,pt.y);return;}
      if(!tool&&!probe)return;
      const hit=hitAt(pt.x,pt.y),valid=probe?ui.probeHit(hit):acceptsToolHit(tool,hit)&&ui.owns(hit.site);
      toolPreview(valid?'hover':'clear',valid?hit:null);
    });
  }
  stage.addEventListener('pointerdown',e=>{
    const {active,busy,scopeOpen,brush,brushShape,tool,probe,dose,quote}=ui.state();
    if(!active||busy||e.button>0)return;
    if(scopeOpen){ui.dismissScope();return;}
    e.preventDefault();stage.focus({preventScroll:true});stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size>1){
      pinch=fingerDistance();stopTimers(true);toolPreview('clear',null);tip.hidden=true;box.hidden=true;
      if(press)press.moved=true;return;
    }
    clearTimeout(tipTimer);tip.hidden=true;
    const modifier=!ui.state().pickingGround&&(e.shiftKey||e.ctrlKey||e.metaKey);
    const op=brush??(!probe&&modifier&&handlers.sitesInRect?(e.shiftKey?'add':'remove'):null);
    const hit=(tool||probe)&&!modifier&&!brush?hitAt(e.clientX,e.clientY):null;
    const targetReady=tool&&hit&&ui.owns(hit.site)&&acceptsToolHit(tool,hit);
    press={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,modifier,op,shape:brush?brushShape:'box',sites:new Map(),
      kind:targetReady?toolGesture(tool):null,initialDose:dose,hit:targetReady?hit:null,adjusting:false,travel:0};
    if(brush){brushAt(e.clientX,e.clientY);return;}
    if(probe&&ui.probeHit(hit))toolPreview('press',hit);
    if(targetReady){
      toolPreview('press',hit);if(press.kind==='pour'&&quote?.ok)startHold(tool);
    }
  },options);
  stage.addEventListener('pointermove',e=>{
    const {active,scopeOpen,brush,tool,probe,pickingGround}=ui.state();if(!active||scopeOpen)return;
    const prior=pointers.get(e.pointerId),x=e.clientX,y=e.clientY;
    if(!prior){if((tool||probe||pickingGround)&&!brush&&e.pointerType!=='touch')hover(x,y);return;}
    const dx=x-prior.x,dy=y-prior.y;pointers.set(e.pointerId,{x,y});
    if(pointers.size>=2){
      const next=fingerDistance();
      const before=pinch;pinch=next;
      if(before>4&&next>4)handlers.zoom?.(clamp(before/next,.78,1.28));
      return;
    }
    if(!press||press.id!==e.pointerId||pinch!==null)return;
    const interactive=press.kind==='height'||press.kind==='stroke';
    if(Math.hypot(x-press.x,y-press.y)>(e.pointerType==='touch'?8:5)&&!press.moved){
      press.moved=true;
      if(!interactive){stopTimers(true);toolPreview('clear',null);tip.hidden=true;}
    }
    if(!press.moved)return;
    if(press.op){brushAt(x,y,prior);return;}
    if(!interactive){handlers.orbit?.(-dx*.006,-dy*.0048);return;}
    if(!inStage(x,y)){tip.hidden=true;return;}
    const hit=press.kind==='height'?press.hit:hitAt(x,y);
    if(!acceptsToolHit(tool,hit)||!ui.owns(hit.site)){showTip(x,y,toolPartHint(tool)+' 위에서 손을 떼세요.');return;}
    press.travel+=Math.hypot(dx,dy);
    doseAt(dragDose(press,y,tool.doses,stage.clientHeight),x,y,hit);
  },options);
  function end(e,canceled){
    if(!pointers.has(e.pointerId))return;
    const one=pointers.size===1,done=press,x=e.clientX,y=e.clientY,{tool,brush}=ui.state();
    pointers.delete(e.pointerId);
    if(!one){if(pinch!==null)press=null;return;}
    let accepted=!canceled&&pinch===null&&done?.id===e.pointerId&&inStage(x,y);
    let hit=null;
    if(accepted&&(!done.moved||done.adjusting)){
      hit=done.kind==='height'&&done.adjusting?done.hit:hitAt(x,y);
      if(done.adjusting&&(!tool||!acceptsToolHit(tool,hit)||!ui.owns(hit.site)))accepted=false;
    }
    stopTimers(!accepted);tip.hidden=true;box.hidden=true;press=null;pinch=null;
    if(!accepted){toolPreview('clear',null);return;}
    if(brush||done.op&&done.moved){
      if(!done.moved){
        const site=hit?.site??hitAt(x,y)?.site;
        if(site&&(done.op==='remove'||ui.candidate(site))&&(done.op==='add')!==ui.owns(site))done.sites.set(handlers.key?.(site)??JSON.stringify(site),site);
      }
      if(done.sites.size)ui.applyBrush(done.op,[...done.sites.values()]);
      else ui.announce(done.op==='add'?'담을 포기가 보이는 곳을 골라 주세요.':'뺄 포기가 보이는 곳을 골라 주세요.');
    }else if(!done.moved||done.adjusting){
      toolPreview('release',hit);ui.pick(hit,done.modifier,x,y);
    }
  }
  stage.addEventListener('pointerup',e=>end(e,false),options);
  stage.addEventListener('pointercancel',e=>end(e,true),options);
  stage.addEventListener('lostpointercapture',e=>end(e,true),options);
  stage.addEventListener('pointerleave',()=>{
    if(!press){hoverPoint=null;toolPreview('clear',null);}
  },options);
  stage.addEventListener('contextmenu',e=>e.preventDefault(),options);
  stage.addEventListener('wheel',e=>{
    const {active,scopeOpen}=ui.state();if(!active||scopeOpen)return;
    e.preventDefault();
    const px=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1);
    handlers.zoom?.(Math.exp(clamp(px*.0018,-.32,.32)));
  },{...options,passive:false});
  return {cancel,get pressed(){return Boolean(press);},showReading(x,y,text){
    showTip(x,y,text);tipTimer=setTimeout(()=>{tip.hidden=true;},3200);
  }};
}
