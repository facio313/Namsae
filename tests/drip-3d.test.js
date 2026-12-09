import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,Matrix4,Vector3} from 'three';
import {createDripLine} from '../src/drip-3d.js';
import {restoreHomestead,SITES} from '../src/homestead.js';
import {BEDS,cellPosition} from '../src/navigation.js';
import {terrainHeight} from '../src/world-terrain.js';

const link={owned:true,siteId:'east',bed:1,enabled:true,lastPulse:20,lastCells:[0,1,2,3,4,5]};
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' vs '+y);

test('drip hardware appears only for a purchased line attached to a barrel and frees resources when it disappears',()=>{
  const layer=new Group(),d=createDripLine(layer),h=restoreHomestead().sites.meadow;
  d.sync(link,h,20);assert.equal(layer.children.length,0);
  h.east.fixture='barrel';d.sync({...link,owned:false},h,20);assert.equal(layer.children.length,0);
  d.sync(link,h,20.4);const root=layer.children[0],geometries=new Set(),materials=new Set();
  root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);});
  let ended=0;for(const g of [...geometries,...materials])g.addEventListener('dispose',()=>ended++);
  d.sync({...link,enabled:false},h,20.4);
  assert.strictEqual(layer.children[0],root);assert.equal(root.getObjectByName('Water at the six drippers').visible,false);
  h.east.fixture='lamp';d.sync(link,h,20.6);assert.equal(layer.children.length,0);
  assert.equal(ended,geometries.size+materials.size);d.dispose();d.dispose();
});

test('each barrel rotation follows the same faucet with its underground hose collar seated on hillside terrain',()=>{
  const layer=new Group(),d=createDripLine(layer),home=restoreHomestead();
  for(const region of ['meadow','coast','highland'])for(const site of SITES)for(let turn=0;turn<4;turn++){
    home.sites[region][site.id]={fixture:'barrel',turn};
    d.sync({...link,siteId:site.id},home.sites[region],26,region);
    const source=layer.getObjectByName('Supply end');source.updateWorldMatrix(true,true);
    close(source.position.x,site.x);close(source.position.z,site.z);close(source.position.y,terrainHeight(region,site.x,site.z));
    close(source.rotation.y,turn*Math.PI/2);
    const pipe=source.getObjectByName('Drip coupler and buried supply hose'),positions=pipe.geometry.attributes.position;
    const mouth=source.localToWorld(new Vector3(0,.43,.50));
    const exit=source.localToWorld(new Vector3(.083,0,.608));
    const soil=terrainHeight(region,exit.x,exit.z),p=new Vector3();
    let faucetDistance=Infinity,collarSeated=false;
    for(let i=0;i<positions.count;i++){
      p.fromBufferAttribute(positions,i).applyMatrix4(pipe.matrixWorld);
      faucetDistance=Math.min(faucetDistance,p.distanceTo(mouth));
      if(Math.hypot(p.x-exit.x,p.z-exit.z)<.004&&Math.abs(p.y-soil)<.022)collarSeated=true;
      assert.ok(Math.hypot(p.x-site.x,p.z-site.z)<.69);
    }
    assert.ok(faucetDistance<.017);assert.ok(collarSeated);
  }
  d.dispose();
});

test('six low outlets sit near their own planting spots and droplets clear when changing beds or leaving pulse time',()=>{
  const layer=new Group(),d=createDripLine(layer),h=restoreHomestead().sites.meadow;h.east.fixture='barrel';
  d.sync(link,h,20.4);
  const bed=layer.getObjectByName('Bed end'),drops=bed.getObjectByName('Water at the six drippers'),mat=new Matrix4(),p=new Vector3();
  bed.updateWorldMatrix(true,true);assert.equal(drops.count,6);
  for(let i=0;i<6;i++){
    drops.getMatrixAt(i,mat);p.setFromMatrixPosition(mat).applyMatrix4(drops.matrixWorld);
    const cell=cellPosition(link.bed,i);
    assert.ok(Math.hypot(p.x-cell.x,p.z-cell.z)<.34 && p.y>.367&&p.y<.445);
  }
  const box=new Box3().setFromObject(bed.getObjectByName('Six soil drippers'),true);
  assert.ok(box.min.x-BEDS[1][0]>=-2.15&&box.max.x-BEDS[1][0]<1.82);
  assert.ok(box.min.z-BEDS[1][1]>-.77&&box.max.z-BEDS[1][1]<.77);
  d.sync({...link,bed:3},h,20.6);assert.equal(drops.visible,false);assert.equal(bed.position.z,BEDS[3][1]);
  d.sync({...link,bed:3,lastPulse:35},h,35.4);assert.equal(drops.visible,true);
  d.sync({...link,bed:3,lastPulse:35,lastCells:[1,2]},h,35.5);assert.equal(drops.count,2);
  bed.updateWorldMatrix(true,true);
  for(const [i,c] of [1,2].entries()){
    drops.getMatrixAt(i,mat);p.setFromMatrixPosition(mat).applyMatrix4(drops.matrixWorld);
    const spot=cellPosition(3,c);assert.ok(Math.hypot(p.x-spot.x,p.z-spot.z)<.34);
  }
  d.sync({...link,bed:3,lastPulse:35,lastCells:[]},h,35.7);assert.equal(drops.visible,false);
  d.sync({...link,bed:3,lastPulse:35},h,39);assert.equal(drops.visible,false);
  d.dispose();
});

test('a branch uses its own barrel takeoff, soil-aligned bed and valve, with pulses on only the watered outlets',()=>{
  const layer=new Group(),d=createDripLine(layer,()=>.39),home=restoreHomestead().sites.coast;
  home.east.fixture='barrel';
  const branch={owned:true,bed:2,enabled:true,lastPulse:20,lastCells:[0,3]};
  const network={...link,enabled:false,branch};
  d.sync(network,home,20.4,'coast');
  const bed=layer.getObjectByName('Branch bed end'),takeoff=layer.getObjectByName('Branch takeoff and buried supply hose');
  const source=layer.getObjectByName('Branch supply end'),drops=bed.getObjectByName('Water at the six drippers');
  assert.ok(takeoff);assert.equal(layer.children.length,2);assert.equal(drops.count,2);
  assert.equal(bed.position.x,BEDS[2][0]);assert.equal(bed.position.z,BEDS[2][1]);
  assert.equal(layer.children[0].getObjectByName('Water at the six drippers').visible,false);
  const original=source.position.clone();
  d.sync({...network,branch:{...branch,bed:3}},home,20.6,'coast');
  assert.ok(source.position.equals(original));assert.equal(bed.position.z,BEDS[3][1]);assert.equal(drops.visible,false);
  d.sync({...network,branch:{...branch,enabled:false}},home,20.7,'coast');
  close(source.getObjectByName('Branch valve handle').rotation.x,Math.PI/2);
  d.sync({...network,branch:null},home,21,'coast');
  assert.equal(layer.children.length,1);assert.equal(layer.getObjectByName('Branch bed end'),undefined);
  d.dispose();assert.equal(layer.children.length,0);
});
