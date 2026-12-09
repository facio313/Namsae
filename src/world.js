import {riverStoneDetail} from './river-stones.js';
import {addRiverbankRoots} from './riverbank-roots.js';
import {meadowBlooms} from './meadow-blooms.js';
import {gardenDaylight} from './sky-orbit.js';
import {coverUnderTrees} from './tree-floor-cover.js';
import {meshContact} from './terrain-contact.js';
import {refractStreambed} from './stream-refraction.js';
import {clearsRoundObstacles} from './navigation.js';
import {valleyGroundAt} from './valley-ranges.js';
import {FENCE_LINES,GARDEN_GATE,restoreEnclosures,fenceBlocks,fenceCameraDistance,fenceCameraLift} from './garden-fence.js';
import {gardenAggregate} from './garden-aggregate.js';
import {createGardenFence} from './garden-fence-3d.js';
import {YARD_PIN} from './pot-yard-layout.js';
import {cottageStairSurface} from './cottage-steps.js';
import {addPotYardShelter} from './pot-yard-shelter.js';
import {addPotYardSpace} from './pot-yard-space.js';
import * as THREE from 'three';
import {RAIN_GARDEN,inRainGarden} from './rain-garden-layout.js';
import {createRainGarden} from './rain-garden-3d.js';
import {POTATO_PLOTS,potatoPlotAt} from './potato-field-layout.js';
import {createOxFieldScene} from './ox-field-3d.js';
import {OX_PLOT,oxRowAt} from './ox-plough-layout.js';
import {OLIVE_PLOT} from './olive-terrace-layout.js';
import {createOliveTerrace} from './olive-tree-3d.js';
import {createPotatoField} from './potato-field-3d.js';
import {PADDY_PLOTS,PADDY_ANNEX,ricePlotAt,annexTerrain,inPaddyAnnex} from './rice-paddy-layout.js';
import {createPaddyAnnexSite} from './paddy-annex-site.js';
import {wheelBlocks} from './paddy-waterwheel.js';
import { disposeGroup, Scenery, seeded } from './world-geometry.js';
import { addBridge, addCottage, addCottageDetails, addWaypost, insideCabin } from './world-buildings.js';
import { Canopy } from './world-canopy.js';
import { addCover, addFootpathStones, addTrees } from './world-garden.js';
import { makeHabitat } from './world-habitat-scene.js';
import {siteOpen} from './world-habitats.js';
import { addVerge } from './world-verge.js';
import {gardenThreshold} from './world-threshold.js';
import {coastBeacon} from './coastal-beacon.js';
import { addAtmosphere, addLandmarks } from './world-landmarks.js';
import { addTerrain, addWater, BRIDGE_X, RIVER_Y, bridgeLift, dockHeight, isOcean, onBridge, onDock, PALETTES, riverWidth, riverZ, terrainHeight } from './world-terrain.js';

export function createWorld(scene,regionId='meadow',design=null,gardenName='') {
  const region=Object.hasOwn(PALETTES,regionId)?regionId:'meadow';
  const palette=PALETTES[region];
  const group=new THREE.Group();
  group.name='world-'+region;
  const scenery=new Scenery(group);
  const ground=addTerrain(group,region,palette,seeded(palette.seed));
  const props=seeded(palette.seed+2);
  const cottage=addCottage(scenery,region,props);
  const cottageRain=group.getObjectByName('골조와 석회벽 오두막').userData.rainHeight;
  addCottageDetails(scenery,region,seeded(palette.seed+29));
  addBridge(scenery,region,props);
  const frontSteps=cottageStairSurface(region);
  gardenAggregate(group,region,ground);
  let enclosure=design??restoreEnclosures(null).gardens[region];
  const fence=createGardenFence(group,region,FENCE_LINES,ground,palette.seed+2);
  fence.sync(enclosure,gardenName);
  addWaypost(scenery,1.74,-4.18,region,props);
  const beacon=region==='coast'?coastBeacon(group,seeded(palette.seed+40)):null;
  const landmarks=addLandmarks(scenery,region,palette,props);
  landmarks.push(GARDEN_GATE);
  const potSign=addPotYardSpace(scenery,region,seeded);landmarks.push(YARD_PIN);
  const potShelter=addPotYardShelter(group,scenery,region,ground,seeded(palette.seed+27));
  const habitat=makeHabitat(group,scenery,region,palette.seed+71);
  landmarks.push(habitat.landmark);
  if(region==='meadow')PADDY_PLOTS.forEach((p,index)=>landmarks.push({id:p.id,name:p.name,paddyIndex:index,...p.pin}));
  let preparedPaddy=false;
  const syncAnnex=region==='meadow'?createPaddyAnnexSite(group,ground,group.getObjectByName('valley-ground').geometry):null;
  let rainBeds=0;
  const rainGardenModel=region==='meadow'?createRainGarden(group,ground):null;
  if(rainGardenModel)landmarks.push({id:RAIN_GARDEN.id,name:RAIN_GARDEN.name,...RAIN_GARDEN.pin});
  const syncPotatoes=region==='meadow'?createPotatoField(group,ground):null;
  if(syncPotatoes)POTATO_PLOTS.forEach((p,potatoIndex)=>landmarks.push({id:p.id,name:p.name,potatoIndex,...p.pin}));
  const oxField=region==='highland'?createOxFieldScene(group,ground):null;
  if(oxField)landmarks.push({id:OX_PLOT.id,name:OX_PLOT.name,...OX_PLOT.pin});
  const syncOlive=region==='coast'?createOliveTerrace(group,ground):null;
  if(syncOlive)landmarks.push({id:OLIVE_PLOT.id,name:OLIVE_PLOT.name,...OLIVE_PLOT.pin});
  const canopy=new Canopy(palette.seed+93,palette);
  const trees=addTrees(scenery,region,palette,seeded(palette.seed+3),canopy,ground);
  coverUnderTrees(group.getObjectByName('valley-ground').geometry,trees,region);
  const blooms=meadowBlooms(group,region);
  const cover=addCover(group,scenery,region,palette,seeded(palette.seed+4),canopy,trees,ground,blooms);
  addRiverbankRoots(canopy.boles,trees,ground);
  const rustle=canopy.finish(group);
  const water=addWater(group,region,palette,seeded(palette.seed+1),cover.waterRocks,trees,ground);
  const obstacles=[...trees,...cover.obstacles,...potShelter.obstacles,{...potSign,r:.27}];
  if(region==='coast')obstacles.push({x:-2.24,z:-16.9,r:.90},{x:OLIVE_PLOT.x,z:OLIVE_PLOT.z,r:1.06});
  if(region==='meadow')for(let i=0;i<3;i++)obstacles.push({x:-.8+1.41*i,z:-17+Math.sin(i)*.8,r:.42});
  for(const landmark of landmarks)if(landmark.obstacles)obstacles.push(...landmark.obstacles);
  // Fixed tree trunks, rocks and posts can overlap a neighbouring four-metre cell.
  // Retain the original objects for the exact circle test. Fence and yard edits stay live.
  const walkLimit=24,cellWidth=4,columns=Math.floor(2*walkLimit/cellWidth)+1;
  const obstacleCell=value=>Math.floor((value+walkLimit)/cellWidth);
  const obstacleCells=Array.from({length:columns*columns},()=>[]);
  for(const obstacle of obstacles){
    const radius=obstacle.r+.14;
    const left=Math.max(0,obstacleCell(obstacle.x-radius)),right=Math.min(columns-1,obstacleCell(obstacle.x+radius));
    const top=Math.max(0,obstacleCell(obstacle.z-radius)),bottom=Math.min(columns-1,obstacleCell(obstacle.z+radius));
    for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++)obstacleCells[row*columns+col].push(obstacle);
  }

  const flags=addFootpathStones(group,ground,seeded(palette.seed+39),region);
  const onFlagstone=meshContact(flags.geometry,1);
  const {understory,litter,frameFerns}=addVerge(group,scenery,region,palette.seed+63,trees,ground,blooms,groundHeight,canopy.sprigs.shoots);
  scenery.finish();const frameStones=riverStoneDetail(group);refractStreambed(group);
  const entranceLight=gardenThreshold(group,region);
  const landing=landmarks.find(mark=>mark.id==='tideLanding');
  const atmosphere=addAtmosphere(group,region,seeded(palette.seed+5));
  const daylightMeshes=[];
  group.traverse(o=>{if(o.material?.isMeshBasicMaterial && o.material.vertexColors)daylightMeshes.push(o);});
  scene.add(group);
  let clock=0,skyKey='';
  const raisedDeck=(x,z)=>onBridge(x,z)||(region==='coast'&&onDock(x,z));
  function groundHeight(x,z){
    if(onBridge(x,z))return bridgeLift(z);
    if(region==='coast'&&onDock(x,z))return dockHeight(z);
    // Treads at the nursery and the level sluice banks have their own
    // masonry above the triangulated earth beneath them.
    if(region==='meadow'){
      const plot=ricePlotAt(x,z,1.08);
      if(preparedPaddy&&inPaddyAnnex(x,z,1.5))return annexTerrain(x,z,terrainHeight(region,x,z));
      if((plot&&plot!==PADDY_ANNEX)||siteOpen(region,x,z))return terrainHeight(region,x,z);
    }
    return frontSteps(x,z)??onFlagstone(x,z,ground(x,z));
  }
  return {
    object: group,trees,nurseryGift:habitat.seedling,frameFlowers(camera){frameStones(camera);water.frame(camera);blooms.frame(camera);cover.frameGroundPlants(camera);litter.frame(camera);frameFerns(camera);habitat.frameCamera(camera);},
    pressGrass(x,z){cover.pressGrass(x,z);litter.kick(x,z);},
    distantGround:(x,z)=>valleyGroundAt(region,x,z),
    landmarks,syncOlive,syncPotatoes,syncOx:oxField?.sync,frameOx:oxField?.frame,oxSubject:oxField?.subject,
    syncPaddyAnnex(phase,gate){const formed=!preparedPaddy&&phase==='ready';preparedPaddy=phase==='ready';syncAnnex?.(phase,gate);return formed;},
    syncRainGarden(state,farm){rainBeds=state.owned?state.beds.length:0;rainGardenModel?.(state,farm);},
    groundHeight,
    onFlagstone(x,z){return onFlagstone(x,z)>ground(x,z);},
    rainSurface(x,z,out){
      const floor=Math.max(groundHeight(x,z),cottageRain(x,z));
      const creek=Math.abs(z-riverZ(x))<riverWidth(x)+.90;
      out.water=floor<RIVER_Y&&(creek||isOcean(region,x,z));
      out.y=out.water?RIVER_Y:floor;
    },
    canCross:(a,b)=>clearsRoundObstacles(a,b,obstacles,.14,raisedDeck),
    canWalk(x,z) {
      if(!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x)>walkLimit || Math.abs(z)>walkLimit || insideCabin(x,z))return false;
      if(raisedDeck(x,z))return true;
      if(!habitat.canWalk(x,z)||oxField&&oxRowAt(x,z,.10)!==null)return false;
      if(region==='meadow'){
        const plot=ricePlotAt(x,z,.12);
        if(plot&&(plot!==PADDY_ANNEX||preparedPaddy)||potatoPlotAt(x,z,.10)||(rainBeds&&inRainGarden(x,z,.08,rainBeds===3))||wheelBlocks(x,z))return false;
      }
      if(Math.abs(x-BRIDGE_X)<1.48 && Math.abs(z-riverZ(BRIDGE_X))<3.44)return false;
      if(isOcean(region,x,z) || Math.abs(z-riverZ(x)) < riverWidth(x)+.22)return false;
      for(const o of obstacleCells[obstacleCell(z)*columns+obstacleCell(x)]) if ((x-o.x)**2+(z-o.z)**2 < (o.r+.14)**2) return false;
      return !fenceBlocks(enclosure,x,z);
    },
    syncFence(draft,name){enclosure=draft;fence.sync(enclosure,name);},
    fenceCamera(from,to){return fenceCameraDistance(enclosure,from,to,ground);},
    fenceLift(from,to){return fenceCameraLift(enclosure,from,to,ground);},
    yardSight:potShelter.cutaway,
    frameFence(dt,time,player,conditions){fence.update(dt,time,player,conditions);},
    update(dt,time,conditions,player,reducedMotion=false) {
      clock=Number.isFinite(time)?time:clock+dt;
      if(player)fence.update(dt,clock,player,conditions);
      litter.tick(dt,clock,conditions,player,reducedMotion);
      cottage(dt,player,conditions);
      entranceLight?.update(clock,conditions);
      beacon?.(clock,conditions);landing?.update(clock,conditions);
      habitat.update(clock,conditions,reducedMotion);blooms.climate(clock,conditions?.weatherId);cover.update(clock,conditions?.weatherId,reducedMotion);
      understory?.(clock,conditions?.weatherId);
      water(clock,conditions,reducedMotion);atmosphere(clock,conditions);rustle(clock);
      if(conditions) {
        const key=conditions.day+'-'+conditions.hour+'-'+Math.floor(conditions.minute/10)+'-'+conditions.weatherId;
        if(key!==skyKey){
          skyKey=key;
          const light=gardenDaylight(conditions,region);
          const cloud=conditions.weatherId==='rain'?.86:conditions.weatherId==='cloudy'?.94:1;
          for(const m of daylightMeshes)m.material.color.setRGB((.22+.78*light)*cloud,(.31+.69*light)*cloud,(.46+.54*light)*cloud);
          const birds=group.getObjectByName('valley-birds');
          birds.visible=light>.10;
        }
      }
    },
    dispose(beforeMaterialDispose) { habitat.seedling.dispose();fence.dispose();blooms.dispose();disposeGroup(group,beforeMaterialDispose); },
  };
}
