import {activeDripBeds} from './irrigation.js';
import {advanceCoverCrops,coverBlocksPlanting} from './cover-crops.js';
import {withCareProjectionSamples} from './plant-care-state.js';
import {advanceFarm,emptyCell} from './farm.js';
import {advanceFarmWithBorders} from './flower-borders.js';
import {advanceGarden} from './garden-clock.js';
import {advanceRunners} from './strawberry-runners.js';
import {advanceGrafts} from './orchard-grafts.js';
import {advanceOrchard} from './orchard.js';
import {advanceTrays} from './seed-trays.js';
import {advanceConservatory} from './conservatory.js';
import {advancePaddy} from './rice-paddy.js';
import {advancePotYard} from './pot-yard.js';
import {advanceVolcanicGarden} from './volcanic-garden.js';
import {advanceMistGarden} from './mist-garden.js';
import {advanceTravelPlants} from './travel-plants.js';

const models={
  bed:['runners'],runner:['runners'],border:['borders'],cover:['cover'],tree:['orchard','grafts'],graft:['orchard','grafts'],tray:['seedTrays'],
  hall:['conservatory'],rice:['paddy'],pot:['potYard'],island:['volcanicGarden'],mist:['mistGarden'],case:['travelPlants'],
};
const stored={home:'homestead',runners:'strawberryRunners'};
export function copyCareSimulation(ctx,sites){
  // Only copy the state that can influence the selected roots. A photo album
  // or a scene graph can be much larger than the living garden.
  const needed=new Set(['farm','fieldSigns','borders','home','irrigation']);
  for(const s of sites)for(const name of models[s.address.kind])needed.add(name);
  const fields=new Set(sites.filter(s=>['bed','runner','border','cover'].includes(s.address.kind))
    .map(s=>s.address.regionId+'/'+s.address.bed));
  const networks=ctx.irrigation??ctx.extensions?.irrigation;
  const cover=ctx.cover??ctx.extensions?.cover;
  for(const [region,network] of Object.entries(networks?.gardens??{})){
    const linked=activeDripBeds(network);
    if(!linked.some(b=>fields.has(region+'/'+b)))continue;
    for(const b of linked){
      fields.add(region+'/'+b);
      if(coverBlocksPlanting(cover,region,b))needed.add('cover');
    }
  }
  const local={};
  for(const name of needed){
    const value=ctx[name]??ctx.extensions?.[stored[name]??name];
    if(value&&!value.readOnly)local[name]=structuredClone(value);
  }
  for(const [region,garden] of Object.entries(local.farm.regions)){
    for(let bed=0;bed<garden.beds.length;bed++){
      if(fields.has(region+'/'+bed))continue;
      garden.beds[bed]=garden.beds[bed].map(emptyCell);
      if(local.borders){
        local.borders.gardens[region][bed]=null;
        local.borders.visits[region][bed].fill(null);
      }
    }
  }
  const state=local.farm.plantCare;
  if(state)for(const table of [state.plants,state.soils])for(const key of Object.keys(table)){
    const [kind,region,bed]=key.split('/');
    if(['bed','runner','border','cover'].includes(kind)&&!fields.has(region+'/'+bed))delete table[key];
  }
  return local;
}
export function advanceCareSimulation(ctx,seconds){
  return withCareProjectionSamples(ctx.farm,()=>advanceSimulationClocks(ctx,seconds));
}
function advanceSimulationClocks(ctx,seconds){
  const {farm,borders,home,irrigation}=ctx;
  if(borders&&home&&irrigation)advanceGarden(farm,borders,home,irrigation,seconds,ctx.cover);
  else if(borders)advanceFarmWithBorders(borders,farm,seconds);
  else advanceFarm(farm,seconds);
  if(ctx.runners)advanceRunners(ctx.runners,farm);
  if(ctx.grafts&&ctx.orchard)advanceGrafts(ctx.grafts,ctx.orchard,farm);
  else if(ctx.orchard)advanceOrchard(ctx.orchard,farm);
  if(ctx.seedTrays)advanceTrays(ctx.seedTrays,farm);
  if(ctx.conservatory)advanceConservatory(ctx.conservatory,farm);
  if(ctx.paddy)advancePaddy(ctx.paddy,farm);
  if(ctx.potYard)advancePotYard(ctx.potYard,farm);
  if(ctx.volcanicGarden)advanceVolcanicGarden(ctx.volcanicGarden,farm);
  if(ctx.mistGarden)advanceMistGarden(ctx.mistGarden,farm);
  if(ctx.travelPlants)advanceTravelPlants(ctx.travelPlants,farm);
  if(ctx.cover&&ctx.cover.elapsed!==farm.elapsed)advanceCoverCrops(ctx.cover,farm);
}
