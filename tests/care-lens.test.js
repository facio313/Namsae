import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BufferGeometry,Color,Float32BufferAttribute,Group,HemisphereLight,Matrix4,Mesh,MeshBasicMaterial,PerspectiveCamera,Ray,Scene,Vector3} from 'three';
import {careCameraPose,careFrameRect,careNorthAngle,careSurveyBounds,clearSurveyCanopy,takeCarePose,writeCarePose} from '../src/care-lens-framing.js';
import {careSurfaceHit,measureCarePlant,presentCareSites} from '../src/care-lens-specimen.js';
import {createCareFill,mergedCareLight} from '../src/care-lens-light.js';
import {createCareLens} from '../src/care-lens-view.js';
import {createCareSilhouettes} from '../src/care-lens-optics.js';
import {createFarm} from '../src/farm.js';

const v=(x=0,y=0,z=0)=>new Vector3(x,y,z);
const rect=(left,top,width,height)=>({left,top,width,height});
const site={kind:'bed',regionId:'meadow',bed:0,cell:0};
test('the north arrow follows the projected soil at any camera bearing, tilt and off-centre viewport',()=>{
  for(const [width,height] of [[390,844],[1200,700]]){
    const camera=new PerspectiveCamera(50,width/height,.01,100);
    camera.setViewOffset(width,height,width*.17,-height*.14,width,height);
    for(const yaw of [0,.6,Math.PI/2,2.8,Math.PI,-1.8,-.55])for(const pitch of [.15,.57,1.2]){
      camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
      camera.lookAt(0,0,0);camera.updateMatrixWorld();
      const a=v().project(camera),b=v(0,0,-.01).project(camera);
      const measured=(Math.round(Math.atan2((b.x-a.x)*width,(b.y-a.y)*height)*180/Math.PI)+360)%360;
      assert.equal(careNorthAngle(camera),measured);
    }
    camera.position.set(0,0,1);camera.lookAt(0,0,0);camera.updateMatrixWorld();assert.equal(careNorthAngle(camera),null);
  }
});
function sample(){
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute([-.2,0,0,.2,0,0,0,.42,0],3));
  geo.setAttribute('color',new Float32BufferAttribute([.1,.7,.15,.1,.7,.15,.1,.7,.15],3));
  geo.setIndex([0,1,2]);geo.computeVertexNormals();return new Mesh(geo,new MeshBasicMaterial());
}
for(const [name,area,slot] of [
  ['phone above controls',rect(0,16,360,780),rect(8,61,344,303)],
  ['desktop next to inspector',rect(24,9,1420,760),rect(36,62,843,655)],
  ['phone landscape',rect(13,18,844,390),rect(19,47,455,328)],
]){
  test('Single plant and neighbouring crowns fit '+name,()=>{
    const camera=new PerspectiveCamera(52,area.width/area.height,.015,130);
    const boxes=[new Box3(v(-.48,.30,1.41),v(.50,1.42,2.30)),new Box3(v(.82,.30,1.49),v(1.61,.93,2.23))];
    const entries=boxes.map((bounds,i)=>({radius:.4,bounds,root:v(i*1.2,.30,1.75),leaf:{point:bounds.max.clone()}}));
    const stage=careFrameRect(area,slot);
    for(const group of [entries.slice(0,1),entries])for(const yaw of [-2.5,0,.67,1.93])for(const pitch of [.18,.6,1.13]){
      const f=careSurveyBounds(group,'plant'),p=careCameraPose(f,{yaw,pitch,zoom:1},stage,area,camera.fov,()=>0);
      writeCarePose(camera,p,p,1,area);
      for(const box of f.boxes)for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
        const a=v(x,y,z).project(camera),px=area.left+(a.x+1)*area.width/2,py=area.top+(1-a.y)*area.height/2;
        assert(px>slot.left&&px<slot.left+slot.width&&py>slot.top&&py<slot.top+slot.height);
      }
    }
  });
}
test('Ray tests use only the chosen instanced rice hill, posed floral section and daughter crown',()=>{
  const mesh=sample(),mat=new Matrix4().makeTranslation(2,0,-3);
  const source={parts:[{mesh,instance:mat,pose:(i,p)=>{p.y+=.09;}}],root:v(2,0,-3)};
  const m=measureCarePlant(source,site,{},v(1,1,3));
  assert(Math.abs(m.bounds.max.y-.51)<1e-5);
  const ray=new Ray(v(2,.27,5),v(0,0,-1));
  const hit=careSurfaceHit(ray,source);assert.equal(hit.part,'leaf');assert(Math.abs(hit.point.z+3)<1e-6);
  assert.equal(careSurfaceHit(new Ray(v(0,.27,5),v(0,0,-1)),source),null);
  assert.equal(careSurfaceHit(ray,{...source,parts:[{...source.parts[0],range:[0,2]}]}),null);
  assert.equal(careSurfaceHit(ray,{...source,limitRadius:.1,root:v(2.3,.1,-3)}),null);
  mesh.geometry.dispose();mesh.material.dispose();
});
test('a young vegetable can stage any visible local watering point in its own planting cell',()=>{
  const mesh=sample(),plant=new Group(),host=new Scene(),avatar=new Group(),farm=createFarm();
  for(const row of farm.regions.meadow.beds)for(const cell of row)cell.cropId=null;
  Object.assign(farm.regions.meadow.beds[0][0],{cropId:'pea',growth:.04});
  mesh.scale.setScalar(.12);plant.add(mesh);host.add(plant,avatar);
  const ctx={farm,region:'meadow',plots:new Map([[0,{mesh:plant}]])},area=rect(0,0,390,844),camera=new PerspectiveCamera(52,390/844,.12,150);
  camera.position.set(1,2,2);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const lens=createCareLens({camera,canvas:{getBoundingClientRect:()=>area},context:()=>ctx,avatar,
    visibleScene:()=>host,light:()=>true,reducedMotion:()=>true,toggle(){},ground:()=>0});
  assert(lens.open([{site,metrics:{moisture:50}}]));lens.viewport(rect(8,45,374,420));
  try{
    assert(lens.focus('ground'));lens.step(0);
    const outline=host.getObjectByName('고를 수 있는 밭흙의 테두리');assert(outline?.isInstancedMesh);assert.equal(outline.userData.careHit,null);
    const hit=(x,z)=>{const at=v(x,0,z).project(camera);return lens.hit((at.x+1)*area.width/2,(1-at.y)*area.height/2);};
    const target=hit(.34,-.36);
    assert.equal(target.soilFace,'ground');assert.deepEqual(target.coreOffsetMm,{x:340,z:-360});
    assert(!hit(0,.52)?.coreOffsetMm);assert(!hit(.48,.44)?.coreOffsetMm);
    const rays=[],screen=v(.34,0,-.36).project(camera);
    lens.watchGroundView(()=>rays.push(lens.hit((1+screen.x)*area.width/2,(1-screen.y)*area.height/2)?.coreOffsetMm));
    lens.step(0);lens.step(0);assert.deepEqual(rays,[target.coreOffsetMm]);
    lens.orbit(.20,0);lens.step(0);assert.equal(rays.length,2);assert.notDeepEqual(rays[1],rays[0]);
    assert(lens.focus('soil',{soilLayer:'surface',coreOffsetMm:target.coreOffsetMm}));
    lens.step(0);assert.equal(rays.length,2);lens.watchGroundView(null);
    assert.deepEqual(lens.coreOffset(site),target.coreOffsetMm);assert(!host.getObjectByName('고를 수 있는 밭흙의 테두리'));
    assert(!farm.plantCare);
  }finally{lens.close(true);mesh.geometry.dispose();mesh.material.dispose();}
});
test('Closing from soil after orbit restores walking pose, lens and real avatar on the same scene',()=>{
  const mesh=sample(),plant=new Group(),host=new Scene(),avatar=new Group();
  host.add(plant,avatar);plant.add(mesh);
  const farm=createFarm();for(const row of farm.regions.meadow.beds)for(const plant of row)plant.cropId=null;
  Object.assign(farm.regions.meadow.beds[0][0],{cropId:'carrot',growth:.64});
  const ctx={farm,region:'meadow',plots:new Map([[0,{mesh:plant}]])};
  assert.equal(presentCareSites(ctx).length,1);
  const area=rect(0,0,780,420),camera=new PerspectiveCamera(43,780/420,.12,170);
  camera.position.set(3,2,4);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  const before=takeCarePose(camera),transitions=[];
  let obstructedEye=null;
  const lens=createCareLens({camera,canvas:{getBoundingClientRect:()=>area},context:()=>ctx,avatar,
    visibleScene:()=>host,light:()=>true,reducedMotion:()=>false,toggle:on=>transitions.push(on),ground:()=>0,
    blocked:ray=>obstructedEye!==null&&ray.origin.distanceTo(obstructedEye)<.01});
  assert(lens.open([{site,metrics:{moisture:66,pests:57}}]));assert.equal(avatar.visible,false);
  lens.viewport(rect(2,16,480,380));for(let i=0;i<30;i++)lens.step(1/30);
  assert(lens.focus('soil'));
  const at={x:.047,y:0,z:.026};
  assert(lens.focus('soil',{point:at,soilLayer:'root',depthCm:7.6}));
  const sampled=host.getObjectByName('흙 시료의 갈라진 단면').parent,v0=sampled.position.clone();
  assert(Math.hypot(v0.x-at.x,v0.z-at.z)<1e-5);
  for(let i=0;i<25;i++)lens.step(1/30);
  const precise=lens.coreHit(site,7.6);assert.equal(precise?.part,'soil');assert.equal(precise.soilFace,'sample');
  assert.deepEqual(lens.coreOffset(site),{x:47,z:26});
  assert(Math.abs(precise.depthCm-7.6)<.004);assert.equal(lens.coreHit({...site,cell:1},7.6),null);assert.equal(lens.coreHit(site,999),null);
  lens.toolPreview({actionId:'measure',metricId:'moisture',phase:'read',hit:precise,value:29});
  const probe=host.getObjectByName('흙층 접촉 측정봉');
  assert(probe.position.distanceTo(precise.point)<1e-8);
  assert(probe.scale.x>0);
  for(const x of [-.04,.36])for(const y of [.65,1.05]){
    const p=probe.localToWorld(v(x,y,.08)).project(camera);
    assert((p.x+1)*390>=2&&(p.x+1)*390<=482);
    assert((1-p.y)*210>=16&&(1-p.y)*210<=396);
  }
  const firstHeight=lens.center.y;assert(lens.focus('soil',{depthCm:3.6}));
  assert(Math.abs(lens.center.y-firstHeight-.04)<.004);
  assert(lens.orbit(-.8,.25));assert(lens.zoom(.69));
  assert(Math.hypot(sampled.position.x-at.x,sampled.position.z-at.z)<1e-5);
  const savedSpot={x:-84,z:102};assert(lens.focus('soil',{coreOffsetMm:savedSpot,depthCm:7.6}));
  assert.deepEqual(lens.coreOffset(site),savedSpot);assert(lens.orbit(.65,0));assert.deepEqual(lens.coreOffset(site),savedSpot);
  assert.equal(lens.focus('soil',{coreOffsetMm:{x:1000,z:0},depthCm:7.6}),false);
  assert(lens.focus('soil',{coreSide:'east',depthCm:7.6}));
  const east=lens.coreOffset(site);assert.deepEqual(east,{x:300,z:0});
  lens.zoom(2.5);lens.step(1);obstructedEye=camera.position.clone();
  assert(lens.focus('soil',{coreSide:'west',depthCm:7.6}));assert.deepEqual(lens.coreOffset(site),{x:-east.x,z:0});
  // A support at the previous vantage point blocks its ray during the move.
  assert.equal(lens.coreHit(site,7.6)?.soilFace,'sample');
  obstructedEye=camera.position.clone();assert.equal(lens.coreHit(site,7.6),null);obstructedEye=null;
  assert(lens.focus('soil',{coreOffsetMm:savedSpot,depthCm:7.6}));assert.deepEqual(lens.coreOffset(site),savedSpot);
  assert(lens.feedback('loosen',1));for(let i=0;i<55;i++)lens.step(1/30);lens.close();
  for(let i=0;i<25;i++)lens.step(1/30);
  assert.deepEqual(transitions,[true,false]);assert.equal(host.children.length,2);assert.equal(avatar.visible,true);
  assert.equal(camera.near,.12);assert(!camera.view?.enabled);assert.equal(camera.zoom,before.zoom);
  assert(camera.position.distanceTo(before.eye)<1e-11);assert(camera.quaternion.angleTo(before.quaternion)<1e-7);
  mesh.geometry.dispose();mesh.material.dispose();
});

test('replacing the selected tissue retains its drawn highlight until the next plant is drawn',()=>{
  const marks=createCareSilhouettes(),plants=[sample(),sample(),sample()];
  const originals=plants.map(p=>p.material),released=[0,0,0];
  function select(index){
    const plant=plants[index];
    marks.sync([{parts:[{mesh:plant,kind:'fruit'}]}],'plant');
    assert.notEqual(plant.material,originals[index]);
    plant.material.addEventListener('dispose',()=>released[index]++);
  }
  try{
    select(0);marks.afterDraw();select(1);select(2);
    assert.deepEqual(released,[0,1,0]);assert.equal(plants[0].material,originals[0]);
    marks.afterDraw();assert.deepEqual(released,[1,1,0]);
    marks.clear();assert.deepEqual(released,[1,1,1]);assert.equal(plants[2].material,originals[2]);
  }finally{marks.clear();for(const plant of plants){plant.geometry.dispose();plant.material.dispose();}}
});

test('Closing care blends toward the live walking camera when the gardener starts moving',()=>{
  const host=new Scene(),plant=new Group(),avatar=new Group(),mesh=sample();
  host.add(plant,avatar);plant.add(mesh);
  const farm=createFarm(),ctx={farm,region:'meadow',plots:new Map([[0,{mesh:plant}]])};
  Object.assign(farm.regions.meadow.beds[0][0],{cropId:'carrot',growth:.64});
  const area=rect(0,0,780,420),camera=new PerspectiveCamera(43,780/420,.12,170);
  camera.position.set(3,2,4);camera.lookAt(0,0,0);
  const lens=createCareLens({camera,canvas:{getBoundingClientRect:()=>area},context:()=>ctx,avatar,
    visibleScene:()=>host,light:()=>true,reducedMotion:()=>false,toggle(){},ground:()=>0});
  try{
    assert(lens.open([{site,metrics:{moisture:66}}]));lens.step(1);lens.close();
    const closeEye=camera.position.clone(),walkEye=v(3.2,2,4.1);
    camera.position.copy(walkEye);camera.lookAt(.2,0,.1);
    const walkRotation=camera.quaternion.clone();
    lens.followWalkingCamera(.1);
    assert(lens.rendering);
    assert(camera.position.distanceTo(walkEye)<closeEye.distanceTo(walkEye));
    assert(camera.position.distanceTo(walkEye)>.01);
    walkEye.x+=.3;camera.position.copy(walkEye);camera.quaternion.copy(walkRotation);
    lens.followWalkingCamera(.35);
    assert(!lens.rendering);assert(avatar.visible);assert.equal(camera.near,.12);
    assert(camera.position.distanceTo(walkEye)<1e-10);assert(camera.quaternion.angleTo(walkRotation)<1e-7);
  }finally{lens.close(true);mesh.geometry.dispose();mesh.material.dispose();}
});

test('A leaf entirely inside the lens near plane cannot hide a visible root sample',()=>{
  const mesh=sample(),ray=new Ray(v(0,.2,.008),v(0,0,-1));
  assert(careSurfaceHit(ray,{root:v(),parts:[{mesh}]}));
  assert.equal(careSurfaceHit(ray,{root:v(),parts:[{mesh}]},.018),null);
  mesh.geometry.dispose();mesh.material.dispose();
});

test('Box selection resolves the visible crown, excludes a hidden tray and ignores an empty part of the world',async()=>{
  const {createCareSelectionPicker}=await import('../src/care-lens-selection.js');
  const farm=createFarm();for(const row of farm.regions.meadow.beds)for(const plant of row)plant.cropId=null;
  const plots=new Map(),host=new Scene();
  for(let i=0;i<3;i++){
    const mesh=sample(),plant=new Group();plant.add(mesh);plant.position.x=(i-1)*.48;host.add(plant);
    Object.assign(farm.regions.meadow.beds[0][i],{cropId:'pea',growth:.58});plots.set(i,{mesh:plant});
  }
  plots.get(2).mesh.visible=false;
  const canvasRect=rect(21,18,960,540),camera=new PerspectiveCamera(44,960/540,.12,190);
  camera.position.set(0,.21,2.1);camera.lookAt(0,.21,0);camera.updateMatrixWorld();host.updateMatrixWorld(true);
  const picker=createCareSelectionPicker({camera,canvas:{getBoundingClientRect:()=>canvasRect},context:()=>({farm,region:'meadow',plots})});
  const found=picker.inRect(rect(22,19,957,535)).map(s=>s.cell).sort();
  assert.deepEqual(found,[0,1]);
  assert.deepEqual(picker.inRect(rect(34,30,20,21)),[]);assert.deepEqual(picker.inRect(rect(-80,300,40,190)),[]);
  const clipped=picker.inRect(canvasRect,rect(21,18,455,540));assert(clipped.every(s=>s.cell===0||s.cell===1));
  for(const {mesh:plant} of plots.values()){plant.children[0].geometry.dispose();plant.children[0].material.dispose();}
});

test('A profile and its depth lens use the cultivated container’s centimetre intervals',async()=>{
  const {careSoilLayers}=await import('../src/plant-care-water.js');
  const {coreSize,soilBand,soilCoreDepth,soilCoreHeight,soilDepthOf,careSoilSample}=await import('../src/care-lens-anchors.js');
  const root=v(1,.94,2),bounds=new Box3(v(.85,.94,1.88),v(1.21,1.26,2.17));
  for(const [kind,depth] of [['tray',5],['bed',24],['tree',42],['rice',28]]){
    const layers=careSoilLayers({address:{kind}}),e={site:{kind},root,bounds,radius:.2,layers,sampleYaw:.43};
    const cmInWorld=(soilCoreHeight(0)-soilCoreHeight(1/depth))*coreSize(e);
    assert(Math.abs(cmInWorld-.01)<1e-10);
    assert(Math.abs(soilCoreDepth(soilCoreHeight(2.3/depth))*depth-2.3)<1e-10);
    for(const {id} of layers)assert.equal(soilBand(soilDepthOf(id,layers),layers),id);
    const a=careSoilSample(e,-.6),b=careSoilSample(e,1.7);
    assert(a.base.distanceTo(b.base)<1e-10,'Orbiting leaves the soil sample in its original field position.');
  }
});

test('a broad tomato canopy leaves the sampling shoe inside its own six planting cells at every approach',async()=>{
  const {cellPosition,BED_CELL_SPACING}=await import('../src/navigation.js');
  const {careSoilSample}=await import('../src/care-lens-anchors.js');
  for(let cell=0;cell<6;cell++){
    const {x,z}=cellPosition(0,cell),root=v(x,0,z),bounds=new Box3(v(x-.65,0,z-.65),v(x+.65,1,z+.65));
    const plant={site:{...site,cell},root,bounds,radius:1,layers:[{depth:[0,24]}]};
    for(let angle=0;angle<72;angle++){
      const {base,size}=careSoilSample(plant,angle*Math.PI/36),rim=size*.254;
      assert(Math.abs(base.x-x)+rim<=BED_CELL_SPACING.x/2);
      assert(Math.abs(base.z-z)+rim<=BED_CELL_SPACING.z/2);
    }
  }
});

test('Group reading flags appear only for a meaningful cultivar-relative difference',async()=>{
  const {groupCareReadings}=await import('../src/care-lens-readings.js');
  const item=(value,cropId='carrot')=>({cropId,varietyId:'standard',growth:.7,metrics:{moisture:value}});
  assert.deepEqual(groupCareReadings([item(49),item(57)],'moisture'),[]);
  assert.deepEqual(groupCareReadings([item(5),item(6)],'moisture'),[]);
  assert.deepEqual(groupCareReadings([item(5),item(58),item(93)],'moisture').map(x=>x.status),['low','ok','high']);
  assert.deepEqual(groupCareReadings([item(5)],'moisture'),[]);
});

test('one orchard root can display different nutrient needs on its leafing stock and fruiting graft',async()=>{
  const {groupCareReadings}=await import('../src/care-lens-readings.js');
  const branch=(site,phase)=>({site,cropId:'apple',varietyId:'standard',growth:.94,
    development:{nutrientPhase:phase},metrics:{potassium:42}});
  const row=[branch({kind:'tree',slot:0},'leaf'),branch({kind:'graft',slot:0},'fruit')];
  assert.deepEqual(groupCareReadings(row,'potassium').map(r=>r.status),['ok','low']);
  row[1].development.nutrientPhase='leaf';assert.deepEqual(groupCareReadings(row,'potassium'),[]);
});

test('contact instruments track the exact picked point, keep a real reading and clear after release',async()=>{
  const {createCareSceneDetails}=await import('../src/care-lens-details.js');
  const scene=new Scene(),details=createCareSceneDetails(scene,true),camera=new PerspectiveCamera(52,1,.018,100);
  camera.position.set(0,1,3);
  const item={key:'bed/meadow/0/0',site,root:v(),soilRoot:v(),radius:.20,leaf:{point:v(0,.28,0)},metrics:{ph:6.4,wind:2.5}};
  const hit={site,part:'soil',point:{x:.1,y:.12,z:.3}};
  try{
    for(const [metricId,name] of [['ph','흙층 접촉 측정봉'],['wind','현장 풍속계'],['temperature','현장 기후 측정기'],['pests','잎 관찰용 황동 확대경']]){
      details.toolPreview({actionId:'measure',metricId,phase:'press',hit,dose:1},item,camera);
      const tool=scene.getObjectByName(name);assert(tool);
      assert(tool.position.distanceTo(new Vector3(hit.point.x,hit.point.y,hit.point.z))<.03);
      details.tick(.1,true,camera);
      details.toolPreview({actionId:'measure',metricId,phase:'read',value:2.5,hit},item,camera);
      details.tick(.3,false,camera);assert(scene.getObjectByName(name));
      details.tick(.7,false,camera);assert(!scene.getObjectByName(name));
    }
    details.toolPreview({actionId:'measure',metricId:'ph',phase:'release',hit},item,camera);
    assert(!scene.getObjectByName('흙층 접촉 측정봉'));
  }finally{details.dispose();}
});

test('a ripe eggplant keeps its calyx aphid and shears a separate leaf blade',async()=>{
  const {createPlant}=await import('../src/model-crops.js');
  const {createCareSceneDetails}=await import('../src/care-lens-details.js');
  const object=createPlant('eggplant',1,9),mesh=object.getObjectByName('eggplant foliage');
  const scene=new Scene(),details=createCareSceneDetails(scene,true);
  try{
    const source={root:v(),parts:[{mesh}]},item=measureCarePlant(source,site,{pests:16,disease:16},v(1,.7,1.4));
    const calyx=item.leaves.find(leaf=>leaf.calyx),blade=item.leaves.find(leaf=>!leaf.calyx);
    assert(calyx&&blade,'both authored tissues exist on the rendered plant');
    const overCalyx=new Ray(calyx.point.clone().addScaledVector(calyx.normal,.0001),calyx.normal.clone().negate());
    assert.equal(careSurfaceHit(overCalyx,source)?.organ,'calyx');
    item.leaf=calyx;
    details.set([item],'leaf',0);
    const ids={pest:new Set(),lesion:new Set()};
    scene.traverse(m=>{for(const mark of m.userData.careLeafMarks??[])if(mark){
      ids[mark.kind].add(mark.id);assert.equal(mark.organ,mark.kind==='pest'?'calyx':undefined);
    }});
    assert.deepEqual([...ids.pest],[calyx.sampleId]);
    assert.deepEqual([...ids.lesion],[blade.sampleId]);
    assert(careSurveyBounds([item],'leaf',0,undefined,'pests').center.distanceTo(calyx.point)<1e-6);
    assert(careSurveyBounds([item],'leaf',0,undefined,'disease').center.distanceTo(blade.point)<1e-6);
  }finally{details.dispose();object.userData.dispose();}
});

test('visible aphids and their picking triangles follow the same deformed leaf surface',async()=>{
  const {createCareSceneDetails}=await import('../src/care-lens-details.js');
  const {Raycaster}=await import('three');
  const mesh=sample(),scene=new Scene(),camera=new PerspectiveCamera(44,1,.018,100);
  const source={root:v(),parts:[{mesh,pose:(i,p)=>{p.x+=wind;},poseMargin:.04,kind:'leaf'}]};
  const details=createCareSceneDetails(scene,true);let wind=0;
  try{
    const eye=v(0,.24,.38),item=measureCarePlant(source,site,{pests:92,disease:89},eye);
    assert(item.leaf.follow);
    details.set([item],'leaf',0);camera.position.copy(eye);
    const body=[];scene.traverse(m=>{if(m.userData.careHit?.part==='pest')body.push(m);});
    assert(body.length>0);
    const at=m=>{const matrix=new Matrix4();m.getMatrixAt(0,matrix);return v().setFromMatrixPosition(matrix);};
    const first=at(body[0]),old=first.clone();
    const ray=()=>{
      const eye=first.clone().addScaledVector(item.leaf.normal,.008);
      return new Raycaster(eye,item.leaf.normal.clone().negate(),0,.02);
    };
    const caught=details.hit(ray());assert.equal(caught?.part,'pest');assert.equal(caught.mark.kind,'pest');
    const spots=[];scene.traverse(m=>{if(m.userData.careLeafMarks?.[0]?.kind==='lesion')spots.push(m);});
    assert(spots.length>0,'a crowded small plant still displays its diseased tissue');
    wind=.026;details.tick(.08,false,camera);first.copy(at(body[0]));
    assert(Math.abs(first.x-old.x-wind)<1e-6);
    assert.equal(details.hit(ray())?.part,'pest');
    first.copy(old);assert.equal(details.hit(ray()),null);
    details.feedback('removePests',.6,item,caught);first.copy(old);first.x+=wind;
    assert.notEqual(details.hit(ray())?.mark?.kind,'pest');
    const remaining=[];scene.traverse(m=>{if(m.userData.careLeafMarks?.[0]?.kind==='lesion')remaining.push(m);});
    assert(remaining.length>0,'removing the aphid preserves lesions on the same leaf');
    item.metrics={pests:0,disease:0,nitrogen:65,humidity:65};details.set([item],'leaf',0);
    assert.equal(details.hit(ray()),null);
  }finally{details.dispose();mesh.geometry.dispose();mesh.material.dispose();}
});

test('group tool visits only the specimens changed by the transaction, in contact order',()=>{
  const host=new Scene(),avatar=new Group(),plots=new Map(),farm=createFarm(),camera=new PerspectiveCamera(45,1,.12,130),area=rect(0,0,550,550);
  const sites=[0,1,2].map(cell=>({...site,cell}));
  for(const i of sites.keys()){
    const plant=new Group();plant.position.z=i;plant.add(sample());host.add(plant);plots.set(i,{mesh:plant});
    Object.assign(farm.regions.meadow.beds[0][i],{cropId:'tomato',growth:.67});
  }
  camera.position.set(2,2,3);camera.lookAt(0,.2,1);camera.updateMatrixWorld();
  const lens=createCareLens({camera,canvas:{getBoundingClientRect:()=>area},context:()=>({farm,plots,region:'meadow'}),
    visibleScene:()=>host,avatar,light:()=>true,reducedMotion:()=>true,toggle(){},ground:()=>0});
  try{
    assert(lens.open(sites.map(s=>({site:s}))));
    assert(lens.feedback('water',.5,{site:sites[1],part:'soil',point:{x:0,y:0,z:1}},[sites[0],sites[2]]));
    const work=host.getObjectByName('돌봄 도구 작업'),model=work.children[0],visited=new Set();
    for(let i=0;i<18;i++){
      lens.step(.14);
      if(model.parent)visited.add(Math.round(model.position.z));
    }
    assert.deepEqual([...visited],[0,2]);
    assert(lens.feedback('water',.5,{site:sites[2]},[sites[0],sites[2]]));
    assert.equal(Math.round(work.children[0].position.z),2);
  }finally{
    lens.close(true);for(const {mesh:group} of plots.values()){const mesh=group.children[0];mesh.geometry.dispose();mesh.material.dispose();}
  }
});

test('a narrow soil inspection clears foreground reeds only over the real sample after a mobile view offset',async()=>{
  const {careSampleWindow}=await import('../src/care-lens-window.js');
  const lens=careSampleWindow(),camera=new PerspectiveCamera(54,195/422,.01,20);
  camera.position.set(0,.5,3);camera.lookAt(v(0,.5,0));camera.updateMatrixWorld();
  const core=new Box3(v(-.12,.35,-.07),v(.12,.65,.07)),axis=new Ray(camera.position.clone(),v(0,0,-1));
  for(const offset of [0,65]){
    camera.setViewOffset(195,422,0,offset,195,422);lens.frame(core,camera);
    assert(lens.cleared(axis,v(0,.5,.6)));assert(!lens.cleared(axis,v(0,.5,-.5)));
    assert(!lens.cleared(axis,v(.5,.5,.6)));assert(!lens.cleared(new Ray(v(1,1,3),v(0,0,-1)),v(0,.5,.6)));
  }
  lens.frame(null,camera);assert(!lens.cleared(axis,v(0,.5,.6)));
});

test('one camera search reuses exact swaying vertices and a new search samples their new pose',async()=>{
  const {prepareCareSight}=await import('../src/care-lens-specimen.js');
  const mesh=sample();mesh.rotation.y=.22;mesh.scale.set(1.1,.86,.74);
  let wind=0,vertices=0;
  const source={root:v(),parts:[{mesh,poseMargin:.15,pose(i,point){vertices++;point.x+=wind;}}]};
  const rays=[-.15,-.07,0,.08,.16].map(x=>new Ray(v(x,.12,1),v(0,0,-1)));
  const result=(r,s)=>{const hit=careSurfaceHit(r,s);return hit?[hit.part,hit.point.toArray(),hit.distance]:null;};
  try{
    for(const offset of [0,.10]){
      wind=offset;const expected=rays.map(r=>result(r,source));
      const snapshot=prepareCareSight(source);vertices=0;
      assert.deepEqual(rays.map(r=>result(r,snapshot)),expected);
      const calls=vertices;assert(calls>0&&calls<=3);
      assert.deepEqual(rays.map(r=>result(r,snapshot)),expected);assert.equal(vertices,calls);
    }
  }finally{mesh.material.dispose();mesh.geometry.dispose();}
});

test('a bed canopy parts only in front of its own exposed sample and restores the living crop material',async()=>{
  const {createSoilCanopyWindow}=await import('../src/care-lens-window.js');
  const leaf=sample(),neighbor=sample(),base=leaf.material,window=createSoilCanopyWindow();
  const camera=new PerspectiveCamera(52,1,.01,20);camera.position.set(0,0,3);camera.lookAt(v());camera.updateMatrixWorld();
  const held='bed/meadow/0/0',other='bed/meadow/0/1',axis=new Ray(camera.position,v(0,0,-1));
  let disposed=false;
  try{
    window.set({site,key:held,parts:[{mesh:leaf}]});
    const altered=leaf.material;assert.notEqual(altered,base);assert.notEqual(neighbor.material,altered);
    altered.addEventListener('dispose',()=>{disposed=true;});
    window.set({site,key:held,parts:[{mesh:leaf}]});assert.equal(leaf.material,altered);
    const broad=new Box3(v(-2,-2,-1),v(2,2,1));
    window.frame(broad,camera,[v(-.2,-.3,0),v(.2,-.3,0),v(-.2,.3,0),v(.2,.3,0)]);
    assert(window.cleared(held,axis,v(0,0,.3)));assert(!window.cleared(other,axis,v(0,0,.3)));
    assert(!window.cleared(held,axis,v(.8,0,.3)));assert(!window.cleared(held,axis,v(0,0,-.3)));
    window.afterDraw();
    window.set({site,key:held,parts:[{mesh:neighbor}]});
    assert.equal(leaf.material,base);assert(!disposed);
    window.afterDraw();assert(disposed);
    window.set(null);assert(!window.cleared(held,axis,v(0,0,.3)));
  }finally{window.set(null);for(const mesh of [leaf,neighbor]){mesh.geometry.dispose();mesh.material.dispose();}}
});

test('a reserved watering spot lands on the indicated slope even after orbiting and clicking another point',async()=>{
  const {wateringContact}=await import('../src/care-lens-watering.js');
  const root=v(4,1,-3),siteKey='bed/coast/0/0',grade=(x,z)=>1+.2*(x-4)-.1*(z+3);
  const item={site,key:siteKey,soilRoot:root,soilHeight:grade,sampleAt:v(3.8,1,-2.95)};
  const hit={waterSpot:{key:siteKey,x:125,z:-200},point:v(3.9,1,-3),soilFace:'ground'};
  const at=wateringContact(item,hit,{position:v(-4,2,1)});
  assert(at.distanceTo(v(4.125,grade(4.125,-3.2),-3.2))<1e-10);
});

test('the tilted gardener can feeds separate rose holes down to the touched soil slope',async()=>{
  const {createCareSceneDetails}=await import('../src/care-lens-details.js');
  const {gardenerWateringCan}=await import('../src/model-tools.js');
  const scene=new Scene(),details=createCareSceneDetails(scene,true),camera=new PerspectiveCamera(54,1,.018,100);
  camera.position.set(1,1,2);
  const grade=(x,z)=>.2+.16*x-.03*z;
  const item={key:'bed/meadow/0/0',site,soilRoot:v(0,.2,0),root:v(0,.2,0),soilHeight:grade,radius:.4};
  const contact=v(.062,grade(.062,.11),.11),material=new MeshBasicMaterial(),sampleCan=gardenerWateringCan(material);
  try{
    details.feedback('water',1,item,{part:'soil',soilFace:'ground',point:contact},[],camera);
    const can=scene.getObjectByName('정원사의 황동 물뿌리개'),jets=scene.getObjectByName('살수판에서 흙으로 흐르는 물');
    assert.equal(jets.count,0);
    details.tick(.91,false,camera);scene.updateMatrixWorld(true);
    const jetEnds=new Set(),m=new Matrix4(),segments=6;
    for(let i=0;i<jets.count/segments;i++){
      jets.getMatrixAt(i*segments,m);const source=v(0,-.5,0).applyMatrix4(m);
      const hole=sampleCan.outlets.findIndex(p=>p.clone().applyMatrix4(can.matrixWorld).distanceTo(source)<1e-5);
      assert(hole>=0);jetEnds.add(hole);
      jets.getMatrixAt((i+1)*segments-1,m);const point=v(0,.5,0).applyMatrix4(m);
      assert(Math.abs(point.y-grade(point.x,point.z))<1e-6);
      if(i===0)assert(point.distanceTo(contact)<1e-6);
    }
    assert.equal(jetEnds.size,5);assert(scene.getObjectByName('물이 닿은 흙').visible);
    details.tick(1.4,false,camera);assert.equal(scene.getObjectByName('살수판에서 흙으로 흐르는 물'),undefined);
  }finally{details.dispose();sampleCan.mesh.geometry.dispose();material.dispose();}
});

test('soil watering returns to the sampled depth and orbit, and reduced motion holds that exact view',()=>{
  for(const still of [false,true]){
    const mesh=sample(),host=new Scene(),plant=new Group(),avatar=new Group();
    host.add(plant,avatar);plant.add(mesh);const farm=createFarm(),area=rect(0,0,720,540);
    Object.assign(farm.regions.meadow.beds[0][0],{cropId:'tomato',growth:.84});
    const camera=new PerspectiveCamera(52,720/540,.1,100);camera.position.set(1,1.4,2);camera.lookAt(v());camera.updateMatrixWorld();
    const ctx={farm,region:'meadow',plots:new Map([[0,{mesh:plant}]])};
    const lens=createCareLens({camera,canvas:{getBoundingClientRect:()=>area},context:()=>ctx,visibleScene:()=>host,
      avatar,light:()=>true,reducedMotion:()=>still,toggle(){},ground:()=>0});
    const settle=()=>{for(let i=0;i<23;i++)lens.step(.13);};
    try{
      assert(lens.open([{site}]));lens.focus('soil',{depthCm:7.6});lens.orbit(.36,.11);lens.zoom(.82);settle();
      const before=takeCarePose(camera),center=lens.center.clone(),core=host.getObjectByName('흙 시료의 갈라진 단면').parent;
      assert(lens.feedback('water',.9));lens.step(.13);
      assert.equal(core.visible,still);assert.equal(!!host.getObjectByName('정원사의 황동 물뿌리개'),!still);
      if(still)assert(before.eye.distanceTo(camera.position)<1e-8);
      settle();assert(core.visible);assert(!host.getObjectByName('정원사의 황동 물뿌리개'));
      assert(before.eye.distanceTo(camera.position)<1e-8);assert(Math.abs(camera.zoom-before.zoom)<1e-8);
      assert(center.distanceTo(lens.center)<1e-8);
      if(!still){
        lens.feedback('water',.6);lens.orbit(.12,0);
        assert(core.visible);assert(!host.getObjectByName('정원사의 황동 물뿌리개'));
      }
    }finally{lens.close(true);mesh.geometry.dispose();mesh.material.dispose();}
  }
});

test('a six-plant phone survey can see past the actual woodland crown in front of the bed',async()=>{
  const {shootSightCost}=await import('../src/care-lens-canopy.js'),{careOpeningView}=await import('../src/care-lens-sight.js');
  const area=rect(0,0,390,844),open=rect(9,49,372,438),stage=careFrameRect(area,open);
  const farm=createFarm(),ctx={farm,region:'meadow',plots:new Map()},entry=(x,z)=>({key:x+'/'+z,
    root:v(x,.35,z),radius:.25,bounds:new Box3(v(x-.40,.34,z-.35),v(x+.40,.60,z+.35)),leaf:{point:v(x,.55,z)}});
  const peers=[entry(-1.3,-.5),entry(0,-.5),entry(1.3,-.5),entry(-1.3,.5),entry(0,.5),entry(1.3,.5)];
  const selected=peers[1],frame=careSurveyBounds(peers,'plant'),origin={yaw:0,pitch:.85,zoom:1};
  const old=careCameraPose(frame,origin,stage,area,52),at=old.eye.clone().lerp(frame.center,.27),bins=new Map();
  const shoot={x:at.x,y:at.y,z:at.z,bound:1.20,habit:1};bins.set(Math.floor(at.x/5)+','+Math.floor(at.z/5),[shoot,{...shoot,y:at.y+.10},{...shoot,x:at.x+.16}]);
  ctx.scenicSight=(from,to)=>shootSightCost(bins,5,from,to,0);
  assert(ctx.scenicSight(old.eye,frame.center)>.9);
  const chosen=careOpeningView([selected],frame,origin,area,open,52,()=>ctx,()=>0,undefined,peers);
  const next=careCameraPose(frame,{...chosen,zoom:1},stage,area,52);
  assert(ctx.scenicSight(next.eye,selected.leaf.point)<.14);
  assert(ctx.scenicSight(next.eye,frame.center)<.14);
  const blockedOffset=old.eye.clone().sub(frame.center).normalize(),oldDistance=old.distance;
  clearSurveyCanopy(old,frame,selected.leaf.point,ctx.scenicSight);
  assert(ctx.scenicSight(old.eye,frame.center)<.15);
  assert(old.eye.clone().sub(frame.center).normalize().dot(blockedOffset)>.999999);
  assert(old.distance<oldDistance&&old.zoom<1);
  const camera=new PerspectiveCamera(52,area.width/area.height,.015,130);
  writeCarePose(camera,old,old,1,area);
  for(const box of frame.boxes)for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    const q=v(x,y,z).project(camera),px=(1+q.x)*area.width*.5,py=(1-q.y)*area.height*.5;
    assert(px>=open.left&&px<=open.left+open.width&&py>=open.top&&py<=open.top+open.height);
  }
});

test('a seed tray approach checks the physical cabinet that reappears when inspection opens',async()=>{
  const {careOpeningView,clearCareFixtures}=await import('../src/care-lens-sight.js');
  const {cottageShelf}=await import('../src/cottage-furniture.js');
  const mat=new MeshBasicMaterial(),{shelf,base}=cottageShelf(mat,{wood:'#806040',dark:'#604530',accent:'#777744',linen:'#c1ba99',lower:'#77704f'});
  const root=v(-.917,.91,-2.32),address={kind:'tray',regionId:'meadow',slot:0};
  const entry={site:address,key:'tray/meadow/0',root,radius:.17,bounds:new Box3(v(-1.03,.91,-2.41),v(-.80,1.09,-2.24)),leaf:{point:v(-.92,1.04,-2.35)}};
  const ctx={farm:createFarm(),region:'meadow',room:{kind:'cottage',careFixtures:()=>[shelf,base]}};
  const canvas=rect(0,0,390,844),stage=rect(9,49,372,361),frame=careSurveyBounds([entry],'plant');
  const initial={yaw:2.37,pitch:.45,zoom:1},ray=new Ray(),source={root,parts:[{mesh:shelf},{mesh:base}]};
  function blocked(view){
    const p=careCameraPose(frame,view,careFrameRect(canvas,stage),canvas,56);
    ray.set(p.eye,entry.leaf.point.clone().sub(p.eye).normalize());
    return (careSurfaceHit(ray,source)?.distance??Infinity)<p.eye.distanceTo(entry.leaf.point)-.01;
  }
  try{
    shelf.visible=false;assert(blocked(initial));
    const clear=careOpeningView([entry],frame,initial,canvas,stage,56,()=>ctx);
    assert(!blocked({...clear,zoom:1}));
    // The tall seedling refits the desktop lens behind a shelf, even when
    // the earlier young specimen was clear at precisely the same bearing.
    const center=v(-.9313,.9838,-2.3041),eye=v(-.6521,1.2063,-2.6029),distance=center.distanceTo(eye);
    ray.set(eye,center.clone().sub(eye).normalize());
    assert(careSurfaceHit(ray,source).distance<distance);
    const corrected=clearCareFixtures({center,eye:eye.clone(),distance,zoom:1},[shelf,base]);
    assert(corrected.distance<distance&&corrected.distance>.34);
    assert(Math.abs(corrected.zoom/corrected.distance-1/distance)<1e-9);
    ray.set(corrected.eye,center.clone().sub(corrected.eye).normalize());
    assert((careSurfaceHit(ray,source)?.distance??Infinity)>corrected.distance);
  }finally{shelf.geometry.dispose();base.geometry.dispose();mat.dispose();}
});

test('a ripe scion opens with its tied union visible beside the host trunk',async()=>{
  const {createOrchard}=await import('../src/orchard-3d.js');
  const {carePlantSource}=await import('../src/care-lens-specimen.js');
  const {careOpeningView}=await import('../src/care-lens-sight.js');
  const group=new Group(),grove=createOrchard(group,'meadow',{groundHeight:()=>0});
  try{
    const stock={fruitId:'plum',varietyId:'standard',stage:'ripe',maturity:1,ripeness:1,pruned:false,fruitCount:3};
    const scion={branch:{fruitId:'plum',varietyId:'early',stage:'ripe',union:1,ripeness:1,quantity:1}};
    grove.sync([stock,null],[scion,null]);group.updateMatrixWorld(true);
    const ctx={region:'meadow',grove},site={kind:'graft',regionId:'meadow',slot:0};
    const source=carePlantSource(ctx,site),host=carePlantSource(ctx,{...site,kind:'tree'});
    const entry=measureCarePlant(source,site,{},source.root.clone().add(v(1,1,-3))),frame=careSurveyBounds([entry],'plant');
    const area=rect(0,0,1240,800),open=rect(18,56,847,690),stage=careFrameRect(area,open),ray=new Ray();
    const covered=view=>{
      const p=careCameraPose(frame,{...view,zoom:1},stage,area,44);
      ray.set(p.eye,entry.root.clone().sub(p.eye).normalize());
      return p.eye.distanceTo(entry.root)-(careSurfaceHit(ray,host)?.distance??Infinity);
    };
    const origin={yaw:2.94,pitch:.46,zoom:1};assert(covered(origin)>.20);
    const chosen=careOpeningView([entry],frame,origin,area,open,44,()=>ctx);
    assert(covered(chosen)<.10);
  }finally{grove.dispose();}
});

test('a portrait wetland inspection can see the taro under its extended physical reed screen',async()=>{
  const {createMistRoom}=await import('../src/mist-room.js');
  const {enterMistGarden,restoreMistGarden}=await import('../src/mist-garden.js');
  const {carePlantSource,careFixturePart}=await import('../src/care-lens-specimen.js');
  const {blocksCareSight}=await import('../src/care-lens-occlusion.js');
  const {careOpeningView}=await import('../src/care-lens-sight.js');
  const farm=createFarm(),mistGarden=restoreMistGarden(null,farm);enterMistGarden(mistGarden,farm);
  Object.assign(mistGarden.plots[0],{cropId:'taro',varietyId:'standard',growth:1,shade:true});
  const room=createMistRoom('meadow',{farm,mistGarden});
  try{
    room.sync();room.scene.updateMatrixWorld(true);
    const address={kind:'mist',regionId:'mist',slot:0},ctx={room,region:'meadow',farm,mistGarden};
    const source=carePlantSource(ctx,address),reed=room.careFixtures(address)[0],screen={root:source.root,parts:[{mesh:reed}]};
    assert(room.careOccluders(address).includes(reed));assert.equal(reed.morphTargetInfluences[0],1);
    const originalEye=v(2.58,3.79,6.44),entry=measureCarePlant(source,address,{},originalEye),frame=careSurveyBounds([entry],'plant');
    const area=rect(0,0,390,844),open=rect(9,49,372,361),ray=new Ray();
    const points=entry.outline,visible=eye=>points.filter(p=>{
      ray.set(eye,p.clone().sub(eye).normalize());
      return (careSurfaceHit(ray,screen)?.distance??Infinity)>eye.distanceTo(p)-.008;
    }).length/points.length;
    assert(visible(originalEye)<.4);
    const view=careOpeningView([entry],frame,{yaw:2.3,pitch:.68,zoom:1},area,open,56,()=>ctx);
    const pose=careCameraPose(frame,{...view,zoom:1},careFrameRect(area,open),area,56);
    assert(visible(pose.eye)>.80);
    const frameParts=room.careFixtures(address).slice(1);
    assert(frameParts.length>0&&frameParts.every(p=>p.mesh.isInstancedMesh));
    screen.parts=room.careFixtures(address).map(careFixturePart);
    const poleEye=v(2.87847,3.13724,6.18566),farLeaf=points.find(p=>{
      ray.set(poleEye,p.clone().sub(poleEye).normalize());
      return blocksCareSight(frameParts,ray,p);
    });
    assert(farLeaf,'the same solid bamboo post blocks a real leaf in the low walking approach');
    const walking=v(3.9913,2.3612,5.2602).sub(frame.center),low={yaw:Math.atan2(walking.x,walking.z),pitch:.37,zoom:1};
    const beneath=careOpeningView([entry],frame,low,area,open,56,()=>ctx);
    const clear=careCameraPose(frame,{...beneath,zoom:1},careFrameRect(area,open),area,56);
    assert(visible(clear.eye)>.9);
  }finally{room.dispose();}
});

test('inspector fill keeps the original light count, combined irradiance, and exact weather colours after drawing',()=>{
  const scene=new Scene(),host=new Group(),ambient=new HemisphereLight(0x8cabcf,0x84664e,.58);
  scene.add(ambient,host);
  const draw=createCareFill(scene,host);
  const sky=ambient.color.clone(),earth=ambient.groundColor.clone(),power=ambient.intensity;
  const skyFill=new Color(0xe8f4e8).multiplyScalar(.21),earthFill=new Color(0x988368).multiplyScalar(.21);
  assert.throws(()=>draw(()=>{
    let visible=0;scene.traverseVisible(o=>{if(o.isHemisphereLight)visible++;});
    assert.equal(visible,1);assert.equal(mergedCareLight.value,true);
    for(const w of [0,.25,.5,1]){
      const original=earth.clone().lerp(sky,w).multiplyScalar(power).add(earthFill.clone().lerp(skyFill,w));
      const combined=ambient.groundColor.clone().lerp(ambient.color,w).multiplyScalar(ambient.intensity);
      for(const channel of ['r','g','b'])assert.ok(Math.abs(combined[channel]-original[channel])<1e-12);
    }
    throw new Error('interrupted draw');
  }),/interrupted draw/);
  assert.deepEqual(ambient.color,sky);assert.deepEqual(ambient.groundColor,earth);
  assert.equal(ambient.intensity,power);assert.equal(mergedCareLight.value,false);
  ambient.position.x=.5;
  draw(()=>{
    let visible=0;scene.traverseVisible(o=>{if(o.isHemisphereLight)visible++;});
    assert.equal(visible,2);assert.equal(mergedCareLight.value,false);
  });
});
