import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import {createCoverCrops} from '../src/cover-crop-3d.js';
import {BEDS,cellPosition} from '../src/navigation.js';

const row=(bed,species,stage,growth=1,moisture=.8)=>({bed,species,stage,growth,moisture});
function sample(mesh,visit){
  const points=mesh.geometry.attributes.position,m=new THREE.Matrix4(),v=new THREE.Vector3();
  for(let j=0;j<mesh.count;j++){
    mesh.getMatrixAt(j,m);
    for(let i=0;i<points.count;i++)visit(v.fromBufferAttribute(points,i).applyMatrix4(m));
  }
}
test('all stages fit the six-cell timber box, rest on its soil and use a single shared geometry per stand',()=>{
  const layer=new THREE.Group(),api=createCoverCrops(layer,'highland'),root=layer.children[0];
  assert.equal(root.children.length,0);
  for(const species of ['clover','rye','buckwheat']){
    let last=0;
    for(const stage of ['sprout','leaf','stand','ripe']){
      api.sync(BEDS.map((_,i)=>row(i,species,stage)).reverse());
      assert.equal(root.children.length,4);
      const geometry=root.children[0].geometry,program=root.children[0].material.customProgramCacheKey();
      let maxY=-1;
      for(let i=0;i<4;i++){
        const m=root.children[i];assert.equal(m.geometry,geometry);assert.equal(m.material.customProgramCacheKey(),program);
        assert.deepEqual(m.position.toArray(),[BEDS[i][0],.36,BEDS[i][1]]);
        assert.ok(m.geometry.index.count/3*m.count*4<60000);
        let low=1;
        sample(m,p=>{assert.ok(Math.abs(p.x)<2.075&&Math.abs(p.z)<1.01);low=Math.min(low,p.y);maxY=Math.max(maxY,p.y*m.scale.y);});
        assert.ok(low<0);
      }
      assert.ok(maxY>last+.025);last=maxY;
    }
  }
  api.dispose();assert.equal(layer.children.length,0);
});

test('cut stubble fits between all six new planting sites, including when the old species is absent',()=>{
  const layer=new THREE.Group(),api=createCoverCrops(layer,'meadow'),root=layer.children[0];
  api.sync([row(0,'clover','stubble'),row(1,'rye','stubble'),row(2,'buckwheat','stubble'),row(3,null,'stubble')]);
  for(let i=0;i<4;i++){
    const mesh=root.children[i],spots=Array.from({length:6},(_,j)=>cellPosition(i,j));
    sample(mesh,p=>{assert.ok(p.y<.085);for(const spot of spots)assert.ok(Math.hypot(mesh.position.x+p.x-spot.x,mesh.position.z+p.z-spot.z)>.36);});
  }
  api.sync(BEDS.map((_,i)=>row(i,null,'empty')));assert.equal(root.children.length,0);api.dispose();
});

test('watering, wind and growth within one stage leave the instance transforms and buffers intact; the last shared owner releases them',()=>{
  const layer=new THREE.Group(),api=createCoverCrops(layer,'coast'),root=layer.children[0];
  api.sync([row(2,'rye','stand',.55,.04),row(0,'rye','stand',.60,.80)]);
  const m=root.children[0],second=root.children[1],g=m.geometry,instance=m.instanceMatrix,version=instance.version;
  assert.equal(g,second.geometry);let releases=0;g.addEventListener('dispose',()=>releases++);
  const props={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader};
  m.material.onBeforeCompile(props);const wet=props.uniforms.coverDry;
  api.sync([row(0,'rye','stand',.74,.02),row(2,'rye','stand',.69,.8)]);
  api.update(.5,12,{weatherId:'rain'});assert.ok(wet.value>.8);assert.ok(props.uniforms.coverBreeze.value>0);
  api.sync([row(0,'rye','stand',.76,1)]);api.update(1.4,13,{weatherId:'mist'});
  assert.ok(wet.value<.01);assert.equal(releases,0);assert.equal(m.geometry,g);assert.equal(m.instanceMatrix,instance);assert.equal(instance.version,version);
  api.dispose();api.dispose();assert.equal(releases,1);assert.equal(layer.children.length,0);
});

test('native cover tufts keep the number plate clear and expose their own moving leaves and flowers',async()=>{
  const {coverPlantCount,coverPlantGrid,coverPlantPosition}=await import('../src/cover-layout.js');
  const {careSurfaceHit,measureCarePlant}=await import('../src/care-lens-specimen.js');
  const {createCareSilhouettes}=await import('../src/care-lens-optics.js');
  const layer=new THREE.Group(),garden=createCoverCrops(layer,'meadow',(bed,x,z)=>.38+.012*Math.sin(x+z)),marks=createCareSilhouettes();
  try{
    for(const species of ['clover','rye','buckwheat']){
      const count=coverPlantCount(species),ages=Array.from({length:count},(_,i)=>i%4===0?.09:i%4===1?.27:.91);
      const stages=ages.map(a=>a<.15?'sprout':a<.4?'leaf':'ripe');
      garden.sync([{...row(0,species,'stand',.57,.11),tuftStages:stages,tufts:ages}]);garden.update(.25,13,{weatherId:'rain'});
      const sites=ages.map((_,tuft)=>({kind:'cover',regionId:'meadow',bed:0,tuft})),rows=sites.map(a=>garden.careSpecimen(a));
      assert.equal(count,species==='buckwheat'?20:27);assert.equal(new Set(rows.map(x=>x.parts[0].mesh)).size,3);
      const last=species==='buckwheat'?2:3,live=new Set();
      for(const [i,source] of rows.entries()){
        const {col,row:r}=coverPlantGrid(species,i),at=coverPlantPosition(0,species,i);live.add(col+'/'+r);
        assert.ok(Math.hypot(source.root.x-at.x,source.root.z-at.z)<1e-6);
      }
      assert.equal(live.size,count);assert(!live.has('0/'+last));assert.equal(garden.careSpecimen({...sites[0],tuft:count}),null);
      const chosen=rows[2],part=chosen.parts[0],g=part.mesh.geometry,checked=new Set(),ix=g.index;
      for(let j=0;j<ix.count;j+=3){
        const ids=[ix.getX(j),ix.getX(j+1),ix.getX(j+2)],organ=part.kindAt(ids[0]);
        if(!['leaf','flower'].includes(organ)||checked.has(organ))continue;
        const points=ids.map(i=>{
          const v=part.mesh.getVertexPosition(i,new THREE.Vector3());part.pose(i,v);return part.mesh.localToWorld(v.applyMatrix4(part.instance));
        });
        const face=new THREE.Triangle(...points);if(face.getArea()<1e-7)continue;
        const center=face.getMidpoint(new THREE.Vector3()),n=face.getNormal(new THREE.Vector3());
        if(careSurfaceHit(new THREE.Ray(center.clone().addScaledVector(n,.00018),n.negate()),chosen)?.part===organ)checked.add(organ);
      }
      assert.deepEqual([...checked].sort(),['flower','leaf']);
      const model=measureCarePlant(chosen,sites[2],{},chosen.root.clone().add(new THREE.Vector3(0,1,1)));
      assert(model.leaves.some(l=>l.clearRadius>0&&typeof l.follow==='function'));
      const ripe=rows.filter((_,i)=>stages[i]==='ripe').slice(0,6);marks.sync(ripe,'plant');
      const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};
      part.mesh.material.onBeforeCompile(shader);
      assert.equal(shader.uniforms.careHillCount.value,6);
      assert.match(shader.vertexShader,/coverHeight/);assert.match(shader.vertexShader,/careHills/);
      marks.clear();const coarse=part.mesh,original=chosen.root.toArray();
      garden.focus(sites.filter((_,i)=>stages[i]==='ripe').slice(0,6));
      const near=garden.careSpecimen(sites[2]),detail=near.parts[0].mesh,far=garden.careSpecimen(sites.at(-1)).parts[0].mesh;
      assert.notEqual(detail,coarse);assert.notEqual(detail,far);
      assert.equal(detail.count,6);assert.deepEqual(near.root.toArray(),original);
      assert(detail.geometry.index.count>coarse.geometry.index.count*2);
      assert(detail.geometry.index.count/3<11000);
      let released=false;detail.geometry.addEventListener('dispose',()=>{released=true;});
      garden.focus([]);assert(released);assert.equal(garden.careSpecimen(sites[2]).parts[0].mesh,coarse);
      garden.sync([row(0,species,'stubble')]);
      assert.equal(garden.careSpecimen(sites[2]),null);
    }
  }finally{marks.clear();garden.dispose();}
});
