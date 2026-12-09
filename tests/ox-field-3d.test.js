import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createWorld} from '../src/world.js';
import {createFarm,CROPS} from '../src/farm.js';
import {findPath,SPAWN,insideBed} from '../src/navigation.js';
import {landmarkClearing} from '../src/world-terrain.js';
import {restoreBasket} from '../src/harvest-basket.js';
import {OX_PLOT,oxPoseForJob,oxRowAt} from '../src/ox-plough-layout.js';
import {createOxPlough} from '../src/ox-plough-3d.js';
import {restoreOxField,advanceOxField,workOxField,OX_PASS_SECONDS,OX_TURN_SECONDS} from '../src/ox-field.js';
import {oxFieldPanel} from '../src/ox-field-ui.js';

test('the highland sign is reachable from spawn and three furrows ripen without covering another place',()=>{
  const world=createWorld(new THREE.Group(),'highland'),mark=world.landmarks.find(m=>m.id==='oxField');
  try{
    assert.deepEqual([mark.x,mark.z],[OX_PLOT.pin.x,OX_PLOT.pin.z]);
    const path=findPath(SPAWN,mark,world.canWalk,world.canCross);
    assert.ok(path.length);assert.ok(Math.hypot(path.at(-1).x-mark.x,path.at(-1).z-mark.z)<.1);
    const farm=createFarm(),basket=restoreBasket(null);farm.regionId='highland';farm.coins=50;
    const state=restoreOxField(null,farm),work=(action,row,variety)=>workOxField(state,farm,basket,action,row,state.revision,variety);
    const tick=n=>{farm.elapsed+=n;advanceOxField(state,farm);world.syncOx(state);};
    const patch=world.object.getObjectByName(OX_PLOT.name),animal=()=>patch.getObjectByName('호리쟁기를 끄는 황갈색 일소');
    const beds=[0,1,2].map(i=>patch.getObjectByName('고랑 '+(i+1)+' 맨흙').geometry);
    const initial=beds.map(g=>Array.from(g.attributes.position.array));
    world.syncOx(state);assert.ok(!animal());assert.ok(work('buy').ok);
    for(let i=0;i<3;i++)assert.ok(work('hand',1).ok);
    assert.ok(work('sow',1,'standard').ok);assert.ok(work('water',1).ok);world.syncOx(state);
    const leaves=()=>patch.children.filter(o=>o.name==='2번 고랑 '+CROPS.carrot.varieties.standard.name);
    assert.equal(leaves().length,3);
    for(const [i,b] of beds.entries()){
      const p=OX_PLOT.at(0,(i-1)*OX_PLOT.spacing);
      assert.equal(oxRowAt(p.x,p.z),i);assert.equal(world.canWalk(p.x,p.z),false);
      assert.equal(insideBed(p.x,p.z),false);assert.equal(landmarkClearing('highland',p.x,p.z),false);
      assert.notDeepEqual(Array.from(b.attributes.position.array),initial[i]);
    }
    assert.ok(work('hire').ok);world.syncOx(state);assert.ok(animal().visible);assert.deepEqual(state.job.rows,[0,2]);
    const base=beds[0].attributes.position.array.slice();
    world.frameOx(state,state.elapsed+OX_PASS_SECONDS/2);
    assert.notDeepEqual(beds[0].attributes.position.array,base);
    tick(OX_PASS_SECONDS+OX_TURN_SECONDS+OX_PASS_SECONDS);
    assert.equal(animal().visible,false);assert.equal(leaves().length,3);
    tick(CROPS.carrot.varieties.standard.growSeconds);
    assert.ok(work('harvest',1).ok);world.syncOx(state);assert.equal(leaves().length,0);
  }finally{world.dispose();}
});

test('all three turn paths join at the blade endpoints, lift the steel, and spare the excluded crop',()=>{
  const ox=createOxPlough(),floor=(x,z)=>.035*x-.02*z;
  const graph=new THREE.Group();graph.add(ox.object);const point=new THREE.Vector3();
  const blade=ox.object.getObjectByName('쟁깃날 · 흙을 뒤집는 볏 · 손잡이');
  for(const [first,next] of [[0,1],[1,2],[0,2]]){
    const third=3-first-next,pose=(row,part,turning=false)=>oxPoseForJob({row,next,fraction:part,turning});
    const start=pose(first,1),end=pose(next,0);
    for(const [expected,actual] of [[start,pose(first,0,true)],[end,pose(first,1,true)]]){
      assert.ok(Math.hypot(actual.x-expected.x,actual.z-expected.z)<.000001);
      assert.ok(Math.cos(actual.heading-expected.heading)>.999999);
    }
    const contact=ox.setPose({...start,walking:false},floor);
    assert.deepEqual(contact.hoofLift,[0,0,0,0]);assert.ok(Math.abs(contact.bladeY-contact.bladeGround+.044)<.001);
    for(let j=0;j<=80;j++){
      const moving=pose(first,j/80,true),raised=ox.setPose(moving,floor);
      assert.ok(raised.bladeY-raised.bladeGround>.12);
      assert.ok(raised.hoofLift.filter(h=>h<.001).length>=2);
      ox.object.updateMatrixWorld(true);
      ox.object.traverse(mesh=>{
        const vertices=mesh.geometry?.attributes.position;if(!vertices)return;
        const stride=mesh===blade?7:Math.max(1,Math.ceil(vertices.count/45));
        for(let k=0;k<vertices.count;k+=stride){
          point.fromBufferAttribute(vertices,k).applyMatrix4(mesh.matrixWorld);
          assert.notEqual(oxRowAt(point.x,point.z,-.15),third,'body or implement crossed a planted row');
        }
      });
    }
  }
  ox.dispose();
});

test('the station panel charges a hire once, closes for viewing and rejects remote work',()=>{
  const farm=createFarm(),basket=restoreBasket(null);farm.coins=45;farm.regionId='highland';
  const state=restoreOxField(null,farm),scene={place:{id:'oxField'}};
  const panel=oxFieldPanel({farm,basket,oxField:state,scene});let changed=0,closed=0,feedback='';
  const events={changed(){changed++;},refresh(){},hint(msg){feedback=msg;},close(){closed++;}};
  assert.match(panel.render(),/경작지 매입/);
  panel.handle('ox-buy','0',events);assert.match(panel.render(),/1번 고랑/);
  panel.handle('ox-hire','1',events);assert.equal(changed,2);assert.equal(closed,1);
  assert.equal(farm.coins,6);assert.match(feedback,/3고랑/);
  panel.handle('ox-hire','1',events);assert.equal(farm.coins,6);
  assert.match(panel.render(),/3동전 돌려받기/);scene.place={id:'gardenGate'};
  panel.handle('ox-cancel',String(state.revision),events);assert.equal(farm.coins,6);
});

test('the working view frames the horn, contacting share and trailing wooden handle on desktop and phone',async()=>{
  const {frameOxWork}=await import('../src/ox-work-camera.js');
  const rig=createOxPlough(),floor=()=>0;
  for(const [aspect,fov] of [[1000/710,44],[390/844,56]]){
    const camera=new THREE.PerspectiveCamera(fov,aspect,.12,190);
    for(const turning of [false,true])for(const f of [.0,.3,.7,1]){
      rig.setPose(oxPoseForJob({row:0,next:2,turning,fraction:f}),floor);
      frameOxWork(camera,rig.object,Math.PI/2-OX_PLOT.angle-.80,.60,6,floor);
      for(const point of [[0,1.48,1.37],[0,0,-1.785],[0,1.03,-3.1]]){
        const screen=rig.object.localToWorld(new THREE.Vector3(...point)).project(camera);
        assert.ok(Math.abs(screen.x)<.94&&Math.abs(screen.y)<.90);
      }
    }
  }
  rig.dispose();
});
