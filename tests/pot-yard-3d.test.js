import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createPotYard} from '../src/pot-yard-3d.js';
import {getPlantWilt} from '../src/models.js';
import {terrainHeight} from '../src/world-terrain.js';
const make=(id,x,z,cropId=null,varietyId='standard')=>({id,x,z,cropId,varietyId,moisture:.76,growth:.52});
const meshes=root=>{const result=[];root.traverseVisible(o=>{if(o.isMesh)result.push(o);});return result;};
const locate=(root,id)=>meshes(root).find(o=>o.userData.potId===id);

test('three original .75-metre ceramic designs ground on all regional terrain, and a moved pot retains its living crop and soil',()=>{
  for(const region of ['meadow','coast','highland']){
    const parent=new THREE.Group(),height=(x,z)=>terrainHeight(region,x,z),display=createPotYard(parent,region,height);
    try{
      display.sync([]);assert.deepEqual(meshes(parent),[]);
      const rows=[make(0,4.2,11.15),make(1,6.3,12.15,'lettuce','early'),make(2,8.2,13.12,'pea','heirloom')];
      display.sync(rows);const shells=rows.map(r=>locate(parent,r.id));
      assert.equal(meshes(parent).length,5);assert.equal(display.meshFor(1),shells[1]);assert.equal(display.meshFor(4),null);
      const silhouettes=[];
      for(const [i,shell] of shells.entries()){
        assert.equal(shell.position.y,height(rows[i].x,rows[i].z));assert.equal(shell.castShadow,true);assert.equal(shell.receiveShadow,true);
        shell.geometry.computeBoundingBox();const box=shell.geometry.boundingBox,diameter=box.max.x-box.min.x;
        assert.ok(diameter>.725&&diameter<.763);assert.ok(box.max.y>.46&&box.max.y<.51);
        const mask=shell.geometry.attributes.isPotSoil;assert.ok(mask.array.some(c=>c===0)&&mask.array.some(c=>c===255));
        silhouettes.push([shell.geometry.index.count,box.max.y]);assert.equal(Array.isArray(shell.material),false);
      }
      assert.equal(new Set(silhouettes.map(v=>v.join('/'))).size,3);
      const pot=shells[2],crop=pot.children[0],soil=pot.geometry,scale=crop.scale.clone();
      const rayAt=(dx,dz)=>new THREE.Raycaster(new THREE.Vector3(rows[2].x+dx,6,rows[2].z+dz),new THREE.Vector3(0,-1,0)).intersectObject(display.meshFor(2),true);
      assert.ok(rayAt(0,0).length>0);assert.deepEqual(rayAt(.36,.36),[]);
      rows[2].x=5.13;rows[2].z=13.20;rows[2].moisture=.003;display.sync(rows);display.update(.18);
      assert.equal(pot.children[0],crop);assert.equal(pot.geometry,soil);assert.deepEqual(crop.scale,scale);assert.equal(pot.position.y,height(rows[2].x,rows[2].z));
      const wilt=getPlantWilt(crop);assert.ok(wilt>0&&wilt<1);
      let oldFreed=0;crop.children[0].geometry.addEventListener('dispose',()=>oldFreed++);
      rows[2].growth=.76;display.sync(rows);assert.equal(oldFreed,1);assert.equal(getPlantWilt(pot.children[0]),wilt);
      rows[2].moisture=1;display.sync(rows);display.update(2);assert.equal(getPlantWilt(pot.children[0]),0);
      rows[2].cropId=null;display.sync(rows);assert.equal(pot.children.length,0);assert.equal(pot.geometry,soil);
      let geometry=0,material=0;soil.addEventListener('dispose',()=>geometry++);shells[0].material.addEventListener('dispose',()=>material++);
      display.sync(rows.slice(0,2));assert.equal(locate(parent,2),undefined);assert.equal(display.meshFor(2),null);
      display.dispose();display.dispose();assert.equal(geometry,1);assert.equal(material,1);assert.equal(parent.children.length,0);
    }finally{display.dispose();}
  }
});

test('placement marker sits on the slope, changes shape on obstruction, and vanishes on commit or cancellation',()=>{
  const scene=new THREE.Group(),height=(x,z)=>.12*x-.18*z,display=createPotYard(scene,'meadow',height);
  try{
    display.preview(4.6,13.2,true,true);const [marker]=meshes(scene);assert.equal(marker.name,'화분 자리 윤곽');
    const ring=marker.geometry;assert.ok(marker.quaternion.angleTo(new THREE.Quaternion())>.05);
    assert.ok(marker.position.y>height(4.6,13.2));assert.equal(marker.material.depthWrite,false);assert.equal(marker.material.depthTest,false);
    display.preview(4.6,13.2,false,true);const crossed=marker.geometry;assert.notEqual(crossed,ring);
    display.preview(4.6,13.2,true,true);assert.equal(marker.geometry,ring);
    display.sync([make(0,4.6,13.2)]);assert.equal(marker.visible,false);
    display.preview(4.6,13.2,false,true);display.sync([make(0,4.6,13.2)]);assert.equal(marker.visible,true);
    display.preview(0,0,false,false);assert.equal(marker.visible,false);
    display.preview(5.3,12.2,true,true);display.sync([make(0,5.3,12.2)]);assert.equal(marker.visible,false);
    display.preview(NaN,1,true,true);assert.equal(marker.visible,false);
    let releases=0;for(const g of [ring,crossed])g.addEventListener('dispose',()=>releases++);
    display.dispose();display.preview(5.4,12,true,true);assert.equal(releases,2);assert.deepEqual(scene.children,[]);
  }finally{display.dispose();}
});
