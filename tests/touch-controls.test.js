import test from 'node:test';
import assert from 'node:assert/strict';
import {bindTouchControls} from '../src/touch-controls.js';

function surface(){
  const handlers=new Map();
  return {
    addEventListener(type,handler){
      if(!handlers.has(type))handlers.set(type,[]);
      handlers.get(type).push(handler);
    },
    emit(type,detail={}){
      const event={type,target:this,clientX:20,clientY:20,pointerType:'touch',timeStamp:10,
        preventDefault(){this.prevented=true;},stopImmediatePropagation(){this.stopped=true;},...detail};
      for(const callback of handlers.get(type)??[]){callback(event);if(event.stopped)break;}
      return event;
    },
    setPointerCapture(){},focus(){},
  };
}

test('a second thumb can tap one HUD action while the first moves, and a canceled tap or modal cannot leak into the world',t=>{
  const hud=surface(),canvas=surface(),pad=surface(),win=surface(),doc=surface();
  const originalWindow=globalThis.window,originalDocument=globalThis.document;
  t.after(()=>{
    if(originalWindow===undefined)delete globalThis.window;else globalThis.window=originalWindow;
    if(originalDocument===undefined)delete globalThis.document;else globalThis.document=originalDocument;
  });
  globalThis.window=win;globalThis.document=doc;win.screen={orientation:surface()};
  pad.closest=()=>hud;pad.firstElementChild={style:{}};pad.getBoundingClientRect=()=>({left:0,top:0,width:80,height:80});
  let clicks=0,allowed=true;
  const action={closest:()=>action,contains:node=>node===action,click(){clicks++;}};
  doc.elementFromPoint=()=>action;
  const moves=[];
  const input=bindTouchControls(canvas,pad,{enabled:()=>allowed,move:(x,y)=>moves.push([x,y]),orbit(){},tap(){},zoom(){}});
  const left={pointerId:1,isPrimary:true,clientX:60,clientY:40};
  const right={target:action,pointerId:2,isPrimary:false};
  pad.emit('pointerdown',left);
  assert.ok(moves.at(-1)[0]>.6);
  hud.emit('pointerdown',right);hud.emit('pointerup',right);
  assert.equal(clicks,1);
  assert.ok(moves.at(-1)[0]>.6);
  assert.ok(hud.emit('click',{...right,isTrusted:true,detail:1,timeStamp:12}).prevented);
  hud.emit('pointerdown',right);hud.emit('pointermove',{...right,clientX:55});hud.emit('pointerup',right);
  assert.equal(clicks,1);
  hud.emit('pointerdown',right);hud.emit('pointercancel',right);hud.emit('pointerup',right);
  assert.equal(clicks,1);
  hud.emit('pointerdown',right);allowed=false;input.reset();hud.emit('pointerup',right);
  assert.equal(clicks,1);assert.deepEqual(moves.at(-1),[0,0]);assert.equal(pad.firstElementChild.style.transform,'');
  allowed=true;
  hud.emit('pointerdown',{...right,isPrimary:true});hud.emit('pointerup',{...right,isPrimary:true});
  assert.equal(clicks,1,'the primary finger keeps its normal native click');
});
