import {Group} from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {BEDS,cellPosition} from './navigation.js';

// A notched blue seed label marks the plant the gardener must pick to keep
// the new line. The small stake sits in soil behind its own stem.
export function createSelectionMarkers(layer,soilHeight=()=>.355) {
  const form=new Form();
  form.stem(point(0,0,0),point(.025,.57,-.025),.018,.014,'#8a744f',7);
  form.box(point(.045,.50,-.025),point(.15,.10,.025),'#c69b64',[0,0,-.14]);
  const a=point(.01,.54,-.002),b=point(.13,.52,-.002);
  form.triangle(a,b,point(.095,.43,.01),'#426c88');
  form.triangle(a,point(.095,.43,.01),point(.028,.46,.014),'#62899b');
  const material=makeMaterial(),model=form.mesh(material,'Seed line marker');
  const group=new Group();layer.add(group);
  const markers=BEDS.map((_,bed)=>Array.from({length:6},(_,i)=>{
    const mesh=model.clone(),pos=cellPosition(bed,i);
    const x=pos.x+.18,z=pos.z-.15;mesh.position.set(x,soilHeight(bed,x,z)-.006,z);mesh.visible=false;group.add(mesh);return mesh;
  }));
  return function sync(farm){
    const garden=farm.regions[farm.regionId];
    garden.beds.forEach((bed,b)=>bed.forEach((cell,c)=>{markers[b][c].visible=!!cell.crossed;}));
  };
}
