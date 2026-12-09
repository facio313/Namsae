import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {TRAIL_SPECS} from '../src/trail-world-paths.js';
import {landscape,addTrailLand} from '../src/trail-world-terrain.js';
import {trailReflectingChannel} from '../src/trail-stream.js';
import {addTrailCrossing} from '../src/trail-world-crossings.js';
import {riverReflections} from '../src/river-reflections.js';
import {Scenery,seeded,disposeGroup} from '../src/world-geometry.js';
import {addTrailRiverbed} from '../src/trail-riverbed.js';

const alpha=(data,u,v)=>data.image.data[(Math.floor(v*data.image.height)*data.image.width+Math.floor(u*data.image.width))*4+3];
test('the two faces of an arch, a low pier and a suspension bridge reflect each built span and its opening',()=>{
  for(const spec of Object.values(TRAIL_SPECS)){
    const f=landscape(spec),channel=trailReflectingChannel(f),group=new THREE.Group(),blocks=new Scenery(group);
    addTrailCrossing(group,blocks,f,seeded(spec.seed+127),()=>{});blocks.finish();
    const maps=riverReflections(group,channel,[{x:9,z:10,h:4,pine:true}],{trees:['#697951','#928c70']});
    const frame=channel.bridgeFrame,bridge=maps.bridge;
    const at=(z,y,side)=>alpha(bridge,.5+z/frame.width,side+.5*(y-frame.bottom)/frame.height);
    for(const side of [0,.5]){
      assert.ok(at(.01,f.deck(0)-.06,side)>240,spec.id+' walking surface');
      if(spec.id==='pass'){
        assert.equal(at(.01,channel.level+.55,side),0,'water and sky below the stone arch');
        assert.ok(at(.01,f.deck(0)-.22,side)>240,'the keystone sits above the opening');
      }else if(spec.id==='estuary'){
        assert.equal(at(.83,channel.level+.22,side),0,'water visible between piles');
        assert.ok(at(.07,channel.level+.25,side)>230,'central timber pile reaches the stream');
      }else{
        assert.equal(at(.01,channel.level+.93,side),0,'the suspended deck leaves the gorge open');
        assert.equal(at(.01,f.deck(0)+1.43,side),0,'open air above the ropes');
      }
    }
    const section=maps.section.image;
    for(const i of [9,64,128,179,232]){
      const x=((i+.5)/section.width-.5)*78,left=section.data[i*4]/255*40-20,right=section.data[i*4+1]/255*40-20,water=section.data[i*4+2]/255*14-5;
      assert.ok(Math.abs(left-(f.creekZ(x)-f.creekWidth(x)-2.1))<=.080);
      assert.ok(Math.abs(right-(f.creekZ(x)+f.creekWidth(x)+2.1))<=.080);
      assert.ok(Math.abs(water-f.water(x))<=.028);
    }
    let count=0;for(const texture of [maps.bank,maps.bridge,maps.section])texture.addEventListener('dispose',()=>count++);
    maps.dispose();assert.equal(count,3);disposeGroup(group);
  }
});

test('trail cobbles settle on the actual drawn bed and a wake only surrounds a stone breaking the surface',()=>{
  for(const id of ['estuary','pass','headland']){
    const field=landscape(TRAIL_SPECS[id]),root=new THREE.Group();addTrailLand(root,field);
    const pebbles=root.getObjectByName('streambed-gravel'),floor=root.getObjectByName('valley-ground');
    assert.ok(pebbles.isInstancedMesh);root.updateMatrixWorld(true);
    const down=new THREE.Raycaster(),q=new THREE.Quaternion(),location=new THREE.Vector3(),scale=new THREE.Vector3(),m=new THREE.Matrix4();
    const total=pebbles.count,levels=pebbles.geometry.getAttribute('waterHeight');
    for(let i=0;i<total;i+=Math.floor(total/14)){
      pebbles.getMatrixAt(i,m);m.decompose(location,q,scale);
      down.set(new THREE.Vector3(location.x,15,location.z),new THREE.Vector3(0,-1,0));
      const ground=down.intersectObject(floor)[0];assert.ok(ground);
      assert.ok(location.y-ground.point.y>=-.003&&location.y-ground.point.y<scale.y*.18+.001,id+' stone rests on the mesh');
      assert.ok(Math.abs(levels.getX(i)-field.water(location.x))<.001);
    }
    pebbles.userData.setSceneryLight(true);assert.ok(pebbles.count<total*.63&&pebbles.count>total*.50);
    pebbles.userData.setSceneryLight(false);assert.equal(pebbles.count,total);
    const separate=new THREE.Group(),eddies=addTrailRiverbed(separate,field);
    assert.ok(eddies.length>=2);
    // The trail uses the original XYZ rock lean, whereas mainland Scenery
    // stores YXZ. Check the foam against the actual transformed rock face.
    const batch=separate.getObjectByName('streambed-gravel');
    const stone=new THREE.Mesh(batch.geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
    stone.matrixAutoUpdate=false;
    for(const {x,z,waterline} of eddies){
      const a=waterline.point(0),b=waterline.point(Math.PI);
      assert.ok(Math.max(Math.abs(a[0]-x),Math.abs(b[0]-x))<1.35);
      assert.ok(Math.abs(a[1]-z)<.45);assert.ok(a[0]-b[0]>.06);
      let found=false;
      for(let i=0;i<batch.count;i++){
        batch.getMatrixAt(i,m);location.setFromMatrixPosition(m);
        if(Math.abs(location.x-x)>1e-4||Math.abs(location.z-z)>1e-4)continue;
        stone.matrix.copy(m);stone.updateMatrixWorld(true);found=true;break;
      }
      assert.ok(found);
      for(const angle of [.71,2.6,4.82]){
        const [px,pz]=waterline.point(angle),edge=new THREE.Vector3(px,field.water(x),pz);
        const direction=new THREE.Vector3(Math.cos(angle),0,Math.sin(angle));
        down.set(edge.clone().addScaledVector(direction,2),direction.negate());
        const contact=down.intersectObject(stone)[0];
        assert.ok(contact&&contact.point.distanceTo(edge)<.0001,id+' foam rests against its asymmetric tilted stone');
      }
    }
    stone.material.dispose();disposeGroup(separate);disposeGroup(root);
  }
});
