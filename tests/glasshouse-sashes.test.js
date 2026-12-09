import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Vector3} from 'three';
import {createGreenhouse} from '../src/greenhouse-3d.js';

test('tools reach all six plants and both ends through a local working sash, including the centre seam',()=>{
  const house=createGreenhouse();house.position.set(3,0,3.8);house.updateMatrixWorld(true);
  try{
    const {openWorkSash,updateWorkSashes,resetWorkSashes}=house.userData;
    const glass=house.getObjectByName('Horticultural glass'),structure=house.getObjectByName('Sage frame and brass vent stays');
    const original=glass.geometry.attributes.position.array.slice(),frame=structure.geometry.attributes.position.array.slice();
    function through(a,b,y,mat=glass){
      const from=new Vector3(a.x,y,a.z),to=new Vector3(b.x,y,b.z);const dir=to.clone().sub(from);
      return new Raycaster(from,dir.clone().normalize(),.002,dir.length()-.002).intersectObject(mat,false).length>0;
    }
    for(const side of [-1,1]){
      for(const col of [-1.29,0,1.29]){
        const from={x:3+col,z:3.8+side*1.53},to={x:3+col,z:3.8+side*.50};
        assert.ok(through(from,to,.82)||through(from,to,.82,structure)||col===0);
        openWorkSash(from,to,.9);
        for(let i=0;i<12;i++)updateWorkSashes(1/60);
        assert.equal(through(from,to,.82),false);assert.equal(through(from,to,.82,structure),false);
        // The fixed upper light still protects the plants from the weather.
        const besideSeam={x:from.x+.08,z:from.z};
        assert.ok(through(besideSeam,{x:besideSeam.x,z:to.z},1.63));
        const opposite={x:3+.43,z:3.8-side*1.53};
        assert.ok(through(opposite,{x:opposite.x,z:3.8},.82));
        for(let i=0;i<90;i++)updateWorkSashes(1/60);
        assert.deepEqual(glass.geometry.attributes.position.array,original);assert.deepEqual(structure.geometry.attributes.position.array,frame);
      }
      for(const dz of [-.5,.5]){
        const from={x:3+2.57*side,z:3.8+dz},to={x:3+1.29*side,z:from.z};
        assert.ok(through(from,to,.84));openWorkSash(from,to,1);updateWorkSashes(.19);
        assert.equal(through(from,to,.84),false);resetWorkSashes();assert.ok(through(from,to,.84));
      }
    }
  }finally{house.userData.dispose();}
});
