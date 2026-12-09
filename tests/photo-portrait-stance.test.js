import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {createGardener} from '../src/gardener-rig.js';
import {capturePortraitStance,applyPortraitStance,validPortraitStance} from '../src/photo-portrait-stance.js';

test('revisiting a portrait restores the face, hands and boots, then releases the arriving walk pose',()=>{
  const avatar=createGardener();
  try{
    avatar.setGroundSampler(()=>0);
    const markers=['Visor and sapling','Work boot','Finger knuckles','Eyes'];
    const points=()=>markers.map(name=>avatar.object.getObjectByName(name).getWorldPosition(new Vector3()));
    for(let i=0;i<60;i++)avatar.update(1/60,false,'idle',0);
    const still=points(),data=capturePortraitStance(avatar.object);
    assert.ok(validPortraitStance(data));
    assert.ok(JSON.stringify(data).length<500);
    for(let i=0;i<26;i++)avatar.update(1/60,true,'idle',3.25);
    const walking=points();
    assert.ok(walking.some((p,i)=>p.distanceTo(still[i])>.05));
    const release=applyPortraitStance(avatar.object,JSON.parse(JSON.stringify(data)));
    points().forEach((p,i)=>assert.ok(p.distanceTo(still[i])<.002));
    const shadow=avatar.object.getObjectByName('장화 밑의 접촉 그림자').geometry.attributes.position;
    let impacts=0;avatar.setFootfallListener(()=>impacts++);avatar.fitContactShadows();
    for(const [i,side] of ['Left hip','Right hip'].entries()){
      const boot=avatar.object.getObjectByName(side).getObjectByName('Work boot');
      const sole=boot.localToWorld(new Vector3(0,-.1325,.047));
      const patch=avatar.object.localToWorld(new Vector3().fromBufferAttribute(shadow,i*shadow.count/2));
      assert.ok(Math.hypot(sole.x-patch.x,sole.z-patch.z)<.0001);
    }
    assert.equal(impacts,0);release();
    points().forEach((p,i)=>assert.ok(p.distanceTo(walking[i])<1e-12));
    const malformed=data.slice();malformed.fill(0,6,10);
    assert.equal(applyPortraitStance(avatar.object,malformed),null);
    assert.equal(applyPortraitStance(avatar.object,undefined),null);
    assert.equal(applyPortraitStance(new Group(),data),null);
    points().forEach((p,i)=>assert.ok(p.distanceTo(walking[i])<1e-12));
  }finally{avatar.dispose();}
});

test('moving portraits preserve pelvic counter-rotation, and a legacy still temporarily neutralizes it',()=>{
  const avatar=createGardener();
  try{
    const hips=avatar.object.getObjectByName('Step');
    avatar.update(1/60,false,'idle',0);
    const legacy=capturePortraitStance(avatar.object);assert.equal(legacy.length,78);
    for(let i=0;i<80;i++){avatar.object.position.z+=1.48/60;avatar.update(1/60,true,'idle',1.48);}
    const saved=capturePortraitStance(avatar.object);assert.equal(saved.length,83);assert.ok(validPortraitStance(saved));
    const rotation=hips.quaternion.clone(),z=hips.position.z;
    const restore=applyPortraitStance(avatar.object,legacy);assert.equal(hips.quaternion.w,1);assert.equal(hips.position.z,0);
    restore();assert.ok(hips.quaternion.angleTo(rotation)<1e-6);assert.equal(hips.position.z,z);
    for(let i=0;i<60;i++)avatar.update(1/60,false,'idle',0);
    const close=applyPortraitStance(avatar.object,saved);assert.ok(hips.quaternion.angleTo(rotation)<.002);
    close();
    const corrupt=[...saved];corrupt.fill(0,78,82);assert.ok(!validPortraitStance(corrupt));
  }finally{avatar.dispose();}
});
