import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Box3,Vector3,Mesh,BoxGeometry,MeshBasicMaterial,Ray} from 'three';
import {carePlantSource,careSourceBounds,careSurfaceHit} from '../src/care-lens-specimen.js';
import {nearbyCropFrame} from '../src/crop-camera.js';
import {BEDS,cellPosition} from '../src/navigation.js';
import {createRunnerCups,runnerCupPosition} from '../src/runner-cup-3d.js';

const cup=(anchorCell,changes={})=>({
  anchorCell,motherCell:anchorCell,varietyId:'early',attached:true,
  stage:'rooted',roots:1,moisture:.56,...changes,
});

function distanceToCrown(mesh,crown){
  const points=mesh.geometry.getAttribute('position');
  let distance=Infinity;
  for(let i=0;i<points.count;i++){
    distance=Math.min(distance,Math.hypot(mesh.position.x+points.getX(i)-crown.x,mesh.position.z+points.getZ(i)-crown.z));
  }
  return distance;
}

test('each detached daughter stays at the original strawberry cell and loses the strand back to its mother',()=>{
  const parent=new Group(),display=createRunnerCups(parent);
  for(let b=0;b<BEDS.length;b++)for(let c=0;c<6;c++){
    const crown=cellPosition(b,c),origin=runnerCupPosition(b,c);
    display.sync(b,cup(c));
    const attached=parent.children[0];assert.ok(attached.position.equals(origin));
    assert.ok(distanceToCrown(attached,crown)<.025);
    display.sync(b,cup(c,{attached:false,motherCell:null}));
    const free=parent.children[0];assert.ok(free.position.equals(origin));
    assert.ok(distanceToCrown(free,crown)>.18);
    display.sync(b,cup(c,{attached:false,motherCell:null,stage:'wilted',roots:.5}));
    const wilted=parent.children[0];assert.ok(wilted.position.equals(origin));
    const box=new Box3().setFromObject(wilted,true),healthy=new Box3().setFromObject(free,true);
    assert.ok(box.max.y<healthy.max.y-.075);
    assert.ok(box.min.y>=.35&&box.max.y<.68);
    display.sync(b,null);assert.equal(parent.children.length,0);
  }
  display.dispose();
});

test('small root and moisture changes keep the active mesh, while removal and region exit free resources once',()=>{
  const group=new Group(),display=createRunnerCups(group);
  const initial=cup(4,{stage:'rooting',roots:.31,moisture:.45});
  display.sync(2,initial);let removed=0,released=0,last=0;
  assert.ok(display.has(2));assert.ok(!display.has(0));
  const first=group.children[0];first.geometry.addEventListener('dispose',()=>removed++);
  first.material.addEventListener('dispose',()=>released++);
  display.sync(2,{...initial,roots:.47,moisture:.52});assert.equal(group.children[0],first);
  display.sync(2,{...initial,roots:.79,moisture:.12});assert.equal(removed,1);
  assert.equal(group.children.length,1);assert.equal(group.children[0].material,first.material);
  group.children[0].geometry.addEventListener('dispose',()=>last++);
  display.sync(3,cup(5));assert.equal(group.children.length,2);
  display.sync(2,{stage:'empty'});assert.equal(last,1);assert.equal(group.children.length,1);assert.ok(!display.has(2));
  display.dispose();display.dispose();assert.equal(group.children.length,0);assert.equal(released,1);
});


test('a runner touches its actual mother and bed, and the detached daughter can still be photographed above its clay cup',()=>{
  const ground=(b,x,z)=>.35+.038*Math.sin(3*x+z),parent=new Group(),display=createRunnerCups(parent,ground);
  const b=0,c=0,root=cellPosition(b,c);
  const plant=new Mesh(new BoxGeometry(.25,.31,.23),new MeshBasicMaterial());
  plant.position.set(root.x,ground(b,root.x,root.z)+.15,root.z);
  const plots=new Map([[0,{mesh:plant}]]),garden={beds:[[{cropId:'strawberry',varietyId:'early',growth:1}]]};
  const frame=()=>nearbyCropFrame({ground,player:{x:root.x,z:root.z-1},plots,garden,runnerCups:display});
  function extent(frame){const box=new Box3(),v=new Vector3();for(const points of frame.outlines)for(let i=0;i<points.length;i+=3)box.expandByPoint(v.fromArray(points,i));return box;}
  try{
    display.sync(b,cup(c));const attached=display.photoAt(b,c),mesh=attached.mesh;
    assert.ok(mesh.geometry.hasAttribute('cropStudyUv')&&mesh.children[0].geometry.hasAttribute('isPotSoil'));
    const foot=runnerCupPosition(b,c,ground);assert.equal(mesh.position.y,ground(b,foot.x,foot.z));
    const needle=new Vector3(root.x,ground(b,root.x,root.z)+.018,root.z),vertex=new Vector3();let closest=Infinity;
    mesh.updateWorldMatrix(true,false);
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      mesh.getVertexPosition(i,vertex).applyMatrix4(mesh.matrixWorld);closest=Math.min(closest,vertex.distanceTo(needle));
    }
    assert.ok(closest<.006,'the stolon starts at the planted crown on its sampled slope');
    const joined=frame();assert.match(joined.name,/첫눈딸기/);assert.ok(extent(joined).containsPoint(plant.position));
    const daughter=carePlantSource({region:'meadow',runnerCups:display},{kind:'runner',regionId:'meadow',bed:b,cell:c});
    const [lo,hi]=daughter.parts[0].range,geometry=mesh.geometry;
    assert(lo>0&&hi<=geometry.attributes.position.count);
    assert(!careSourceBounds(daughter).containsPoint(needle));
    const indices=geometry.index.array;
    function pointer(triangle){
      const [a,b,c]=[0,1,2].map(i=>mesh.localToWorld(mesh.getVertexPosition(indices[triangle+i],new Vector3())));
      const center=a.clone().add(b).add(c).multiplyScalar(1/3);
      const normal=b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      return new Ray(center.addScaledVector(normal,.006),normal.negate());
    }
    const mother=pointer(0),firstShoot=indices.findIndex((i,j)=>j%3===0&&i>=lo&&i<hi);
    assert(careSurfaceHit(mother,{root:daughter.root,parts:[{mesh}]}).distance<.007);
    assert((careSurfaceHit(mother,daughter)?.distance??Infinity)>.05);
    assert(careSurfaceHit(pointer(firstShoot),daughter).distance<.007);
    const clay=mesh.children[0],soil=clay.material;let discarded=0;soil.addEventListener('dispose',()=>discarded++);
    display.sync(b,cup(c,{attached:false,motherCell:null,moisture:.02}));
    plots.clear();garden.beds[0][0]={cropId:null};const detached=frame();
    assert.ok(detached);assert.ok(!extent(detached).containsPoint(plant.position));assert.match(detached.name,/번식 화분/);
    assert.equal(display.photoAt(b,c).mesh.children[0],clay);assert.equal(discarded,0);
    display.sync(b,null);assert.equal(frame(),null);assert.equal(discarded,1);
  }finally{display.dispose();plant.geometry.dispose();plant.material.dispose();}
});
