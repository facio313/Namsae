import assert from 'node:assert/strict';
import test from 'node:test';
import {Box3,OrthographicCamera,PerspectiveCamera,Raycaster,Vector3} from 'three';
import tissues from '../src/crop-study-layout.json' with {type:'json'};
import {botanicalMaterial} from '../src/botanical-surface.js';
import {createPlant,makeHarvestSpecimen} from '../src/model-crops.js';
import {careWindBearing,windFlowVector} from '../src/garden-wind.js';
import {setGardenBreeze,setPlantBreeze,plantWindExposure,cropBreezePose} from '../src/botanical-breeze.js';
import {foliageWetness,gardenRain} from '../src/botanical-rain.js';
import {CROPS} from '../src/farm.js';
import {BEDS,cellPosition} from '../src/navigation.js';

test('restored CPU materials rejoin the current tissue atlas and release its last GPU owner',()=>{
  const older=botanicalMaterial(),neighbor=botanicalMaterial(),before=older.map;
  assert.equal(neighbor.map,before);
  let previousDisposals=0,currentDisposals=0;
  before.addEventListener('dispose',()=>previousDisposals++);
  older.dispose();older.dispose();assert.equal(previousDisposals,0);
  neighbor.dispose();assert.equal(previousDisposals,1);
  const incoming=botanicalMaterial(),after=incoming.map;
  assert.notEqual(after,before);assert.equal(after.image.data,before.image.data);
  after.addEventListener('dispose',()=>currentDisposals++);
  const shader={fragmentShader:'',uniforms:{}};
  older.onBeforeCompile(shader);older.onBeforeCompile(shader);neighbor.onBeforeCompile(shader);
  assert.equal(older.map,after);assert.equal(neighbor.map,after);
  incoming.dispose();neighbor.dispose();neighbor.dispose();assert.equal(currentDisposals,0);
  older.dispose();assert.equal(currentDisposals,1);assert.equal(previousDisposals,1);
});

test('all 21 mature cultivars retain the sowing pose and expose a physical matching harvest',()=>{
  let entries=0;
  for(const [cropId,crop] of Object.entries(CROPS))for(const varietyId of Object.keys(crop.varieties)){
    entries++;
    const young=createPlant(cropId,.05,811,varietyId),grown=createPlant(cropId,1,811,varietyId,.78);
    const fruit=makeHarvestSpecimen(cropId,varietyId);
    try{
      assert.equal(grown.rotation.y,young.rotation.y,cropId);assert.deepEqual(grown.scale,young.scale);
      const mesh=grown.children[0],tip=grown.userData.harvestAnchor;
      assert.ok(tip?.isVector3&&Number.isFinite(tip.length()),cropId+' has a real harvest point');
      assert.ok(!young.userData.harvestAnchor);
      const v=new Vector3(),box=new Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
      assert.ok(box.expandByScalar(.003).containsPoint(tip),cropId+' local harvest point remains on the plant');
      const gs=fruit.geometry,extent=gs.boundingBox.getSize(v);
      assert.ok(Math.abs(Math.max(extent.x,extent.y,extent.z)-.19)<1e-5);
      assert.ok(gs.boundingBox.getCenter(v).length()<1e-5);
      assert.equal(gs.attributes.uv.count,gs.attributes.position.count);assert.ok(gs.index.count>0);
      assert.equal(mesh.material.map,fruit.material.map);
    }finally{young.userData.dispose();grown.userData.dispose();fruit.geometry.dispose();fruit.material.dispose();}
  }
  assert.equal(entries,21);
});

test('the same observed skin covers each standing vegetable and its handheld harvest',()=>{
  const rows=1+Math.max(...Object.values(tissues).map(t=>t[1]));
  for(const [crop,tissue] of [['tomato','tomato-skin'],['eggplant','eggplant-skin'],['pea','pod-skin'],['carrot','carrot-skin'],['pumpkin','squash-rind']]){
    const field=createPlant(crop,1,547,'standard'),fruit=makeHarvestSpecimen(crop,'standard');
    try{
      const [column,row,width]=tissues[tissue];
      for(const geometry of [field.children[0].geometry,fruit.geometry]){
        const uv=geometry.getAttribute('cropStudyUv');assert.ok(uv.normalized);
        const inside=i=>uv.getX(i)*4>=column&&uv.getX(i)*4<column+width&&Math.floor((1-uv.getY(i))*rows)===row;
        const index=geometry.index,texels=new Set();let faces=0;
        for(let k=0;k<index.count;k+=3){
          const a=index.getX(k),b=index.getX(k+1),c=index.getX(k+2);
          if(!inside(a)||!inside(b)||!inside(c))continue;
          for(const i of [a,b,c])texels.add(uv.getX(i)+'/'+uv.getY(i));
          faces++;
        }
        assert.ok(faces>35&&texels.size>24,crop+' carries the registered '+tissue+' study');
      }
    }finally{field.userData.dispose();fruit.geometry.dispose();fruit.material.dispose();}
  }
});

test('weather sways only the live bed and honors shelter and reduced motion without allocating each frame',()=>{
  const record=createPlant('tomato',1,9,'early',.5),outdoors=createPlant('tomato',1,9,'early',.5);
  let depthReleases=0;
  try{
    const mesh=outdoors.children[0],geometry=mesh.geometry;
    setPlantBreeze(outdoors,1);
    const weight=geometry.attributes.plantFlex,indices=geometry.index;
    assert.ok(weight.normalized&&weight.array.some(x=>x===0)&&weight.array.some(x=>x>0));
    assert.equal(record.children[0].geometry.attributes.plantFlex,undefined);
    const shader={vertexShader:'#include <common>\n#include <morphtarget_vertex>',fragmentShader:'',uniforms:{}};
    mesh.material.onBeforeCompile(shader);
    const shadow={vertexShader:'#include <common>\n#include <morphtarget_vertex>',fragmentShader:'',uniforms:{}};
    mesh.customDepthMaterial.onBeforeCompile(shadow);
    mesh.customDepthMaterial.addEventListener('dispose',()=>depthReleases++);
    assert.equal(shadow.uniforms.gardenBreeze,shader.uniforms.gardenBreeze);
    assert.equal(shadow.uniforms.gardenWindExposure,shader.uniforms.gardenWindExposure);
    setGardenBreeze(0,{weatherId:'clear'});const weather=shader.uniforms.gardenBreeze.value;
    setGardenBreeze(1,{weatherId:'wind'});assert.ok(weather.y>0);
    setPlantBreeze(outdoors,.12);assert.equal(shader.uniforms.gardenWindExposure.value,.12);
    setGardenBreeze(2,{weatherId:'wind'},true);assert.equal(weather.y,0);
    assert.equal(geometry.index,indices);assert.equal(geometry.attributes.plantFlex,weight);
  }finally{record.userData.dispose();outdoors.userData.dispose();outdoors.userData.dispose();}
  assert.equal(depthReleases,1);
});

test('distant foliage and fruit keep one draw and restore the full picking surface after both passes',()=>{
  const plant=createPlant('strawberry',1,97,'early',.71,{outdoorDetail:true});
  try{
    const mesh=plant.children[0],geometry=mesh.geometry,near=geometry.drawRange.count;
    const camera=new PerspectiveCamera(42,1,.05,100),renderer={domElement:{height:720}};
    plant.updateMatrixWorld(true);
    const anchor=plant.localToWorld(plant.userData.harvestAnchor.clone());
    const eye=anchor.clone().add(new Vector3(.12,.12,1.7)),ray=new Raycaster(eye,anchor.clone().sub(eye).normalize());
    const before=ray.intersectObject(mesh).map(h=>h.distance);
    assert.ok(before.length>0);
    const index=geometry.index;
    const view=(distance)=>{camera.position.z=distance;camera.updateMatrixWorld();mesh.onBeforeRender(renderer,null,camera);return {...geometry.drawRange};};
    const assertRestored=(after)=>{
      mesh[after]();assert.deepEqual(geometry.drawRange,{start:0,count:near});
      assert.deepEqual(ray.intersectObject(mesh).map(h=>h.distance),before);
    };
    const middle=view(6.6);assert.equal(middle.start,near);assert.ok(middle.count<near*.65);
    assertRestored('onAfterRender');
    const far=view(18);assert.equal(far.start,near+middle.count);assert.ok(far.count<middle.count);
    assertRestored('onAfterRender');
    assert.deepEqual(view(1.5),{start:0,count:near});assertRestored('onAfterRender');
    const sun=new OrthographicCamera(-10,10,10,-10,.1,100);
    mesh.onBeforeShadow({...renderer,getRenderTarget:()=>({height:512})},null,camera,sun);
    assert.deepEqual(geometry.drawRange,far);
    assertRestored('onAfterShadow');assert.deepEqual(view(1.5),{start:0,count:near});
    assert.equal(geometry.index,index);assert.equal(plant.children.length,1);
  }finally{plant.userData.dispose();}
});

test('flowering and ripe bed plants offer pollinators an actual flower attachment',()=>{
  for(const id of ['pea','tomato','strawberry','lavender','pumpkin'])for(const age of [.625,.75,.875,1]){
    const plant=createPlant(id,age,109,'standard',.7);
    try{
      const p=plant.userData.nectarAnchor,geometry=plant.children[0].geometry;
      assert.ok(p?.isVector3,id+' at '+age);
      assert.ok(new Box3().setFromBufferAttribute(geometry.attributes.position).expandByScalar(.002).containsPoint(p));
    }finally{plant.userData.dispose();}
  }
});

test('surface rain follows the weather on exposed leaves and the glass roof keeps it off sheltered crops',()=>{
  const open=createPlant('lettuce',.75,102,'standard',.02,{outdoorDetail:true});
  const enclosed=createPlant('lettuce',.75,105,'standard',.02,{outdoorDetail:true});
  const record=createPlant('lettuce',.75,105,'standard',.02);
  const shader=plant=>{
    const s={vertexShader:'#include <common>',fragmentShader:'#include <normal_fragment_maps>',uniforms:{}};
    plant.children[0].material.onBeforeCompile(s);return s;
  };
  try{
    setPlantBreeze(open,1);setPlantBreeze(enclosed,.12);
    setGardenBreeze(700,{weatherId:'rain',temperature:17,wetness:1});
    const outdoor=shader(open),sheltered=shader(enclosed),archived=shader(record);
    assert.equal(outdoor.uniforms.plantRain,gardenRain);
    assert.ok(gardenRain.value>.99);
    assert.equal(outdoor.uniforms.plantRainExposure.value,1);assert.equal(sheltered.uniforms.plantRainExposure.value,0);
    assert.equal(archived.uniforms.plantRain,undefined);
    setPlantBreeze(enclosed,1);assert.equal(sheltered.uniforms.plantRainExposure.value,1);
    assert.equal(foliageWetness({weatherId:'snow',temperature:-1,wetness:1}),0);
    assert.equal(foliageWetness({weatherId:'clear',temperature:21,wetness:0}),0);
  }finally{for(const plant of [open,enclosed,record])plant.userData.dispose();}
});

test('tall mature cultivars stay inside both rows of the glasshouse even in the driest pose',()=>{
  const v=new Vector3(),delta=new Vector3();
  for(const id of ['pea','tomato','corn'])for(const variety of Object.keys(CROPS[id].varieties)){
    for(const [b,c] of [[0,1],[1,5],[2,0],[3,4]]){
      const plant=createPlant(id,1,97+b*7+c,variety,.6,{trained:id!=='corn',heightLimit:id==='tomato'?1.55:1.59});
      try{
        plant.updateMatrix();const at=cellPosition(b,c),geometry=plant.children[0].geometry,positions=geometry.attributes.position;
        for(const dry of [false,true])for(let i=0;i<positions.count;i++){
          v.fromBufferAttribute(positions,i);
          if(dry)v.add(delta.fromBufferAttribute(geometry.morphAttributes.position[0],i));
          v.applyMatrix4(plant.matrix);const z=Math.abs(at.z-BEDS[b][1]+v.z);
          if(z>.996||.354+v.y>2.29-.50*z/.996)assert.fail(id+' '+variety+' crosses glazing');
        }
      }finally{plant.userData.dispose();}
    }
  }
});

test('tomato and aubergine have a continuous five-lobed corolla at the scale of the open flower',async()=>{
  const {CropForm}=await import('../src/model-wilt.js');
  const {radialFlower}=await import('../src/botanical-organs.js');
  for(const [id,radius,minimum] of [['tomato',.014,.025],['eggplant',.025,.043]]){
    const form=new CropForm(null,id,false),at=new Vector3(.11,.34,-.08);
    form.detailPatches=[];form.trackFlowers=true;
    radialFlower(form,at,.81,radius,id);
    const material=botanicalMaterial(),mesh=form.mesh(material,id);
    try{
      assert.equal(form.nectarPoint,at);assert.equal(form.workFlower,at);
      const geo=mesh.geometry,uv=geo.attributes.uv,pos=geo.attributes.position,v=new Vector3();
      const faces=[];
      function petal(i){return Math.floor(uv.getX(i)*4)+4*Math.floor(uv.getY(i)*7)===15;}
      for(let i=0;i<geo.index.count;i+=3){
        const tri=[0,1,2].map(k=>geo.index.getX(i+k));if(!tri.every(petal))continue;
        faces.push(tri);
      }
      assert.ok(faces.length>40);
      const start=faces[0][0],linked=new Set([start]);
      while(true){
        const before=linked.size;for(const tri of faces)if(tri.some(i=>linked.has(i)))tri.forEach(i=>linked.add(i));
        if(linked.size===before)break;
      }
      assert.equal(linked.size,new Set(faces.flat()).size);
      const tips=[...linked].map(i=>new Vector3().fromBufferAttribute(pos,i)).filter(p=>p.distanceTo(at)>radius*.90);
      let diameter=0;for(const a of tips)for(const b of tips)diameter=Math.max(diameter,a.distanceTo(b));
      assert.ok(diameter>minimum&&diameter<radius*2.12,id+' diameter '+diameter);
      const edges=new Map();
      for(const tri of faces)for(let k=0;k<3;k++){
        const a=tri[k],b=tri[(k+1)%3],key=Math.min(a,b)+'/'+Math.max(a,b);
        if(edges.has(key))edges.delete(key);else edges.set(key,[a,b]);
      }
      const rim=new Map();for(const [a,b] of edges.values())for(const [x,y] of [[a,b],[b,a]]){
        if(!rim.has(x))rim.set(x,[]);rim.get(x).push(y);
      }
      const distance=i=>v.fromBufferAttribute(pos,i).distanceTo(at);
      const lobes=[...rim].filter(([i,neighbors])=>distance(i)>radius*.90&&neighbors.every(j=>distance(j)<distance(i)));
      assert.equal(lobes.length,5);
    }finally{mesh.geometry.dispose();material.dispose();}
  }
});

test('squash fruits rest in the actual soil under the rind across slopes and cultivars',async()=>{
  const {createBed}=await import('../src/raised-bed.js');
  const bed=createBed(3),height=bed.userData.soilHeight,point=new Vector3();
  try{
    for(const [cell,variety] of ['standard','early','heirloom','heirloom','standard','early'].entries()){
      const x=(cell%3-1)*1.29,z=cell<3?-.5:.5,rootY=height(x,z)-.002;
      const crop=createPlant('pumpkin',1,118+cell,variety,1,{soilOffset:(dx,dz)=>height(x+dx,z+dz)-rootY});
      try{
        crop.position.set(x,rootY,z);crop.updateMatrixWorld(true);
        const mesh=crop.children[0],uv=mesh.geometry.attributes.uv;
        let clearance=Infinity;
        for(let i=0;i<uv.count;i++){
          if(Math.floor(uv.getX(i)*4)+4*Math.floor(uv.getY(i)*7)!==7)continue;
          mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld);
          clearance=Math.min(clearance,point.y-height(point.x,point.z));
        }
        assert.ok(clearance<0&&clearance>-.0035,variety+' rind clearance '+clearance);
      }finally{crop.userData.dispose();}
    }
  }finally{bed.userData.dispose();}
});

test('the ovary under a squash flower enlarges continuously before and after fruit set',()=>{
  const point=new Vector3();
  function width(g){
    const crop=createPlant('pumpkin',g,238,'standard');
    try{
      const mesh=crop.children[0],uv=mesh.geometry.attributes.uv,box=new Box3();
      for(let i=0;i<uv.count;i++){
        if(Math.floor(uv.getX(i)*4)+4*Math.floor(uv.getY(i)*7)===7)box.expandByPoint(mesh.getVertexPosition(i,point));
      }
      assert.ok(!box.isEmpty()&&Number.isFinite(box.min.y));
      return box.getSize(point).length();
    }finally{crop.userData.dispose();}
  }
  const bud=width(.25),flower=width(.37),before=width(.529),after=width(.531),ripe=width(1);
  assert.ok(bud>.016&&bud<.05&&flower>bud*1.5);
  assert.ok(after>before&&after-before<.004);
  assert.ok(ripe>after*3);
});

test('crop leaves, their moving shadows and the surface picker use downwind drift while a side screen leaves rain exposed',()=>{
  const crop=createPlant('tomato',3,91,'standard',.68,{outdoorDetail:true});
  try{
    const mesh=crop.children[0],key='bed/coast/0/0',climate={day:15,hour:15,minute:24,weatherId:'rain',temperature:23,humidity:78};
    const base={settings:{screen:3,shade:0,vent:0},mist:0};
    const bearing=careWindBearing({habitat:'coast'},climate),flow=windFlowVector(bearing);
    const sides=['north','east','south','west'],up=sides[Math.round(bearing/90)%4],down=sides[(Math.round(bearing/90)+2)%4];
    const sheltered=plantWindExposure('coast',key,false,{...base,screenFacing:up},climate);
    const backside=plantWindExposure('coast',key,false,{...base,screenFacing:down},climate);
    assert.ok(sheltered<backside);assert.ok(sheltered<.55&&backside>.84);
    crop.rotation.y=.9;crop.updateMatrixWorld(true);setPlantBreeze(crop,sheltered,1,false);
    const shader={vertexShader:'#include <common>',fragmentShader:'',uniforms:{}},shadow={vertexShader:'#include <common>',uniforms:{}};
    mesh.material.onBeforeCompile(shader);mesh.customDepthMaterial.onBeforeCompile(shadow);
    setGardenBreeze(0,climate,false,'coast');
    const direction=shader.uniforms.gardenFlow.value;
    assert.equal(shadow.uniforms.gardenFlow,shader.uniforms.gardenFlow);
    assert.ok(Math.abs(direction.x-flow.x)<1e-10&&Math.abs(direction.y-flow.z)<1e-10);
    const flex=mesh.geometry.attributes.plantFlex;let i=0;
    for(let j=1;j<flex.count;j++)if(flex.getX(j)>flex.getX(i))i=j;
    assert.ok(flex.getX(i)>.1);
    const pose=cropBreezePose(crop,mesh),mean=new Vector3(),offset=new Vector3();
    for(let frame=0;frame<720;frame++){
      setGardenBreeze(frame*.17,climate,false,'coast');offset.set(0,0,0);pose(i,offset);
      mean.add(offset.applyQuaternion(crop.quaternion));
    }
    assert.ok(mean.x*flow.x+mean.z*flow.z>0);
    setGardenBreeze(125,climate,true,'coast');offset.set(0,0,0);pose(i,offset);assert.equal(offset.length(),0);
    assert.equal(shader.uniforms.plantRainExposure.value,1);
  }finally{crop.userData.dispose();}
});
