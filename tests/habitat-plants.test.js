import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,OrthographicCamera,Matrix4,Raycaster,Vector3,ShaderLib,UniformsUtils} from 'three';
import {shoreRidges} from '../src/shore-ridges.js';
import {screeBed} from '../src/scree-bed.js';
import {saltGardenPlants} from '../src/salt-garden-plants.js';
import {habitatFlowers} from '../src/rockery-botany.js';
import {disposeGroup,seeded} from '../src/world-geometry.js';

const height=(x,z)=>1+.12*x+.08*z,harness=()=>({local:new Group(),height,block(){},r:seeded(127),timers:[],cameraViews:[]});
function program(material,key){
  const source=ShaderLib[key],shader={uniforms:UniformsUtils.clone(source.uniforms),vertexShader:source.vertexShader,fragmentShader:source.fragmentShader};
  material.onBeforeCompile(shader);return shader;
}
test('salt-garden plants root in the raised sand, keep their winter shadow and switch detail per specimen',()=>{
  const h=harness(),beds=shoreRidges(h),terrain=h.local.children[0],ray=new Raycaster(),down=new Vector3(0,-1,0);
  assert.deepEqual(beds.map(row=>row.length),[6,12]);
  for(const p of beds.flat()){
    ray.set(new Vector3(p.x,p.y+1,p.z),down);const hit=ray.intersectObject(terrain)[0];
    assert.ok(hit&&Math.abs(hit.point.y-p.y)<.014);assert.ok(p.y>height(p.x,p.z)+.06);
  }
  saltGardenPlants(h,beds);const plants=h.local.getObjectByName('조간대 두둑 식생'),camera=new OrthographicCamera(-7,7,7,-7,.01,100);
  const flowers=()=>plants.children.filter(m=>m.visible&&m.name==='갯배추 흰 꽃차례');
  camera.position.set(0,2.3,-3.5);camera.lookAt(1,1,-1.5);camera.updateMatrixWorld();plants.userData.setSeason('summer');h.cameraViews[0](camera);
  assert.equal(flowers().reduce((n,m)=>n+m.count,0),3);
  const kale=plants.children.filter(m=>m.name==='갯배추 잎'),indices=()=>kale.reduce((n,m)=>n+m.count*m.geometry.index.count,0);
  const near=indices();camera.position.set(20,25,25);camera.lookAt(1,1,-1.5);camera.updateMatrixWorld();h.cameraViews[0](camera);assert.ok(indices()<near*.7);
  const colour=program(kale[0].material,'standard'),shadow=program(kale[0].customDepthMaterial,'depth');
  assert.equal(colour.uniforms.saltSeason,shadow.uniforms.saltSeason);assert.equal(colour.uniforms.saltBreeze,shadow.uniforms.saltBreeze);
  plants.userData.setSeason('winter');assert.equal(colour.uniforms.saltSeason.value,3);assert.equal(flowers().length,0);
  h.timers.forEach(f=>f(17,{wetness:.83,weatherId:'rain'},true));assert.equal(colour.uniforms.saltRain.value,.83);assert.equal(colour.uniforms.saltBreeze.value.y,0);
  disposeGroup(h.local);
});
test('alpine rockery seats meet the terrace and seasonal flowers keep their basal foliage',()=>{
  const h=harness(),ground=screeBed(h,-.7,1.2,1.5,1.0,3),sites=[],ray=new Raycaster();
  for(const [x,z] of [[-.78,1.0],[-.64,1.42]]){
    const y=ground(x,z);sites.push({x,y,z,scale:1,angle:.2});ray.set(new Vector3(x,4,z),new Vector3(0,-1,0));
    assert.ok(Math.abs(ray.intersectObject(h.local.children[0])[0].point.y-y)<.013);assert.ok(y>height(x,z)+.035);
  }
  for(const kind of ['thrift','silver','purple'])habitatFlowers(h,kind,sites);
  h.local.position.set(13,0,-7);const camera=new OrthographicCamera(-7,7,7,-7,.01,100);camera.position.set(12.2,2.7,-6.5);camera.lookAt(12.3,1,-5.8);camera.updateMatrixWorld();
  const groups=h.local.children.filter(g=>g.isGroup),mx=new Matrix4(),actual=new Vector3();
  for(const season of ['summer','winter','spring']){
    for(const g of groups)g.userData.setSeason(season);for(const update of h.timers)update(3,{seasonDay:2,wetness:.2},false);
    for(const update of h.cameraViews)update(camera);
    for(const g of groups){
      const flowers=g.children.filter(m=>m.visible&&m.name.endsWith('꽃대')),leaves=g.children.filter(m=>m.visible&&m.name.endsWith(' 잎'));
      assert.equal(leaves.reduce((n,m)=>n+m.count,0),2);
      assert.equal(flowers.length>0,season!=='winter'&&(season==='summer'||!g.name.includes('은빛')));
      for(const m of leaves){
        m.getMatrixAt(0,mx);actual.setFromMatrixPosition(mx);
        assert.ok(sites.some(p=>Math.abs(p.x-actual.x)<1e-5&&Math.abs(p.y-.005-actual.y)<1e-5));
      }
    }
  }
  disposeGroup(h.local);
});

test('stream plants root separately on the sloping bank, yield to stones, and retain their coloured organs at close range',async()=>{
  const {bankPlants,placeBankClump}=await import('../src/stream-bank-plants.js');
  const {wetBankAtlas}=await import('../src/river-margin.js'),{grassPressure}=await import('../src/grass-pressure.js');
  const places=[],slope=(x,z)=>.43*x-.80*z;
  placeBankClump({tuft(...args){places.push(args);}},.79,-.63,1.05,()=>.82,slope);
  assert.equal(places.length,3);
  for(const [x,y,z] of places)assert.ok(Math.abs(y-slope(x,z)-.003)<1e-7);
  assert.ok(Math.abs(places[0][1]-places[1][1])>.07);
  const group=new Group(),pressure=grassPressure(),garden=bankPlants(wetBankAtlas(),pressure);
  for(let k=0;k<3;k++)garden.tuft(k*.22,.1,0,.50,.21,.5,k);
  garden.tuft(0,.1,.8,.50,.21,1,1);
  const bank=garden.finish(group,[{x:0,y:.18,z:.8,r:.42,rz:.40,h:.24,yaw:.35}]);
  const camera=new OrthographicCamera(-3,3,3,-3,.01,80),patch=group.getObjectByName('개울 둑 식생');
  camera.position.set(.3,.85,1.0);camera.lookAt(.2,.25,0);camera.updateMatrixWorld();bank.frame(camera);
  const close=patch.children.filter(m=>m.visible);assert.equal(close.reduce((n,m)=>n+m.count,0),3);
  for(const m of close){
    assert.ok(m.geometry.attributes.organTissue.count>100);
    const lit=program(m.material,'standard'),shadow=program(m.customDepthMaterial,'depth');
    assert.equal(lit.uniforms.bankMotion,shadow.uniforms.bankMotion);
    assert.equal(shadow.uniforms.grassFeet,pressure.uniforms.grassFeet);
    patch.userData.setCanopySeason('winter');bank.wind(12,'rain',true);
    assert.ok(lit.uniforms.bankSeason.value>.7);assert.equal(lit.uniforms.bankMotion.value.y,0);
  }
  camera.position.set(.3,2,7);camera.lookAt(.2,.25,0);camera.updateMatrixWorld();bank.frame(camera);
  const distant=patch.children.filter(m=>m.visible);assert.equal(distant.reduce((n,m)=>n+m.count,0),3);
  assert.ok(distant.every(m=>m.material.isMeshLambertMaterial&&m.geometry.attributes.position.count<50));
  disposeGroup(group);
});
test('crowfoot keeps submerged stems on the bed and floating leaves at one water level across different depths',async()=>{
  const {waterCrowfoot}=await import('../src/water-crowfoot.js'),{wetBankAtlas}=await import('../src/river-margin.js');
  const root=new Group(),sites=[{x:0,z:0,y:.011,scale:.13,angle:.1},{x:.31,z:0,y:.011,scale:.14,angle:.7}];
  const channel={height:x=>-.12-x*.62},plants=waterCrowfoot(root,sites,channel,wetBankAtlas()),group=root.children[0];
  const stem=group.getObjectByName('개울물 속에 뿌리내린 줄기'),p=stem.geometry.attributes.position;
  for(const s of sites){
    let lowest=1,highest=-1;
    for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i)-s.x)<.085){lowest=Math.min(lowest,p.getY(i));highest=Math.max(highest,p.getY(i));}
    assert.ok(Math.abs(lowest-channel.height(s.x)+.009)<.004);assert.ok(Math.abs(highest)<.004);
  }
  const camera=new OrthographicCamera(-1,1,1,-1,.01,30);camera.position.set(.1,.45,.55);camera.lookAt(.1,0,0);camera.updateMatrixWorld();plants.frame(camera);
  const leaves=group.children.filter(m=>m.visible&&m.name==='floating-brookweed');
  assert.equal(leaves.reduce((n,m)=>n+m.count,0),2);
  for(const m of leaves){
    const lit=program(m.material,'standard'),shadow=program(m.customDepthMaterial,'depth');
    assert.equal(lit.uniforms.crowfootLate,shadow.uniforms.crowfootLate);
    group.userData.setCanopySeason('winter');plants.update(18,true);
    assert.equal(lit.uniforms.crowfootLate.value,1);assert.equal(lit.uniforms.crowfootTime.value,0);
    const uv=m.geometry.getAttribute('organTissue');assert.ok(uv.array.some((v,i)=>i%3===2&&v===2));
  }
  disposeGroup(root);
});
