import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readStick, createPadReader, menuDirection } from '../src/gamepad-input.js';
import { spatialChoice,createPadMenu } from '../src/gamepad-menu.js';

const device = (index = 0, id = 'standard controller') => ({
  index, id, mapping: 'standard', timestamp: 0, axes: [0,0,0,0], buttons: Array(17).fill(0),
});

test('a radial deadzone rejects drift and preserves direction and analogue strength', () => {
  assert.deepEqual(readStick([.12, -.12], 0), [0, 0]);
  assert.deepEqual(readStick([null, NaN], 0), [0, 0]);
  const [x, y] = readStick([1, -1], 0);
  assert.ok(Math.abs(Math.hypot(x,y) - 1) < 1e-10 && x === -y);
  assert.ok(Math.abs(readStick([.59,0],0)[0] - .5) < 1e-10);
});

test('only fresh input claims ownership and a held button produces one edge', () => {
  const r = createPadReader(), a = device(), b = device(1);
  assert.equal(r.poll([a,b]), null);
  a.axes[0] = .85;
  assert.equal(r.poll([a,b]).index, 0);
  b.buttons[0] = 1;
  assert.equal(r.poll([a,b]).pressed, 1);
  assert.equal(r.poll([a,b]).index, 1);
  assert.equal(r.poll([a,b]).pressed, 0);
  a.axes[0] = .55;
  assert.equal(r.poll([a,b]).index, 1);
  a.axes[0] = 1;
  assert.equal(r.poll([a,b]).index, 0);
});

test('a reconnected slot waits for neutral before starting an action', () => {
  const r = createPadReader(), a = device(); a.buttons[0] = 1;
  assert.equal(r.poll([a]).pressed, 1);
  assert.equal(r.poll([]), null);
  a.axes[1] = -.9;
  assert.equal(r.poll([a]), null);
  a.buttons[0] = 0;
  assert.equal(r.poll([a]), null);
  a.axes[1] = 0;
  assert.equal(r.poll([a]), null);
  a.buttons[2] = 1;
  assert.equal(r.poll([a]).pressed, 4);
  const b = device(0, 'replacement'); b.buttons[3] = 1;
  assert.equal(r.poll([b]), null);
  b.buttons[3] = 0; r.poll([b]);
  b.buttons[0] = 1;
  assert.equal(r.poll([b]).pressed, 1);
});

test('suspend or keyboard use consumes the previous held sample', () => {
  const r = createPadReader(), a = device(); a.buttons[4] = 1;
  r.poll([a]); r.reset();
  assert.equal(r.poll([a]), null);
  assert.equal(r.poll([a]), null);
  a.buttons[4] = 0; r.poll([a]); a.buttons[4] = 1;
  assert.equal(r.poll([a]).pressed, 1 << 4);
});

test('standard, conventional, and unsupported gamepad mappings', () => {
  const r = createPadReader(), a = device(); a.buttons[0] = 1;
  a.mapping = 'xr-standard'; assert.equal(r.poll([a]), null);
  a.mapping = ''; assert.equal(r.poll([a]).pressed, 1);
});

test('menus choose neighboring cells on the requested axis and accept either d-pad or thumbstick', () => {
  const box = (x,y,w=80) => ({left:x,right:x+w,top:y,bottom:y+40});
  const rects = [box(15,0),box(100,0),box(15,55),box(100,55),box(190,25)];
  assert.equal(spatialChoice(rects,0,'down'),2);
  assert.equal(spatialChoice(rects,2,'right'),3);
  assert.equal(spatialChoice(rects,3,'up'),1);
  assert.equal(spatialChoice(rects,0,'left'),-1);
  assert.equal(menuDirection({buttons:1 << 12,axes:[1,0]}),'up');
  assert.equal(menuDirection({buttons:0,axes:[-.7,.14]}),'left');
  assert.equal(menuDirection({buttons:0,axes:[.1,.2]}),null);
});

test('the standard D-pad follows the same column and row in a nine-place soil map', () => {
  const cells=Array.from({length:9},(_,i)=>{
    const left=24+(i%3)*91,top=108+Math.floor(i/3)*47;
    return {left,right:left+88,top,bottom:top+44};
  });
  const adjacent=(i,button)=>spatialChoice(cells,i,menuDirection({buttons:1<<button,axes:[0,0]}));
  for(let i=0;i<9;i++){
    if(i>=3)assert.equal(adjacent(i,12),i-3);
    if(i<6)assert.equal(adjacent(i,13),i+3);
    if(i%3>0)assert.equal(adjacent(i,14),i-1);
    if(i%3<2)assert.equal(adjacent(i,15),i+1);
  }
});


test('controller back follows the open notebook chapter while the menu shortcut still closes the whole sheet',()=>{
  const menu=createPadMenu({});
  const actions=[];
  let nested=true;
  const dialog={id:'panel',querySelector(selector){
    if(selector.includes('fieldbook-back'))return nested?{click:()=>actions.push('previous')}:null;
    return {click:()=>actions.push('close')};
  }};
  menu.back(dialog,true);
  menu.back(dialog,false);
  nested=false;menu.back(dialog,true);
  assert.deepEqual(actions,['previous','close','close']);
});
