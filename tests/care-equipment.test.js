import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BufferGeometry,Float32BufferAttribute,Group,Matrix4,Mesh,PerspectiveCamera,Ray,Scene,Vector3} from 'three';
import {createCareEquipment,equippedCareSites} from '../src/care-lens-equipment.js';
import {soilFlowProfile} from '../src/care-lens-flow.js';
import {createCareSceneDetails} from '../src/care-lens-details.js';
import {windFlowYaw} from '../src/care-lens-anchors.js';
import {careSoilLayers} from '../src/plant-care-water.js';
import {createFarm} from '../src/farm.js';
import {careSitePosition} from '../src/care-sites.js';
import {careSourceBounds,triangleBlocks} from '../src/care-lens-specimen.js';

const bed={kind:'bed',regionId:'meadow',bed:0,cell:0},key='bed/meadow/0/0';
const levels=(m=0,s=0,w=0,v=0)=>({mulch:m,shade:s,screen:w,vent:v});
const p=(x=0,y=0,z=0)=>new Vector3(x,y,z);
function garden(){
  const farm=createFarm(),ctx={farm,region:'meadow',plots:new Map(),conditions:{day:2,hour:9,minute:30}};
  const world=new Scene(),eq=createCareEquipment({context:()=>ctx,scene:()=>world,soilPoint:(_,at)=>p(at.x,.24,at.z)});
  return {farm,ctx,world,eq};
}

test('equipment envelopes match every pointer block, including local wind margins and fresh geometry',()=>{
  for(const kind of ['bed','rice','cover']){
    const g=new BufferGeometry(),points=[],morph=[];
    for(let i=0;i<180;i++){
      points.push(i<144?30+i*.01:i*.01,i<144?.12:1.45,(i%3)*.11);
      morph.push((i%3)*.034,-.12,.13);
    }
    const positions=new Float32BufferAttribute(points,3);
    g.setAttribute('position',positions);g.morphTargetsRelative=true;
    g.morphAttributes.position=[new Float32BufferAttribute(morph,3)];
    if(kind==='rice')g.setAttribute('riceAge',new Float32BufferAttribute(Array(180).fill(.6),1));
    if(kind==='cover')g.userData.coverOrgans=true;
    const mesh=new Mesh(g),source={parts:[{mesh,range:[9,171],poseMargin:.025}]};
    for(const end of [180,153]){
      g.setDrawRange(0,end);
      positions.setX(34,-end);positions.needsUpdate=true;
      const actual=careSourceBounds(source),blocks=triangleBlocks(g,9,171,.025);
      assert.equal(blocks.length,2);
      assert.deepEqual(actual,blocks.bounds);
    }
    g.dispose();mesh.material.dispose();
  }
});

test('persistent equipment follows real soil, stays on empty plots and spends no draw calls when removed',()=>{
  const {farm,ctx,world,eq}=garden(),at=careSitePosition(ctx,bed),matrix=new Matrix4();
  try{
    eq.sync();assert.equal(world.children.length,0);
    farm.plantCare={soils:{[key]:{settings:levels(0,0,3,0),screenFacing:'north'}}};eq.sync();
    const field=world.children[0],reeds=world.getObjectByName('갈대발과 대나무 받침');assert(field&&reeds);
    reeds.getMatrixAt(0,matrix);
    const first=p().setFromMatrixPosition(matrix);assert(first.z<at.z-.15);
    eq.sync();assert.equal(world.children[0],field);assert.equal(reeds.instanceMatrix.version,0);
    assert(eq.blocks(new Ray(first.clone().add(p(0,0,-.50)),p(0,0,1)),first.clone().add(p(0,0,.10))));
    farm.plantCare.soils[key].screenFacing='east';eq.sync();const east=world.getObjectByName(reeds.name);
    east.getMatrixAt(0,matrix);assert(matrix.elements[12]>at.x+.15);
    farm.plantCare.soils[key].settings=levels(3,2,2,3);eq.sync();assert.equal(world.children[0].children.length,3);
    const cloth=world.getObjectByName('짜서 펼친 그늘발'),saved=cloth.instanceMatrix.array.slice();
    eq.setFocus([bed]);assert.notDeepEqual(cloth.instanceMatrix.array,saved);
    eq.setFocus([]);assert.deepEqual(cloth.instanceMatrix.array,saved);
    farm.plantCare.soils[key].settings=levels();eq.sync();assert.equal(world.children.length,0);
  }finally{eq.dispose();}
});

test('an inherited terrace screen is physically absent only from the hill whose saved override removed it',()=>{
  const {farm,ctx}=garden();
  const terrace='rice/meadow/0',settings=levels(0,1,2,0);
  farm.plantCare={soils:{[terrace]:{settings,screenFacing:'north'},
    [terrace+'/17']:{settings:levels(0,0,0),gearMask:6},
    [terrace+'/15']:{settings:levels(0,0,3),gearMask:4,screenFacing:'west'}}};
  const rows=equippedCareSites(ctx);assert.equal(rows.length,27);
  assert(!rows.some(r=>r.site.hill===17));
  assert.equal(rows.find(r=>r.site.hill===15).settings.shade,1);
  assert.equal(rows.find(r=>r.site.hill===15).facing,'west');
  ctx.room={kind:'cottage'};assert.deepEqual(equippedCareSites(ctx),[]);
});

test('the vane faces downwind for each compass side in the garden',()=>{
  for(const [bearing,to] of [[0,p(0,0,1)],[90,p(-1,0,0)],[180,p(0,0,-1)],[270,p(1,0,0)]]){
    const arrow=p(1,0,0).applyAxisAngle(p(0,1,0),windFlowYaw(bearing));assert(arrow.distanceTo(to)<1e-8);
  }
});

test('the exposed core shows an advancing water front only while actual water is in transit',()=>{
  const entry={site:bed,key,radius:.24,root:p(),soilRoot:p(),bounds:new Box3(p(-.2,0,-.2),p(.2,.5,.2)),
    leaf:{point:p(0,.43,0),normal:p(0,1,0)},leaves:[],growth:.55,metrics:{moisture:50,surfaceMoisture:55},layers:careSoilLayers({address:bed}),
    infiltration:{pending:16,duration:30},soil:{surface:{duration:30}}};
  const start=soilFlowProfile(entry),mid=soilFlowProfile({...entry,infiltration:{pending:8,duration:15}});
  assert(mid.front>start.front+.15&&mid.strength<start.strength);
  assert.equal(soilFlowProfile({...entry,site:{kind:'rice'}}),null);
  const world=new Group(),details=createCareSceneDetails(world,true),camera=new PerspectiveCamera();
  try{
    details.set([entry],'soil',0);
    const flow=world.getObjectByName('현재 스미는 물의 흙 틈');assert(flow?.visible);
    const still=flow.instanceMatrix.array.slice();details.tick(.1,true,camera);assert.deepEqual(flow.instanceMatrix.array,still);
    details.tick(.4,false,camera);assert.notDeepEqual(flow.instanceMatrix.array,still);
    details.set([{...entry,infiltration:{pending:0,duration:0}}],'soil',0);assert.equal(flow.visible,false);
    const face=world.getObjectByName('흙 시료의 갈라진 단면'),tints=face.geometry.attributes.color;
    const before=tints.array.slice(),moist=entry.metrics.moisture;
    details.set([{...entry,metrics:{...entry.metrics,moisture:moist+.2},infiltration:{pending:0,duration:0}}],'soil',0);
    assert.equal(world.getObjectByName('흙 시료의 갈라진 단면'),face);
    assert(tints.array.some((color,i)=>color<before[i]-.0001));
  }finally{details.dispose();}
});

test('the graft and its stock use one installed shade and roll up the same canopy on inspection',()=>{
  const {farm,ctx,world,eq}=garden(),trunk={kind:'tree',regionId:'meadow',slot:0},graft={...trunk,kind:'graft'};
  farm.plantCare={soils:{'tree/meadow/0':{settings:levels(0,2,0,0)},'graft/meadow/0':{settings:levels(0,1,0,0)}}};
  try{
    assert.deepEqual(equippedCareSites(ctx).map(r=>r.key),['tree/meadow/0']);eq.sync();
    const shade=world.getObjectByName('짜서 펼친 그늘발'),normal=new Matrix4(),rolled=new Matrix4();
    shade.getMatrixAt(0,normal);eq.setFocus([graft]);shade.getMatrixAt(0,rolled);assert(!normal.equals(rolled));
    eq.setFocus([trunk]);const same=new Matrix4();shade.getMatrixAt(0,same);assert(same.equals(rolled));
    eq.setFocus([]);shade.getMatrixAt(0,same);assert(same.equals(normal));
  }finally{eq.dispose();}
});
