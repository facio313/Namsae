import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BoxGeometry,Group,Mesh,MeshStandardMaterial,Vector3} from 'three';
import {createFarm} from '../src/farm.js';
import {cellPosition} from '../src/navigation.js';
import {createFieldOrganPlants} from '../src/plant-organ-field.js';
import {readPlantOrgans,cutPlantOrgan} from '../src/plant-organs.js';
import {carePlantSource} from '../src/care-lens-specimen.js';

test('approaching a crop shows its own branches; cutting preserves scale and removes its distal leaves and fruit in the field',()=>{
  const farm=createFarm(),key='bed/meadow/0/0',site=cellPosition(0,0),plots=new Map();
  const cell=farm.regions.meadow.beds[0][0];
  Object.assign(cell,{cropId:'tomato',varietyId:'standard',growth:1,moisture:.72});
  const scene=new Group(),native=new Group();
  const body=new Mesh(new BoxGeometry(.7,.86,.72).translate(0,.43,0),new MeshStandardMaterial());
  native.position.set(site.x,.3,site.z);native.add(body);scene.add(native);plots.set(0,{mesh:native});
  const field=createFieldOrganPlants(),ctx={region:'meadow',farm,plots,organSource:field.source};
  const observer=new Vector3(site.x,0,site.z);
  field.sync(ctx,scene,observer);
  assert.equal(field.mesh(key),undefined);
  field.draw(()=>assert.equal(body.visible,true));
  field.step(0);
  assert.equal(field.mesh(key),undefined);
  field.step(Infinity);
  const first=field.mesh(key);
  const far=new Vector3(600,0,600);
  field.sync(ctx,scene,far);
  assert.equal(first.parent,null);
  field.sync(ctx,scene,observer);
  assert.equal(field.mesh(key),first);
  const model=readPlantOrgans(ctx,key),plant=field.mesh(key),scale=plant.scale.clone(),root=plant.position.clone();
  const bearing=plant.children.find(child=>child.userData.supportId)?.userData.supportId;
  assert.ok(bearing);
  const above=model.organs.find(o=>o.parentId===bearing&&o.attach>.15);
  assert.ok(above);
  assert.ok(carePlantSource(ctx,key).parts.some(p=>p.kind==='leaf'));
  assert.equal(carePlantSource(ctx,key,false,true).parts[0].mesh,body);
  field.draw(()=>assert.equal(body.visible,false));assert.equal(body.visible,true);
  assert.equal(cutPlantOrgan(ctx,key,{seed:model.seed,id:bearing,at:.12}).ok,true);
  field.sync(ctx,scene,observer);
  const pruned=field.mesh(key);
  assert.deepEqual(pruned.scale,scale);assert.deepEqual(pruned.position,root);
  assert.equal(pruned.userData.organMeshes.get(bearing).userData.organ.retained,.12);
  assert.equal(pruned.userData.organMeshes.has(above.id),false);
  assert.equal(pruned.children.some(c=>c.userData.supportId===bearing),false);
  assert.equal(new Box3().setFromObject(pruned).isEmpty(),false);
  field.sync(ctx,scene,new Vector3(600,0,600));
  assert.equal(field.mesh(key),pruned);
  field.dispose();assert.equal(pruned.parent,null);
  body.geometry.dispose();body.material.dispose();
});

test('switching occupants cancels partial geometry and preparing a lens target finishes the correct plant before picking',()=>{
  const farm=createFarm(),key='bed/meadow/0/0',at=cellPosition(0,0);
  const scene=new Group(),body=new Mesh(new BoxGeometry(.4,.5,.4),new MeshStandardMaterial());
  body.position.set(at.x,.3,at.z);scene.add(body);
  const field=createFieldOrganPlants(),ctx={region:'meadow',farm,plots:new Map([[0,{mesh:body}]]),organSource:field.source};
  const near=new Vector3(at.x,0,at.z),far=new Vector3(30,0,30);
  field.sync(ctx,scene,near);field.step(0);
  field.sync(ctx,scene,far);field.step(Infinity);
  assert.equal(field.mesh(key),undefined);
  assert.deepEqual(scene.children,[body]);
  field.sync(ctx,scene,near);field.step(0);
  const previousOccupant=farm.specimens[key];
  Object.assign(farm.regions.meadow.beds[0][0],{cropId:'lettuce',varietyId:'early',growth:.4});
  field.focus([key]);field.sync(ctx,scene,far);
  assert.notEqual(farm.specimens[key],previousOccupant);
  assert.ok(field.mesh(key));assert.equal(carePlantSource(ctx,key).parts[0].mesh.parent.parent,field.mesh(key));
  field.draw(()=>assert.equal(body.visible,false));
  const harvested=field.take(key);
  assert.equal(field.mesh(key),undefined);
  field.draw(()=>assert.equal(body.visible,true));
  harvested.userData.dispose();field.clear();field.step(Infinity);
  assert.deepEqual(scene.children,[body]);
  body.geometry.dispose();body.material.dispose();field.dispose();
});

test('successive growth meshes keep one set of old materials until the replacement draws',()=>{
  const farm=createFarm(),field=createFieldOrganPlants(),scene=new Group(),at=cellPosition(0,0);
  const native=new Mesh(new BoxGeometry(.4,.5,.4),new MeshStandardMaterial());
  native.position.set(at.x,.3,at.z);scene.add(native);
  const key='bed/meadow/0/0',ctx={region:'meadow',farm,plots:new Map([[0,{mesh:native}]])};
  const plant=farm.regions.meadow.beds[0][0];
  Object.assign(plant,{cropId:'tomato',varietyId:'standard',moisture:.72});
  field.focus([key]);
  function grow(growth){
    plant.growth=growth;field.sync(ctx,scene,native.position);
    const part=field.mesh(key).getObjectByProperty('isMesh',true);
    const released={geometry:0,material:0};
    part.geometry.addEventListener('dispose',()=>released.geometry++);
    part.material.addEventListener('dispose',()=>released.material++);
    return released;
  }
  try{
    const first=grow(.35);field.draw(()=>{});
    const covered=field.mesh(key).getObjectByProperty('isMesh',true);
    const overlay=covered.material.clone();let overlayReleased=0;
    overlay.addEventListener('dispose',()=>overlayReleased++);covered.material=overlay;
    const second=grow(.52);grow(.71);
    assert.deepEqual(first,{geometry:1,material:0});
    assert.deepEqual(second,{geometry:1,material:1});
    field.draw(()=>assert.equal(first.material,0));assert.equal(first.material,1);
    assert.equal(overlayReleased,0);overlay.dispose();
    const last=grow(.82);field.draw(()=>{});grow(.93);field.discardDetached();
    assert.deepEqual(last,{geometry:1,material:1});
  }finally{field.dispose();native.geometry.dispose();native.material.dispose();}
});

test('inactive replacements are bounded and clear releases both visible and parked meshes',()=>{
  const farm=createFarm(),scene=new Group(),plots=new Map(),field=createFieldOrganPlants();
  const far=new Vector3(40,0,40),ctx={region:'meadow',farm,plots};
  const base=new BoxGeometry(.2,.2,.2),material=new MeshStandardMaterial();
  const keys=[];
  for(let c=0;c<5;c++){
    const key='bed/meadow/0/'+c,at=cellPosition(0,c);
    Object.assign(farm.regions.meadow.beds[0][c],{cropId:'lettuce',varietyId:'standard',growth:.18});
    const plant=new Mesh(base,material);
    plant.position.set(at.x,.2,at.z);plots.set(c,{mesh:plant});scene.add(plant);keys.push(key);
  }
  const released=[];
  for(const key of keys){
    field.focus([key]);field.sync(ctx,scene,far);
    const plant=field.mesh(key);
    let watch=true;
    plant.traverse(m=>{
      if(!watch||!m.isMesh)return;
      watch=false;m.geometry.addEventListener('dispose',()=>released.push(key));
    });
    field.focus([]);field.sync(ctx,scene,far);
    assert.equal(plant.parent,null);
  }
  assert.deepEqual(released,[keys[0]]);
  field.focus([keys[4]]);field.sync(ctx,scene,far);
  field.clear();
  assert.deepEqual(released.sort(),keys);
  assert.equal(scene.children.length,5);
  field.dispose();base.dispose();material.dispose();
});

test('restored cuts share a frame budget and selecting one finishes only its saved surface',()=>{
  const farm=createFarm(),scene=new Group(),plots=new Map(),field=createFieldOrganPlants();
  const ctx={region:'meadow',farm,plots,organSource:field.source};
  const geometry=new BoxGeometry(.4,.5,.4),material=new MeshStandardMaterial(),ids=[];
  for(let c=0;c<3;c++){
    const key='bed/meadow/0/'+c,at=cellPosition(0,c),native=new Mesh(geometry,material);
    Object.assign(farm.regions.meadow.beds[0][c],{cropId:'tomato',varietyId:'standard',growth:.82,moisture:.73});
    native.position.set(at.x,.3,at.z);scene.add(native);plots.set(c,{mesh:native});
    const model=readPlantOrgans(ctx,key),leaf=model.organs.find(o=>o.kind==='leaf'&&o.cuttable);
    assert.ok(cutPlantOrgan(ctx,key,{seed:model.seed,id:leaf.id,at:.64}).ok);ids.push(leaf.id);
  }
  const at=cellPosition(0,0),near=new Vector3(at.x,0,at.z);
  field.sync(ctx,scene,near);field.step(0);
  for(let c=0;c<3;c++)assert.equal(field.mesh('bed/meadow/0/'+c),undefined);
  field.focus(['bed/meadow/0/1']);field.sync(ctx,scene,near);
  const ready=field.mesh('bed/meadow/0/1');
  assert.equal(ready.userData.organMeshes.get(ids[1]).userData.organ.retained,.64);
  assert.equal(field.mesh('bed/meadow/0/0'),undefined);
  assert.equal(field.mesh('bed/meadow/0/2'),undefined);
  // Replant a different occupant before its queued cut has been restored.
  Object.assign(farm.regions.meadow.beds[0][2],{cropId:'lettuce',varietyId:'standard',growth:.41});
  field.focus(['bed/meadow/0/2']);field.sync(ctx,scene,near);field.step(Infinity);
  const latest=field.mesh('bed/meadow/0/2');
  assert.equal(farm.specimens['bed/meadow/0/2'].cropId,'lettuce');
  assert.ok([...latest.userData.organMeshes.values()].every(o=>!o.userData.organ.cut));
  assert.equal(field.mesh('bed/meadow/0/0').userData.organMeshes.get(ids[0]).userData.organ.retained,.64);
  field.dispose();geometry.dispose();material.dispose();
});
