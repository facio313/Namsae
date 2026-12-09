import assert from 'node:assert/strict';
import test from 'node:test';
import {drawRegionalStations,fitRegionalMap,regionalStationAt} from '../src/regional-map-labels.js';

test('a touch on a printed station name walks to its dot even on a scaled, bordered field map',()=>{
  const canvas={width:510,height:450,clientWidth:255,clientHeight:225,clientLeft:1,clientTop:1,getBoundingClientRect:()=>({left:16,top:92})};
  const printed=[];
  const pen={
    save(){},restore(){},beginPath(){},arc(){},fill(){},stroke(){},fillRect(){},
    measureText(label){return {width:label.length*18};},
    fillText(label,x,y){printed.push({label,x,y});}
  };
  const net={id:'isle-net'};
  drawRegionalStations(canvas,pen,[{station:net,x:320,y:160,label:'안개 그물'}],false,'#faf7ea','#394936');
  const [label]=printed;
  function touch(x,y){return {clientX:17+x/2,clientY:93+y/2};}
  assert.equal(regionalStationAt(canvas,touch(label.x+63,label.y)),net);
  assert.equal(regionalStationAt(canvas,touch(325,157)),net);
  assert.equal(regionalStationAt(canvas,touch(85,300)),null);
});

test('regional map backing follows its CSS content and caps high-density screens at two pixels per point',()=>{
  const view={devicePixelRatio:2};
  const canvas={ownerDocument:{defaultView:view},width:720,height:540,clientWidth:558,clientHeight:418};
  fitRegionalMap(canvas);
  assert.deepEqual([canvas.width,canvas.height],[1116,836]);
  Object.assign(view,{devicePixelRatio:3});Object.assign(canvas,{clientWidth:354,clientHeight:265});
  fitRegionalMap(canvas);
  assert.deepEqual([canvas.width,canvas.height],[708,530]);
  view.devicePixelRatio=1;fitRegionalMap(canvas);
  assert.deepEqual([canvas.width,canvas.height],[354,265]);
  canvas.clientWidth=0;fitRegionalMap(canvas);
  assert.deepEqual([canvas.width,canvas.height],[354,265]);
});
