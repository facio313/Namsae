import test from 'node:test';
import assert from 'node:assert/strict';
import {BackSide,DoubleSide,FrontSide,Group,Mesh,MeshBasicMaterial,PlaneGeometry,Raycaster,Vector3} from 'three';
import {createOrganOccluders} from '../src/plant-organ-sight.js';
import {createPlantOrganMesh} from '../src/plant-organ-mesh.js';

function specimen(retained) {
  const branch={id:'b1',kind:'branch',parentId:null,angle:0,inclination:.03,length:.5,width:.017,
    seed:57,maturity:1,bend:.07,twist:.13,rot:0,yellow:0,retained:1,cut:null};
  const leaf={...branch,id:'l1',kind:'leaf',parentId:'b1',attach:.8,angle:.3,inclination:1.2,
    length:.52,width:.28,bend:.17,twist:.18,retained,cut:retained<1?{at:retained,time:10}:null};
  return createPlantOrganMesh({organs:[branch,leaf],seed:38,habit:'rosette',cropId:'lettuce',growth:1,elapsed:20});
}

test('a blade cut removes the distal triangles from picking and leaves a selectable wound on its original organ',()=>{
  const full=specimen(1),trimmed=specimen(.54),stump=specimen(0);
  try {
    for(const tree of [full,trimmed,stump])tree.updateMatrixWorld(true);
    const uncut=full.userData.organMeshes.get('l1'),partial=trimmed.userData.organMeshes.get('l1'),scar=stump.userData.organMeshes.get('l1');
    const aim=uncut.userData.sectionAt(.77)[0][7],normal=uncut.userData.frame(.77).normal;
    const ray=new Raycaster(aim.clone().addScaledVector(normal,.09),normal.clone().negate(),0,.18);
    assert.ok(ray.intersectObject(uncut,true).length);
    assert.equal(ray.intersectObject(partial,true).length,0);
    const edge=partial.children.find(mesh=>mesh.material.name==='잘린 잎살과 끊긴 잎맥');
    assert.ok(edge?.geometry.index.count>0);
    const p=scar.userData.endPoint,dir=scar.userData.frame(scar.userData.stub).d;
    ray.set(p.clone().addScaledVector(dir,.015),dir.clone().negate());
    assert.equal(ray.intersectObject(scar,true)[0].object.material.name,'잘린 단면');
    assert.equal(scar.children.some(mesh=>mesh.material.name==='잎 표피와 엽맥'),false);
  } finally {for(const tree of [full,trimmed,stump])tree.userData.dispose();}
});

test('macro occlusion matches triangle picking for sided materials, clipped rays and the selected organ',()=>{
  const tree=new Group(),geometry=new PlaneGeometry(.8,.8,16,16),materials=[];
  for(const [i,side] of [FrontSide,BackSide,DoubleSide].entries()){
    const group=new Group(),material=new MeshBasicMaterial({side}),mesh=new Mesh(geometry,material);
    materials.push(material);group.name='l'+i;group.position.set(.06*i,0,.1*i);
    group.rotation.y=.07*i;group.add(mesh);tree.add(group);
  }
  tree.updateMatrixWorld(true);
  const hide=createOrganOccluders(tree,mesh=>mesh.parent.name),caster=new Raycaster();
  for(const z of [-1,1])for(const far of [.7,.95,1.5])for(const x of [0,.40,.90]){
    caster.set(new Vector3(x,.02,z),new Vector3(0,0,-Math.sign(z)));caster.near=.01;caster.far=far;
    for(const group of tree.children)group.visible=true;
    const expected=tree.children.filter(group=>group.name!=='l1'&&caster.intersectObject(group,true).length).map(g=>g.name);
    hide(caster,'l1');
    assert.deepEqual(tree.children.filter(g=>!g.visible).map(g=>g.name),expected);
  }
  geometry.dispose();for(const m of materials)m.dispose();
});

test('intact and cut blade normals match the area-weighted normals of all remaining triangles',()=>{
  for(const retained of [1,.54]){
    const tree=specimen(retained);
    try{
      const blade=tree.userData.organMeshes.get('l1').children.find(mesh=>mesh.geometry.hasAttribute('bladeUv'));
      const comparison=blade.geometry.clone();
      comparison.deleteAttribute('normal');comparison.computeVertexNormals();
      assert.deepEqual(blade.geometry.getAttribute('normal').array,comparison.getAttribute('normal').array);
      comparison.dispose();
    }finally{tree.userData.dispose();}
  }
});
