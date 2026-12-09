import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Matrix4,Object3D,ShaderLib,Vector2,Vector3} from 'three';
import {canopyLocalBend,canopyWind} from '../src/canopy-wind.js';
import {careWindBearing,windFlowVector} from '../src/garden-wind.js';
import {emptyPlantCare,soilAt} from '../src/plant-care-state.js';
import {MIST_BEDS} from '../src/mist-layout.js';
import {ISLAND_LAYOUT} from '../src/island-layout.js';
import {PADDY_PLOTS} from '../src/rice-paddy-layout.js';
import {createMistPlants} from '../src/mist-plants.js';
import {createIslandPlants} from '../src/volcanic-fruit-3d.js';
import {createCoverCrops} from '../src/cover-crop-3d.js';
import {riceHills} from '../src/rice-paddy-plants.js';

const weather={weatherId:'rain',day:11,hour:15,minute:12,humidity:80,temperature:19};
const blank=()=>({elapsed:99,plantCare:emptyPlantCare()});
function screen(farm,key,height=3){
  const care=farm.plantCare,row=soilAt(care,key,farm.elapsed);row.settings.screen=height;
  if(row.gearMask!==undefined)row.gearMask|=4;
  care.soils[key]=row;care.revision++;
}
function uniforms(mesh){
  const s={uniforms:{},vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader};
  mesh.material.onBeforeCompile(s);return s.uniforms;
}
function moved(part,i){
  const a=part.mesh.getVertexPosition(i,new Vector3()),b=a.clone();part.pose(i,b);
  return b.sub(a);
}
test('world wind and crosswind survive both the bed and instance yaw and unequal horizontal scales',()=>{
  const parent=new Group(),mesh=new Object3D(),instance=new Object3D();parent.add(mesh);
  parent.rotation.y=-1.42;parent.scale.set(1.6,.9,.62);mesh.rotation.y=.31;
  instance.rotation.y=2.9;instance.scale.set(.6,2.3,1.4);instance.updateMatrix();
  for(const bearing of [0,90,180,213,270]){
    const {x,z}=windFlowVector(bearing),flow={value:new Vector2(x,z)},local=new Vector3(.2,.3,-.44);
    const bend=canopyLocalBend(mesh,instance.matrix,flow),m=new Matrix4().multiplyMatrices(mesh.matrixWorld,instance.matrix);
    const start=local.clone().applyMatrix4(m);bend(local,.13,-.026);
    const end=local.applyMatrix4(m).sub(start);
    assert(end.distanceTo(new Vector3(.13*x+.026*z,0,.13*z-.026*x))<1e-10);
  }
  const canopy=canopyWind('rice','meadow');canopy.update(weather);
  const before=canopy.uniform.value.clone();canopy.update({weatherId:'rain'});
  assert(canopy.uniform.value.equals(before));assert.equal(before.length().toFixed(6),'1.000000');
});
test('a newly planted rice hill picks up its shared windscreen in the same minute and an individual zero-height override stays open',()=>{
  const farm=blank(),hills=riceHills(new Group(),PADDY_PLOTS[0],0,farm);
  try{
    screen(farm,'rice/meadow/0');screen(farm,'rice/meadow/0/4',0);
    hills.update(2,.035,weather);
    hills.sync({varietyId:'yeoul',growth:.81});hills.update(2,.035,weather);
    const r=hills.reflectionMesh;
    assert(Math.abs(r.traitsAt(2).air-.32)<1e-6);assert.equal(r.traitsAt(4).air,1);
    const part=hills.photoPart(2,false),attrs=part.mesh.geometry.attributes;
    assert(Math.abs(attrs.riceAge.getW(2)-.32)<1e-6);assert.equal(attrs.riceAge.getW(4),1);
    const j=Array.from({length:attrs.position.count},(_,i)=>i).find(i=>attrs.headAnchor.getY(i)<=0&&attrs.position.getY(i)>.17);
    const tip=moved(part,j);screen(farm,'rice/meadow/0',0);hills.update(2,.035,weather);
    const open=moved(hills.photoPart(2,false),j);
    assert(open.length()>.0001);assert(tip.distanceTo(open.multiplyScalar(.32))<1e-6);
  }finally{hills.dispose();}
});
test('cover-crop wind exposure follows the chosen root into its close-up draw and leaves the next root untouched',()=>{
  const farm=blank(),garden=createCoverCrops(new Group(),'coast',undefined,farm);
  const home={kind:'cover',regionId:'coast',bed:0,tuft:7};
  try{
    garden.sync([{bed:0,species:'rye',stage:'ripe',growth:1,moisture:1}]);garden.update(1,4,weather);
    garden.focus([home,{...home,tuft:16}]);garden.update(1,4,weather);
    const part=garden.careSpecimen(home).parts[0],p=part.mesh.geometry.attributes.position;
    let j=0;for(let i=1;i<p.count;i++)if(p.getY(i)>p.getY(j))j=i;
    const before=moved(part,j);screen(farm,'cover/coast/0/7');garden.update(1,4,weather);
    const gain=uniforms(part.mesh).coverShelter.value;
    assert(Math.abs(gain[0]-.32)<1e-6);assert.equal(gain[1],1);assert(before.length()>.01);
    assert(moved(part,j).distanceTo(before.multiplyScalar(.32))<1e-6);
  }finally{garden.dispose();}
});
test('each wetland and volcanic station shades its own moving leaves, including the compass shift under a reed mat',()=>{
  for(const kind of ['mist','island']){
    const wet=kind==='mist',farm=blank(),root=new Group(),garden=wet?createMistPlants(root,MIST_BEDS,farm):createIslandPlants(root,ISLAND_LAYOUT,farm);
    const locations=wet?MIST_BEDS:ISLAND_LAYOUT.pits;
    const stage={stage:'ripe',stageName:'완숙',varietyId:'standard',moisture:.65,growth:1,ripeness:1,maturity:1};
    try{
      garden.sync(locations.map((_,i)=>({...stage,...(wet?{cropId:'taro',shade:i===1}:{fruitId:'grape'})})));
      const update=()=>wet?garden.update(1,3,weather):garden.update(3,weather);update();
      const part=garden.inspectCultivar(locations[1].id).photoPart(),other=garden.inspectCultivar(locations[0].id).photoPart();
      const exposed=uniforms(other.mesh).canopyFlow.value,actual=uniforms(part.mesh);
      const bearing=careWindBearing({address:{kind,regionId:kind},covered:wet},weather),flow=windFlowVector(bearing);
      assert(actual.canopyFlow.value.distanceTo(new Vector2(flow.x,flow.z))<1e-8);
      if(wet)assert(exposed.distanceTo(actual.canopyFlow.value)>.01);
      let j=0,largest=0;
      for(let i=part.range[0];i<part.range[1];i+=3){
        const d=moved(part,i).length();if(d>largest){j=i;largest=d;}
      }
      assert(largest>.001);const before=moved(part,j);
      screen(farm,kind+'/'+kind+'/1');update();const markers=actual.canopyStations.value;
      assert.equal(markers[0].z,1);assert(Math.abs(markers[1].z-.32)<1e-6);
      const at=part.mesh.getWorldPosition(new Vector3());assert.equal(markers[1].x,at.x);assert.equal(markers[1].y,at.z);
      assert(moved(part,j).distanceTo(before.multiplyScalar(.32))<1e-7);
    }finally{garden.dispose();}
  }
});
