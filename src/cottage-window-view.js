import {PerspectiveCamera} from 'three';
import {COTTAGE_YAW,HOME,cottageFloor} from './cottage-approach.js';

const cosine=Math.cos(COTTAGE_YAW),sine=Math.sin(COTTAGE_YAW);
export function cottageWindowCamera(){return new PerspectiveCamera(78,1280/768,.09,160);}
export function placeWindowCamera(camera,region,sign){
  const x=sign===1?-.92:.38,z=sign*2.43;
  const at=camera.position;
  at.set(HOME[0]+x*cosine+z*sine,cottageFloor(region)+1.69,HOME[1]-x*sine+z*cosine);
  camera.lookAt(at.x+sign*sine,at.y,at.z+sign*cosine);camera.updateMatrixWorld();
}
