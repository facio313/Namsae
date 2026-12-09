import * as THREE from 'three';
import {Form,point,makeMaterial,withDispose} from './model-form.js';
import {HOME,cottageFloor} from './world-terrain.js';
import {CROPS} from './farm.js';
import {nativeCrops} from './seed-archive.js';

// A cabinet mounted on the cottage wall. Each visible vial represents one
// cultivar actually deposited by the player in this region.
export function createSeedCabinet(scene){
  let last='',object=null;
  return function update(archive,region){
    const samples=archive.gardens[region].samples,stamp=region+Object.keys(samples).sort().join('|');
    if(stamp===last)return;last=stamp;
    if(object){object.removeFromParent();object.userData.dispose();}
    const f=new Form(),material=makeMaterial();
    f.box(point(0,0,0),point(.70,.57,.08),'#66513f',[0,0,0],true);
    f.box(point(0,0,.05),point(.62,.49,.045),'#3d5040',[0,0,0],true);
    for(const x of [-.35,.35])f.box(point(x,0,.07),point(.045,.60,.13),'#9d8059');
    for(const y of [-.28,-.02,.27])f.box(point(0,y,.10),point(.72,.045,.15),'#a18a67');
    nativeCrops(region).forEach((c,i)=>{
      for(const [row,v] of ['standard','early'].entries()){
        const x=(i-1)*.195,y=row===0?.11:-.15;
        if(samples[c.id+'/'+v]){
          f.stem(point(x,y-.08,.13),point(x,y+.049,.13),.059,.059,CROPS[c.id].color,8);
          f.stem(point(x,y+.056,.13),point(x,y+.081,.13),.050,.050,'#c2a071',8);
          f.box(point(x,y+.005,.184),point(.071,.037,.009),'#e6daba',[0,0,0],true);
        }else{
          f.box(point(x,y,.075),point(.088,.10,.012),'#6d7b5d',[0,0,0],true);
        }
      }
    });
    if(Object.keys(samples).length===6)f.rock(point(0,.32,.10),point(.065,.07,.034),'#d9bd72',true);
    object=new THREE.Group();object.add(f.mesh(material,'Seed archive vials'));withDispose(object,material);
    object.rotation.y=.32;
    const x=-2.0,z=1.835;
    object.position.set(HOME[0]+Math.cos(.32)*x+Math.sin(.32)*z,cottageFloor(region)+1.41,HOME[1]-Math.sin(.32)*x+Math.cos(.32)*z);
    scene.add(object);
  };
}
