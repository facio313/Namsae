import assert from 'node:assert/strict';
import * as nodeModule from 'node:module';
import test from 'node:test';

// Exercise the album's real page transitions in Node, which does not load the browser stylesheet.
function stylesheetStub(url,context,next){
  if(url.endsWith('/photo-album-ui.css'))return {format:'module',source:'',shortCircuit:true};
  return next(url,context);
}
if(nodeModule.registerHooks)nodeModule.registerHooks({load:stylesheetStub});
else nodeModule.register('data:text/javascript,'+encodeURIComponent('export const load='+stylesheetStub));
const {photoAlbumPanel}=await import('../src/photo-album-ui.js');

async function openComparison(t){
  const bounds={left:20,width:200},captures=new Set(),events=[];
  const frame={getBoundingClientRect:()=>bounds,setPointerCapture:id=>captures.add(id),
    hasPointerCapture:id=>captures.has(id),releasePointerCapture:id=>captures.delete(id),
    style:{setProperty(_,v){frame.cut=v;}}};
  const range={value:'50',focus(){this.focused=true;},setAttribute(_,v){this.valueText=v;},
    dispatchEvent(event){events.push(event.type);if(event.type==='input')this.oninput();}};
  const previous=globalThis.document;
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
  globalThis.document={querySelector:selector=>({'.gp-split-frame':frame,'.gp-split-range':range})[selector]??null};
  const photo={site:{kind:'garden',regionId:'meadow'},day:1,year:1,seasonId:'spring',seasonDay:1,
    hour:9,minute:0,ratio:'1:1',width:200,height:200,image:'',weatherId:'clear',temperature:15};
  const entries=[{...photo,id:1},{...photo,id:2,hour:12}];
  const album=photoAlbumPanel({photoAlbum:{entries,revision:1},canRevisitPhoto:()=>({ok:true})});
  let markup='';
  async function show(command){
    album.handle('garden-photo-'+command,command==='second'?2:1,{render(){markup=album.render();}});
    await Promise.resolve();
  }
  album.selectPhoto(1);await show('pick');await show('second');await show('layer');
  const send=(type,x,y=70,extra={})=>frame['on'+type]({clientX:x,clientY:y,button:0,pointerId:1,isPrimary:true,target:{closest:()=>null},...extra});
  return {range,frame,bounds,captures,events,send,album,show,markup:()=>markup};
}

test('horizontal photo drags, native slider input and both ends share the same comparison and accessible value',async t=>{
  const {range,frame,events,send,show,markup}=await openComparison(t);
  send('pointerdown',120);send('pointermove',170);send('pointermove',80,70,{pointerId:2});
  assert.equal(range.value,'75');assert.equal(frame.cut,'75%');assert.equal(range.valueText,'먼저 찍은 사진 75%, 나중 사진 25%');
  send('pointerup',400);assert.equal(range.value,'100');assert.deepEqual(events,['input','input','change']);
  send('pointerdown',210,70,{target:{closest:()=>true}});send('pointermove',205);send('pointerup',205);
  assert.equal(range.value,'98','grabbing a handle tucked inside the image edge does not jump');
  send('pointerdown',30);send('pointermove',-300);send('pointerup',-300);assert.equal(range.value,'0');
  range.value='63';range.dispatchEvent(new Event('input'));assert.equal(frame.cut,'63%');
  await show('spread');await show('layer');assert.match(markup(),/--photo-cut:63%/);assert.match(markup(),/먼저 찍은 사진 63%, 나중 사진 37%/);
});

test('tapping sets the cut but scrolling, cancellation, navigation and rotation cannot leave a dragging photo',async t=>{
  const {range,bounds,captures,events,send,album,show}=await openComparison(t);
  send('pointerdown',180);send('pointermove',182,93);send('pointerup',190,140);
  assert.equal(range.value,'50');assert.equal(range.focused,undefined);assert.equal(captures.size,0);
  send('pointerdown',30,70,{button:2});send('pointerdown',30,70,{isPrimary:false});assert.equal(captures.size,0);
  send('pointerdown',180);send('pointerup',180);assert.equal(range.value,'80');
  send('pointerdown',180);send('pointercancel',180);send('pointerup',30);assert.equal(range.value,'80');
  send('pointerdown',180);send('pointermove',100);bounds.width=400;send('pointermove',300);send('pointerup',300);
  assert.equal(range.value,'40');assert.equal(captures.size,0);
  send('pointerdown',80);send('pointermove',100);await show('spread');assert.equal(captures.size,0);
  await show('layer');send('pointerdown',100);album.reset();assert.equal(captures.size,0);
  assert.ok(events.includes('change'));
});
