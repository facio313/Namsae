import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Raycaster,Vector3} from 'three';
import {createBed} from '../src/raised-bed.js';
import {createBedTarget} from '../src/bed-target.js';
import {cottageApproach,COTTAGE_YAW} from '../src/cottage-approach.js';
import {cottageStairSurface} from '../src/cottage-steps.js';
import {addTerrain,PALETTES,pathDistance} from '../src/world-terrain.js';
import {addFootpathStones} from '../src/world-garden.js';
import {seeded} from '../src/world-geometry.js';
import {meshContact} from '../src/terrain-contact.js';
import {fenceBlocks,restoreEnclosures} from '../src/garden-fence.js';

const ray=new Raycaster(new Vector3(),new Vector3(0,-1,0));
function fromAbove(x,z,mesh){
  ray.ray.origin.set(x,6,z);return ray.intersectObject(mesh,false)[0]?.point.y;
}
test('plant roots, straw and the four selection brackets use the rendered clods and furrows',()=>{
  const bracket=createBedTarget();
  for(let bed=0;bed<4;bed++){
    const box=createBed(bed),ground=box.userData.soilHeight,soil=box.getObjectByName('Cultivated soil');
    const rand=seeded(941+bed);
    for(let i=0;i<32;i++){
      const x=(rand()-.5)*4.05,z=(rand()-.5)*1.97;
      assert.ok(Math.abs(ground(x,z)-fromAbove(x,z,soil))<3e-7);
    }
    for(const x of [-1.29,0,1.29])for(const z of [-.5,.5]){
      assert.ok(ground(x,z)>ground(x,0)+.012);
      bracket.place(x,z,ground,'water');
      const p=bracket.mesh.geometry.attributes.position,origin=bracket.mesh.position;
      for(let k=0;k<p.count;k+=7){
        const floor=fromAbove(origin.x+p.getX(k),origin.z+p.getZ(k),soil);
        assert.ok(Math.abs(origin.y+p.getY(k)-floor-.008)<1e-6);
      }
    }
    box.userData.dispose();
  }
  bracket.mesh.geometry.dispose();bracket.mesh.material.dispose();
});

test('the visible dirt track and flags reach the foot of the actual local stairs through an open fence gap',()=>{
  for(const region of ['meadow','coast','highland']){
    const world=new Group(),p=PALETTES[region],contact=addTerrain(world,region,p,seeded(p.seed));
    const land=world.getObjectByName('valley-ground'),stairs=cottageStairSurface(region);
    const design=restoreEnclosures(null,{newGarden:true}).gardens[region];
    const path=cottageApproach(region),[endX,endZ]=path.at(-1);
    assert.equal(stairs(endX,endZ),null);
    const up=stairs(endX-.30*Math.sin(COTTAGE_YAW),endZ-.30*Math.cos(COTTAGE_YAW));
    assert.ok(up>contact(endX,endZ)&&up<contact(endX,endZ)+.25);
    for(let i=1;i<path.length;i++){
      const [ax,az]=path[i-1],[bx,bz]=path[i];
      for(const t of [0,.25,.5,.75,1]){
        const x=ax+(bx-ax)*t,z=az+(bz-az)*t;
        assert.ok(pathDistance(x,z,region)<1e-5);assert.equal(fenceBlocks(design,x,z),false);
        assert.ok(Math.abs(contact(x,z)-fromAbove(x,z,land))<3e-6);
      }
    }
    const flags=addFootpathStones(world,contact,seeded(p.seed+39),region),flag=meshContact(flags.geometry,1);
    let onStone=0;
    for(let i=0;i<path.length;i++){
      const [x,z]=path[i],actual=fromAbove(x,z,flags);
      if(actual===undefined)continue;
      assert.ok(Math.abs(flag(x,z)-actual)<3e-6);onStone++;
    }
    assert.ok(onStone>=4);
    world.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  }
});

test('all three walking routes sample their rendered soil, including the long axis and steep bank',async()=>{
  const {landscape,addTrailLand}=await import('../src/trail-world-terrain.js');
  const {trailSpec}=await import('../src/trail-world-paths.js'),{disposeGroup}=await import('../src/world-geometry.js');
  for(const [from,to] of [['meadow','coast'],['coast','highland'],['highland','meadow']]){
    const f=landscape(trailSpec(from,to)),land=f.land,g=new Group();
    addTrailLand(g,f);const mesh=g.getObjectByName('valley-ground');
    for(const x of [-11,2,16])for(const z of [f.creekZ(x)+f.creekWidth(x)+.37,14.7,-39.6,59.38]){
      ray.ray.origin.set(x,60,z);const y=ray.intersectObject(mesh,false)[0]?.point.y;
      assert.ok(Number.isFinite(y));assert.ok(Math.abs(f.land(x,z)-y)<2e-6);
      if(!f.onDeck(x,z))assert.ok(Math.abs(f.groundHeight(x,z)-y)<2e-6);
    }
    assert.equal(f.groundHeight(f.bridge.x,0),f.deck(0));assert.equal(f.land(97,100),land(97,100));
    disposeGroup(g);
  }
});
