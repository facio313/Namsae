import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Color,Vector3} from 'three';
import {createPlant,getPlantWilt,setPlantMoisture,updatePlantMoisture} from '../src/models.js';
import {SOIL_RULES} from '../src/farm.js';
import {createConservatory} from '../src/conservatory-3d.js';

const rigidColors={
  carrot:['e98a3f','e8ad54'], tomato:['c7442c','da8245','e6b429'], pea:['7ca749','9ab454','704666'],
  strawberry:['d54238','e4aa9f'], pumpkin:['db873c','b7ad62','6c9c98'], lavender:['9a84b6','b28fa9'],
  lettuce:['a2af64','a2af64'], eggplant:['544062','95759d'], corn:['e1b34e','dacb9a']
};
const stages=[.04,.49,1],varieties=['standard','early','heirloom'];

test('all 21 cultivars retain original geometry, colours, anchors and one draw at each growth stage',()=>{
  for(const [id,tones] of Object.entries(rigidColors))for(const [v,tone] of tones.entries())for(const growth of stages){
    const plain=createPlant(id,growth,101,varieties[v]),managed=createPlant(id,growth,101,varieties[v],0);
    try{
      const mesh=managed.children[0],g=mesh.geometry,b=plain.children[0].geometry;
      assert.equal(managed.children.length,1);assert.equal(mesh.isMesh,true);assert.equal(Array.isArray(mesh.material),false);
      for(const key of ['position','color','normal'])assert.deepEqual(g.attributes[key].array,b.attributes[key].array);
      assert.deepEqual(g.index.array,b.index.array);assert.deepEqual(managed.scale,plain.scale);
      assert.deepEqual(managed.userData.trellisAnchor,plain.userData.trellisAnchor);assert.deepEqual(managed.userData.pollenAnchor,plain.userData.pollenAnchor);
      assert.equal(b.morphAttributes.position,undefined);assert.equal(g.morphTargetsRelative,true);
      const delta=g.morphAttributes.position[0],normal=g.morphAttributes.normal[0],base=g.attributes.position;
      const rigid=new Color('#'+tone).toArray().map(Math.fround),color=g.attributes.color;
      let moving=0,anchored=0,lowest=0;
      for(let i=0;i<base.count;i++){
        const x=delta.getX(i),y=delta.getY(i),z=delta.getZ(i);lowest=Math.min(lowest,y);
        assert.ok(Number.isFinite(x+y+z+normal.getX(i)+normal.getY(i)+normal.getZ(i)));
        assert.ok(base.getY(i)+y>=Math.min(.008,base.getY(i))-1e-6,'no leaf is pushed beneath its soil');
        if(y<-.001)moving++;
        if(growth===1&&color.getX(i)===rigid[0]&&color.getY(i)===rigid[1]&&color.getZ(i)===rigid[2]){
          assert.deepEqual([x,y,z],[0,0,0],id+' '+tone+' fruit, root, bloom or crown stays fixed');anchored++;
        }
      }
      assert.ok(moving>4,id+' has flexible leaves');
      assert.ok(lowest>=-.23,'wilt remains moderate at maximum deficit');
      if(growth===1)assert.ok(anchored>20,id+' has rigid tissue in its cultivar colour');
    }finally{plain.userData.dispose();managed.userData.dispose();}
  }
});

test('hydration uses the live growth threshold and interpolates reversibly, without rebuilding or uploading attributes',()=>{
  const cutoff=SOIL_RULES.minGrowingMoisture;
  const a=createPlant('eggplant',.72,19,'early',cutoff),b=createPlant('eggplant',.72,19,'early',.75);
  const mesh=a.children[0],g=mesh.geometry,attributes=[g.attributes.position,g.attributes.normal,g.attributes.color,...g.morphAttributes.position,...g.morphAttributes.normal];
  const versions=attributes.map(attr=>[attr.array,attr.version]);
  const d=g.morphAttributes.position[0];let tip=0;
  for(let i=1;i<d.count;i++)if(d.getY(i)<d.getY(tip))tip=i;
  const rested=mesh.getVertexPosition(tip,new Vector3());
  assert.equal(getPlantWilt(a),0);assert.equal(setPlantMoisture(a,.99),false);
  for(const plant of [a,b])assert.equal(setPlantMoisture(plant,0),true);
  updatePlantMoisture(a,.3);
  for(let i=0;i<18;i++){setPlantMoisture(b,0);updatePlantMoisture(b,1/60);}
  assert.ok(Math.abs(getPlantWilt(a)-getPlantWilt(b))<1e-12);
  assert.ok(mesh.getVertexPosition(tip,new Vector3()).y<rested.y-.005);
  const swapped=createPlant('eggplant',.875,19,'early',{moisture:0,initialWilt:getPlantWilt(a)});
  assert.equal(getPlantWilt(swapped),getPlantWilt(a));assert.equal(updatePlantMoisture(swapped,.01),true);
  setPlantMoisture(a,cutoff/2,true);assert.ok(getPlantWilt(a)>0&&getPlantWilt(a)<1);
  setPlantMoisture(a,.90);for(let i=0;i<180;i++)updatePlantMoisture(a,1/60);
  assert.equal(getPlantWilt(a),0);assert.equal(updatePlantMoisture(a,1),false);
  assert.deepEqual(mesh.getVertexPosition(tip,new Vector3()),rested);
  for(const [i,attr] of attributes.entries()){assert.equal(attr.array,versions[i][0]);assert.equal(attr.version,versions[i][1]);}
  let disposals=0;g.addEventListener('dispose',()=>disposals++);a.userData.dispose();a.userData.dispose();
  assert.equal(disposals,1);assert.equal(setPlantMoisture(a,0),false);assert.equal(updatePlantMoisture(a,1),false);
  b.userData.dispose();swapped.userData.dispose();
});

test('conservatory wings recover independently and preserve the moving pose across growth, removal and re-entry',()=>{
  const plot=()=>({cropId:'tomato',growth:.46,varietyId:'heirloom',originRegion:'coast'});
  const wings=Object.fromEntries(['meadow','coast','highland'].map(id=>[id,{moisture:id==='coast'?.63:0,plots:[plot(),null]}]));
  let hall=createConservatory('highland',{conservatory:{wings}});
  const crop=id=>hall.object.getObjectByName(id+' plot 1 – tomato');
  try{
    assert.equal(getPlantWilt(crop('meadow')),1);assert.equal(getPlantWilt(crop('coast')),0);
    wings.meadow.moisture=1;hall.sync();hall.update(.10,1);const previous=getPlantWilt(crop('meadow'));
    assert.ok(previous>0&&previous<1);assert.equal(getPlantWilt(crop('highland')),1);
    const old=crop('meadow');wings.meadow.plots[0].growth=.54;hall.sync();
    assert.notEqual(crop('meadow'),old);assert.equal(getPlantWilt(crop('meadow')),previous);
    assert.equal(updatePlantMoisture(old,1),false);
    wings.highland.plots[0]=null;hall.sync();hall.update(2,3);assert.equal(crop('highland'),undefined);
    assert.equal(getPlantWilt(crop('meadow')),0);
    hall.dispose();hall=createConservatory('highland',{conservatory:{wings}});assert.equal(getPlantWilt(crop('meadow')),0);
  }finally{hall.dispose();}
});

test('each terminal carrot leaflet stays seated in its own lateral rib as drought develops',async()=>{
  const {CropForm}=await import('../src/model-wilt.js');
  const {carrot}=await import('../src/botanical-rosettes.js');
  const f=new CropForm(null,'carrot',true),surfaces=[],record=f.surface.bind(f);
  f.surface=(start,kind,uv)=>{surfaces.push(start);record(start,kind,uv);};
  carrot(f,1,()=>.39);
  const mesh=f.mesh(null,'carrot');
  try{
    f.addWiltTarget(mesh);
    const geometry=mesh.geometry,positions=geometry.attributes.position,delta=geometry.morphAttributes.position[0];
    const pinnae=f.ranges.filter(range=>range.maximum===.23);
    assert.ok(pinnae.length>70);
    const at=(i,w)=>new Vector3().fromBufferAttribute(positions,i).addScaledVector(new Vector3().fromBufferAttribute(delta,i),w);
    for(const {start,end} of pinnae){
      const organs=surfaces.filter(vertex=>vertex>=start/3&&vertex<end/3);
      const ribTip=organs[1]-2,leafBase=organs.at(-1);
      for(const wilt of [0,.42,1])assert.ok(at(ribTip,wilt).distanceTo(at(leafBase,wilt))<.000001);
    }
  }finally{mesh.geometry.dispose();}
});
