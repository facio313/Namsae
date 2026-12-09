import {strawMulch} from './bed-straw.js';
import {fieldLabel} from './bed-label.js';
import {gardenBedSurfaceZones,soilHydration} from './bed-hydration.js';

export function decorateBed(bed,index){
  const soil=bed.getObjectByName('Cultivated soil');
  const hydration=soilHydration(soil.geometry);let straw=null;
  const sign=fieldLabel(index+1);sign.position.set(-1.83,.60,.85);
  bed.add(sign);
  const update=(farm,label,conditions={})=>{
    sign.userData.paint(label);
    const region=farm.regions[farm.regionId],care=region.care?.[index],open=region.greenhouseBed!==index;
    const weather=bed.userData.weather;weather.snow.value=open?conditions.snowCover??0:0;weather.wet.value=open?conditions.wetness??0:0;
    const covered=care?.mulchUntil>farm.elapsed;
    if(covered&&!straw){straw=strawMulch(soil.geometry,723+index);bed.add(straw);}
    if(straw){
      straw.visible=covered;
      const moisture=region.beds[index].reduce((sum,cell)=>sum+cell.moisture,0)/region.beds[index].length;
      const damp=Math.max(weather.wet.value,Math.max(0,(moisture-.59)*1.40));
      straw.material.color.setRGB(1-damp*.18,1-damp*.24,1-damp*.26);
      straw.material.roughness=.88-damp*.11;
    }
    hydration.sync(farm.regionId,region.beds[index],gardenBedSurfaceZones(farm,index));
  };
  update.sign=sign;update.water=hydration.water;update.tick=hydration.tick;return update;
}
