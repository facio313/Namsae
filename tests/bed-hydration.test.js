import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {soilHydration} from '../src/bed-hydration.js';
test('the wetting front follows the water down and out, keeping the neighbouring cell and a later garden independent',()=>{
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-1.30,.35,-.5,-.70,.35,-.12,0,.35,-.5],3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(Array(9).fill(1),3));g.setAttribute('hydration',new THREE.Float32BufferAttribute([0,0,0],1));
  const soil=soilHydration(g),rows=Array.from({length:6},()=>({moisture:.25})),water=i=>g.attributes.hydration.getX(i);
  soil.sync('meadow',rows);const old=[water(0),water(1),water(2)];
  soil.water(0);rows[0].moisture=1;soil.sync('meadow',rows);soil.tick(.28);assert.deepEqual([water(0),water(1),water(2)],old);
  soil.tick(.25);assert.ok(water(0)>old[0]);assert.equal(water(1),old[1]);assert.equal(water(2),old[2]);
  soil.tick(1);assert.equal(water(0),1);assert.ok(water(1)>.68);assert.equal(water(2),old[2]);
  soil.water(0);rows[0].moisture=0;soil.sync('coast',rows);soil.tick(1);assert.equal(water(0),0);
});

test('the physical bed displays the wet side of the saved surface without another mesh or changes in neighbouring plots',async()=>{
  const {createBed}=await import('../src/raised-bed.js');
  const {BED_CELL_SPACING}=await import('../src/navigation.js');
  const {gardenBedSurfaceZones}=await import('../src/bed-hydration.js');
  const {createFarm,advanceFarm,restoreFarm}=await import('../src/farm.js');
  const {applyPlantCare,inspectPlantCare}=await import('../src/plant-care.js');
  const key='bed/meadow/0/0',west={key,x:-300,z:50},east={key,x:300,z:50};
  const make=(spot,bed=0)=>{
    const farm=createFarm();assert(applyPlantCare({farm},key,'sprinkle',1,spot?{waterSpot:spot}:{}).ok);
    return {farm,bed};
  };
  function render({farm,bed}){
    const model=createBed(bed),mesh=model.getObjectByName('Cultivated soil'),before=model.children.length;
    const geometry=mesh.geometry,shader=mesh.material,hydration=soilHydration(geometry);
    const sync=()=>{
      const patches=gardenBedSurfaceZones(farm,bed);
      hydration.sync(farm.regionId,farm.regions[farm.regionId].beds[bed],patches);
      assert.equal(model.children.length,before);assert.equal(mesh.material,shader);assert.equal(mesh.geometry,geometry);
    };
    const pos=geometry.attributes.position;
    function nearest(x,z){
      let best=Infinity,idx=-1;
      for(let i=0;i<pos.count;i++){
        const d=(pos.getX(i)-x)**2+(pos.getZ(i)-z)**2;
        if(d<best){best=d;idx=i;}
      }
      assert(best<.015);
      return idx;
    }
    const indices=[nearest(-BED_CELL_SPACING.x-.30,-.45),nearest(-BED_CELL_SPACING.x+.30,-.45),nearest(0,-.45)];
    function read(){sync();return indices.map(i=>({red:geometry.attributes.color.getX(i),wet:geometry.attributes.hydration.getX(i)}));}
    return {read,dispose:model.userData.dispose};
  }
  const a=make(west),b=make(east),uniform=make(),other=make(west,1),otherPlain=make(undefined,1);
  assert.deepEqual(gardenBedSurfaceZones(a.farm,0)[0],inspectPlantCare(a,key).targets[0].surface.zones);
  const saved=restoreFarm(JSON.parse(JSON.stringify(a.farm)));assert(saved);
  const same=render({farm:saved,bed:0}),left=render(a),right=render(b),plain=render(uniform),otherView=render(other),untreated=render(otherPlain);
  try{
    const l=left.read(),r=right.read(),u=plain.read();
    assert(l[0].red<u[0].red*.85&&l[0].wet>u[0].wet+.15);
    assert(r[1].red<u[1].red*.85&&r[1].wet>u[1].wet+.15);
    assert.deepEqual(l[1],u[1]);assert.deepEqual(r[0],u[0]);assert.deepEqual(l[2],u[2]);
    assert.equal(gardenBedSurfaceZones(a.farm,1),null);
    assert.deepEqual(otherView.read(),untreated.read());assert.deepEqual(same.read(),l);
    advanceFarm(a.farm,240);advanceFarm(uniform.farm,240);
    assert.deepEqual(left.read(),plain.read());
  }finally{for(const view of [same,left,right,plain,otherView,untreated])view.dispose();}
});
