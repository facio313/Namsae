import * as THREE from 'three';
import {addHighlandRanges} from './highland-ranges.js';
import {addValleyRanges} from './valley-ranges.js';

export function addWoodedRidges(group,region,palette,random,options={}){
  if(!options.radii)return region==='highland'?addHighlandRanges(group):addValleyRanges(group,region);
  // Routes cross a much longer valley than a private garden. Mount the same
  // terrain outside the walkable corridor, with the open sea on the real side.
  const mountains=new THREE.Group(),width=options.radii[0]/43;
  mountains.name='산책길 바깥의 골짜기와 산줄기';
  if(options.seaward){
    const east=options.seaward[0]>0;
    mountains.rotation.y=east?-Math.PI/2:Math.PI/2;
    mountains.position.set(east?-5.3:6.2,east?-.40:.27,0);
    mountains.scale.set(width,options.height*(east?1.23:1.65),width);
    addValleyRanges(mountains,'coast');
  }else{
    mountains.position.set(-2.2,1.55,-3.1);mountains.rotation.y=options.rotate??0;
    mountains.scale.set(width*.86,options.height*1.29,width*.86);
    addHighlandRanges(mountains);
  }
  group.add(mountains);
}
