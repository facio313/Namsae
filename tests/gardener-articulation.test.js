import assert from 'node:assert/strict';
import test from 'node:test';
import {Raycaster,SkinnedMesh,Vector3} from 'three';
import {createGardener} from '../src/models.js';
import {paintGardener} from '../src/personalization.js';

test('the working hand reaches reachable stems after the gardener turns, and stops at full extension for distant stems',()=>{
  const avatar=createGardener(),body=avatar.object.getObjectByName('Apron and shell'),out=new Vector3();
  try{
    avatar.object.position.set(7,.54,-9);avatar.object.rotation.y=1.17;
    for(const at of [[.32,.26,.28],[.25,.48,.31],[.11,.25,.23]]){
      avatar.update(.05,false,'harvest',0);
      const target=body.localToWorld(new Vector3(...at));avatar.workReach(target,1);
      assert.ok(avatar.workGrip(1,out).distanceTo(target)<.002);
    }
    const far=body.localToWorld(new Vector3(.34,.39,1.8));
    avatar.workReach(far,1);avatar.workGrip(1,out);
    const socket=body.localToWorld(new Vector3(.276,.385,.003));
    assert.ok(out.distanceTo(socket)>.452&&out.distanceTo(socket)<.462);
    assert.ok(out.distanceTo(far)>1.2);
  }finally{avatar.dispose();}
});

test('boots follow the actual slope in both axes and their feathered marks follow the same ground',()=>{
  const avatar=createGardener(),a=avatar.object,point=new Vector3(),boots=[];
  const growth=(x,z)=>.27+.23*x-.17*z;
  try{
    a.traverse(child=>{if(child.isMesh&&child.name==='Work boot')boots.push(child);});assert.equal(boots.length,2);
    assert.equal(a.getObjectByName('장화 밑의 접촉 그림자'),undefined);
    avatar.setGroundSampler(growth);a.rotation.y=.73;
    for(let frame=0;frame<34;frame++){
      a.position.set(1.4+frame*.012,0,-2.1+frame*.014);a.position.y=growth(a.position.x,a.position.z);
      avatar.update(1/60,frame>9,frame<8?'plant':'idle',frame>9?2.1:0);a.updateMatrixWorld(true);
      let bottom=Infinity;
      for(const foot of boots){
        const vertices=foot.geometry.attributes.position;
        for(let i=0;i<vertices.count;i++){point.fromBufferAttribute(vertices,i).applyMatrix4(foot.matrixWorld);bottom=Math.min(bottom,point.y-growth(point.x,point.z));}
      }
      assert.ok(bottom>-.004&&bottom<.007,'small positive clearance at the planted foot: '+bottom);
    }
    const shadow=a.getObjectByName('장화 밑의 접촉 그림자'),vertices=shadow.geometry.attributes.position;
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).applyMatrix4(shadow.matrixWorld);
      assert.ok(Math.abs(point.y-growth(point.x,point.z)-.0036)<.001);
    }
    const picked=[];shadow.raycast(new Raycaster(),picked);assert.equal(picked.length,0);
    let releases=0;shadow.geometry.addEventListener('dispose',()=>releases++);
    avatar.setGroundSampler(null);avatar.setGroundSampler(null);assert.equal(releases,1);
  }finally{avatar.dispose();}
});

test('a half turn alternates supports, lifting each boot while the other holds its ground',()=>{
  const avatar=createGardener(),root=avatar.object,boots=[];
  try{
    root.traverse(part=>{if(part.isMesh&&part.name==='Work boot')boots.push(part);});
    const middle=boot=>boot.localToWorld(new Vector3(0,-.1325,.044));
    avatar.setGroundSampler(()=>0);avatar.update(1/60,false,'idle',0);
    let previous=boots.map(middle),planted=0;
    const highest=[0,0];
    for(let frame=0;frame<50;frame++){
      root.rotation.y+=Math.PI/50;
      avatar.update(1/60,false,'idle',0);
      const now=boots.map(middle);
      if(now.some((p,i)=>p.y<.004&&p.distanceTo(previous[i])<.002))planted++;
      for(let i=0;i<2;i++)highest[i]=Math.max(highest[i],now[i].y);
      previous=now;
    }
    assert.ok(planted>=48);assert.ok(highest.every(y=>y>.025&&y<.075));
    for(let frame=0;frame<34;frame++)avatar.update(1/60,false,'idle',0);
    assert.ok(boots.map(middle).every(p=>Math.abs(p.y)<.002));
  }finally{avatar.dispose();}
});

test('the batched ceramic body keeps its painted colors and precise picking when the wearer bends',()=>{
  const avatar=createGardener(),root=avatar.object,skin=root.getObjectByName('정원사의 외장과 작업 배낭');
  try{
    root.position.set(2,.23,-3);root.rotation.y=.61;
    avatar.update(.16,false,'plant',0);root.updateMatrixWorld(true);
    assert.ok(skin.isSkinnedMesh);
    const attr=skin.geometry.attributes.color,original=attr.array.slice(),paint=paintGardener(root);
    paint('clay');assert.notDeepEqual(attr.array,original);paint('moss');assert.deepEqual(attr.array,original);
    const ray=new Raycaster(),fast=[],reference=[];
    for(const [x,y] of [[0,.93],[0,1.33],[.31,.93],[-.33,.84]]){
      root.updateMatrixWorld(true);
      const from=root.localToWorld(new Vector3(x,y,1.9)),towards=root.localToWorld(new Vector3(x,y,0)).sub(from).normalize();
      ray.set(from,towards);fast.length=0;reference.length=0;
      skin.raycast(ray,fast);SkinnedMesh.prototype.raycast.call(skin,ray,reference);
      fast.sort((a,b)=>a.distance-b.distance);reference.sort((a,b)=>a.distance-b.distance);
      assert.ok(fast.length&&reference.length);assert.ok(Math.abs(fast[0].distance-reference[0].distance)<.00001);
    }
  }finally{avatar.dispose();}
});

test('a real picked fruit passes through the free palm into the basket even when the guide selects the next tool',()=>{
  const avatar=createGardener(),a=avatar.object,hand=new Vector3(),center=new Vector3();
  try{
    avatar.setTool('harvest');avatar.harvested('strawberry');
    avatar.setWorkTarget('harvest',.25,.55,.59);
    avatar.setTool('plant','carrot');
    const basket=a.getObjectByName('Willow harvest basket'),packet=a.getObjectByName('Folded seed satchel'),berry=a.getObjectByName('Harvested strawberry');
    assert.equal(basket.visible,true);assert.equal(packet.visible,false);assert.equal(berry.visible,false);
    for(let i=0;i<23;i++)avatar.update(1/60,false,'harvest',0);
    assert.equal(berry.parent.name,'Elbow');assert.ok(berry.visible);
    berry.geometry.boundingBox.getCenter(center);berry.localToWorld(center);avatar.workGrip(1,hand);
    assert.ok(center.distanceTo(hand)<.002);
    for(let i=0;i<29;i++)avatar.update(1/60,false,'harvest',0);
    assert.equal(berry.parent,basket);assert.equal(berry.visible,true);
    avatar.update(.05,false,'idle',0);assert.equal(packet.visible,true);assert.equal(basket.visible,false);
  }finally{avatar.dispose();}
});

test('near and distant harvests travel from the actual plant through a bare grip or extending jaws to the basket',()=>{
  const data=[
    {at:new Vector3(.25,.60,.39),remote:false},
    {at:new Vector3(0,.62,1.02),remote:true}
  ];
  for(const {at,remote} of data){
    const avatar=createGardener(),root=avatar.object,center=new Vector3(),grip=new Vector3();
    try{
      root.position.set(3,.8,-4);root.rotation.y=.64;
      const original=root.localToWorld(at.clone());
      avatar.setTool('harvest');avatar.harvested('tomato','heirloom');
      avatar.setWorkTarget('harvest',original.x,original.y,original.z,true);
      const fruit=root.getObjectByName('Harvested tomato');
      assert.equal(fruit.userData.varietyId,'heirloom');assert.ok(fruit.visible);
      assert.ok(fruit.getWorldPosition(center).distanceTo(original)<.0001);
      for(let i=0;i<20;i++)avatar.update(1/60,false,'harvest',0);
      const picker=root.getObjectByName('먼 열매를 집는 접이식 수확 집게');
      assert.equal(!!picker?.visible,remote);
      if(remote){
        const tip=new Vector3(0,.506,0),p=picker.geometry.attributes.position;
        let ymax=0;for(let k=0;k<p.count;k++)ymax=Math.max(ymax,p.getY(k));
        tip.set(0,ymax,0);picker.localToWorld(tip);
        assert.ok(tip.distanceTo(original)<.075);
      }
      for(let i=20;i<32;i++)avatar.update(1/60,false,'harvest',0);
      assert.equal(fruit.parent.name,'Elbow');
      assert.ok(fruit.getWorldPosition(center).distanceTo(avatar.workGrip(1,grip))<.001);
      for(let i=32;i<52;i++)avatar.update(1/60,false,'harvest',0);
      assert.equal(fruit.parent.name,'Willow harvest basket');assert.equal(!!picker?.visible,false);
    }finally{avatar.dispose();}
  }
});

test('a replacement harvest carries the selected variety and disposes its specimen material once',()=>{
  const avatar=createGardener(),root=avatar.object,disposed=[];
  try{
    avatar.setTool('harvest');
    for(const [crop,variety] of [['strawberry','standard'],['strawberry','early'],['rice','yeoul'],['rice','noeul'],['plum','early']]){
      avatar.harvested(crop,variety);
      const items=[];
      root.traverseVisible(node=>{if(node.name.startsWith('Harvested '))items.push(node);});
      assert.equal(items.length,1);assert.equal(items[0].userData.varietyId,variety);
      items[0].material.addEventListener('dispose',()=>disposed.push(crop+'/'+variety));
      assert.ok(items[0].geometry.attributes.position.count>0);
    }
  }finally{avatar.dispose();avatar.dispose();}
  assert.equal(disposed.length,5);assert.equal(new Set(disposed).size,5);
});

test('the rooted crop lasts until contact and releases exactly once on picking, interruption or disposal',()=>{
  const avatar=createGardener(),fruit=()=>avatar.object.getObjectByName('Harvested strawberry');
  let removals=0;
  function begin(z){
    avatar.setTool('harvest');avatar.harvested('strawberry');
    avatar.setWorkTarget('harvest',.24,.59,z,true,()=>removals++);
    assert.equal(fruit().visible,false);
  }
  try{
    begin(1.10);
    for(let i=0;i<13;i++)avatar.update(1/60,false,'harvest',0);
    assert.equal(removals,0);assert.equal(fruit().visible,false);
    for(let i=0;i<15;i++)avatar.update(1/60,false,'harvest',0);
    assert.equal(removals,1);assert.equal(fruit().visible,true);
    avatar.clearFieldWork();assert.equal(removals,1);
    begin(.46);avatar.setWorkTarget('plant',.22,.45,.40);assert.equal(removals,2);
    begin(.30);avatar.dispose();avatar.dispose();assert.equal(removals,3);
  }finally{avatar.dispose();}
});
