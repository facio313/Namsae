import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Box3,Vector3} from 'three';
import {createOrchard} from '../src/orchard-3d.js';

test('a planted tree grows continuously through its rootstock, sapling and bearing-stage boundaries',()=>{
  for(const [region,fruitId]of [['meadow','plum'],['coast','satsuma'],['highland','apple']]){
    const grove=createOrchard(new Group(),region,{groundHeight:()=>0});
    try{
      function show(maturity,stage,pruned=false){
        grove.sync([{fruitId,varietyId:'early',stage,maturity,ripeness:0,pruned},null]);
        const wood=grove.object.getObjectByName('orchard-wood'),leaf=grove.object.getObjectByName('outer-canopy-leaves');
        const bounds=new Box3().copy(wood.geometry.boundingBox).applyMatrix4(wood.matrixWorld);
        bounds.union(new Box3().copy(leaf.geometry.boundingBox).applyMatrix4(leaf.matrixWorld));
        return {wood:wood.geometry,leaf:leaf.geometry,height:bounds.getSize(new Vector3()).y};
      }
      const planted=show(0,'rootstock'),before=show(.119,'rootstock'),leafing=show(.121,'sapling');
      const juvenile=show(.779,'sapling'),foliage=show(.781,'leaf'),grown=show(1,'leaf');
      for(const s of [before,leafing,juvenile,foliage,grown]){
        assert.equal(s.wood,planted.wood);assert.equal(s.leaf,planted.leaf);
      }
      assert.ok(planted.height>.31&&planted.height<.68);
      assert.ok(leafing.height>before.height&&leafing.height-before.height<.035);
      assert.ok(foliage.height>juvenile.height&&foliage.height-juvenile.height<.035);
      assert.ok(grown.height>planted.height*3);
      assert.equal(show(1,'fruit').wood,grown.wood);
    }finally{grove.dispose();}
  }
});

test('an orchard close-up follows a fertilised flower into a small attached fruit',async()=>{
  const {treeForms}=await import('../src/orchard-models.js');
  const {nearbyCropFrame}=await import('../src/crop-camera.js');
  for(const [region,fruitId]of [['meadow','plum'],['coast','satsuma'],['highland','apple']]){
    const grove=createOrchard(new Group(),region,{groundHeight:()=>0}),tree=grove.object.getObjectByName('orchard-wood').parent;
    const state={fruitId,varietyId:'early',maturity:1,pruned:false,fruitCount:3};
    const inspect=()=>{
      const local=grove.inspectCultivar(0),player={x:tree.position.x+1,z:tree.position.z+.1};
      return {part:local.photoPart(player),photo:nearbyCropFrame({local,player,ground:()=>0})};
    };
    try{
      const bloom=treeForms({...state,stage:'bloom',ripeness:.26},0,true);
      const young=treeForms({...state,stage:'fruit',ripeness:.401},0,true);
      assert.equal(young.fruitOrgans.length,3);
      for(const fruit of young.fruitSites){
        const distance=Math.min(...bloom.blossomSites.map(site=>site.distanceTo(fruit)));
        assert.ok(distance<.012,'fruitlet should swell at one of the flowering spurs');
      }
      grove.sync([{...state,stage:'bloom',ripeness:.11}]);
      const opening=inspect();assert.equal(opening.part.mesh.name,'orchard-flowers');
      const size=()=>new Box3().setFromArray(inspect().photo.outlines[0]).getSize(new Vector3()).length();
      const bud=size();grove.sync([{...state,stage:'bloom',ripeness:.25}]);assert.ok(size()>bud*1.28);
      grove.sync([{...state,stage:'fruit',ripeness:.401}]);
      const set=inspect();assert.equal(set.part.mesh.name,'orchard-fruit');
      assert.ok(set.part.range[1]-set.part.range[0]<set.part.mesh.geometry.attributes.position.count/2);
      const fruitlet=size();grove.sync([{...state,stage:'ripe',ripeness:1}]);assert.ok(size()>fruitlet*1.48);
    }finally{grove.dispose();}
  }
});
