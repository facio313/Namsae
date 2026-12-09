import {coverApproachCell} from './cover-layout.js';
import {borderApproachCell} from './navigation.js';
import {PADDY_PLOTS} from './rice-paddy-layout.js';
import {waitForWorldWalk,worldJourneySteps} from './world-journey.js';

const rooms={'cottage-station':'cottage',basil:'cottage',case:'cottage',tray:'cottage',hall:'conservatory'};

const companionCell=site=>site.kind==='cover'?coverApproachCell(site.bed,site.cropId,site.tuft):borderApproachCell(site.crown);

export function compareCultivarSites(a,b,scene,regionId){
  return cultivarSitePriority(a,scene,regionId)-cultivarSitePriority(b,scene,regionId)||
    Number(b.harvestable)-Number(a.harvestable);
}

export function cultivarSitePriority(site,scene,regionId){
  if(site.regionId!==(scene?.outdoorKind??regionId))return 3;
  const building=scene?.building??null;
  const destination=rooms[site.kind]??(['island','mist'].includes(site.kind)?site.kind:null);
  if(building!==destination)return 2;
  const place=scene?.place;
  if(site.kind==='bed'||site.kind==='runner')return scene?.target?.b===site.bed&&scene.target.c===site.cell?0:1;
  if(site.kind==='cover'||site.kind==='border')return scene?.target?.b===site.bed&&scene.target.c===companionCell(site)?0:1;
  if(site.kind==='pot')return place?.potId===site.potId?0:1;
  if(site.kind==='tree'||site.kind==='graft')return place?.treeIndex===site.slot?0:1;
  return site.station&&place?.id===site.station?0:1;
}

export function cultivarWalkSteps(from,building,site){
  const destination=rooms[site.kind];
  const sameRoom=destination&&building===destination&&from===site.regionId;
  const steps=[];
  if((building==='cottage'||building==='conservatory')&&!sameRoom){
    steps.push({kind:'room-exit',building});
  }
  steps.push(...worldJourneySteps(from,site.regionId));
  if(destination&&!sameRoom)steps.push({kind:'room-enter',building:destination});
  steps.push({kind:'find-plant',site});
  return steps;
}

export async function walkCultivarLeg(step,signal,scene,enterBuilding){
  if(signal.aborted)return false;
  const walk=start=>waitForWorldWalk(signal,start);
  const atOrWalk=async(at,start)=>at()||await walk(start)&&!signal.aborted&&at();
  if(step.kind==='room-exit'){
    const door=step.building==='conservatory'?'hall-door':'cottage-door';
    if(scene.building!==step.building||!await atOrWalk(()=>scene.place?.id===door,done=>scene.walkRoom(door,done)))return false;
    return !signal.aborted&&scene.place?.id===door&&scene.leaveRoom();
  }
  if(step.kind==='room-enter'){
    const door=step.building==='conservatory'?'stoneGate':'cottage';
    const mark=scene.landmarks.find(mark=>mark.id===door);
    if(scene.building||!mark||!await atOrWalk(()=>scene.place?.id===door,done=>scene.navigate(mark,done)))return false;
    return !signal.aborted&&scene.place?.id===door&&enterBuilding(step.building,null,signal);
  }
  const site=step.site;
  if(rooms[site.kind]||site.kind==='island'||site.kind==='mist'){
    if(scene.building!==(rooms[site.kind]??site.kind))return false;
    return Boolean(site.station)&&atOrWalk(()=>scene.place?.id===site.station,done=>scene.walkRoom(site.station,done));
  }
  if(scene.building||scene.trail)return false;
  if(['bed','runner','border','cover'].includes(site.kind)){
    const cell=site.kind==='bed'||site.kind==='runner'?site.cell:companionCell(site);
    if(cell==null)return false;
    if(scene.target?.b===site.bed&&scene.target.c===cell&&scene.nearBedCell(site.bed,cell))return true;
    return await walk(done=>scene.walkBedCell(site.bed,cell,done))&&scene.nearBedCell(site.bed,cell);
  }
  if(site.kind==='pot')return atOrWalk(()=>scene.place?.potId===site.potId,done=>scene.walkToPot(site.potId,done));
  if(site.kind==='tree'||site.kind==='graft'){
    const spot=scene.orchardSpots[site.slot];
    return !!spot&&atOrWalk(()=>scene.place?.treeIndex===site.slot,done=>scene.visitFixture(spot,done));
  }
  if(site.kind==='potato'||site.kind==='garden-station'){
    const mark=scene.landmarks.find(p=>p.id===site.station);
    return !!mark&&atOrWalk(()=>scene.place?.id===mark.id,done=>scene.navigate(mark,done));
  }
  if(site.kind==='rice'){
    const plot=PADDY_PLOTS[site.slot];
    return !!plot&&atOrWalk(()=>scene.place?.id===plot.id,done=>scene.navigate(plot.pin,done));
  }
  return false;
}
