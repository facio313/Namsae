import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,Vector3} from 'three';
import {createIslandPlants} from '../src/volcanic-fruit-3d.js';
import {ISLAND_LAYOUT} from '../src/island-layout.js';
import {meshContact} from '../src/terrain-contact.js';

const row=(fruitId,stage='ripe',varietyId='standard',maturity=1,ripeness=1,moisture=.45)=>({fruitId,stage,varietyId,maturity,ripeness,moisture});
const onlyMesh=(parent,n)=>parent.getObjectByName(n);
const patch='Damp island planting soil',names={grape:'Trained island grapevine',cactus:'Island prickly pear'};
const colors=mesh=>mesh.geometry.getAttribute('color').array;
const positions=mesh=>mesh.geometry.getAttribute('position').array;

test('the three soil patches hug their real pit floor, and irrigation changes only their own color',()=>{
  const scene=new Group(),garden=createIslandPlants(scene,ISLAND_LAYOUT),ground=ISLAND_LAYOUT.ground;
  const soil=onlyMesh(scene,patch),buf=soil.geometry.getAttribute('position'),pits=ISLAND_LAYOUT.pits;
  try{
    for(let i=0;i<buf.count;i++){
      const x=buf.getX(i),y=buf.getY(i),z=buf.getZ(i);
      assert.ok(y>=ground(x,z)-.01&&y<=ground(x,z)+.06);
      assert.ok(pits.some(p=>Math.hypot(x-p.x,z-p.z)<1.31));
    }
    garden.sync(pits.map(()=>row(null,'empty','standard',0,0,0)));
    const dry=colors(soil).slice();
    garden.sync(pits.map((_,i)=>row(null,'empty','standard',0,0,i===1?1:0)));
    let darkened=0;
    for(let i=0;i<buf.count;i++){
      const near=Math.hypot(buf.getX(i)-pits[1].x,buf.getZ(i)-pits[1].z)<1.31;
      if(near){assert.ok(colors(soil)[i*3]<dry[i*3]);darkened++;}else assert.equal(colors(soil)[i*3],dry[i*3]);
    }
    assert.ok(darkened>100);assert.equal(scene.children[0].children.length,1);
  }finally{garden.dispose();}
});

test('ripening and harvest retain the mature permanent structure and reuse the same geometry through color changes',()=>{
  for(const species of ['grape','cactus'])for(const variety of ['standard','early']){
    const layer=new Group(),garden=createIslandPlants(layer,ISLAND_LAYOUT),type=names[species];
    try{
      garden.sync([row(species,'leaf',variety,1,0)]);const baseline=positions(onlyMesh(layer,type)).slice();
      garden.sync([row(species,'fruit',variety,1,.35)]);
      const visible=onlyMesh(layer,type),geometry=visible.geometry,green=colors(visible).slice();
      assert.deepEqual(positions(visible).slice(0,baseline.length),baseline);
      assert.ok(positions(visible).length>baseline.length);
      garden.sync([row(species,'ripe',variety)]);assert.equal(onlyMesh(layer,type).geometry,geometry);
      assert.notDeepEqual(colors(visible),green);
      garden.sync([row(species,'bloom',variety,1,0)]);
      const after=onlyMesh(layer,type);assert.deepEqual(positions(after).slice(0,baseline.length),baseline);
      assert.notEqual(after.geometry.index.count,geometry.index.count);
      const size=new Box3().setFromObject(after).getSize(new Vector3());assert.ok(size.x>1&&size.x<2.45&&size.y>.9&&size.y<1.8);
    }finally{garden.dispose();}
  }
});

test('sprouts and all later stages have finite geometry in a single plant draw, with seasonal leaf colors and intact trellis stakes',()=>{
  const scene=new Group(),garden=createIslandPlants(scene,ISLAND_LAYOUT);
  try{
    for(const [stage,m,r] of [['sprout',0,0],['sprout',.26,0],['leaf',.75,0],['bloom',1,.15],['fruit',1,.65],['ripe',1,1]]){
      garden.sync([row('grape',stage,'early',m,r),row('cactus',stage,'standard',m,r),row('grape',stage,'standard',m,r)]);
      assert.equal(scene.children[0].children.length,4);
      for(const obj of scene.children[0].children.filter(o=>o.name!==patch)){
        assert.ok(obj.isMesh);assert.ok(obj.geometry.index.count/3<7500);
        assert.ok(positions(obj).every(Number.isFinite));assert.ok(colors(obj).every(Number.isFinite));
        assert.equal(obj.geometry.getAttribute('plantFlex').count,obj.geometry.getAttribute('position').count);
      }
    }
    const grape=onlyMesh(scene,names.grape),geometry=grape.geometry;
    const before=colors(grape).slice();garden.update(1,{seasonId:'autumn',phase:'dawn',weatherId:'mist'});
    assert.equal(grape.geometry,geometry);assert.notDeepEqual(colors(grape),before);
    const flex=geometry.getAttribute('plantFlex').array;
    assert.equal(flex[0],0);assert.ok(flex.some(x=>x>.8));
    garden.sync([]);assert.equal(scene.children[0].children.length,1);
  }finally{garden.dispose();garden.dispose();assert.equal(scene.children.length,0);}
});

test('fruit sets below full size, expands from its attachment and ripens without changing the plant or drought pose',()=>{
  for(const species of ['grape','cactus']){
    const scene=new Group(),garden=createIslandPlants(scene,ISLAND_LAYOUT);
    try{
      garden.sync([{...row(species,'fruit','standard',1,.23),moisture:0}]);
      const mesh=onlyMesh(scene,names[species]),g=mesh.geometry;
      const set=mesh.morphTargetDictionary['fruit-set'],dry=mesh.morphTargetDictionary['vine-dry'];
      const delta=g.morphAttributes.position[set],before=mesh.morphTargetInfluences[set];
      const i=Array.from({length:delta.count},(_,i)=>i).find(i=>Math.abs(delta.getY(i))>.024);
      assert.ok(Number.isInteger(i)&&before>.94,species+' has a newly set fruit');
      if(species==='grape')assert.equal(mesh.morphTargetInfluences[dry],1);
      assert.equal(delta.getX(0),0);assert.equal(delta.getY(0),0);
      const small=mesh.getVertexPosition(i,new Vector3()),wood=mesh.getVertexPosition(0,new Vector3());
      garden.update(1,{weatherId:'clear'});garden.update(2,{weatherId:'wind'});
      assert.equal(mesh.morphTargetInfluences[set],before,species+' weather preserves fruit development');
      garden.sync([{...row(species,'fruit','standard',1,.55),moisture:1}]);
      const expanding=mesh.morphTargetInfluences[set];assert.ok(expanding>0&&expanding<before);
      garden.sync([{...row(species,'ripe','standard',1,1),moisture:1}]);
      assert.equal(onlyMesh(scene,names[species]).geometry,g);assert.equal(mesh.morphTargetInfluences[set],0);
      assert.ok(mesh.getVertexPosition(i,new Vector3()).distanceTo(small)>.022);
      assert.equal(mesh.getVertexPosition(0,new Vector3()).distanceTo(wood),0);
    }finally{garden.dispose();}
  }
});

test('a grape photograph excludes the trellis and its healthy shoots stay on their spurs as new ones open',()=>{
  const world=new Group(),garden=createIslandPlants(world,ISLAND_LAYOUT),point=new Vector3();
  function extent(m){
    garden.sync([{...row('grape','leaf','standard',m,0),stageName:'잎 자람'}]);
    const {mesh,range}=garden.inspectCultivar(ISLAND_LAYOUT.pits[0].id).photoPart();
    assert.ok(range[0]>0&&range[0]<range[1]);
    const box=new Box3(),pos=mesh.geometry.attributes.position;
    for(let i=range[0];i<range[1];i++)box.expandByPoint(point.fromBufferAttribute(pos,i));
    return box.getSize(new Vector3());
  }
  try{
    const sprout=extent(0);
    assert.ok(sprout.x<.62&&sprout.y<.47,'the metre-high stakes stay outside a photograph of the young cutting');
    for(const age of [.33,.66,.98]){
      const a=extent(age-.001),b=extent(age+.001);
      assert.ok(a.distanceTo(b)<.10,'existing shoots stay in place as a spur breaks bud');
    }
  }finally{garden.dispose();}
});

test('a dry prickly pear contracts through the faces of the pads and regains water without moving the fruit',()=>{
  const scene=new Group(),garden=createIslandPlants(scene,ISLAND_LAYOUT);
  try{
    garden.sync([row('cactus','ripe','standard',1,1,0)]);const mesh=onlyMesh(scene,names.cactus);
    const dry=mesh.morphTargetDictionary['pad-dry'],set=mesh.morphTargetDictionary['fruit-set'];
    assert.equal(mesh.morphTargetInfluences[dry],1);
    const geo=mesh.geometry,shift=geo.morphAttributes.position[dry],fruit=geo.morphAttributes.position[set];
    const n=new Vector3(),p=new Vector3(),q=new Vector3();let affected=0,furthest=0,skin=0;
    for(let i=0;i<shift.count;i++){
      const d=n.fromBufferAttribute(shift,i).length();furthest=Math.max(furthest,d);
      if(d>.002)affected++;
      if(n.fromBufferAttribute(fruit,i).length()>.007){assert.equal(d,0);skin++;}
      p.fromBufferAttribute(geo.attributes.normal,i);q.fromBufferAttribute(geo.morphAttributes.normal[dry],i);
      if(p.length()>.99)assert.ok(Math.abs(p.add(q).length()-1)<.001);
    }
    assert.ok(furthest>.005&&furthest<.017&&affected>450&&skin>350);
    garden.sync([row('cactus','ripe','standard',1,1,1)]);
    for(let i=0;i<=32;i++)garden.update(i*.10,{});
    assert.equal(onlyMesh(scene,names.cactus),mesh);assert.equal(mesh.morphTargetInfluences[dry],0);
    assert.equal(mesh.morphTargetInfluences[set],0);
  }finally{garden.dispose();}
});

test('both posts and the cutting enter the sloping soil in every volcanic pit',()=>{
  const world=new Group(),garden=createIslandPlants(world,ISLAND_LAYOUT),p=new Vector3();
  const surface=meshContact(onlyMesh(world,patch).geometry,.24);
  try{
    for(const age of [0,1]){
      garden.sync(ISLAND_LAYOUT.pits.map(()=>({...row('grape','leaf','standard',age,0),stageName:'잎 자람'})));
      world.updateMatrixWorld(true);
      for(const pit of ISLAND_LAYOUT.pits){
        const {mesh,range}=garden.inspectCultivar(pit.id).photoPart(),lowest=[Infinity,Infinity,Infinity];
        for(let i=0;i<range[1];i++){
          mesh.getVertexPosition(i,p);
          if(p.y>.12)continue;
          const part=i>=range[0]?1:p.x<0?0:2;
          p.applyMatrix4(mesh.matrixWorld);
          lowest[part]=Math.min(lowest[part],p.y-surface(p.x,p.z));
        }
        assert.ok(lowest.every(h=>h<-.002&&h>-.045),pit.id+' post, stem and post clearance '+lowest.join(', '));
      }
    }
  }finally{garden.dispose();}
});
