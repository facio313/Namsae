import {gardenDaylight} from './sky-orbit.js';
import * as THREE from 'three';
import {createSceneryQuality} from './scenery-quality.js';
import {disposeGroup,Scenery} from './world-geometry.js';
import {volcanicCoast} from './volcanic-coast.js';
import {historicSites} from './volcanic-buildings.js';
import {coastalPlants} from './volcanic-scrub.js';

export function addVolcanicLand(parent,layout){
  const root=new THREE.Group();root.name='검은모래섬 풍경';parent.add(root);
  const water=volcanicCoast(root,layout),scenery=new Scenery(root),sites=historicSites(root,scenery,layout);
  const scrub=coastalPlants(root,scenery,layout);scenery.finish();let disposed=false;
  const reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const quality=createSceneryQuality(root);
  return {setSceneryLight:quality.setLight,update(time,conditions={}){
    if(disposed)return;
    const t=reduce?0:time,light=gardenDaylight(conditions,'coast');
    const weather=conditions.weatherId;water(t,weather,light);scrub(t,weather);sites(t,weather,light,weather==='rain'?1.42:weather==='mist'?.68:1);
  },dispose(){if(disposed)return;disposed=true;quality.dispose();disposeGroup(root);}};
}
