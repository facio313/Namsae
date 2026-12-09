import {grassPressure} from './grass-pressure.js';
import {gardenDaylight} from './sky-orbit.js';
import {seasonalLandscape} from './seasonal-landscape.js';
import {createPigmentBox} from './trail-pigment-3d.js';
import * as THREE from 'three';
import { disposeGroup, Scenery, seeded } from './world-geometry.js';
import { addTrailCrossing } from './trail-world-crossings.js';
import { addTrailGroves } from './trail-world-groves.js';
import { describeTrail, trailSpec } from './trail-world-paths.js';
import { addTrailSites, scenicClearing } from './trail-world-sites.js';
import { addTrailLand, landscape } from './trail-world-terrain.js';

export {describeTrail,trailSpec} from './trail-world-paths.js';

export function createTrailWorld(scene,from,to){
  const spec=trailSpec(from,to),description=describeTrail(from,to);
  if(!spec)throw new RangeError('Unknown walking route: '+from+' → '+to);
  const object=new THREE.Group();object.name='walking-route-'+spec.id;
  try{
    const trail=buildTrail(object,spec,description,from);
    scene.add(object);return trail;
  }catch(error){
    disposeGroup(object);throw error;
  }
}

function buildTrail(object,spec,description,from){
  const field=landscape(spec),scenery=new Scenery(object),obstacles=[];
  const block=(x,z,r)=>obstacles.push({x,z,r:r+.14});
  const water=addTrailLand(object,field);
  addTrailCrossing(object,scenery,field,seeded(spec.seed+127),block);
  createPigmentBox(object,field,spec);
  const features=addTrailSites(object,scenery,field,block);
  const trees=[],pressure=grassPressure();
  const breeze=addTrailGroves(object,scenery,field,block,(x,z)=>scenicClearing(spec.id,x,z),trees,pressure);
  scenery.finish();water.reflect(trees);
  const tint=seasonalLandscape(object,spec.id==='pass'?'highland':spec.id==='headland'?'coast':'meadow');
  const unlit=[];object.traverse(o=>{if(o.material?.isMeshBasicMaterial)unlit.push(o.material);});
  let elapsed=0,disposed=false,dayKey='';
  return {...description,object,groundHeight:field.groundHeight,framePlants:breeze.frame,pressGrass:pressure.press,
    rainSurface(x,z,out){
      const surface=field.groundHeight(x,z),sea=field.coastal&&field.seaDistance(x,z)>-.96;
      const level=sea?field.seaY:field.water(x);
      out.water=field.wet(x,z)&&surface<level;
      out.y=out.water?level:surface;
    },
    canWalk(x,z){return field.canWalk(x,z) && obstacles.every(p=>(p.x-x)**2+(p.z-z)**2>=p.r*p.r);},
    update(dt,time,conditions,player,reducedMotion=false){
      elapsed=Number.isFinite(time)?time:elapsed+(Number.isFinite(dt)?dt:0);
      if(conditions?.seasonId)tint(conditions.seasonId);
      pressure.tick(elapsed);water(elapsed,conditions);breeze.update(elapsed,conditions,reducedMotion);features(elapsed);
      if(conditions && Number.isFinite(conditions.hour)){
        const key=conditions.day+'-'+conditions.hour+'-'+Math.floor((conditions.minute??0)/10)+'-'+conditions.weatherId;
        if(key!==dayKey){
          dayKey=key;
          const strength=gardenDaylight(conditions,from);
          const cover=conditions.weatherId==='rain'?.86:conditions.weatherId==='cloudy'?.94:1;
          for(const material of unlit)material.color.setRGB((.22+.78*strength)*cover,(.31+.69*strength)*cover,(.46+.54*strength)*cover);
        }
      }
    },
    dispose(beforeMaterialDispose){if(disposed)return;disposed=true;disposeGroup(object,beforeMaterialDispose);},
  };
}
