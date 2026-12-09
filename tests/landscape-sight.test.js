import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as THREE from 'three';
import {keepGardenerVisible} from '../src/foliage-visibility.js';
import {ForestFronds} from '../src/forest-fronds.js';
import {shootCell} from '../src/woodland-distant.js';

test('moving past a shoot updates just its atlas pages and retains undrawn changes',()=>{
  const records=Array.from({length:96},(_,i)=>({
    kind:'birch',choice:.2,x:i===45?0:1000,y:0,z:0,axis:[0,0,1],side:[1,0,0],habit:0,
    baseTone:'#546741',tipTone:'#75875a',
  }));
  const material=new THREE.MeshBasicMaterial();
  const {group,distance}=shootCell(records,null,material,(r,m)=>m.makeTranslation(r.x,r.y,r.z));
  const camera=new THREE.PerspectiveCamera();
  const view=(x,z)=>{camera.position.set(x,0,z);camera.updateMatrixWorld();group.update(camera);};
  const {position,uv}=distance.geometry.attributes;
  view(5,0);
  assert.deepEqual(position.updateRanges,[{start:0,count:96*12}]);
  for(const a of [position,uv])a.onUploadCallback();
  view(0,5);
  assert.deepEqual(position.updateRanges,[{start:32*12,count:32*12}]);
  assert.deepEqual(uv.updateRanges,[{start:32*8,count:32*8}]);
  // The next view changes distant shoots before a draw uploaded the middle page.
  view(1000,20);
  assert.deepEqual(position.updateRanges,[{start:0,count:96*12}]);
  assert.deepEqual(uv.updateRanges,[{start:0,count:96*8}]);
  for(const a of [position,uv])a.onUploadCallback();
  const version=uv.version;view(1000,20);assert.equal(uv.version,version);
  distance.geometry.dispose();material.dispose();
});

test('a photograph still clears foreground wild foliage when the gardener is out of frame',()=>{
  const camera=new THREE.PerspectiveCamera(43,1,.1,80);
  camera.position.set(0,3,7);camera.lookAt(0,3,0);camera.updateMatrixWorld();
  function setup(name){
    const root=new THREE.Group(),leaf=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshLambertMaterial());
    root.name=name;leaf.name='outer-canopy-leaves';root.add(leaf);
    const frame=keepGardenerVisible(root),shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <clipping_planes_fragment>'};
    leaf.material.onBeforeCompile(shader);
    return {frame,depth:shader.uniforms.photoFoliageDepth,target:shader.uniforms.gardenerSightPoint,tree:shader.uniforms.orchardPhotoTree};
  }
  const wild=setup('world-meadow'),fruit=setup('orchard-meadow');
  camera.userData.gardenPhotoFocus=new THREE.Vector3(0,3,0);
  wild.frame(camera,null);fruit.frame(camera,null);
  assert.equal(wild.depth.value,7);assert.equal(wild.target.value.length(),0);
  assert.equal(fruit.depth.value,0);assert.equal(wild.tree,undefined);assert.equal(fruit.tree.value.z,0);
  camera.userData.gardenPhotoFocus.set(3.2,1.7,-6.1);camera.userData.plantFocusDistance=1.7;
  fruit.frame(camera,null);assert.deepEqual(fruit.tree.value.toArray(),[3.2,-6.1,1]);assert.equal(fruit.target.value.length(),0);
  camera.userData.plantFocusDistance=0;fruit.frame(camera,new THREE.Vector3());assert.equal(fruit.tree.value.z,0);assert.ok(fruit.target.value.length()>0);
  wild.frame(camera,new THREE.Vector3(),0);assert.equal(wild.depth.value,0);
  camera.userData.gardenPhotoFocus=null;wild.frame(camera,new THREE.Vector3());
  assert.equal(wild.depth.value,0);assert.ok(wild.target.value.length()>0);
});

test('light mist vegetation retains whole curved fronds and restores their original index on demand',()=>{
  const fronds=new ForestFronds();
  for(let k=0;k<5;k++)fronds.add([k*4,0,0],.3,.62,.20,.14,.15,.017,k%4,1,3+k);
  const mesh=fronds.mesh(),original=mesh.geometry.index,originalPositions=mesh.geometry.attributes.position;
  const tally=()=>{const counts={};for(const i of mesh.geometry.index.array){const root=Math.round(originalPositions.getX(i)/4);counts[root]=(counts[root]??0)+1;}return counts;};
  const high=tally();mesh.userData.setSceneryLight(true);const sparse=mesh.geometry.index;
  assert.deepEqual(tally(),{0:high[0],2:high[2],4:high[4]});
  mesh.userData.setSceneryLight(true);assert.equal(mesh.geometry.index,sparse);
  mesh.userData.setSceneryLight(false);assert.equal(mesh.geometry.index,original);assert.deepEqual(tally(),high);
  assert.equal(mesh.geometry.attributes.position,originalPositions);
  mesh.material.dispose();mesh.geometry.dispose();
});

test('the lens follows a bent tree trunk while the invisible collision bounds add no picture geometry',async()=>{
  const {CurvedBoles}=await import('../src/woodland-bark.js');
  const {indexCameraObstacles}=await import('../src/camera-collision.js');
  const {disposeGroup}=await import('../src/world-geometry.js');
  const group=new THREE.Group(),wood=new CurvedBoles();
  wood.add([[0,-.15,0],[.10,1.0,0],[1.2,2.5,0],[2.1,3.5,.1]],[.34,.27,.23,.14],'#80715d',9,8,true);
  wood.finish(group);
  assert.equal(group.getObjectByName('scenery-wild-tree-probe').visible,false);
  const mesh=group.getObjectByName('wild-tree-boles'),detailed=mesh.geometry.index;
  assert.equal(mesh.castShadow,true);mesh.userData.setSceneryLight(true);
  assert.ok(mesh.geometry.index.count<detailed.count*.55);mesh.userData.setSceneryLight(false);
  assert.equal(mesh.geometry.index,detailed);
  const distance=indexCameraObstacles(group);
  assert.ok(distance(new THREE.Vector3(1.2,2.5,3),new THREE.Vector3(1.2,2.5,-4))<4);
  assert.equal(distance(new THREE.Vector3(-2,2.5,3),new THREE.Vector3(-2,2.5,-4)),7);
  disposeGroup(group);
});

test('alpine sunlight, treeline and snow follow connected mountains at both scenery settings',async()=>{
  const {addHighlandRanges}=await import('../src/highland-ranges.js');
  const {disposeGroup}=await import('../src/world-geometry.js');
  const {sceneWeather}=await import('../src/weather-finish.js');
  const {seasonalLandscape}=await import('../src/seasonal-landscape.js');
  const root=new THREE.Group();addHighlandRanges(root);
  const sectors=root.getObjectsByProperty('name','alpine-range'),forests=root.getObjectsByProperty('name','alpine-copse');
  assert.equal(sectors.length,6);assert.equal(forests.length,sectors.length);
  assert.equal(new Set(sectors.map(s=>s.material)).size,1);
  const p0=sectors[0].geometry.attributes.position,g0=sectors[0].geometry;
  const columns=41;
  for(let sector=0;sector<sectors.length;sector++){
    const p=sectors[sector].geometry.attributes.position,q=sectors[(sector+1)%6].geometry.attributes.position;
    for(let j=0;j<57;j++)for(const coordinate of ['getX','getY','getZ']){
      assert.ok(Math.abs(p[coordinate](j*columns+columns-1)-q[coordinate](j*columns))<1e-4);
    }
  }
  const facing=g0.attributes.normal,spread=new Set();
  for(let i=0;i<p0.count;i++)spread.add(Math.round(facing.getX(i)*5)+','+Math.round(facing.getZ(i)*5));
  assert.ok(spread.size>45);
  for(const mesh of [...sectors,...forests]){
    const full=mesh.geometry.index;
    assert.ok(mesh.material.isMeshLambertMaterial);mesh.userData.setSceneryLight(true);
    assert.ok(mesh.geometry.index.count<=full.count*.7);mesh.userData.setSceneryLight(false);
    assert.equal(mesh.geometry.index,full);
  }
  const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <color_fragment>'};
  const mat=sectors[0].material;mat.onBeforeCompile(shader);
  sceneWeather(root)({wetness:.73,snowCover:.61,weatherId:'snow'},new THREE.Color(),8);
  assert.equal(shader.uniforms.weatherSnow.value,.61);assert.equal(shader.uniforms.weatherWet.value,.73);
  const year=seasonalLandscape(root,'highland');year('winter');assert.equal(shader.uniforms.mountainSeason.value,2);
  year('spring');assert.equal(shader.uniforms.mountainSeason.value,0);
  const crownShader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'};
  const treeMaterial=forests[0].material;treeMaterial.onBeforeCompile(crownShader);
  const needleAtlas=treeMaterial.map,leafAtlas=crownShader.uniforms.deciduousAtlas.value;
  year('autumn');assert.equal(crownShader.uniforms.mountainSeason.value,1);
  year('winter');assert.notEqual(crownShader.uniforms.deciduousAtlas.value,leafAtlas);
  assert.equal(treeMaterial.map,needleAtlas);
  year('summer');assert.equal(crownShader.uniforms.deciduousAtlas.value,leafAtlas);
  // From the bronze arc the lower pass contains both stands of evergreen
  // spruce and golden/copper broad crowns, including in lightweight scenery.
  for(const light of [false,true]){
    const visible=new Set();
    for(const f of forests){
      f.userData.setSceneryLight(light);
      const g=f.geometry,p=g.attributes.position,leaf=g.attributes.alpineLeaf;
      assert.equal(leaf.count,p.count);
      for(let i=0;i<g.index.count;i+=6){
        const k=g.index.getX(i),x=(p.getX(k)+p.getX(k+1))*.5,z=(p.getZ(k)+p.getZ(k+1))*.5;
        const az=Math.atan2(z,x),range=Math.hypot(x,z);
        if(az< -2.15||az> -1.36||range>62)continue;
        const kind=leaf.getX(k);visible.add(kind<0?'evergreen':kind>.58?'gold':'copper');
      }
    }
    assert.equal(visible.size,3);
  }
  assert.equal(new Set(forests.map(f=>f.material.map)).size,1);
  let deleted=0;forests[0].material.addEventListener('dispose',()=>deleted++);
  disposeGroup(root);assert.equal(deleted,1);
});

test('gorge rock beds continue under each crossing and stay below its walking surface',async()=>{
  const {TRAIL_SPECS}=await import('../src/trail-world-paths.js');
  const {landscape}=await import('../src/trail-world-terrain.js');
  const {addTrailExposures}=await import('../src/trail-exposures.js');
  const {disposeGroup}=await import('../src/world-geometry.js');
  for(const id of ['estuary','pass','headland']){
    const f=landscape(TRAIL_SPECS[id]),g=new THREE.Group();addTrailExposures(g,f);
    if(id==='estuary'){assert.equal(g.children.length,0);continue;}
    const wall=g.children[0],pos=wall.geometry.attributes.position,full=wall.geometry.index;
    let belowWater=0,underBridge=0;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i);
      if(y<f.water(x))belowWater++;
      if(f.onDeck(x,z)){underBridge++;assert.ok(y<f.deck(z)-.17);}
    }
    assert.ok(belowWater>20&&underBridge>20);
    wall.userData.setSceneryLight(true);assert.ok(wall.geometry.index.count<full.count*.60);
    wall.userData.setSceneryLight(false);assert.equal(wall.geometry.index,full);disposeGroup(g);
  }
});

test('lowland river hills and the tidecape respect the shown terrain at both tree detail levels',async()=>{
  const [{addValleyRanges,valleyGroundAt},{disposeGroup}]=await Promise.all([import('../src/valley-ranges.js'),import('../src/world-geometry.js')]);
  assert.equal(valleyGroundAt('meadow',0,0),null);assert.equal(valleyGroundAt('meadow',120,0),null);
  assert.equal(valleyGroundAt('highland',45,-20),null);
  for(const region of ['meadow','coast']){
    const g=new THREE.Group();addValleyRanges(g,region);g.updateMatrixWorld(true);
    const slopes=g.getObjectsByProperty('name','valley-range'),woods=g.getObjectsByProperty('name','valley-copse');
    const total=()=>[...slopes,...woods].reduce((n,o)=>n+o.geometry.index.count/3,0);
    const full=total(),leaf=woods[0].material.map;
    g.children[0].userData.setCanopySeason('winter');
    assert.notEqual(leaf,woods[0].material.map);g.children[0].userData.setCanopySeason('spring');assert.equal(leaf,woods[0].material.map);
    for(const low of [false,true]){
      g.traverse(o=>o.userData.setSceneryLight?.(low));
      for(const [x,z] of [[45.55,13.34],[-41.78,14.9],[70.34,18.93],[31.14,-14.35],[-22.7,53.74]]){
        const ray=new THREE.Raycaster(new THREE.Vector3(x,50,z),new THREE.Vector3(0,-1,0)),h=ray.intersectObjects(slopes)[0];
        assert.ok(h,region+' visible land');assert.ok(Math.abs(valleyGroundAt(region,x,z,low)-h.point.y)<.0001);
      }
      if(region==='coast'){
        const water=new THREE.Raycaster(new THREE.Vector3(5,30,-53),new THREE.Vector3(0,-1,0));
        assert.equal(water.intersectObjects(slopes).length,0,'the dock still looks out to open water');
      }
      if(low)assert.ok(total()<.4*full);
    }
    disposeGroup(g);
  }
});

test('mist waterfall rises from its plunge pool and expands with rainfall while keeping its rocky backing',async()=>{
  const {createMistLandscape}=await import('../src/mist-landscape.js');
  const scene=new THREE.Scene(),land=createMistLandscape(scene);
  const curtain=land.object.getObjectByName('풀빛 절벽에서 떨어지는 실폭포'),cliff=land.object.getObjectByName('비바람에 패인 상류의 이끼 절벽');
  land.object.updateMatrixWorld(true);
  for(const x of [-3.36,-2.92,-2.53])for(const y of [1.83,2.9,4.08]){
    const ray=new THREE.Raycaster(new THREE.Vector3(x,y,-15.2),new THREE.Vector3(0,0,-1));
    const hit=ray.intersectObject(cliff)[0];assert.ok(hit&&hit.point.z> -17.46,'bedrock covers the steep bank through the full height of the notch');
  }
  land.update(.2,8,{hour:9,weatherId:'clear',wetness:.11});const thin=curtain.material.uniforms.fallWet.value;
  land.update(.2,9,{hour:9,weatherId:'rain',wetness:.92});
  assert.equal(thin,.11);assert.equal(curtain.material.uniforms.fallWet.value,.92);
  assert.ok(curtain.material.uniforms.fallSheet.value.isTexture);
  const plume=land.object.getObjectByName('물보라'),amount=plume.material.uniforms.streamMist;
  const g=plume.geometry,kind=g.attributes.life,p=g.attributes.position;
  assert.equal(amount.value,.40);
  land.update(.2,12,{hour:12,weatherId:'clear',wetness:.42});assert.ok(amount.value<.001);
  land.update(.2,13,{hour:7,weatherId:'mist',wetness:.87});assert.equal(amount.value,.94);
  const {mistWaterY,mistBankDistance}=await import('../src/mist-layout.js');
  for(let i=0;i<kind.count;i++)if(kind.getW(i)===2){
    const x=p.getX(i),z=p.getZ(i);assert.ok(mistBankDistance(x,z)<.19);
    assert.ok(p.getY(i)>mistWaterY(z)&&p.getY(i)<mistWaterY(z)+.25);
  }
  const impacts=Array.from({length:kind.count},(_,i)=>kind.getW(i)).filter(n=>n<2).length;
  land.setSceneryLight(true);assert.ok(g.drawRange.count>impacts&&g.drawRange.count<kind.count);
  land.setSceneryLight(false);assert.equal(g.drawRange.count,kind.count);
  land.dispose();
});

test('wayside grass roots all meet the same sloped soil without a crossed base floating over the bank',async()=>{
  const {waysideGrass}=await import('../src/wayside-grass.js'),{disposeGroup}=await import('../src/world-geometry.js');
  const field=new THREE.Group(),patches=waysideGrass(),ground=(x,z)=>1.9+.31*x-.23*z;
  patches.patch(3,-2,ground(3,-2),.32,.36,.54,2,.90,ground);patches.finish(field);
  const turf=field.getObjectByName('verge-sprays'),pos=turf.geometry.attributes.position,uv=turf.geometry.attributes.uv;
  const fan=9; // three columns and three blade heights per fan
  assert.equal(pos.count,3*fan);
  const {geometry}=turf,full=Array.from(geometry.index.array.slice(0,geometry.drawRange.count));
  assert.equal(full.length,3*24);
  turf.userData.setSceneryLight(true);
  const {start,count}=geometry.drawRange;
  assert.deepEqual(Array.from(geometry.index.array.slice(start,start+count)),[...full.slice(0,24),...full.slice(48)]);
  turf.userData.setSceneryLight(false);
  assert.deepEqual(geometry.drawRange,{start:0,count:full.length});
  assert.ok(new Set(Array.from({length:fan},(_,i)=>uv.getY(i))).size>=3,'blade fan has a middle bend between sheath and tip');
  assert.equal(turf.geometry.attributes.fanRoot.count,pos.count);
  const roots=[];
  for(let i=0;i<pos.count;i++){
    if(uv.getY(i)>.12)continue;
    const y=pos.getY(i)-ground(pos.getX(i),pos.getZ(i));assert.ok(y<-.040&&y>-.066,'each basal fan is physically seated');
    roots.push(pos.getX(i));
  }
  assert.ok(roots.length>=6&&Math.max(...roots)-Math.min(...roots)>.11);disposeGroup(field);
});

test('the pot yard and fence cut through close shoots created after opening the garden',()=>{
  const root=new THREE.Group(),detail=new THREE.LOD();
  const material=new THREE.MeshLambertMaterial();
  detail.userData.shootMaterial=material;
  root.add(detail);
  const frame=keepGardenerVisible(root);
  const late=new THREE.InstancedMesh(new THREE.PlaneGeometry(),material,1);
  detail.add(late);
  const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <clipping_planes_fragment>'};
  late.material.onBeforeCompile(shader);
  const camera=new THREE.PerspectiveCamera(44,1,.1,100);
  camera.position.set(6,7,13);camera.lookAt(6,.3,12);camera.updateMatrixWorld();
  frame(camera,null,.32);
  assert.equal(shader.uniforms.potYardCut.value.w,1);
  assert.ok(shader.uniforms.editGroundHalf.value.x>3&&shader.uniforms.editGroundHalf.value.y>2);
  frame(camera,null,0,{x:0,z:1.75,halfWidth:7,halfDepth:5.5});
  assert.deepEqual(shader.uniforms.editGroundHalf.value.toArray(),[7,5.5]);
  frame(camera,null);assert.equal(shader.uniforms.potYardCut.value.w,0);
  late.geometry.dispose();material.dispose();
});

test('seven shoot silhouettes retain the same local view under nonuniform branch scaling',async()=>{
  const {default:views}=await import('../src/art/woodland-distant-planes.json',{with:{type:'json'}});
  const record={kind:'oak',choice:.46,x:1,y:2,z:3,axis:[0,0,1],side:[1,0,0],habit:0,baseTone:'#586842',tipTone:'#81915c'};
  const axes=[[0,1,0],[1,0,0],[0,0,1],[1,1,1],[-1,1,1],[1,1,-1],[-1,1,-1]].map(a=>new THREE.Vector3(...a).normalize());
  const matrix=new THREE.Matrix4().makeScale(2,.5,1).setPosition(1,2,3);
  const {group,distance}=shootCell([record],null,new THREE.MeshBasicMaterial(),(_,m)=>m.copy(matrix));
  const camera=new THREE.PerspectiveCamera();let previous=-1;
  for(const [x,y,z] of [[0,0,0],[1,1,1],[-1,1,1],[1,1,-1],[-1,1,-1],[1,0,-1],[0,-1,0],[1,0,0],[0,0,1],[1,.52,.13]]){
    const view=new THREE.Vector3(x,y,z).normalize();
    const scores=axes.map(axis=>Math.abs(axis.dot(view)));
    let best=previous,score=previous<0?-1:scores[previous]+.072;
    for(let i=0;i<scores.length;i++)if(scores[i]>score){score=scores[i];best=i;}
    previous=best;camera.position.set(x*20+1,y*5+2,z*10+3);camera.updateMatrixWorld();group.update(camera);
    const corners=views.oak[1][best].corners.map(a=>new THREE.Vector3(...a).applyMatrix4(matrix));
    assert.deepEqual(distance.geometry.attributes.position.array,Float32Array.from(corners.flatMap(p=>p.toArray())));
  }
  distance.geometry.dispose();distance.material.dispose();
});

test('woodland index uploads retain changes made between colour and shadow visits',async()=>{
  const {CurvedBoles}=await import('../src/woodland-bark.js');
  const {disposeGroup}=await import('../src/world-geometry.js');
  const group=new THREE.Group(),wood=new CurvedBoles(100);
  for(let i=0;i<25;i++){
    const x=i*1.2,thick=.008+.012*(i%5);
    wood.add([[x,0,0],[x+.1,.6,0],[x+.28,1.5,.3]],[thick,thick*.7,thick*.2],'#685a52',5,6);
  }
  wood.finish(group);const observer=group.getObjectByName('woodland-bole-cell'),mesh=observer.children[0];
  const g=mesh.geometry,a=g.index,camera=new THREE.PerspectiveCamera(45,1,.1,180);
  const frame=x=>{camera.position.set(x,1,3);camera.updateMatrixWorld();observer.update(camera);};
  frame(0);const gpu=a.array.slice();a.onUploadCallback();
  for(const [x,fov,light] of [[6,45,false],[16,45,false],[29,45,false],[31,45,true],[5,68,false],[-7,40,false]]){
    mesh.userData.setSceneryLight(light);camera.fov=fov;camera.updateProjectionMatrix();
    frame(x);frame(x+3);
    for(const {start,count} of a.updateRanges)gpu.set(a.array.subarray(start,start+count),start);
    a.onUploadCallback();
    for(const shadow of [false,true]){
      if(shadow)mesh.onBeforeShadow();
      const {start,count}=g.drawRange;
      assert.deepEqual(gpu.subarray(start,start+count),a.array.subarray(start,start+count));
      if(shadow)mesh.onAfterShadow();
    }
  }
  disposeGroup(group);
});

test('a returning meadow plant reuses its matrix and preserves queued uploads while culled',async()=>{
  const {staticPlantBatch}=await import('../src/scenery-buffer-ranges.js');
  const mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),4);
  const matrices=[1,2,3,4,5].map(x=>new THREE.Matrix4().makeTranslation(x,0,0));
  const batch=staticPlantBatch(mesh),attr=mesh.instanceMatrix;
  function show(...items){batch.begin();for(const i of items)batch.add(matrices[i]);batch.finish();}
  show(0,1,2);attr.onUploadCallback();const version=attr.version;
  show(0,1,2);assert.equal(attr.version,version);
  show(0,3,2);assert.deepEqual(attr.updateRanges,[{start:16,count:16}]);
  show(0,3,4);assert.deepEqual(attr.updateRanges,[{start:16,count:32}]);
  const matrix=new THREE.Matrix4();mesh.getMatrixAt(2,matrix);assert.deepEqual(matrix,matrices[4]);
  attr.onUploadCallback();show();assert.equal(mesh.visible,false);
  const empty=attr.version;show(0,3,4);assert.equal(mesh.visible,true);assert.equal(attr.version,empty);
  mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
});
