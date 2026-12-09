import * as THREE from 'three';
import {BED_CELL_SPACING} from './navigation.js';
import {amendedSoil,soilAt} from './plant-care-state.js';
import {careHabitat,surfaceWaterAt} from './plant-care-water.js';
import {interpolateSurfaceZone,surfaceSpreadRemaining} from './soil-water-spots.js';

const {smoothstep,lerp}=THREE.MathUtils;

// Read the same nine patches used by the core probe, only for soils with
// a recent targeted pour. Native surface and root stores remain read-only.
export function gardenBedSurfaceZones(farm,bed){
  const region=farm.regionId,soils=farm.plantCare?.soils;
  if(!soils)return null;
  const cells=farm.regions[region].beds[bed];let fields=null;
  for(let i=0;i<cells.length;i++){
    const key='bed/'+region+'/'+bed+'/'+i,saved=soils[key]?.surface;
    if(!saved?.zones||surfaceSpreadRemaining(farm.elapsed-saved.at)<1/1024)continue;
    const site={...careHabitat(farm,key),moisture:cells[i].moisture};
    const soil=amendedSoil(soilAt(farm.plantCare,key,farm.elapsed,site),site);
    const {zones}=surfaceWaterAt(site,soil,farm.elapsed);
    if(zones)(fields??=Array(6).fill(null))[i]=zones;
  }
  return fields;
}

// Moisture is saved per plot. A narrow band of loose soil connects adjacent
// plots, while each watering pulse travels outwards from its own planting row.
export function soilHydration(geometry){
  const {position,color,hydration}=geometry.attributes,base=color.array.slice();
  const affected=Array.from({length:6},()=>[]),influences=[],levels=new Float32Array(6);
  const fronts=new Map(),fields=Array(6).fill(null);
  let region=null;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i);
    const across=x+.023*Math.sin(7.3*z+1.2)+.008*Math.sin(21*z-.7);
    const along=z+.025*Math.sin(4.6*x-.4)+.010*Math.cos(13*x+.7);
    const middle=smoothstep(across,-.745,-.545),right=smoothstep(across,.545,.745);
    const columns=[1-middle,middle-right,right],far=smoothstep(along,-.102,.102);
    const links=[];
    for(let cell=0;cell<6;cell++){
      const col=cell%3,row=cell>=3?1:0,weight=columns[col]*(row?far:1-far);
      if(weight<=0)continue;
      const dx=(x-(col-1)*1.30)/.76,dz=(z-(row?.50:-.50))/.60,d=dx*dx+dz*dz;
      const absorb=.75+.25*Math.max(0,1-d*.52);
      const reach=Math.max(0,Math.sqrt(d)+.055*Math.sin(x*18.2)*Math.cos(z*15.4));
      const offset={x:(x-(col-1)*BED_CELL_SPACING.x)*1000,z:(z-(row-.5)*BED_CELL_SPACING.z)*1000};
      const edge=1-smoothstep(Math.hypot(offset.x,offset.z),600,680);
      links.push({cell,factor:weight*absorb,reach,offset,edge});affected[cell].push(i);
    }
    influences.push(links);
  }
  function paint(i){
    let damp=0,film=0;
    for(const {cell,factor,reach,offset,edge} of influences[i]){
      let level=levels[cell];
      const front=fronts.get(cell);
      if(front){
        const start=front.quiet?.035:.32+reach*.27;
        level=lerp(front.from,level,smoothstep(front.age,start,start+(front.quiet?.19:.51)));
      }
      damp+=level*factor;
      if(fields[cell]&&edge>0)film+=Math.max(0,interpolateSurfaceZone(fields[cell],offset))*factor*edge;
    }
    // Roots still control the bed's base colour. Only the positive excess
    // on the surface leaves an additional dark, slightly reflective film.
    const shade=1-.82*film;
    hydration.setX(i,Math.min(1,damp+film));
    color.setXYZ(i,shade*base[i*3]*(1.24-.72*damp),shade*base[i*3+1]*(1.21-.73*damp),shade*base[i*3+2]*(1.17-.70*damp));
  }
  function refresh(changed){
    if(!changed.length)return;
    if(changed.length===6){for(let i=0;i<influences.length;i++)paint(i);}
    else for(const cell of changed)for(const i of affected[cell])paint(i);
    color.needsUpdate=true;hydration.needsUpdate=true;
  }
  return {
    sync(id,bed,patches){
      if(id!==region){region=id;levels.fill(-1);fields.fill(null);fronts.clear();}
      const changed=[];
      bed.forEach((cell,i)=>{
        const value=Math.fround(Math.round(cell.moisture*60)/60);
        const field=patches?.[i]?.map(v=>Math.round(v*512)/512)??null,previous=fields[i];
        const same=field===previous||field&&previous&&field.every((v,j)=>v===previous[j]);
        if(levels[i]===value&&same)return;
        if(!same||!fronts.has(i))changed.push(i);
        levels[i]=value;fields[i]=field;
      });
      refresh(changed);
    },
    water(i,quiet=false){
      if(!Number.isInteger(i)||i<0||i>=levels.length||region===null)return;
      fronts.set(i,{from:levels[i],age:0,quiet});
    },
    tick(dt){
      if(!fronts.size)return;
      const changed=[];
      for(const [i,front] of fronts){
        front.age+=Math.max(0,dt);
        if(front.age<(front.quiet?.035:.32))continue;
        if(front.age>=(front.quiet?.26:1.42))fronts.delete(i);
        changed.push(i);
      }
      refresh(changed);
    }
  };
}
