import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createRicePaddy} from '../src/rice-paddy-3d.js';
import {PADDY_PLOTS} from '../src/rice-paddy-layout.js';
import {createFarm} from '../src/farm.js';
import {restorePaddy,getPaddyPlots,plantRice,harvestRice,setPaddyGate} from '../src/rice-paddy.js';

test('two planted terraces reflect water height, gate openings, both cultivars and actual harvest stubble',()=>{
  const f=createFarm(),paddy=restorePaddy(null,f),world=new THREE.Group(),display=createRicePaddy(world);
  const sync=()=>display.sync(getPaddyPlots(paddy,f));
  const hills=()=>{const all=[];world.traverse(o=>{if(o.isInstancedMesh)all.push(o);});return all;};
  try{
    sync();assert.equal(hills().length,0);
    const [lower,upper]=PADDY_PLOTS;
    const gate=world.getObjectByName(lower.name+' 나무 수문판'),water=world.getObjectByName(lower.name+' 논물');
    const closed=gate.position.y,low=water.position.y;
    setPaddyGate(paddy,f,0,'fill');paddy.plots[0].water=1;sync();assert.ok(gate.position.y>closed);assert.ok(water.position.y>low&&water.position.y<lower.bankY);
    const fill=gate.position.y;setPaddyGate(paddy,f,0,'drain');sync();assert.ok(gate.position.y<fill&&gate.position.y>closed);
    paddy.plots[1].water=.86;assert.ok(plantRice(paddy,f,0,'yeoul').ok);assert.ok(plantRice(paddy,f,1,'noeul').ok);
    sync();let [a,b]=hills();assert.match(a.name,/yeoul/);assert.match(b.name,/noeul/);assert.ok(a.count>=20);assert.notDeepEqual(a.geometry.attributes.color.array,b.geometry.attributes.color.array);
    assert.ok(world.getObjectByName(upper.name+' 논물').position.y>water.position.y);
    // Changing inflow and clock cannot rebuild otherwise identical hills.
    const oldPosition=a.geometry.attributes.position,oldMatrix=a.instanceMatrix,version=oldMatrix.version;
    paddy.plots[0].growth=.13;paddy.plots[0].water=.74;sync();display.update(12,{hour:12,weatherId:'rain'});
    assert.equal(hills()[0],a);assert.equal(a.geometry.attributes.position,oldPosition);assert.equal(a.instanceMatrix,oldMatrix);assert.equal(a.instanceMatrix.version,version);
    const day=water.material.uniforms.sky.value.clone();display.update(23,{hour:0,weatherId:'clear'});assert.ok(water.material.uniforms.sky.value.g<day.g);
    let disposed=0;a.geometry.addEventListener('dispose',()=>disposed++);
    paddy.plots[0].growth=1;paddy.plots[1].growth=1;sync();assert.equal(disposed,1);[a,b]=hills();
    assert.equal(a.geometry.morphAttributes.position,undefined);
    const renders=[];world.traverse(o=>{if(o.isMesh)renders.push(o);});
    assert.equal(renders.length,7);assert.ok(renders.reduce((n,m)=>n+(m.geometry.index.count/3)*(m.isInstancedMesh?m.count:1),0)<40000);
    assert.ok(harvestRice(paddy,f,0).ok);sync();assert.match(hills()[0].name,/벤 자리/);
    paddy.plots[0].water=0;sync();assert.equal(water.visible,false);assert.match(hills()[1].name,/noeul/);
    paddy.plots[0].water=.80;assert.ok(plantRice(paddy,f,0,'yeoul').ok);sync();assert.match(hills()[0].name,/yeoul/);
    display.sync([]);assert.equal(world.children[0].visible,false);sync();assert.equal(world.children[0].visible,true);
    let freed=0;water.material.addEventListener('dispose',()=>freed++);display.dispose();display.dispose();assert.equal(freed,1);assert.equal(world.children.length,0);
  }finally{display.dispose();}
});

test('rice straw appears on the harvested bank, stacks across sowings and disappears after gathering',()=>{
  const farm=createFarm(),paddy=restorePaddy(null,farm),world=new THREE.Group(),display=createRicePaddy(world);
  const show=()=>display.sync(getPaddyPlots(paddy,farm)),sheaf=()=>world.getObjectByName('논둑에 묶어 둔 볏짚');
  try{
    show();assert.equal(sheaf(),undefined);
    paddy.plots[1].strawBundles=1;show();const mesh=sheaf(),transform=new THREE.Matrix4();
    assert.equal(mesh.count,1);mesh.getMatrixAt(0,transform);
    const spot=new THREE.Vector3().setFromMatrixPosition(transform);
    assert.ok(Math.hypot(spot.x-8.95,spot.z+20.7)<1.6);
    assert.ok(spot.y>1.27&&spot.y<1.6);const v=mesh.instanceMatrix.version;
    show();assert.equal(mesh.instanceMatrix.version,v);
    paddy.plots[0].strawBundles=4;show();assert.equal(mesh.count,4);
    for(const p of paddy.plots)p.strawBundles=0;
    show();assert.equal(mesh.visible,false);assert.equal(mesh.count,0);
    paddy.plots[0].strawBundles=1;show();assert.equal(sheaf(),mesh);assert.equal(mesh.visible,true);
  }finally{display.dispose();}
});

test('both mature panicles light their compact and broad glumes from the outside',()=>{
  const root=new THREE.Group(),display=createRicePaddy(root);
  const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3(),avg=new THREE.Vector3(),n=new THREE.Vector3();
  try{
    display.sync(['yeoul','noeul'].map(varietyId=>({varietyId,stage:'ripe',gate:'hold',growth:1,water:.7})));
    const hills=[];root.traverse(o=>{if(o.isInstancedMesh)hills.push(o);});assert.equal(hills.length,2);
    const camera=new THREE.PerspectiveCamera(42,1.6,.04,200);
    for(const plot of PADDY_PLOTS.slice(0,2)){
      camera.position.set(plot.x-3.67,plot.bedY+1.41,plot.z+1.7);
      camera.lookAt(plot.x-2.3,plot.bedY+.59,plot.z+.2);camera.updateMatrixWorld();
      display.frameCamera(camera,1080);
      root.traverse(o=>{if(o.isInstancedMesh&&o.visible&&o.count===2)hills.push(o);});
    }
    assert.equal(hills.length,4);
    for(const {geometry} of hills){
      const {position,normal,uv}=geometry.attributes,index=geometry.index;let glumeFaces=0;
      const hull=i=>Math.floor(uv.getX(i)*4)+4*Math.floor(uv.getY(i)*7)===19;
      for(let i=0;i<index.count;i+=3){
        const ia=index.getX(i),ib=index.getX(i+1),ic=index.getX(i+2);
        if(!hull(ia)||!hull(ib)||!hull(ic))continue;
        a.fromBufferAttribute(position,ia);b.fromBufferAttribute(position,ib).sub(a);c.fromBufferAttribute(position,ic).sub(a);
        avg.fromBufferAttribute(normal,ia).add(n.fromBufferAttribute(normal,ib)).add(n.fromBufferAttribute(normal,ic)).normalize();
        assert.ok(b.cross(c).normalize().dot(avg)>.1,'the glume face points out through its visible skin');
        glumeFaces++;
      }
      assert.ok(glumeFaces>150);
    }
  }finally{display.dispose();}
});


test('near rice replaces at most two original hills without moving another plant or its reflection',()=>{
  const world=new THREE.Group(),display=createRicePaddy(world);
  const rows=['yeoul','noeul'].map(varietyId=>({varietyId,stage:'ripe',growth:1,gate:'hold',water:.42}));
  const camera=new THREE.PerspectiveCamera(48,1.6,.05,100),m=new THREE.Matrix4();
  function measured(){
    const poses=[],meshes=[];let faces=0;
    world.traverse(o=>{
      if(!o.isMesh||!o.visible)return;
      meshes.push(o);faces+=(o.isInstancedMesh?o.count:1)*o.geometry.index.count/3;
      if(o.isInstancedMesh)for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m);poses.push([o.parent.position.x,...m.elements].join(','));
      }
    });
    return {poses:poses.sort(),meshes,faces};
  }
  function view(x,y,z,target){
    camera.position.set(x,y,z);camera.lookAt(target);camera.updateMatrixWorld();
    display.frameCamera(camera,1080);
  }
  try{
    display.sync(rows);const original=measured();
    assert.equal(original.meshes.length,7);assert.ok(original.faces<40000);
    const fine=[];
    for(const plot of PADDY_PLOTS.slice(0,2)){
      const focus=new THREE.Vector3(plot.x-2.3,plot.bedY+.59,plot.z+.2);
      view(plot.x-3.67,plot.bedY+1.41,plot.z+1.7,focus);const near=measured();
      assert.deepEqual(near.poses,original.poses);
      assert.equal(near.meshes.length,8);assert.ok(near.faces<55000);
      const exact=near.meshes.find(o=>o.isInstancedMesh&&o.count===2);
      assert.ok(exact&&exact.geometry.index.count/3>=5000);fine.push(exact);
      const version=exact.instanceMatrix.version;display.frameCamera(camera,1080);
      assert.equal(exact.instanceMatrix.version,version);
      const water=world.getObjectByName(plot.name+' 논물');
      assert.equal(water.material.uniforms.riceFoot.value.length,28);
      assert.ok(water.material.uniforms.riceFoot.value.every(v=>Number.isFinite(v.x)&&v.w>0));
    }
    view(0,3,9,new THREE.Vector3());const far=measured();
    assert.deepEqual(far.poses,original.poses);assert.equal(far.faces,original.faces);assert.equal(far.meshes.length,7);
    let releases=0;for(const o of fine)o.geometry.addEventListener('dispose',()=>releases++);
    display.sync(rows.map(()=>({varietyId:null,stubble:true,stage:'empty',growth:0,gate:'hold',water:0})));
    assert.equal(releases,2);
  }finally{display.dispose();}
});

test('a transplanted hill opens its leaves continuously through tillering and keeps its actual culms in contact with the water',()=>{
  const world=new THREE.Group(),display=createRicePaddy(world),plot=PADDY_PLOTS[0];
  const set=(g,water,stubble=false)=>display.sync([{varietyId:stubble?null:'yeoul',stubble,stage:stubble?'empty':g<.24?'seedling':'tillering',stageName:'새끼치는 벼',growth:g,water,gate:'hold'},
    {varietyId:null,stage:'empty',growth:0,water:0,gate:'hold'}]);
  const p=new THREE.Vector3(),q=new THREE.Vector3(),local=new THREE.Vector3(),matrix=new THREE.Matrix4();
  const water=()=>world.getObjectByName(plot.name+' 논물');
  function visibleSize(){
    const {mesh,pose}=display.inspectCultivar(plot.id).photoPart(),bounds=new THREE.Box3();
    const a=mesh.geometry.attributes.position;
    for(let i=0;i<a.count;i++){p.fromBufferAttribute(a,i);pose(i,p);bounds.expandByPoint(p);}
    return bounds.getSize(p).multiply(mesh.scale).clone();
  }
  function contacts(){
    const u=water().material.uniforms,hill=world.getObjectByName(plot.name+' yeoul')??world.getObjectByName(plot.name+' 벤 자리');
    const bytes=u.riceContact.value.image.data,culms=hill.geometry.userData.culms,age=hill.userData.riceYoung??0;
    let visible=0;
    for(const i of [0,11,27]){
      hill.getMatrixAt(i,matrix);
      for(const [j,culm] of culms.entries()){
        const nodes=culm.nodes.map((n,k)=>culm.young?n.clone().lerp(culm.young.nodes[k],age):n);
        const depth=u.riceWaterline.value/(hill.scale.y*matrix.elements[5]),slot=4*(28*j+i);
        if(depth>nodes.at(-1).y){assert.equal(bytes[slot+3],0);continue;}
        const k=nodes.findIndex((n,k)=>k>0&&n.y>=depth);assert.ok(k>0);
        p.copy(nodes[k-1]);q.copy(nodes[k]);const t=(depth-p.y)/(q.y-p.y);p.lerp(q,t);
        assert.equal(bytes[slot+3],255);
        local.set((bytes[slot]/255-.5)*.60,depth,(bytes[slot+1]/255-.5)*.60);
        // Project the encoded contact back through the real yaw and nonuniform
        // hill scale into world space, including the same changing water line.
        p.applyMatrix4(matrix).multiply(hill.scale).add(hill.parent.position);
        local.applyMatrix4(matrix).multiply(hill.scale).add(hill.parent.position);
        assert.ok(p.distanceTo(local)<.0021);assert.ok(Math.abs(local.y-water().position.y)<.0001);visible++;
      }
    }
    return visible;
  }
  try{
    set(0,.95);const soaked=contacts();
    set(0,.25);assert.ok(contacts()>soaked,'a lower water line intersects more young culms');
    const original=world.getObjectByName(plot.name+' yeoul');let last=visibleSize();
    for(let i=1;i<=57;i++){
      set(i/100,.42);const next=visibleSize();
      assert.ok(next.distanceTo(last)<.038,'a single growth percentage cannot widen the hill by a shoot length');
      assert.equal(world.getObjectByName(plot.name+' yeoul'),original);last=next;
    }
    assert.ok(contacts()>=12);
    const texture=water().material.uniforms.riceContact.value;let disposed=0;texture.addEventListener('dispose',()=>disposed++);
    set(0,.99,true);assert.equal(contacts(),0,'the water overtops the cut stubble');
    set(0,.02,true);assert.ok(contacts()>=12);
    display.dispose();assert.equal(disposed,1);
  }finally{display.dispose();}
});

test('individual transplants keep their own blade, panicle, reflection, selection and stable position',async()=>{
  const {RICE_HILLS,riceHillPose}=await import('../src/rice-paddy-layout.js');
  const {carePlantSource,careSurfaceHit,measureCarePlant,presentCareSites}=await import('../src/care-lens-specimen.js');
  const {createCareSilhouettes}=await import('../src/care-lens-optics.js');
  const world=new THREE.Group(),display=createRicePaddy(world),plot=PADDY_PLOTS[0];
  const hills=Array.from({length:RICE_HILLS},(_,i)=>i<5?.14:.96);
  const row={varietyId:'yeoul',stage:'ripening',stageName:'여뭄',growth:hills.reduce((a,b)=>a+b)/hills.length,hills,gate:'hold',water:.53};
  const farm=createFarm(),ctx={farm,region:'meadow',plots:new Map(),riceField:display,paddy:{version:1,plots:[row]}};
  const marks=createCareSilhouettes(),site=i=>({kind:'rice',regionId:'meadow',slot:0,hill:i});
  function attributesAt(source,i){
    const {mesh,instance}=source.parts[0],actual=new THREE.Matrix4();
    for(let k=0;k<mesh.count;k++){
      mesh.getMatrixAt(k,actual);if(Math.abs(actual.elements[12]-instance.elements[12])<1e-6&&Math.abs(actual.elements[14]-instance.elements[14])<1e-6){
        const a=mesh.geometry.attributes.riceAge;return [a.getX(k),a.getY(k),a.getZ(k)];
      }
    }
    throw new Error('instance '+i+' is absent from its displayed mesh');
  }
  try{
    const rows=[row,{water:.5,gate:'hold'}];display.sync(rows);world.updateMatrixWorld(true);
    const rowInfo=presentCareSites(ctx).filter(p=>p.address.kind==='rice');
    assert.deepEqual(rowInfo.map(p=>p.address.hill),Array.from({length:RICE_HILLS},(_,i)=>i));
    const entries=[];
    for(const i of [0,2,10,16,17,23]){
      const s=carePlantSource(ctx,site(i)),p=riceHillPose(0,i);
      assert(Math.abs(s.root.x-p.x)<1e-5&&Math.abs(s.root.z-p.z)<1e-5);
      const plant=measureCarePlant(s,site(i),null,new THREE.Vector3(p.x,2,p.z+3));
      const [young,gold,head]=attributesAt(s,i);
      if(i<5){assert(young>.7&&gold===0&&head===0);assert(plant.bounds.max.y-plant.root.y<.65);}
      else{assert(young===0&&gold>.9&&head>.99);assert(plant.bounds.max.y-plant.root.y>.8);}
      // Cast at a posed triangle interior, independent of the picker sample
      // selection. A shared edge by itself has zero picking area.
      const part=s.parts[0],ix=part.mesh.geometry.index;
      let origin;
      for(let j=0;j<ix.count;j+=3){
        const vertices=[0,1,2].map(k=>{
          const id=ix.getX(j+k),v=part.mesh.getVertexPosition(id,new THREE.Vector3());part.pose(id,v);
          return v.applyMatrix4(part.instance).applyMatrix4(part.mesh.matrixWorld);
        });
        const tri=new THREE.Triangle(...vertices),center=tri.getMidpoint(new THREE.Vector3());
        if(center.y<part.floor+.02||tri.getArea()<1e-5)continue;
        const normal=tri.getNormal(new THREE.Vector3());origin=center.clone().addScaledVector(normal,.022);
        assert(careSurfaceHit(new THREE.Ray(origin,normal.negate()),s));break;
      }
      assert(origin);
      entries.push(measureCarePlant(carePlantSource(ctx,site(i),true),site(i),null,origin));
    }
    marks.sync(entries,'plant');
    const near=entries[2].parts[0],far=carePlantSource(ctx,site(10)).parts[0].mesh;
    for(const mesh of [near.mesh,far]){
      const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'};
      mesh.material.onBeforeCompile(shader);
      assert.equal(shader.uniforms.careHillCount.value,4);
      assert.equal(new Set(shader.uniforms.careHills.value.slice(0,4).map(v=>v.toArray().join())).size,4);
    }
    const water=world.getObjectByName(plot.name+' 논물').material.uniforms;
    assert.equal(water.riceBands.value,2);
    assert(water.riceLook.value[0].z!==water.riceLook.value[17].z&&water.riceLook.value[0].y<water.riceLook.value[17].y);
    const oldHeight=water.riceLook.value[0].x,oldStamp=water.riceStamp.value;
    row.hills[0]=.25;display.sync(rows);assert.notEqual(water.riceLook.value[0].x,oldHeight);
    assert.equal(water.riceStamp.value,oldStamp);
    const p=carePlantSource(ctx,site(0));assert.equal(attributesAt(p,0)[1],0);
    marks.clear();assert.equal(far.material.userData.careHills,undefined);
  }finally{marks.clear();display.dispose();}
});
