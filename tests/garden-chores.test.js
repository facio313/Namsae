import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group,Raycaster,Vector3 } from 'three';
import { createOrchard } from '../src/orchard-3d.js';
import { createGardener } from '../src/models.js';
import { createPlant } from '../src/model-crops.js';

function nearestVertex(mesh,worldPoint) {
  const spot=mesh.worldToLocal(worldPoint.clone()),vertices=mesh.geometry.getAttribute('position');
  const candidate=new Vector3();let best=Infinity;
  for(let i=0;i<vertices.count;i++)best=Math.min(best,candidate.fromBufferAttribute(vertices,i).distanceTo(spot));
  return best;
}

test('three fruit types expose a real fruit centre and the wood that remains where a twig is cut',()=>{
  const ground={groundHeight:()=>.36},layer=new Group();
  for(const [region,fruitId] of [['meadow','plum'],['coast','satsuma'],['highland','apple']]){
    const grove=createOrchard(layer,region,ground),spot=grove.spots[0],from=new Vector3(spot.x+.88,.36,spot.z-.72);
    const state={fruitId,varietyId:'early',stage:'ripe',maturity:1,ripeness:1,fruitCount:4};
    grove.sync([state,null]);
    const before=grove.workTarget(0,'orchard-harvest',from);
    assert.equal(before.fruitId,fruitId);assert.equal(before.variety,'early');
    const distance=nearestVertex(grove.object.getObjectByName('orchard-fruit'),before.target);
    const [lower,upper]={plum:[.021,.055],satsuma:[.019,.065],apple:[.022,.077]}[fruitId];
    assert.ok(distance>lower&&distance<upper,fruitId+' centre-to-surface distance '+distance);
    const fruit=grove.object.getObjectByName('orchard-fruit');
    for(const dir of [new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)]){
      const ray=new Raycaster(before.target,dir,.0001,upper*1.63);
      assert.ok(ray.intersectObject(fruit).length,fruitId+' hand target lies inside the hanging fruit');
    }
    const leaf={...state,stage:'leaf',ripeness:.1};grove.sync([leaf,null]);
    const cut=grove.workTarget(0,'orchard-prune',from);
    grove.sync([{...leaf,pruned:true},null]);
    assert.ok(nearestVertex(grove.object.getObjectByName('orchard-wood'),cut.target)<.029);
    assert.ok(grove.workTarget(0,'orchard-water',from).target.y<.44);
    grove.dispose();
  }
});

test('a flowering parent and donor carry a reachable flower reference in each supported plant model',()=>{
  for(const id of ['pea','tomato','pumpkin'])for(const variety of ['standard','early'])for(const growth of [.28,.56,.83]){
    const plant=createPlant(id,growth,4,variety),anchor=plant.userData.pollenAnchor;
    assert.ok(anchor,id+' '+growth);assert.ok(nearestVertex(plant.children[0],plant.localToWorld(anchor.clone()))<.04);
    if(id!=='pumpkin')assert.ok(plant.userData.trellisAnchor);
    plant.userData.dispose();
  }
});

test('temporary tools return to the actual latest equipment selection',()=>{
  const robot=createGardener(),root=robot.object,point=new Vector3();
  robot.setTool('harvest');robot.overrideTool('water');robot.update(.1,false,'water',0);
  assert.ok(robot.waterSpout(point));
  robot.setTool('plant','pea');assert.ok(root.getObjectByName('Verdigris watering can').visible);
  robot.overrideTool(false);robot.update(.1,false,'idle',0);assert.equal(robot.waterSpout(point),null);
  robot.workReach(new Vector3(.25,1.25,.52),1);
  assert.ok(robot.workGrip(1,point).distanceTo(new Vector3(.25,1.25,.52))<.36);
  robot.overrideTool(null);assert.ok(root.getObjectByName('Folded seed satchel').visible);
  robot.dispose();
});
