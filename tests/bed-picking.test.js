import assert from 'node:assert/strict';
import test from 'node:test';
import {Group,Raycaster,Vector3} from 'three';
import {createBedPicker} from '../src/bed-picking.js';
import {createBed,createPlant,setPlantMoisture} from '../src/models.js';
import {BEDS,cellPosition} from '../src/navigation.js';

test('on a low sightline, a front fruit or wilted leaf selects the actual plant in front of the rear bed',()=>{
  const beds=new Group(),plots=new Map();
  BEDS.forEach(([x,z],i)=>{const bed=createBed(i);bed.position.set(x,0,z);beds.add(bed);});
  for(const c of [0,3,4]){
    const {x,z}=cellPosition(0,c),mesh=createPlant('tomato',1,97+c,'standard',.8,{outdoorDetail:true});
    mesh.position.set(x,beds.children[0].userData.soilHeight(x-BEDS[0][0],z-BEDS[0][1]),z);mesh.updateMatrixWorld(true);
    plots.set(c,{mesh});
  }
  beds.updateMatrixWorld(true);
  const objects=Array.from(plots.values(),v=>v.mesh),picker=createBedPicker(beds,plots),eye=new Vector3(-4.07,.67,1.75);
  let leafHits=0;
  for(const moisture of [.82,0]){
    objects.forEach(m=>setPlantMoisture(m,moisture,true));
    for(let i=0;i<25;i++){
      const ray=new Raycaster(eye,new Vector3(-4.30+.48*(i%5)/4,.59+.89*Math.floor(i/5)/4,-.03).sub(eye).normalize());
      const first=ray.intersectObjects(objects,true)[0];if(!first)continue;
      const got=picker(ray);assert.ok(got);const ref=plots.get(got.c).mesh;assert.equal(ref,first.object.parent);
      assert.ok(got.point.distanceTo(first.point)<1e-5);leafHits++;
      assert.equal(picker(ray,first.distance-.01),null);
    }
  }
  assert.ok(leafHits>=16);
  for(const mesh of objects)mesh.userData.dispose();
  for(const bed of beds.children)bed.userData.dispose();
});
