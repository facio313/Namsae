import {createWalkingKeys,WALK_STEP_SECONDS} from './walking-keys.js';
import {createFieldOrganPlants} from './plant-organ-field.js';
import {cropVisualAge} from './crop-growth-stage.js';
import {blocksCareSight} from './care-lens-occlusion.js';
import {createCareLens} from './care-lens-view.js';
import {createCareEquipment} from './care-lens-equipment.js';
import {createBedPicker} from './bed-picking.js';
import {createBedTarget} from './bed-target.js';
import {MIN_WALK_PITCH,MAX_WALK_PITCH,shoulderWidth,shoulderReach,walkingAimLift} from './view-elevation.js';
import {createTrialTags} from './cultivar-trial-tags.js';
import {footprintSurface} from './garden-footfalls.js';
import {createWalkingDrive,pathPace,WALK_PACE,RUN_PACE} from './walking-pace.js';
import {createBootPrints} from './boot-prints.js';
import {aimAtHabitat,watchingSpot,frameHabitatLens,restoreHabitatLens} from './outdoor-watching.js';
import {sampleLandscape} from './sound-acoustics.js';
import {trailSpec} from './trail-world-paths.js';
import {getGraftView} from './orchard-grafts.js';
import {createGraftCarrier} from './graft-carrier.js';
import {nearbyCropFrame,fieldCropPhotoLens,cropOrbit,gardenerPortrait} from './crop-camera.js';
import {capturePortraitStance,applyPortraitStance} from './photo-portrait-stance.js';
import {createGardenLighting} from './garden-lighting-pass.js';
import {fieldTissuePrograms,firstTurnMeshes,prepareGardenTurn} from './garden-turn-preparation.js';
import {createTravelPrograms} from './garden-travel-programs.js';
import {regionalLight} from './surface-maps.js';
import {createAdaptiveQuality,createFramePacer} from './adaptive-quality.js';
import {createFirstWalkMarker} from './first-walk-marker.js';
import {createFenceEditorView} from './fence-editor-view.js';
import {createCoverCrops} from './cover-crop-3d.js';
import {createRunnerCups,runnerCupPosition} from './runner-cup-3d.js';
import {getRunnerCup} from './strawberry-runners.js';
import {strawPosition} from './paddy-straw.js';
import {coverWateringPlan,getCoverBeds} from './cover-crops.js';
import {outdoorPotYard,framePotYard} from './pot-yard-scene.js';
import {createGardenerLamp} from './gardener-lamp.js';
import {createGardenLampPrograms} from './garden-lamp-programs.js';
import {createCottageWindowPreparation} from './cottage-window-preparation.js';
import {coastGroundApproach} from './terrain-material.js';
import {createWildlifeSight} from './wildlife-sight.js';
import {PADDY_PLOTS,PADDY_ANNEX,PADDY_MUD_TOP,ricePlotAt,inPaddyAnnex} from './rice-paddy-layout.js';
import {createRicePaddy} from './rice-paddy-3d.js';
import {RAIN_GARDEN,inRainGarden} from './rain-garden-layout.js';
import {frameOxWork} from './ox-work-camera.js';
import {OX_PLOT,oxRowAt} from './ox-plough-layout.js';
import {OLIVE_PLOT,inOlivePlot} from './olive-terrace-layout.js';
import {oliveView} from './olive-terrace.js';
import {POTATO_PLOTS,potatoPlotAt} from './potato-field-layout.js';
import {createPaddyWheel} from './paddy-waterwheel.js';
import {getPaddyPlots} from './rice-paddy.js';
import {avatarBlocksPoint} from './avatar-picking.js';
import {createGardenChores} from './garden-chores.js';
import {createTransplantCarrier} from './transplant-3d.js';
import {createSceneryQuality} from './scenery-quality.js';
import {createSelectionMarkers} from './selection-markers.js';
import {createRegionKeeper} from './region-keepers-3d.js';
import {createTrellises} from './trellis-3d.js';
import {createSeasonPennant} from './season-pennant-3d.js';
import {controlKeeper} from './keeper-controller.js';
import {createDripLine} from './drip-3d.js';
import {sceneWeather} from './weather-finish.js';
import {measurePhotoFraming,fitPhotoFraming} from './photo-framing.js';
import {captureFrame} from './photo-capture.js';
import {createBorderFlowers} from './border-flowers-3d.js';
import {getBorders} from './flower-borders.js';
import {createPathGuide} from './path-guide.js';
import * as THREE from 'three';
import {gardenOutput} from './garden-output.js';
import {paintGardener,CAMERA_SPEEDS} from './personalization.js';
import {trailProgress} from './trails.js';
import {REGIONS,getWateringPlan} from './farm.js';
import {createOrchard} from './orchard-3d.js';
import {getOrchardTrees} from './orchard.js';
import {createGreenhouse} from './greenhouse-3d.js';
import {createWorkQueue} from './work-orders.js';
import {createSeedCabinet} from './archive-3d.js';
import {seasonalLandscape,createPrecipitation} from './seasonal-landscape.js';
import {createFurnishings} from './fixtures-3d.js';
import {FIXTURES} from './homestead.js';
import {createSky} from './sky.js';
import {bindTouchControls} from './touch-controls.js';
import {keepGardenerVisible} from './foliage-visibility.js';
import {indexCameraObstacles,createShoulderAvoidance} from './camera-collision.js';
import {createEcology} from './ecology.js';
import {decorateBed} from './bed-appearance.js';
import {createWorld} from './world.js';
import {onBridge} from './world-terrain.js';
import {setGardenBreeze,setPlantBreeze,plantWindExposure} from './botanical-breeze.js';
import {createGardener,createBed,createPlant,getPlantWilt,setPlantMoisture,updatePlantMoisture} from './models.js';
import {BEDS,SPAWN,cellPosition,insideBed,approachSpot,findPath} from './navigation.js';
import {createCropInspectionTag,fieldCultivar,NEAR_BED_DISTANCE} from './crop-inspection-tag.js';

const clamp=THREE.MathUtils.clamp;
const fogColors={meadow:0xc9d6b9,coast:0xbdd6d1,highland:0xc2cbcf};
const cellKey=(b,c)=>b*6+c;

export function makeScene(canvas, callbacks, touchPad, {rainGarden,produceStore,potatoes,oliveTerrace,oxField,home,windowBasil,harvestExchange,archive,orchard,grafts,trial,borders,irrigation,basket,fieldSigns,transplant,seedTrays,conservatory,paddy,potYard,volcanicGarden,mistGarden,travelPlants,runners,cover,enclosures}) {
  function createRenderer(pixelRatio){
    const next=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    next.setPixelRatio(pixelRatio);
    next.shadowMap.enabled=true;
    next.shadowMap.type=THREE.PCFShadowMap;
    next.outputColorSpace=gardenOutput;
    next.toneMapping=THREE.ACESFilmicToneMapping;
    next.toneMappingExposure=1.0;
    return next;
  }
  let renderer=createRenderer(Math.min(window.devicePixelRatio||1,1.7)),contextLost=false;
  const fieldOrgans=createFieldOrganPlants();
  const lampPrograms=createGardenLampPrograms(),windowPrograms=createCottageWindowPreparation();
  const previousGrowthModels=new Map();
  const travelPrograms=createTravelPrograms();
  let coastTurnPending=false,arrivalPrograms=false,travelTurn=null;
  function preserveTravelProgram(material){
    if(!contextLost)travelPrograms.preserve(renderer,camera,material);
  }
  function firstViewMeshes(view,lens){
    view.updateMatrixWorld();lens.updateMatrixWorld();
    return firstTurnMeshes(view,lens,avatar.object.position,()=>false,null,true);
  }
  function prepareArrivalPrograms(view,lens){
    if(!renderer.extensions.has('KHR_parallel_shader_compile'))return;
    const objects=firstViewMeshes(view,lens);
    const light=lightGeometry||quality==='light';
    if(!light&&lightingPass===undefined)lightingPass=createGardenLighting(renderer);
    if(!light&&lightingPass)lightingPass.compile(objects,view,lens,false);
    else renderer.compile(objects,lens,view);
  }
  let lightingPass,turnTissues,careOrganViewOpen=false,hasPresentedFrame=false;
  let stageOpening=false;
  function draw(view,camera,afterWorldDraw){
    // The full-screen organ workbench draws its own canvas while the garden keeps evolving.
    if(contextLost||careOrganViewOpen)return;
    // A photo, resize or orbit can reveal a cutaway wall before the next update.
    if(room?.kind==='cottage'&&view===room.scene&&lastConditions.seasonId)renderRoomOutlook(lastConditions);
    careLens.marksFrame();
    if(view===scene){
      if(trip)trip.world.framePlants(camera);
      else {world?.frameFlowers(camera);riceField?.frameCamera(camera,renderer.domElement.height);}
    }
    if(arrivalPrograms&&view===scene&&!room&&!trip&&!photo&&!careLens.active){
      arrivalPrograms=false;prepareArrivalPrograms(view,camera);
    }
    // First select the same camera-dependent vegetation used by the upcoming draw.
    if(stageOpening)return;
    const render=()=>drawWorld(view,camera,afterWorldDraw);
    const result=fieldOrgans.draw(careLens.active?()=>careLens.drawWithFill(render):render);
    if(previousGrowthModels.size)disposePreviousGrowth();
    if(travelPrograms.active&&view===scene&&!room&&!trip&&!coastTurnPending&&travelTurn!==world)travelPrograms.clear();
    return result;
  }
  function drawWorld(view,camera,afterWorldDraw){
    hasPresentedFrame=true;
    const light=lightGeometry||quality==='light';
    if(!light||camera.userData.careInspection){
      if(lightingPass===undefined)lightingPass=createGardenLighting(renderer);
      if(lightingPass){
        if(light&&camera.userData.careInspection)lightingPass.continueCare(view,camera);
        lightingPass.render(view,camera,afterWorldDraw,light);return;
      }
    }
    renderer.render(view,camera);afterWorldDraw?.();
  }
  function compileLampObjects(objects,visible){
    return lamp.compileWithVisibility(visible,()=>lightingPass&&!lightGeometry&&quality!=='light'
      ?lightingPass.compile(objects,scene,camera,false):renderer.compile(objects,camera,scene));
  }
  async function prepareFirstTurn(loading,conditions,prepareWoodland){
    const view=visibleScene(),graphics=renderer,place=surface();
    const current=()=>!contextLost&&renderer===graphics&&surface()===place;
    const scans=prepareWoodland?.(graphics,()=>current()&&loading());
    await reflectionReady;
    if(!current())return;
    // Once the regional reflection is available the first draw uses the same
    // programs as gameplay. A slow image still allows start's deadline draw.
    if(loading()){
      // Link the first visible programs while the forest scans decode.
      const stage=!!prepareWoodland&&!hasPresentedFrame&&graphics.extensions.has('KHR_parallel_shader_compile');
      stageOpening=stage;
      try{update(.016,conditions);}finally{stageOpening=false;}
      if(stage){
        const seen=firstViewMeshes(view,camera);
        await graphics.compileAsync(seen,camera,view);
        if(!current())return;
        if(loading())draw(view,camera);
      }
    }
    const compile=objects=>lightingPass&&!lightGeometry&&quality!=='light'?
      lightingPass.compile(objects,view,camera):graphics.compileAsync(objects,camera,view);
    const turns=prepareGardenTurn(graphics,view,camera,avatar.object.position,compile,
      current,()=>{
        const plant=!room&&!trip&&[...plots.values()].find(plot=>plot.cropId);
        if(!plant)return [];
        turnTissues??=fieldTissuePrograms(plant.cropId);return turnTissues.meshes;
      },loading);
    await Promise.all([scans,turns]);
  }
  // The previous cottage's material programs can also shade the next room.
  // Hand off their last reference after the replacement room has been used.
  let previousCottageMaterials;
  function releaseCottageMaterials(next){
    if(previousCottageMaterials)for(const material of previousCottageMaterials)material.dispose();
    previousCottageMaterials=next;
  }
  // Geometry and instancing disposal listeners belong to the GL generation that
  // created them. Release them while that generation is lost, before a restored
  // canvas can draw or dispose a garden assembled in the previous generation.
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    if(contextLost)return;
    contextLost=true;
    // Restore the crop materials before releasing the lost renderer's
    // listeners. A selected plant can have temporary lens materials installed.
    careLens.close(true);
    travelTurn=null;travelPrograms.clear();releaseCottageMaterials();
    lampPrograms.clear();windowPrograms.clear();
    disposePreviousGrowth();
    fieldOrgans.discardDetached();
    // Three tracks geometries and textures globally, but an InstancedMesh owns
    // its instance-matrix/colour listener. Notify hidden as well as visible
    // objects before disposing this renderer. Their CPU matrices remain usable.
    const materials=new Set();
    for(const root of [scene,room?.scene,ferry?.effect.scene])root?.traverse(object=>{
      if(object.isInstancedMesh)object.dispatchEvent({type:'dispose'});
      if(Array.isArray(object.material))for(const item of object.material)materials.add(item);
      else if(object.material)materials.add(object.material);
    });
    for(const material of materials)material.dispose();
    turnTissues?.dispose();turnTissues=undefined;lightingPass?.dispose();lightingPass=undefined;renderer.dispose();
  },true);
  canvas.addEventListener('webglcontextrestored',()=>{
    if(!contextLost)return;
    try{
      renderer=createRenderer(renderer.getPixelRatio());contextLost=false;hasPresentedFrame=false;resize();
      if(trip?.to==='coast')prepareCoastTrip();
    }catch(error){
      contextLost=true;
      console.warn('정원 그래픽을 다시 연결하지 못했습니다.',error);
    }
  });
  const scene=new THREE.Scene();
  let probeRegion='',reflectionReady;
  function reflectRegion(id){
    if(probeRegion===id)return;
    probeRegion=id;
    reflectionReady=regionalLight(id).then(map=>{
      if(probeRegion!==id)return;
      scene.environment=map;if(room)room.scene.environment=map;resizePending=true;
    }).catch(error=>{if(probeRegion===id)probeRegion='';console.warn('지역 반사광을 읽지 못했습니다.',error);});
  }
  const camera=new THREE.PerspectiveCamera(44,1,.12,190);
  const hemi=new THREE.HemisphereLight(0xffffeb,0xb2a27e,1.68);
  const sun=new THREE.DirectionalLight(0xffe3a9,2.15);
  sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-17,right:17,top:17,bottom:-17,near:.5,far:68});
  sun.shadow.bias=-.00016;sun.shadow.normalBias=.012;sun.shadow.radius=2;
  scene.add(hemi,sun,sun.target);
  const avatar=createGardener();scene.add(avatar.object);
  const lamp=createGardenerLamp(avatar.object);
  const behindGardener=avatarBlocksPoint(avatar.object);
  let travelCarrier=null,loadingCarrier=null;
  function syncTravelCarrier(){
    if(travelCarrier){travelCarrier.sync(travelPlants?.hand);return;}
    if(!travelPlants?.hand||loadingCarrier)return;
    loadingCarrier=import('./travel-case-model.js').then(({createTravelCarrier})=>{
      travelCarrier=createTravelCarrier(avatar.object);travelCarrier.sync(travelPlants.hand);resizePending=true;
    }).catch(error=>{console.error('여행 화분 모델 읽기 실패',error);}).finally(()=>{loadingCarrier=null;});
  }
  const graftCarrier=createGraftCarrier(avatar.object);
  const carrier=createTransplantCarrier(avatar.object);carrier.sync(transplant.held);
  const guide=createPathGuide(scene);
  const paint=paintGardener(avatar.object);
  let quality='',coat='',photo=null,baseRatio=0,lightGeometry=false;
  const adaptiveQuality=createAdaptiveQuality();
  const renderInterval=createFramePacer();
  const gardenLayer=new THREE.Group();scene.add(gardenLayer);
  const beds=new THREE.Group(),bedAppearances=[];
  for(const [x,z] of BEDS){const bed=createBed(bedAppearances.length);bedAppearances.push(decorateBed(bed,bedAppearances.length));bed.position.set(x,0,z);beds.add(bed);}
  gardenLayer.add(beds);
  const bedSigns=bedAppearances.map(bed=>bed.sign);
  const soilSurfaces=beds.children.map((bed,b)=>(x,z)=>bed.userData.soilHeight(x-BEDS[b][0],z-BEDS[b][1]));
  function bedHeight(b,x,z){return soilSurfaces[b](x,z);}
  const inspectionTag=createCropInspectionTag(gardenLayer,callbacks.inspectionSpace,callbacks.inspectionLabel);
  let inspectedCultivar=null,localCultivar=null;
  const trialTags=createTrialTags(gardenLayer,bedHeight);
  const firstMarker=createFirstWalkMarker(gardenLayer,avatar.object.position,bedHeight);
  const footprints=createBootPrints();
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  let coached=null;
  function paintFirstMarker(){firstMarker.set(room||trip||photo||careLens.active||editingFence||placingPot?null:coached);}
  const chores=createGardenChores(gardenLayer,avatar),wildlifeSight=createWildlifeSight();
  const borderPlants=createBorderFlowers(gardenLayer),dripLine=createDripLine(gardenLayer,bedHeight);
  const pennant=createSeasonPennant(gardenLayer);
  const trellises=createTrellises(gardenLayer);
  const selectionMarkers=createSelectionMarkers(gardenLayer,bedHeight);
  const bedTarget=createBedTarget(),halo=bedTarget.mesh;gardenLayer.add(halo);
  let runnerCups=null,coverView=null,glasshouse=null, grove=null, riceField=null, wheel=null, trip=null, keeper=null, nearbyKeeper=null;
  let room=null,outside=null,yard=null,placingPot=false,ferry=null;
  let fenceView=null,editingFence=false,fenceSelection=null,gardenNames={};
  const plots=new Map(),changingLeaves=new Set(),precipitation=createPrecipitation(scene,rainSurface);
  const pickBed=createBedPicker(beds,plots,key=>fieldOrgans.mesh('bed/'+region+'/'+Math.floor(key/6)+'/'+key%6));
  let seasonTint=null,weatherFinish=null,sceneryQuality=null;
  let oxWatch=null;
  let foliage=null,probe=null,boom=Infinity,world=null,ecology=null,flowers=[],place=null,region='',state,hover=null,nearest=null;
  let sensitivity=1,walkCamera='wide',fieldView=null;
  const shoulderAvoidance=createShoulderAvoidance(),gardenerWaist=new THREE.Vector3();
  let boardLift=0;
  let yaw=.65,pitch=.19,distance=7.7,action='idle',actionTimer=0,elapsed=0;
  const walkingDrive=createWalkingDrive();
  let path=[],onArrival=null,facingJob=null,waterResult=null,paused=false,drag=null,keyboard=createWalkingKeys(),pad={x:0,y:0};
  let controller={x:0,y:0,run:false};
  let markerDirty=true,tool='plant',refreshClock=0,resizePending=true;
  window.addEventListener('garden-surface-ready',()=>{resizePending=true;});
  const look=new THREE.Vector3(),desired=new THREE.Vector3(),offset=new THREE.Vector3();
  const shoulderAnchor=new THREE.Vector3();let shoulderGround=NaN,motionRevision=0;
  const focus=new THREE.Vector3(),aim=new THREE.Vector3(),waterTip=new THREE.Vector3();
  const waterOrigin=direction=>avatar.waterSpout(waterTip,direction);
  const ray=new THREE.Raycaster(),pointer=new THREE.Vector2();
  const cabinet=createSeedCabinet(gardenLayer),sky=createSky(scene,hemi,sun),furnishings=createFurnishings(gardenLayer);
  let lastConditions={hour:8,minute:24};
  const surface=()=>room??trip?.world??world;
  avatar.setGroundSampler?.((x,z)=>surface()?.groundHeight(x,z));
  const walkable=(x,z)=>room?room.canWalk(x,z):trip?trip.world.canWalk(x,z):world && !yard?.occupied(x,z) && (grove?.canWalk(x,z)??true) && !furnishings.blocked(x,z) && !insideBed(x,z,.18) && world.canWalk(x,z);
  const visibleScene=()=>room?.scene??scene;
  const careRay=new THREE.Raycaster();
  const careContext=()=>({farm:state,region,room,trip,archive,home,irrigation,transplant,organSource:fieldOrgans.source,conditions:lastConditions,bedHeight,bedSigns,plots,borders,borderPlants,cover,coverView,runnerCups,yard,riceField,grove,
      orchard,grafts,runners,paddy,conservatory,potYard,travelPlants,seedTrays,mistGarden,volcanicGarden,fieldSigns,
      gearBlock:(ray,at)=>careEquipment.blocks(ray,at),scenicSight:!room&&!trip?world?.object.userData.inspectCanopySight:null,trellisObjects:!room&&!trip?trellises.frames:[],sunDirection:room?null:scene.userData.gardenSky?.solar?.value});
  const careEquipment=createCareEquipment({context:careContext,scene:visibleScene,soilPoint(site,at,source){
    if(room)return room.careSoilPoint?.(site)??source?.soilRoot??source?.root??null;
    if(site.kind==='pot')return yard?.view.soilFor(site.potId);
    if(site.kind==='rice')return new THREE.Vector3(at.x,PADDY_PLOTS[site.slot].bedY+PADDY_MUD_TOP,at.z);
    if(source)return source.soilRoot??source.root;
    const y=site.kind==='bed'||site.kind==='cover'?bedHeight(site.bed,at.x,at.z):world?.groundHeight(at.x,at.z);
    return Number.isFinite(y)?new THREE.Vector3(at.x,y,at.z):null;
  }});
  const careLens=createCareLens({
    camera,canvas,avatar:avatar.object,visibleScene,reducedMotion:()=>reducedMotion.matches,
    light:()=>lightGeometry||quality==='light',
    context:careContext,onPrepare:sites=>{
      coverView?.focus(sites);fieldOrgans.focus(sites);
      if(world)syncFieldOrgans();
      if(!sites.length)lightingPass?.cancelCare();
      else if(!contextLost&&!careLens.active&&(lightGeometry||quality==='light')&&renderer.extensions.has('KHR_parallel_shader_compile')){
        if(lightingPass===undefined)lightingPass=createGardenLighting(renderer);
        lightingPass?.startCare(visibleScene(),camera,sites.map(site=>fieldOrgans.source(site)?.organRoot));
      }
    },onTargets:sites=>careEquipment.setFocus(sites),onPreview:cmd=>careEquipment.previewScreen(cmd),onWindow:(box,cam)=>careEquipment.windowFrame(box,cam),
    ground:(x,z)=>surface()?.groundHeight(x,z),
    blocked(ray,point,site){
      careRay.ray.copy(ray);
      if(behindGardener(careRay,point)||careEquipment.blocks(ray,point))return true;
      if(room)return blocksCareSight(room.careOccluders?.(site),ray,point);
      const frames=trellises.frames.filter(mesh=>Math.hypot(mesh.position.x-point.x,mesh.position.z-point.z)<4.5);
      return blocksCareSight(bedSigns,ray,point)||blocksCareSight(frames,ray,point);
    },
    clearance:(from,to)=>room||trip?Infinity:Math.min(probe?.(from,to)??Infinity,world?.fenceCamera(from,to)??Infinity,
      glasshouse?.visible?glasshouse.userData.lensDistance(from,to):Infinity),
    toggle(on){
      if(!on)careOrganViewOpen=false;
      resizePending=true;markerDirty=true;
      lamp.inspect(on?visibleScene():null);
      if(on){
        ecology?.finishAction();chores.clear();room?.work?.clear();
        inspectionTag.hide();halo.visible=false;firstMarker.set(null);trialTags.sync(null,{});
      }
      else {room?.careSight?.(null);paintFirstMarker();syncTrialTags();if(surface())setNearest();}
    }
  });
  avatar.setFootfallListener(foot=>{
    const ground=surface();if(!ground||photo||ferry)return;
    const island=room?.kind==='island',inside=!!room&&!room.outdoors;
    const acoustics=sampleLandscape(climateRegion(),lastConditions.weatherId,lastConditions,foot,elapsed,
      trip?trailSpec(trip.from,trip.to):null,inside,paddy.plots,island,room?.kind==='mist');
    const stone=room?.kind==='conservatory'||!room&&!trip&&ground.onFlagstone(foot.x,foot.z);
    const material=stone?'stone':acoustics.surface,player=avatar.object.position;
    const lateral=(foot.x-player.x)*Math.cos(yaw)-(foot.z-player.z)*Math.sin(yaw);
    callbacks.footstep?.(material,foot.speed,clamp(lateral*.72,-.22,.22),acoustics.bridgeStyle,foot.impact);
    if(inside||!walkable(foot.x,foot.z))return;
    if(!room)ground.pressGrass?.(foot.x,foot.z);
    const imprint=footprintSurface(material,lastConditions,island);
    if(imprint)footprints.stamp(visibleScene(),foot,imprint,ground.groundHeight);
  });
  function rainSurface(x,z,out){
    if(trip){trip.world.rainSurface(x,z,out);return;}
    world.rainSurface(x,z,out);
    for(let b=0;b<BEDS.length;b++){
      const [cx,cz]=BEDS[b],lx=x-cx,lz=z-cz;
      if(Math.abs(lx)<=2.055&&Math.abs(lz)<=1.0025){out.y=soilSurfaces[b](x,z);out.water=false;break;}
    }
    riceField?.rainSurface(x,z,out);
    if(glasshouse?.visible)out.y=Math.max(out.y,glasshouse.userData.rainHeight(x,z));
  }
  function position(){
    const p=avatar.object.position;
    // Saving from a photo or a work preview must keep the normal walking composition.
    return {x:p.x,z:p.z,angle:photo?.angle??avatar.object.rotation.y,yaw:photo?.yaw??yaw,
      pitch:photo?.pitch??pitch,distance:photo?.distance??distance};
  }
  function restoredOrbit(p,defaultPitch,defaultDistance){
    return {pitch:Number.isFinite(p?.pitch)?clamp(p.pitch,MIN_WALK_PITCH,MAX_WALK_PITCH):defaultPitch,
      distance:Number.isFinite(p?.distance)?clamp(p.distance,5.5,21):defaultDistance};
  }
  function gardenPose(dest){
    const facing=Number.isFinite(dest.yaw)?dest.yaw:yaw;
    return {x:dest.x,z:dest.z,yaw:facing,angle:Number.isFinite(dest.angle)?dest.angle:facing+Math.PI,
      ...restoredOrbit(dest,pitch,distance)};
  }
  function resetLocalMotion(){keyboard.resetHistory();waterResult=null;motionRevision++;shoulderGround=NaN;walkingDrive.stop();avatar.resetFooting();precipitation.reset();avatar.clearFieldWork();glasshouse?.userData.resetWorkSashes();footprints.clear();}
  function placeGardener(p){
    resetLocalMotion();
    avatar.object.position.set(p.x,surface().groundHeight(p.x,p.z),p.z);
    avatar.object.rotation.y=p.angle;yaw=p.yaw;pitch=p.pitch;distance=p.distance;
    markerDirty=true;resizePending=true;boom=Infinity;look.copy(avatar.object.position);
    updateCamera(1,true);setNearest();
  }
  function enterRoom(makeRoom,restored,onArrival){
    if(room||trip)return false;
    windowPrograms.clear();
    adaptiveQuality.sample(0);
    careLens.close(true);careLens.resetScene();
    const nextRoom=makeRoom(region,{produceStore,windowBasil,rainGarden,harvestExchange,archive,transplant,seedTrays,conservatory,volcanicGarden,mistGarden,travelPlants,avatar,farm:state});
    inspectionTag.dispose();inspectedCultivar=null;localCultivar=null;
    closeFieldSight();chores.clear();outside=position();order.cancel();resetPath();
    room=nextRoom;room.setSceneryLight?.(lightGeometry);room.scene.add(avatar.object);
    if(room.renderOutlook)lamp.setWindowGarden(scene);
    room.scene.environment=scene.environment;
    if(!room.outdoors)room.scene.environmentIntensity=.22;
    const p={...room.spawn};
    if(restored&&Number.isFinite(restored.x)&&Number.isFinite(restored.z)&&room.canWalk(restored.x,restored.z)){
      p.x=restored.x;p.z=restored.z;
      if(Number.isFinite(restored.angle))p.angle=restored.angle;
      if(Number.isFinite(restored.yaw))p.yaw=restored.yaw;
      Object.assign(p,restoredOrbit(restored,p.pitch,p.distance));
    }
    place=null;nearest=null;hover=null;nearbyKeeper=null;placeGardener(p);
    onArrival?.();syncFieldOrgans();careEquipment.sync();
    return true;
  }
  function leaveRoom(){
    if(!room)return false;
    careLens.close(true);careLens.resetScene();closeFieldSight();inspectionTag.dispose();localCultivar=null;
    order.cancel();resetPath();lamp.setWindowGarden(null);scene.add(avatar.object);
    const kind=room.kind;resetLocalMotion();careEquipment.dispose();fieldOrgans.clear();
    if(kind==='cottage'&&!contextLost)room.dispose(releaseCottageMaterials);
    else room.dispose();
    room=null;place=null;nearest=null;hover=null;
    const p=outside;outside=null;placeGardener(p);syncPlants();
    callbacks.leftCottage?.(kind);return true;
  }
  function resetPath(){path=[];onArrival=null;facingJob=null;guide.update(0,avatar.object.position,path,null,elapsed);}
  const order=createWorkQueue({go:doAt,cancelPath:resetPath,onUpdate:callbacks.order,onEnd:callbacks.hint});
  function releaseGarden(){
    travelTurn=null;
    lampPrograms.clear();windowPrograms.clear();
    disposePreviousGrowth();
    careEquipment.dispose();fieldOrgans.clear();
    // Release the old scene and the indexes that retain its leaf buffers before
    // allocating the new forest. This also covers the return from a trail.
    seasonTint=null;weatherFinish=null;foliage=null;probe=null;sceneryQuality=null;
    keeper?.dispose();keeper=null;nearbyKeeper=null;ecology?.dispose();ecology=null;
    grove?.dispose();grove=null;fenceView?.dispose();fenceView=null;editingFence=false;
    runnerCups?.dispose();runnerCups=null;coverView?.dispose();coverView=null;
    yard?.dispose();yard=null;riceField?.dispose();riceField=null;wheel?.dispose();wheel=null;
    for(const plot of plots.values())removePlot(plot);
    plots.clear();flowers=[];place=null;
    if(world){world.dispose(preserveTravelProgram);world=null;renderer.renderLists.dispose();}
  }
  function selectRegion(farm){
    state=farm;region=farm.regionId;reflectRegion(region);scene.fog=new THREE.Fog(fogColors[region],19,80);
  }
  function switchRegion(farm,position) {
    arrivalPrograms=!!(trip||world||travelPrograms.active);
    const arrivedOnCoast=trip?.to==='coast'&&farm.regionId==='coast';
    careLens.close(true);careLens.resetScene();
    inspectionTag.dispose();inspectedCultivar=null;localCultivar=null;
    resetLocalMotion();adaptiveQuality.sample(0);
    closeFieldSight();chores.clear();shoulderAvoidance.reset();sceneryQuality?.dispose();
    if(trip){trip.world.dispose(preserveTravelProgram);trip=null;renderer.renderLists.dispose();gardenLayer.visible=true;}
    order.cancel();
    selectRegion(farm);resetPath();hover=null;nearest=null;
    releaseGarden();
    world=createWorld(gardenLayer,region,enclosures.gardens[region],gardenNames[region]??'');
    runnerCups=createRunnerCups(gardenLayer,bedHeight);coverView=createCoverCrops(gardenLayer,region,bedHeight,state);
    yard=outdoorPotYard(gardenLayer,region,world.groundHeight,potYard.gardens[region]);
    riceField=region==='meadow'?createRicePaddy(gardenLayer,world,state):null;
    wheel=region==='meadow'?createPaddyWheel(gardenLayer):null;
    grove=createOrchard(gardenLayer,region,world);world.landmarks.push(grove.landmark);grove.sync(getOrchardTrees(orchard,state),[0,1].map(i=>getGraftView(grafts,orchard,state,region,i)));
    ecology=createEcology(gardenLayer,region);probe=indexCameraObstacles(world.object);foliage=keepGardenerVisible(world.object);seasonTint=seasonalLandscape(world.object,region);weatherFinish=sceneWeather(world.object);boom=Infinity;place=null;
    sceneryQuality=createSceneryQuality(world.object);sceneryQuality.setLight(lightGeometry);
    furnishings.sync(home,region,world,lastConditions);
    keeper=controlKeeper(createRegionKeeper(gardenLayer,region),region,world,walkable,state);
    const dest=gardenPose(position&&Number.isFinite(position.x)&&Number.isFinite(position.z)&&walkable(position.x,position.z)?position:SPAWN);
    const a=avatar.object;a.position.set(dest.x,world.groundHeight(dest.x,dest.z),dest.z);
    a.rotation.y=dest.angle;({yaw,pitch,distance}=dest);
    markerDirty=true;look.copy(a.position);updateCamera(1,true);syncPlants();setNearest();
    coastTurnPending=arrivedOnCoast;
  }
  function disposePreviousGrowth(){
    for(const mesh of previousGrowthModels.values())mesh.userData.dispose();
    previousGrowthModels.clear();
  }
  function removePlot(plot,replacementKey){
    const mesh=plot.mesh;if(!mesh)return;
    changingLeaves.delete(mesh);mesh.removeFromParent();
    if(replacementKey===undefined){mesh.userData.dispose();return;}
    // A lone crop can own the last references to its leaf and shadow programs.
    // Keep those references until its next growth stage has drawn once.
    previousGrowthModels.get(replacementKey)?.userData.dispose();
    previousGrowthModels.set(replacementKey,mesh);
  }
  function rememberBlossom(plot,cell){
    if(cell.growth<=.46||!plot?.flower)return;
    flowers.push(plot.flower);
  }
  function syncTrialTags(){
    const slots={};
    for(const label of ['A','B']){const r=trial.slots[label];if(r&&!r.end)slots[label]={status:'growing',regionId:r.regionId,b:r.b,c:r.c};}
    trialTags.sync(room||trip||photo||careLens.active?null:region,slots);
  }
  function syncFieldOrgans(){
    fieldOrgans.sync(careContext(),room?.scene??gardenLayer,avatar.object.position);
  }
  function syncPlants(){
    syncTrialTags();world?.nurseryGift.sync(transplant.lastGiftDay);
    carrier.sync(transplant.held);graftCarrier.sync(grafts.held);syncTravelCarrier();
    if(room){room.sync();syncFieldOrgans();if(state.plantCare)careEquipment.sync();if(room.outdoors)markerDirty=true;return;}
    if(trip)return;
    const garden=state.regions[region];
    const windAt=(key,covered,soilKey=key)=>plantWindExposure(region,key,covered,state.plantCare?.soils[soilKey],lastConditions);
    yard.view.sync(potYard.gardens[region],id=>windAt('pot/'+region+'/'+id,false));
    if(potatoes)world?.syncPotatoes?.(potatoes);
    if(oxField&&region==='highland')world?.syncOx?.(oxField);
    if(oliveTerrace&&region==='coast')world?.syncOlive?.(oliveView(oliveTerrace,state).stage);
    if(rainGarden)world?.syncRainGarden?.(rainGarden,state);
    if(riceField){
      const formed=world.syncPaddyAnnex(paddy.annex.phase,paddy.plots[2]?.gate),at=avatar.object.position;
      if(formed&&inPaddyAnnex(at.x,at.z,.14)){
        const {x,z}=PADDY_ANNEX.pin;at.set(x,world.groundHeight(x,z),z);resetPath();markerDirty=true;
      }
      riceField.sync(getPaddyPlots(paddy,state));
    }
    coverView.sync(getCoverBeds(cover,state,region));
    for(const [b,cup] of runners.gardens[region].entries())if(cup.stage!=='empty'||runnerCups.has(b))runnerCups.sync(b,getRunnerCup(runners,state,region,b));
    grove.sync(getOrchardTrees(orchard,state),[0,1].map(i=>getGraftView(grafts,orchard,state,region,i)),windAt);
    furnishings.sync(home,region,world,lastConditions);
    const protectedBed=garden.greenhouseBed;
    if(protectedBed!==null && protectedBed!==undefined){
      if(!glasshouse){glasshouse=createGreenhouse();gardenLayer.add(glasshouse);}
      const [x,z]=BEDS[protectedBed];
      if(!glasshouse.visible||glasshouse.position.x!==x||glasshouse.position.z!==z){glasshouse.userData.resetWorkSashes();precipitation.reset();}
      glasshouse.visible=true;glasshouse.position.set(x,0,z);
    }else if(glasshouse?.visible){glasshouse.visible=false;precipitation.reset();}
    cabinet(archive,region);
    pennant.sync(basket.deliveries[region].seasons,region);
    bedAppearances.forEach((appearance,b)=>appearance(state,fieldSigns.gardens[region][b],lastConditions));
    dripLine.sync(irrigation.gardens[region],home.sites[region],state.elapsed+state.fraction,region);
    borderPlants.sync(getBorders(borders,state));
    flowers=borderPlants.flowers();
    garden.beds.forEach((bed,b)=>bed.forEach((cell,c)=>{
      const key=cellKey(b,c),stage=cropVisualAge(cell.growth,97+b*7+c);
      const tall=cell.cropId==='tomato'||cell.cropId==='pea'||cell.cropId==='corn';
      const underGlass=b===protectedBed,covered=tall&&underGlass,trained=tall&&cell.trained===true;
      const wind=cell.cropId?windAt('bed/'+region+'/'+b+'/'+c,underGlass):1,rain=underGlass?.12:1;
      const id=cell.cropId+'|'+cell.varietyId+'|'+stage+'|'+Number(covered)+'|'+Number(trained);
      const old=plots.get(key);
      if(old?.id===id){
        if(old.mesh){
          rememberBlossom(old,cell);
          setPlantBreeze(old.mesh,wind,rain,underGlass);
          if(setPlantMoisture(old.mesh,cell.moisture))changingLeaves.add(old.mesh);
        }
        return;
      }
      const same=old?.mesh&&old.cropId===cell.cropId&&old.varietyId===cell.varietyId;
      const moisture=same?{moisture:cell.moisture,initialWilt:getPlantWilt(old.mesh)}:cell.moisture;
      if(old)removePlot(old,same?key:undefined);
      let mesh=null,flower=null;
      if(cell.cropId){
        const at=cellPosition(b,c),rootY=soilSurfaces[b](at.x,at.z)-.002;
        const soilOffset=(cell.cropId==='pumpkin'||cell.cropId==='corn')?(dx,dz)=>soilSurfaces[b](at.x+dx,at.z+dz)-rootY:null;
        mesh=createPlant(cell.cropId,stage,97+b*7+c,cell.varietyId,moisture,
          {outdoorDetail:true,trained,soilOffset,heightLimit:covered?(cell.cropId==='tomato'?1.55:1.59):Infinity});
        setPlantBreeze(mesh,wind,rain,underGlass);
        if(setPlantMoisture(mesh,cell.moisture))changingLeaves.add(mesh);
        mesh.position.set(at.x,rootY,at.z);
        gardenLayer.add(mesh);
        if(['pea','tomato','strawberry','lavender','pumpkin'].includes(cell.cropId)){
          const anchor=mesh.userData.nectarAnchor;
          const center=anchor?mesh.localToWorld(anchor.clone()):mesh.position.clone();
          if(!anchor)center.y=.50+({pea:.68,tomato:.7,strawberry:.2,lavender:.49,pumpkin:.25}[cell.cropId])*cell.growth;
          flower={x:center.x,y:center.y,z:center.z,cropId:cell.cropId,varietyId:cell.varietyId};
        }
      }
      const plot={id,mesh,flower,cropId:cell.cropId,varietyId:cell.varietyId};
      plots.set(key,plot);rememberBlossom(plot,cell);
    }));
    syncFieldOrgans();
    trellises.sync(state);selectionMarkers(state);if(state.plantCare)careEquipment.sync();
    markerDirty=true;
  }
  function treeWorkTarget(slot,kind){
    const from=avatar.object.position,work=grove.workTarget(slot,kind,from);
    if(!work||!['orchard-prune','orchard-harvest','graft-cut','graft-harvest'].includes(kind))return work;
    const key=(kind==='graft-harvest'?'graft':'tree')+'/'+region+'/'+slot;
    const target=fieldOrgans.workPoint(key,kind==='orchard-prune'?'prune':kind,from);
    if(target)work.target=target;
    return work;
  }
  function openWorkSash(b,target,duration){
    if(glasshouse?.visible&&state.regions[region].greenhouseBed===b)
      glasshouse.userData.openWorkSash(avatar.object.position,target,duration);
  }
  function cameraClearance(from,to){
    const ideal=from.distanceTo(to);
    return Math.min(ideal,probe?probe(from,to):ideal,trip||!grove?ideal:grove.cameraDistance(from,to),trip||!world?ideal:world.fenceCamera(from,to));
  }
  function fieldPose(){
    if(!wildlifeSight.active||photo||trip||room&&!room.fauna){fieldView=null;return null;}
    return fieldView??={yaw,pitch,distance};
  }
  function closeFieldSight(){wildlifeSight.close();fieldView=null;restoreHabitatLens(camera);}
  function updateCamera(dt,instant=false) {
    const a=avatar.object.position;
    camera.userData.plantFocusDistance=0;camera.userData.gardenPhotoFocus=null;
    camera.userData.shoulderWidth=photo?.shoulderWidth??shoulderWidth(camera.aspect);
    const field=fieldPose();
    // The walking origin jumps one full riser. Only the shoulder view tracks
    // that height over time; a stopped camera reaches the exact saved height.
    const track=walkCamera==='shoulder'&&!instant&&!paused&&!photo&&!field&&!editingFence&&!placingPot&&(!room||room.outdoors);
    if(track&&Number.isFinite(shoulderGround)&&Math.abs(a.y-shoulderGround)<.72){
      shoulderGround+=clamp(a.y-shoulderGround,-1.45*dt,1.45*dt);
    }else shoulderGround=a.y;
    shoulderAnchor.copy(a);shoulderAnchor.y=shoulderGround;
    if(!field)restoreHabitatLens(camera);
    if(photo?.subject){
      const terrain=surface();
      cropOrbit(camera,photo.subject,yaw,pitch,(x,z)=>terrain.groundHeight(x,z),room||trip?null:
        (from,to)=>Math.min(probe?.(from,to)??Infinity,world.fenceCamera(from,to),glasshouse?.userData.lensDistance(from,to)??Infinity));
      if(!room){if(!trip)grove?.updateCamera(camera,null);foliage?.(camera,null);sky.follow(camera,a);}
      return;
    }
    if(room){
      if(field)room.camera(camera,a,field.yaw,field.pitch,field.distance,walkCamera,false,frameHabitatLens);
      else room.camera(camera,shoulderAnchor,yaw,pitch,distance,walkCamera,!!photo);
      return;
    }
    if(field){
      frameHabitatLens(camera,a,field.yaw,field.pitch,field.distance,world.groundHeight);
      camera.updateMatrixWorld();world.yardSight(null,null);grove?.updateCamera(camera,null);foliage?.(camera,null);sky.follow(camera,a);return;
    }
    if(oxWatch){
      const animal=region==='highland'&&!trip&&!photo&&oxField?.job&&world.oxSubject?.();
      if(animal&&Math.hypot(a.x-oxWatch.x,a.z-oxWatch.z)<.12){
        const extent=frameOxWork(camera,animal,yaw,pitch,distance,world.groundHeight);
        world.yardSight(null,null);foliage?.(camera,a,world.groundHeight(extent.x,extent.z),extent);
        grove?.updateCamera(camera,null);sky.follow(camera,a);return;
      }
      oxWatch=null;
    }
    if(editingFence){
      world.yardSight(null,null);fenceView.frame(camera,fenceSelection);foliage?.(camera,a,0,{x:0,z:1.75,halfWidth:7.0,halfDepth:5.5});return;
    }
    if(placingPot){world.yardSight(null,null,true);const ground=framePotYard(camera,world.groundHeight);foliage?.(camera,a,ground);return;}
    const sin=Math.sin(yaw),cos=Math.cos(yaw),follow=instant?1:1-Math.exp(-dt*7);
    const lift=walkingAimLift(pitch,distance,walkCamera==='shoulder');
    if(walkCamera==='shoulder'){
      const width=camera.userData.shoulderWidth,arm=shoulderReach(distance,width),back=arm*Math.cos(pitch-.14);
      desired.set(a.x-sin*2+cos*.32*width,shoulderGround+.94+(.32-pitch)*1.2+lift,a.z-cos*2-sin*.32*width);
      look.lerp(desired,follow);
      camera.position.set(a.x+sin*back+cos*.68*width,shoulderGround+1.51+Math.sin(pitch-.24)*arm*.9,a.z+cos*back-sin*.68*width);
    }else{
      desired.set(a.x-sin*1.5,a.y+1.03+lift,a.z-cos*1.5);
      look.lerp(desired,follow);
      offset.set(sin*Math.cos(pitch),Math.sin(pitch),cos*Math.cos(pitch)).multiplyScalar(distance);
      camera.position.copy(look).add(offset);
    }
    const floor=surface()?.groundHeight(camera.position.x,camera.position.z)??0;
    camera.position.y=Math.max(camera.position.y,floor+1.35);
    const wideGarden=walkCamera==='wide'&&!photo&&!field&&!trip&&world;
    gardenerWaist.copy(a);gardenerWaist.y+=.70;
    const liftForBoard=wideGarden?world.fenceLift(gardenerWaist,camera.position):0;
    boardLift=instant?liftForBoard:THREE.MathUtils.damp(boardLift,liftForBoard,8,dt);
    if(wideGarden)camera.position.y+=boardLift;
    focus.copy(a);focus.y=shoulderGround+1.18;
    let allowed=cameraClearance(focus,camera.position);
    if(walkCamera==='shoulder')allowed=shoulderAvoidance.apply(focus,camera.position,allowed,cameraClearance,dt,instant);
    const ideal=camera.position.distanceTo(focus);
    boom=instant||!Number.isFinite(boom)?allowed:Math.min(allowed,boom+(ideal-boom)*Math.min(1,dt*4.5));
    const ratio=Math.min(1,boom/Math.max(.1,ideal));
    camera.position.lerpVectors(focus,camera.position,ratio);
    aim.lerpVectors(focus,look,ratio);
    if(!trip)world?.yardSight(photo?null:camera.position,focus);
    camera.lookAt(aim);camera.updateMatrixWorld();camera.userData.gardenPhotoFocus=photo?aim:null;foliage?.(camera,avatar.object.visible?a:null);if(!trip)grove?.updateCamera(camera,avatar.object.visible?a:null);sky.follow(camera,a);
  }
  function getCandidate(){
    if(!state)return null;
    const a=avatar.object.position;let candidate=null,best=Infinity;
    if(coached&&coached.tool===tool){
      const at=cellPosition(coached.b,coached.c);
      if(Math.hypot(a.x-at.x,a.z-at.z)<1.85)return {b:coached.b,c:coached.c};
    }
    state.regions[region].beds.forEach((bed,b)=>{
      const coverBed=cover.gardens[region][b],liveCover=coverBed.species&&coverBed.stage!=='stubble';
      let coverWater;
      bed.forEach((cell,c)=>{
        const at=cellPosition(b,c),d=Math.hypot(a.x-at.x,a.z-at.z);
        if(d>5.5 || (d>NEAR_BED_DISTANCE && tool!=='harvest'))return;
        if(liveCover&&tool==='water'&&coverBed.growth<1)coverWater??=coverWateringPlan(state,region,coverBed).recommendedMl>0;
        const valid=liveCover?tool==='inspect'||coverWater||(tool==='harvest'&&coverBed.growth>=.65):
          tool==='plant'?!cell.cropId:tool==='harvest'?cell.growth===1:tool==='inspect'?!!cell.cropId:getWateringPlan(cell,state,'bed/'+region+'/'+b+'/'+c).recommendedMl>0;
        const score=d+(valid?0:6);
        if(score<best){best=score;candidate={b,c};}
      });
    });
    return candidate;
  }
  function setNearest(){
    const pp=avatar.object.position;
    if(room){
      const station=room.nearest(pp.x,pp.z);
      if(markerDirty||station?.id!==place?.id){
        place=station;nearest=null;markerDirty=false;
        localCultivar=station?room.inspectCultivar?.(station.id,pp)??null:null;
        callbacks.target(null,place);
      }
      return;
    }
    if(trip){
      nearbyKeeper=null;
      const close=[['trail-arrive',trip.to,trip.world.end],['trail-return',trip.from,trip.world.start]]
        .find(([, ,p])=>Math.hypot(pp.x-p.x,pp.z-p.z)<2.15);
      const middle=trip.world.landmarks[1];
      const bySample=Math.hypot(pp.x-middle.x,pp.z-middle.z)<1.9;
      const next=close?{id:close[0],regionId:close[1],name:REGIONS[close[1]].name+' 들어가기'}:
        bySample?{id:'trail-sample',name:middle.name+' 표본함 살펴보기'}:null;
      if(markerDirty||next?.id!==place?.id){place=next;nearest=null;markerDirty=false;callbacks.target(null,place);}
      return;
    }
    const nearSite=furnishings.nearby(pp);
    const tree=grove?.nearest(pp.x,pp.z);
    const resident=keeper?.marker;
    const nearKeeper=resident?.visible&&Math.hypot(resident.x-pp.x,resident.z-pp.z)<1.74;
    const talk=nearKeeper?{id:'keeper',name:resident.name,action:resident.name+'와 이야기하기'}:null;
    if(!!talk!==!!nearbyKeeper)markerDirty=true;
    nearbyKeeper=talk;
    const local=yard.nearest(pp)??(tree?{id:'orchard',treeIndex:tree.index,name:(tree.index+1)+'번 과수 자리'}:nearSite?{id:'fixture-'+nearSite.id,siteId:nearSite.id,name:FIXTURES[home.sites[region][nearSite.id].fixture].name}:(world?.landmarks??[]).filter(m=>Math.hypot(m.x-pp.x,m.z-pp.z)<2.05)
      .sort((a,b)=>Math.hypot(a.x-pp.x,a.z-pp.z)-Math.hypot(b.x-pp.x,b.z-pp.z))[0]??null);
    const close=talk&&keeper.invited?talk:(local??talk);
    if(close?.id!==place?.id || close?.treeIndex!==place?.treeIndex)markerDirty=true;
    place=close;
    if(waterResult&&action!=='water'&&!waterResult.effect.active)waterResult=null;
    const next=place?null:(waterResult?.cell??hover??getCandidate());
    if(markerDirty || next?.b!==nearest?.b || next?.c!==nearest?.c){
      nearest=next;markerDirty=false;halo.visible=!!next&&!photo;
      localCultivar=place?.potId!==undefined?yard.inspectCultivar(place.potId):
        place?.treeIndex!==undefined?grove.inspectCultivar(place.treeIndex):
        place&&riceField?riceField.inspectCultivar(place.id):null;
      inspectedCultivar=tool==='inspect'&&next?fieldCultivar(state.regions[region].beds[next.b][next.c]):null;
      if(next){const at=cellPosition(next.b,next.c);bedTarget.place(at.x,at.z,soilSurfaces[next.b],tool);}
      callbacks.target(next,place);
    }
  }
  const currentInput={x:0,y:0};
  const down=(a,b)=>Number(keyboard.has(a)||keyboard.has(b));
  function movementInput(out){
    out.x=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')+pad.x+controller.x;
    out.y=down('KeyS','ArrowDown')-down('KeyW','ArrowUp')+pad.y+controller.y;
    return out;
  }
  function turnToward(point,done,requestedTool=null){
    keyboard.resetHistory();
    const actor=avatar.object,dx=point.x-actor.position.x,dz=point.z-actor.position.z;
    const heading=Math.atan2(dx,dz),error=heading-actor.rotation.y;
    walkingDrive.stop();
    if(Math.abs(Math.atan2(Math.sin(error),Math.cos(error)))<.035){
      actor.rotation.y=heading;done();return;
    }
    // Use the same planted pivot as manual travel. Picking and watering
    // begin when the tool actually faces its cell, including after a route.
    const input=movementInput({});
    const held=requestedTool&&Math.hypot(input.x,input.y)>.02?input:null;
    facingJob={dx,dz,heading,done,requestedTool,held};
  }
  function doAt(target,done){
    if(!target || paused || trip || room)return false;
    waterResult=null;
    const kind=tool,{b,c}=target,at=cellPosition(b,c),a=avatar.object.position;
    if(tool==='plant'&&target.cropId)avatar.setTool('plant',target.cropId);
    const stand=approachSpot(b,c,a);
    const act=()=>turnToward(at,()=>{
      const result=callbacks.action(b,c,{...target,tool:kind});markerDirty=true;setNearest();done?.(result);
    },kind);
    act.requestedTool=kind;
    if(Math.hypot(at.x-a.x,at.z-a.z)<1.85){resetPath();act();return true;}
    return route(stand,act);
  }
  function route(destination,done,quiet=false){
    const found=findPath(avatar.object.position,destination,walkable,room||trip?undefined:world.canCross);
    if(!found.length){if(!quiet)callbacks.hint('길과 다리를 따라 이동해 주세요.');return false;}
    keyboard.resetHistory();waterResult=null;facingJob=null;path=found;onArrival=done;hover=null;canvas.focus({preventScroll:true});return true;
  }
  function returnToBeds(){
    const player=avatar.object.position,approaches=[];
    for(let b=0;b<BEDS.length;b++)for(let c=0;c<6;c++){
      const stand=approachSpot(b,c,player);
      approaches.push({stand,at:cellPosition(b,c),distance:Math.hypot(stand.x-player.x,stand.z-player.z)});
    }
    approaches.sort((a,b)=>a.distance-b.distance);
    for(const {stand,at} of approaches){
      if(!walkable(stand.x,stand.z))continue;
      if(route(stand,()=>turnToward(at,()=>{markerDirty=true;setNearest();}),true))return true;
    }
    callbacks.hint('텃밭으로 이어지는 길을 찾지 못했어요. 지도에서 길을 확인해 주세요.');return false;
  }
  function pick(e) {
    const rect=canvas.getBoundingClientRect();
    pointer.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
    ray.setFromCamera(pointer,camera);
    if(room){
      const hit=room.pick(ray)??{};
      return room.outdoors&&walkCamera==='shoulder'&&hit.point&&behindGardener(ray,hit.point)?{}:hit;
    }
    const container=trip?null:yard.pick(ray);
    const plant=trip?null:pickBed(ray,container?.distance);
    if(plant){
      if(walkCamera==='shoulder'&&behindGardener(ray,plant.point))return {};
      return {target:{b:plant.b,c:plant.c}};
    }
    if(container){
      const hit=ray.ray.at(container.distance,new THREE.Vector3());
      if(walkCamera==='shoulder'&&behindGardener(ray,hit))return {};
      return {pot:container.pot};
    }
    if(ray.ray.direction.y>-.035)return {};
    function intercept(y){const t=(y-ray.ray.origin.y)/ray.ray.direction.y;return t>0?ray.ray.at(t,new THREE.Vector3()):null;}
    let land=intercept(0);
    for(let i=0;i<3&&land;i++)land=intercept(surface().groundHeight(land.x,land.z));
    if(walkCamera==='shoulder'&&behindGardener(ray,land))return {};
    if(!trip&&region==='highland'&&land&&(oxRowAt(land.x,land.z,.18)!==null||Math.hypot(land.x-OX_PLOT.pin.x,land.z-OX_PLOT.pin.z)<.75))return {fieldPlot:OX_PLOT};
    if(!trip&&region==='coast'&&land&&(inOlivePlot(land.x,land.z,.30)||Math.hypot(land.x-OLIVE_PLOT.pin.x,land.z-OLIVE_PLOT.pin.z)<.56))return {fieldPlot:OLIVE_PLOT};
    if(!trip&&region==='meadow'&&land){
      const plot=ricePlotAt(land.x,land.z,.38)??PADDY_PLOTS.find(p=>Math.hypot(land.x-p.pin.x,land.z-p.pin.z)<.68);
      if(inRainGarden(land.x,land.z,.14)||Math.hypot(land.x-RAIN_GARDEN.pin.x,land.z-RAIN_GARDEN.pin.z)<.53)return {fieldPlot:RAIN_GARDEN};
      const ridge=potatoPlotAt(land.x,land.z,.28)??POTATO_PLOTS.find(p=>Math.hypot(land.x-p.pin.x,land.z-p.pin.z)<.53);
      if(plot||ridge)return {fieldPlot:plot??ridge};
    }
    return {land};
  }
  function walkToPot(id,arrive){
    if(trip||room)return false;
    const pot=potYard.gardens[region].find(p=>p.id===id);
    if(!pot)return false;
    const stand=yard.approach(pot,avatar.object.position,walkable);
    if(!stand){callbacks.hint('화분 가까이의 다른 길을 따라가세요.');return false;}
    return route(stand,()=>turnToward(pot,()=>{
      markerDirty=true;setNearest();
      if(arrive)arrive();else if(place?.potId===pot.id)callbacks.visit(place);
    }));
  }
  function rotateView(azimuth,elevation){
    const field=fieldPose();
    if(field){field.yaw+=azimuth;field.pitch=clamp(field.pitch+elevation,-.60,1.15);}
    else{yaw+=azimuth;pitch=clamp(pitch+elevation,(room&&!room.outdoors) ? .13 : MIN_WALK_PITCH,MAX_WALK_PITCH);}
  }
  function changeWalkZoom(factor=1,metres=0){
    const field=fieldPose();
    if(field)field.distance=clamp(field.distance*factor+metres,5.5,21);
    else distance=clamp(distance*factor+metres,5.5,21);
  }
  function orbit(dx,dy){rotateView(-dx*.006*sensitivity,dy*.004*sensitivity);hover=null;}
  function tapGround(e,detailsOnly=false) {
    if((detailsOnly||tool==='inspect')&&callbacks.carePick&&!trip){
      const hit=careLens.hit(e.clientX,e.clientY,false);
      if(hit&&(callbacks.carePick(hit.site)||detailsOnly))return;
    }
    const {target,land,station,fieldPlot,pot}=pick(e);
    if(detailsOnly){
      if(target)callbacks.carePick?.({kind:'bed',regionId:region,bed:target.b,cell:target.c});
      return;
    }
    waterResult=null;
    callbacks.cancelJourney?.();order.cancel();
    if(station){walkRoom(station.id,true);return;}
    if(pot){walkToPot(pot.id);return;}
    if(fieldPlot){
      route(fieldPlot.pin,()=>turnToward(fieldPlot,()=>{
        markerDirty=true;setNearest();if(place?.id===fieldPlot.id)callbacks.visit(place);
      }));return;
    }
    if(target)doAt(target);
    else if(land&&Math.hypot(land.x-avatar.object.position.x,land.z-avatar.object.position.z)<48)route(land,null);
  }
  const touch=bindTouchControls(canvas,touchPad,{
    enabled:()=>!paused, tap:tapGround, orbit,
    zoom:factor=>changeWalkZoom(factor),
    move:(x,y)=>{pad={x,y};}
  });
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch'||paused||drag)return;canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,button:e.button,detailsOnly:e.button===2||(e.button===0&&e.ctrlKey),x:e.clientX,y:e.clientY,dx:0,dy:0,moved:false};
  });
  canvas.addEventListener('pointermove',e=>{
    if(paused)return;
    if(drag && drag.id===e.pointerId){
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
      drag.dx+=dx;drag.dy+=dy;
      if(!drag.moved && Math.hypot(drag.dx,drag.dy)<5)return;
      orbit(dx,dy);drag.moved=true;
    }else if(!drag && e.pointerType==='mouse'){const hit=pick(e);hover=hit.target??null;canvas.style.cursor=hover||hit.station||hit.fieldPlot||hit.pot?'pointer':'grab';}
  });
  canvas.addEventListener('pointerup',e=>{
    if(!drag || e.pointerId!==drag.id)return;
    const gesture=drag;
    drag=null;
    if(!gesture.moved&&!paused&&e.button===gesture.button&&(e.button===0||e.button===2))tapGround(e,gesture.detailsOnly);
  });
  for(const type of ['pointercancel','lostpointercapture']){
    canvas.addEventListener(type,e=>{if(drag?.id===e.pointerId)drag=null;});
  }
  canvas.addEventListener('pointerleave',()=>{hover=null;});
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();if(paused)return;
    const units=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;
    changeWalkZoom(Math.exp(clamp(e.deltaY*units,-500,500)*.00085));
  },{passive:false});
  const movement=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','ShiftLeft','ShiftRight','KeyQ','KeyR','Equal','Minus','NumpadAdd','NumpadSubtract','PageUp','PageDown'];
  window.addEventListener('keydown',e=>{
    if(paused||e.metaKey||e.ctrlKey||e.altKey||e.target.matches?.('input,textarea,select,[contenteditable]'))return;
    if(movement.includes(e.code)){e.preventDefault();if(!e.repeat)canvas.focus({preventScroll:true});keyboard.add(e.code,e.timeStamp);}
    if(e.code==='Home'&&!e.repeat){
      e.preventDefault();const field=fieldPose();
      if(field)Object.assign(field,{yaw:avatar.object.rotation.y+Math.PI,pitch:.19,distance:7.7});
      else{yaw=avatar.object.rotation.y+Math.PI;pitch=.19;distance=7.7;}hover=null;
    }
  });
  window.addEventListener('keyup',e=>keyboard.delete(e.code,e.timeStamp));
  window.addEventListener('blur',()=>{keyboard.clear();pad={x:0,y:0};controller={x:0,y:0,run:false};drag=null;});
  function move(dt,turnDt){
    const a=avatar.object,existingX=a.position.x,existingZ=a.position.z;
    const has=(...keys)=>keys.some(k=>keyboard.has(k));
    const {x,y}=movementInput(currentInput);
    const turn=Number(has('KeyQ'))-Number(has('KeyR')),tilt=Number(has('PageUp'))-Number(has('PageDown'));
    if(turn||tilt)rotateView(turn*dt*1.8*sensitivity,tilt*dt*.64*sensitivity);
    const zoom=Number(has('Minus','NumpadSubtract'))-Number(has('Equal','NumpadAdd'));
    if(zoom)changeWalkZoom(1,zoom*dt*8);
    const amount=Math.hypot(x,y),manual=amount>.02;
    if(manual)room?.closeBasilView?.();
    if(facingJob&&!manual)facingJob.held=null;
    // A direction already held when E was pressed should not discard E.
    // A fresh movement after release, or a change of direction, cancels it.
    const held=facingJob?.held;
    const continuing=held&&Math.hypot(x-held.x,y-held.y)<.16;
    if(facingJob&&(!manual||continuing)){
      const job=facingJob,turn=walkingDrive.advance(dt,job.dx,job.dz,0,a.rotation.y,Infinity,turnDt);
      a.rotation.y=turn.yaw;
      const error=a.rotation.y-job.heading;
      if(Math.abs(Math.atan2(Math.sin(error),Math.cos(error)))<.012){
        a.rotation.y=job.heading;facingJob=null;walkingDrive.stop();job.done();
      }
      return false;
    }
    let dx=0,dz=0,pace=0,remaining=Infinity;
    if(manual){
      waterResult=null;
      callbacks.cancelJourney?.();order.cancel();resetPath();hover=null;
      const heading=fieldPose()?.yaw??yaw;
      dx=x*Math.cos(heading)+y*Math.sin(heading);dz=-x*Math.sin(heading)+y*Math.cos(heading);
      pace=(has('ShiftLeft','ShiftRight')||controller.run?RUN_PACE:WALK_PACE)*Math.min(1,amount);
    }else if(path.length){
      const goal=path[path.length-1];
      dx=path[0].x-existingX;dz=path[0].z-existingZ;remaining=Math.hypot(dx,dz);
      pace=pathPace(Math.hypot(goal.x-existingX,goal.z-existingZ),!!trip);
    }
    if(pace>0){
      const treads=avatar.stepTerrain(existingX,existingZ,dx,dz);
      if(treads.tread)pace=Math.min(pace,treads.pace*(pace>WALK_PACE*1.4?1.30:1));
    }
    const previousYaw=a.rotation.y,travel=walkingDrive.advance(dt,dx,dz,pace,previousYaw,remaining,turnDt);
    a.rotation.y=travel.yaw;
    if(Math.abs(travel.x)+Math.abs(travel.z)>.000001){
      if(walkable(existingX+travel.x,existingZ+travel.z)){
        a.position.x+=travel.x;a.position.z+=travel.z;
      }else{
        const canX=walkable(existingX+travel.x,existingZ);
        if(canX)a.position.x+=travel.x;
        const canZ=walkable(a.position.x,existingZ+travel.z);
        if(canZ)a.position.z+=travel.z;
        a.rotation.y=walkingDrive.blocked(!canX,!canZ,previousYaw,turnDt);
        if(path.length){walkingDrive.stop();callbacks.cancelJourney?.();order.cancel();resetPath();callbacks.hint('길이 막혔어요. 가까운 길이나 다른 밭 가장자리를 골라 주세요.');}
      }
    }
    if(a.position.x!==existingX||a.position.z!==existingZ)waterResult=null;
    a.position.y=surface().groundHeight(a.position.x,a.position.z);
    if(path.length&&Math.hypot(a.position.x-path[0].x,a.position.z-path[0].z)<.00011){
      path.shift();
      if(path.length)return true;
      walkingDrive.stop();if(onArrival){const done=onArrival;onArrival=null;done();}
    }
    return false;
  }
  function playFerry(factory,from,conditions,host){
    if(ferry||trip||!world)return Promise.resolve(false);
    const effect=factory({from,avatar:avatar.object,conditions,host});
    closeFieldSight();chores.clear();room?.work?.clear();order.cancel();touch.reset();keyboard.clear();
    pad={x:0,y:0};controller={x:0,y:0,run:false};drag=null;hover=null;
    return new Promise(resolve=>{ferry={effect,resolve,time:0};paused=true;});
  }
  function prepareNearbyWindow(frameTime){
    if(!world||contextLost||room||trip||ferry||photo||careLens.active||careOrganViewOpen||!(lightGeometry||quality==='light')){
      windowPrograms.clear();return;
    }
    const until=Math.min(frameTime+8,performance.now()+2);
    windowPrograms.update(renderer,scene,world,region,avatar.object,lamp.visible,until,path[path.length-1]);
  }
  function renderRoomOutlook(conditions){
    if(contextLost||careOrganViewOpen||!room?.renderOutlook)return;
    room.renderOutlook(renderer,scene,conditions,(view,at=view.position)=>{
      // Update the outdoor capture at its real window, including a storm
      // that started after the gardener went indoors. Room crops have
      // their own sheltered materials and no outdoor precipitation system.
      const climate=climateRegion();
      sky.update(climate,conditions,elapsed);sky.follow(view,at);seasonTint(conditions.seasonId);
      weatherFinish(conditions,scene.fog.color,elapsed);setGardenBreeze(elapsed,conditions,reducedMotion.matches,region);
      coverView?.update(0,elapsed,conditions);riceField?.update(elapsed,conditions);
      precipitation(0,elapsed,at,conditions,climate);
    },lightGeometry);
  }
  function update(dt,conditions,frameTime=performance.now(),present=false){
    if(!surface())return;
    if(!paused&&!ferry&&!trip)fieldOrgans.step();
    if(careLens.active||(paused&&careLens.rendering)){
      lastConditions=conditions;
      const light=quality==='light'||lightGeometry;
      const actual=renderInterval(dt,light?24:40,resizePending);
      if(actual===null)return;
      const step=Math.min(actual,.18);resizePending=false;
      if(careLens.active){
        elapsed+=step;avatar.setClimate(conditions,{inside:!!room&&!room.outdoors,dt:step});
        if(room)room.update(step,elapsed,conditions,avatar.object.position,reducedMotion.matches);
        else {
          setGardenBreeze(elapsed,conditions,reducedMotion.matches,region);
          for(const mesh of changingLeaves){if(!updatePlantMoisture(mesh,step))changingLeaves.delete(mesh);}
          for(const appearance of bedAppearances)appearance.tick(step);
          coverView.update(step,elapsed,conditions);yard.view.update(step);riceField?.update(elapsed,conditions);
          ecology.update(step,elapsed,avatar.object.position,conditions,flowers);
          const climate=climateRegion();
          sky.update(climate,conditions,elapsed);weatherFinish(conditions,scene.fog.color,elapsed);
          precipitation(step,elapsed,avatar.object.position,conditions,climate);
        }
      }
      careLens.step(actual);
      if(careLens.active){lamp.update(step,conditions,{inside:!!room&&!room.outdoors});lamp.frameInspection(camera,careLens.center);}
      if(room&&careLens.active)room.careSight?.(camera,careLens.sites,careLens.center);
      if(!room&&careLens.active){
        world.yardSight(null,null);grove?.updateCamera(camera,null);foliage?.(camera,null);
        sky.follow(camera,careLens.center);
      }
      if(room?.kind==='conservatory')renderRoomOutlook(conditions);
      draw(visibleScene(),camera);return;
    }
    if(ferry){
      const step=Math.min(dt,.25);ferry.time+=step;
      const completed=ferry.effect.update(step,ferry.time,conditions);
      if(!ferry.effect.still||!ferry.drawn||ferry.conditions!==conditions||resizePending){
        ferry.effect.camera(camera);draw(ferry.effect.scene,camera);
        ferry.drawn=true;ferry.conditions=conditions;resizePending=false;
      }
      if(completed){
        const crossing=ferry;ferry=null;crossing.effect.dispose();adaptiveQuality.sample(0);paused=false;resizePending=true;crossing.resolve(true);
      }
      return;
    }
    if(quality==='auto'&&!paused){
      const budget=adaptiveQuality.sample(dt);if(budget)applyRenderBudget(budget);
    }
    lastConditions=conditions;
    const talking=keeper?.talking&&!trip&&!room&&!photo;
    const showingWork=chores.active||room?.work?.active;
    if(paused&&!resizePending&&!talking&&!showingWork)return;
    // Limit the cadence only after the player has a scene to look at.
    const rate=paused?20:quality==='light'?30:0;
    const actual=renderInterval(dt,rate,resizePending||!hasPresentedFrame||present);
    if(actual===null)return;
    resizePending=false;
    const step=Math.min(actual,.25);
    if(!paused){
      elapsed+=step;actionTimer-=step;if(actionTimer<=0)action='idle';
      order.tick(step);
      if(!room&&!trip)for(const appearance of bedAppearances)appearance.tick(step);
      let travelled=0;const start=avatar.object.position;
      const turnRatio=step?Math.min(step,.055)/step:0;
      keyboard.sample(frameTime,step,duration=>{
        const parts=Math.max(1,Math.ceil(duration/WALK_STEP_SECONDS)),part=duration/parts,turnStep=part*turnRatio;
        // After a long rendered frame, keep a visible intermediate turn pose
        // while movement and timed farming still receive their elapsed time.
        for(let i=0;i<parts;i++){
          const x=start.x,z=start.z,revision=motionRevision;
          const passedWaypoint=move(part,turnStep);
          // Arriving at a gateway may move the gardener into a different world
          // during this step. Its new coordinates cannot be a stride length.
          if(revision!==motionRevision){travelled=0;continue;}
          const distance=Math.hypot(start.x-x,start.z-z);travelled+=distance;
          if(travelled>.001&&chores.active)chores.clear();
          if(travelled>.001&&room?.work?.active)room.work.clear();
          // Solve contact on the same treads the root actually crossed. A long
          // frame can contain both a landing and the next release of support.
          if(!chores.active&&!room?.work?.active)avatar.update(part,distance>.0001,action,part>0?distance/part:0,passedWaypoint);
        }
      });
      carrier.update(step);
      if(!trip&&!room&&glasshouse?.visible)glasshouse.userData.climate(conditions,elapsed);
      if(!trip&&!room)setGardenBreeze(elapsed,conditions,reducedMotion.matches,region);
      if(!trip&&!room)for(const mesh of changingLeaves){if(!updatePlantMoisture(mesh,step))changingLeaves.delete(mesh);}
      footprints.update(step);
      if(!room)guide.update(step,start,path,surface().groundHeight,elapsed);
      else room.guide?.update(step,start,path,room.groundHeight,elapsed);
      if(!room&&!trip)keeper?.tick(step,avatar.object.position);
      surface().update(step,elapsed,conditions,start,reducedMotion.matches);
      if(!trip&&!room&&oxField&&region==='highland')world.frameOx(oxField,state.elapsed+state.fraction);
      if(!room&&!trip){coverView.update(step,elapsed,conditions);yard.view.update(step);riceField?.update(elapsed,conditions);wheel?.update(step,conditions,paddy.plots);ecology.update(step,elapsed,avatar.object.position,conditions,flowers);seasonTint(conditions.seasonId);}
      if(!room){sky.update(climateRegion(),conditions,elapsed);weatherFinish(conditions,scene.fog.color,elapsed);precipitation(step,elapsed,avatar.object.position,conditions,climateRegion());}
      refreshClock+=step;if(refreshClock>.16){setNearest();refreshClock=0;}

    }
    if(!room&&!trip&&!photo&&glasshouse?.visible&&glasshouse.userData.updateWorkSashes(step)&&paused)resizePending=true;
    if(paused&&talking){keeper.animateTalk(step);avatar.update(step,false,'talk',0);}
    if(chores.active)chores.update(step);
    if(room?.work?.active){
      if(paused)room.animateWork?.(step);
      room.work.update(step);
    }
    if(room?.kind==='conservatory')renderRoomOutlook(conditions);
    avatar.setClimate(conditions,{inside:!!room&&!room.outdoors,dt:step});
    lamp.update(step,conditions,{inside:!!room&&!room.outdoors});
    updateCamera(step);
    if(careLens.rendering)careLens.followWalkingCamera(actual);
    if(coached&&!room&&!trip&&!photo)firstMarker.update(step,camera,reducedMotion.matches);if(chores.frameCamera?.(camera)&&!room&&!trip)grove?.updateCamera(camera,avatar.object.position);
    const inspecting=!paused&&!trip&&!photo&&!editingFence&&!placingPot&&!showingWork&&!wildlifeSight.active;
    if(inspecting&&localCultivar&&(tool==='inspect'||room?.outdoors)){
      inspectionTag.showAt(localCultivar,localCultivar.anchor,camera,canvas.clientHeight,room?.scene??gardenLayer);
    }else if(inspecting&&inspectedCultivar&&nearest&&!room){
      inspectionTag.update(inspectedCultivar,plots.get(cellKey(nearest.b,nearest.c))?.mesh,avatar.object.position,camera,canvas.clientHeight,coached?.b===nearest.b&&coached.c===nearest.c);
    }else inspectionTag.hide();
    draw(visibleScene(),camera,wildlifeSight.active?()=>wildlifeSight.frame(renderer,camera,avatar.object.position,
      room?.fauna??ecology,room?[]:flowers,region,(!room||!!room.fauna)&&!trip&&!paused&&!photo):null);
    if(!room&&!trip&&!paused&&!photo&&world&&!careOrganViewOpen){
      if(coastTurnPending){
        coastTurnPending=false;
        const place=world,graphics=renderer;
        if(travelPrograms.active)travelTurn=place;
        const current=()=>world===place&&renderer===graphics&&!contextLost&&!room&&!trip&&!paused&&!photo&&!careOrganViewOpen&&!careLens.active;
        const compile=objects=>lightingPass&&!lightGeometry&&quality!=='light'?
          lightingPass.compile(objects,scene,camera):graphics.compileAsync(objects,camera,scene);
        // The coast's first turn reveals the cottage exterior across the bridge.
        // Prepare the programs of built surfaces here. Their photographs load separately.
        prepareGardenTurn(graphics,scene,camera,avatar.object.position,compile,current,null,()=>false,{loadSurfaces:false})
          .catch(error=>console.warn('파도곶 회전 준비 실패',error))
          .finally(()=>{
            if(travelTurn===place){travelTurn=null;travelPrograms.clear();}
          });
      }
      const next=lamp.nextVisibility(conditions);
      lampPrograms.update(renderer,scene,world,next,compileLampObjects);
    }
    if(trip?.prepareCoast&&!paused&&!photo&&elapsed>=trip.nextCoastPhoto&&dt<.05){
      if(!trip.prepareCoast(renderer))trip.prepareCoast=null;
      trip.nextCoastPhoto=elapsed+.20;
    }
    if(chores.active)chores.paint(canvas,camera);
    if(room?.work?.active)room.work.paint(canvas,camera);
  }
  function prepareCoastTrip(){
    trip.prepareCoast=coastGroundApproach();
    trip.nextCoastPhoto=elapsed+.4;
  }
  function climateRegion(){
    if(!trip)return region;
    const along=trailProgress(trip.world.points,avatar.object.position);
    return along.progress<along.total*.5?trip.from:trip.to;
  }
  function resumeTrail(farm,home,journey,factory){
    let departure;
    // Journeys depart on the raised bridge. Old imported positions elsewhere
    // still need the full garden to test the fences, furniture and vegetation.
    if(home&&!onBridge(home.x,home.z)&&(home.x!==SPAWN.x||home.z!==SPAWN.z)){
      switchRegion(farm,home);
      departure=position();
    }else{
      selectRegion(farm);
      departure=gardenPose(home??SPAWN);
      ({yaw,pitch,distance}=departure);
    }
    if(!beginTrail(journey.from,journey.to,factory,journey.position,departure))return null;
    syncPlants(); // Restore carried seedlings and scions without constructing their garden.
    return departure;
  }
  function beginTrail(from,to,factory,restored,departure){
    if(room||trip||from!==region||!trailSpec(from,to))return false;
    departure??=position();
    careLens.close(true);careLens.resetScene();
    inspectionTag.dispose();inspectedCultivar=null;localCultivar=null;
    resetLocalMotion();adaptiveQuality.sample(0);
    closeFieldSight();chores.clear();shoulderAvoidance.reset();sceneryQuality?.dispose();
    order.cancel();resetPath();hover=null;nearest=null;place=null;gardenLayer.visible=false;
    // Unlink the outgoing forest before allocating terrain and canopy for the trail.
    releaseGarden();
    try{
      const trailWorld=factory(scene,from,to);
      trip={from,to,world:trailWorld,points:trailWorld.points};
      if(to==='coast')prepareCoastTrip();
      const p=restored&&trailWorld.canWalk(restored.x,restored.z)?restored:trailWorld.start;
      avatar.object.position.set(p.x,trailWorld.groundHeight(p.x,p.z),p.z);
      avatar.object.rotation.y=p.angle;yaw=p.yaw;
      ({pitch,distance}=restoredOrbit(p,pitch,distance));
      probe=indexCameraObstacles(trailWorld.object);weatherFinish=sceneWeather(trailWorld.object);foliage=keepGardenerVisible(trailWorld.object);
      sceneryQuality=createSceneryQuality(trailWorld.object);sceneryQuality.setLight(lightGeometry);
      boom=Infinity;look.copy(avatar.object.position);markerDirty=true;resizePending=true;updateCamera(1,true);setNearest();
      return true;
    }catch(error){
      gardenLayer.visible=true;switchRegion(state,departure);
      console.error('산책길 생성 실패',error);callbacks.hint('산책길을 열 수 없어 출발한 정원으로 돌아왔어요.');return false;
    }
  }
  function followTrail(back=false,toSample=false,arrived){
    if(!trip)return false;
    const points=trip.world.points,p=avatar.object.position;
    const {segment,projected}=trailProgress(points,p);
    const middle=trip.world.landmarks[1];
    const dest=toSample?points.findIndex(q=>q.x===middle.x&&q.z===middle.z):back?0:points.length-1;
    const remaining=dest<=segment?points.slice(dest,segment+1).reverse():points.slice(segment+1,dest+1);
    const entrance=findPath(p,projected,walkable);
    if(!entrance.length){callbacks.hint('길 가운데로 몇 걸음 다가가 주세요.');return false;}
    keyboard.resetHistory();facingJob=null;path=[...entrance,...remaining];onArrival=()=>{
      markerDirty=true;setNearest();
      if(arrived)arrived();
      else callbacks.hint(toSample?'표본함을 살펴보세요.':'표지 옆에서 정원으로 들어갈 수 있어요.');
    };
    return true;
  }
  function applyRenderBudget({pixelRatio,lightScenery}){
    if(renderer.getPixelRatio()!==pixelRatio)renderer.setPixelRatio(pixelRatio);
    lightGeometry=lightScenery;sceneryQuality?.setLight(lightScenery);room?.setSceneryLight?.(lightScenery);
    const size=lightScenery?1024:2048;
    if(sun.shadow.mapSize.x!==size){
      sun.shadow.mapSize.set(size,size);sun.shadow.map?.dispose();sun.shadow.map=null;
    }
    resizePending=true;
  }
  function syncScreenDensity(force=false){
    const cap=quality==='light'?1:quality==='high'?2:matchMedia('(pointer:coarse)').matches?1.3:1.7;
    const density=Math.min(window.devicePixelRatio||1,cap);
    if(!force&&density===baseRatio)return;
    baseRatio=density;
    const initial=adaptiveQuality.reset(density);
    applyRenderBudget(quality==='auto'?initial:{pixelRatio:density,lightScenery:quality==='light'});
  }
  const viewportSize=new THREE.Vector2();
  function syncViewport(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return false;
    const oldRatio=renderer.getPixelRatio();
    renderer.getSize(viewportSize);
    const sizeChanged=viewportSize.x!==w||viewportSize.y!==h;
    syncScreenDensity();
    if(sizeChanged)renderer.setSize(w,h,false);
    camera.aspect=w/h;camera.fov=w/h<.87?56:44;camera.updateProjectionMatrix();
    return sizeChanged||oldRatio!==renderer.getPixelRatio();
  }
  function resize(){
    resizePending=true;
    if(photo?.guide)composePhoto();
    // Resizing clears the WebGL drawing buffer before the next animation frame.
    else if(syncViewport()&&surface()){
      if(careLens.active){careLens.resized();careLens.step(0);}
      draw(ferry?.effect.scene??visibleScene(),camera);
    }
  }
  window.addEventListener('resize',resize);
  new ResizeObserver(resize).observe(canvas);resize();
  function style(prefs){
    gardenNames=prefs.gardenNames??{};
    if(world&&!editingFence)world.syncFence(enclosures.gardens[region],gardenNames[region]??'');
    lamp.setMode(prefs.lampMode??'auto');resizePending=true;
    sensitivity=CAMERA_SPEEDS[prefs.cameraSpeed]??1;
    const nextCamera=prefs.walkCamera==='shoulder'?'shoulder':'wide';
    if(walkCamera!==nextCamera){
      walkCamera=nextCamera;shoulderAvoidance.reset();resizePending=true;
      if(world)updateCamera(1,true);
    }
    if(coat!==prefs.coat){coat=prefs.coat;paint(coat);}
    if(quality===prefs.quality)return;
    quality=prefs.quality;
    syncScreenDensity(true);
    resize();
  }
  function releasePhotoSubject(){
    photo.restoreStance?.();photo.restoreStance=null;
    photo.restoreGear?.();photo.restoreGear=null;
  }
  function focusPhotoOn(target){
    releasePhotoSubject();
    if(!photo.subject&&target)photo.beforeFocus={yaw,pitch};
    if(target){
      const portrait=target.kind==='gardener';
      yaw=portrait?avatar.object.rotation.y:target.viewYaw??Math.atan2(camera.position.x-target.x,camera.position.z-target.z);
      pitch=portrait ? .03 : .31;
    }else if(photo.beforeFocus){
      ({yaw,pitch}=photo.beforeFocus);photo.beforeFocus=null;
    }
    photo.subject=target;photo.autoCrop=!!target?.outlines;photo.framing=null;fitFieldPhoto();composePhoto();
  }
  function fitFieldPhoto(){
    if(!photo.autoCrop||!photo.guide||photo.framing)return;
    camera.updateProjectionMatrix();
    const frame=photo.guide,framing=measurePhotoFraming(camera,canvas.getBoundingClientRect(),frame);
    if(framing)Object.assign(photo.subject,fieldCropPhotoLens(photo.subject,yaw,pitch,frame.width/frame.height,framing));
  }
  function composePhoto(renderPreview=true){
    // The photo guide may resize before the canvas's own observer runs.
    syncViewport();
    if(photo?.guide){
      const area=canvas.getBoundingClientRect(),frame=photo.guide;
      if(photo.framing)fitPhotoFraming(camera,area,frame,photo.framing);
      else if(photo.subject?.magnification>1){
        const lens=measurePhotoFraming(camera,area,frame);
        if(lens){lens.focal*=photo.subject.magnification;fitPhotoFraming(camera,area,frame,lens);}
      }
    }
    avatar.fitContactShadows();updateCamera(1,true);
    if(renderPreview)draw(visibleScene(),camera);
  }
  function walkRoom(id,use){
    const station=room?.stations.find(s=>s.id===id);
    if(!station)return false;
    return route(station,()=>{
      const arrive=()=>{
        markerDirty=true;setNearest();
        if(typeof use==='function')use();
        else if(use&&place?.id===id)callbacks.visit(station);
      };
      const lookAt=room?.faceStation?.(station);
      if(lookAt)turnToward(lookAt,arrive);
      else arrive();
    });
  }
  return {openCareLens:careLens.open,updateCareLens:careLens.update,closeCareLens:careLens.close,careHit:careLens.hit,careCoreHit:careLens.coreHit,careCoreOffset:careLens.coreOffset,
    setCareOrganView(open){careOrganViewOpen=open;resizePending=true;},
    careMetric:careLens.metric,careNorthIndicator:careLens.northIndicator,careWatchGroundView:careLens.watchGroundView,careLocate:careLens.locate,careScope:careLens.scope,careToolPreview:careLens.toolPreview,careSitesInRect:careLens.sitesInRect,careMarkGroup:careLens.markGroup,
    carePick:careLens.pick,careCandidate:careLens.nearest,careOrbit:careLens.orbit,careZoom:careLens.zoom,
    careFocus:careLens.focus,careViewport:careLens.viewport,careFeedback:careLens.feedback,
    switchRegion,syncPlants,update,style,prepareNearbyWindow,prepareFirstTurn,wildlifeSight,walkToPot,playFerry,get sailing(){return !!ferry;},redraw:resize,
    get graphicsAvailable(){return !contextLost;},
    setFirstWalkStep(step){
      const next=step?.canWork?step:null;
      if(next?.phase===coached?.phase&&next?.b===coached?.b&&next?.c===coached?.c)return;
      coached=next;paintFirstMarker();markerDirty=true;resizePending=true;
      if(world)setNearest();
    },
    nearBedCell(b,c){
      if(room||trip||!BEDS[b]||!Number.isInteger(c)||c<0||c>5)return false;
      const at=cellPosition(b,c),p=avatar.object.position;
      return Math.hypot(at.x-p.x,at.z-p.z)<=2.05;
    },
    walkBedCell(b,c,arrive){
      if(room||trip||!BEDS[b]||!Number.isInteger(c)||c<0||c>5)return false;
      const at=cellPosition(b,c),stand=approachSpot(b,c,avatar.object.position);
      return route(stand,()=>turnToward(at,()=>{
        hover=null;markerDirty=true;setNearest();arrive();
      }));
    },
    get workingOrder(){return order.running;},
    setFenceView(active,draft,selection){
      if(active&&(room||trip||placingPot||!world))return false;
      editingFence=active;fenceSelection=active?selection:null;paintFirstMarker();
      if(active&&!fenceView)fenceView=createFenceEditorView(gardenLayer,world.groundHeight);
      if(draft)world.syncFence(draft,gardenNames[region]??'');
      fenceView?.highlight(fenceSelection);resizePending=true;
      updateCamera(1,true);draw(visibleScene(),camera);
      return true;
    },
    previewFence(draft,selection){
      if(!editingFence)return;
      fenceSelection=selection;world.syncFence(draft,gardenNames[region]??'');
      world.frameFence(.18,elapsed,avatar.object.position,lastConditions);
      fenceView.highlight(selection);resizePending=true;
      updateCamera(1,true);draw(visibleScene(),camera);
    },
    fenceSectionAt(clientX,clientY){
      if(!editingFence)return null;
      const rect=canvas.getBoundingClientRect();
      pointer.set((clientX-rect.left)/rect.width*2-1,1-(clientY-rect.top)/rect.height*2);
      ray.setFromCamera(pointer,camera);return fenceView.pick(ray);
    },
    setYardView(active){
      placingPot=active;paintFirstMarker();resizePending=true;
      if(!active)yard.view.preview(0,0,false,false);
      updateCamera(1,true);draw(visibleScene(),camera);
    },
    previewPot(x,z,valid){yard.view.preview(x,z,valid,true);resizePending=true;},
    yardPoint(clientX,clientY){
      if(!placingPot)return null;
      const rect=canvas.getBoundingClientRect();
      pointer.set((clientX-rect.left)/rect.width*2-1,1-(clientY-rect.top)/rect.height*2);
      ray.setFromCamera(pointer,camera);
      let y=0,at=new THREE.Vector3();
      for(let i=0;i<4;i++){
        const t=(y-ray.ray.origin.y)/ray.ray.direction.y;
        if(!Number.isFinite(t)||t<=0)return null;
        ray.ray.at(t,at);y=world.groundHeight(at.x,at.z);
      }
      return {x:at.x,z:at.z};
    },
    enterRoom,leaveRoom,walkRoom,walkLocalPoint(point){return !!room?.outdoors&&route(point,null);},get outdoorKind(){return room?.outdoors?room.kind:null;},get mist(){return room?.kind==='mist';},get island(){return room?.kind==='island';},get indoor(){return !!room&&!room.outdoors;},get building(){return room?.kind??(room?'cottage':null);},get gardenPosition(){return outside??position();},
    walkWildlifeHabitat(done){
      const here=room,spot=watchingSpot(here?.kind);
      if(!spot||!here?.fauna||!here.canWalk(spot.x,spot.z))return false;
      return route(spot,()=>{
        if(room!==here||photo)return;
        const a=avatar.object.position,s=here.fauna.getObservations()[0];
        const subject=s?.position??here.fauna.restingFocus();
        const aim=aimAtHabitat(here.kind,a,subject,camera,walkCamera,here.groundHeight);
        if(aim)({yaw,pitch,distance}=aim);
        avatar.object.rotation.y=Math.atan2(subject.x-a.x,subject.z-a.z);resizePending=true;updateCamera(1,true);
        done?.();
      });
    },
    faceFalls(){
      if(room?.kind!=='mist'||place?.id!=='mist-lookout'||photo)return;
      const a=avatar.object.position;
      yaw=Math.atan2(a.x+2,a.z+16);pitch=.30;distance=8.5;
      avatar.object.rotation.y=yaw+Math.PI;hover=null;resizePending=true;updateCamera(1,true);
    },
    facePotatoRidge(index){
      const site=POTATO_PLOTS[index];
      if(!site||room||trip||photo||region!=='meadow')return;
      const a=avatar.object.position,heading=Math.atan2(a.x-site.x,a.z-site.z);
      avatar.object.rotation.y=heading+Math.PI;
      // Look diagonally down the row so its far end and the raised soil stay visible on a phone.
      yaw=heading+.34;pitch=.63;distance=walkCamera==='shoulder'?6.4:6.5;
      hover=null;resizePending=true;updateCamera(1,true);
    },
    watchOxWork(){
      if(room||trip||photo||region!=='highland'||!oxField?.job||place?.id!=='oxField')return;
      const a=avatar.object.position;
      oxWatch={x:a.x,z:a.z};yaw=Math.PI/2-OX_PLOT.angle-.80;pitch=.60;distance=6.0;
      world.frameOx(oxField,state.elapsed+state.fraction);resizePending=true;updateCamera(1,true);
    },
    inspectBasilBottle(){
      if(room?.kind!=='cottage'||place?.id!=='cottage-basil'||!room.inspectBasilBottle(avatar.object.position))return false;
      resizePending=true;updateCamera(1,true);return true;
    },
    faceOxField(){
      oxWatch=null;
      if(room||trip||photo||region!=='highland')return;
      const a=avatar.object.position,heading=Math.atan2(a.x-OX_PLOT.x,a.z-OX_PLOT.z);
      avatar.object.rotation.y=heading+Math.PI;yaw=heading-.28;pitch=.60;distance=8.4;
      hover=null;resizePending=true;updateCamera(1,true);
    },
    faceOliveTerrace(){
      if(room||trip||photo||region!=='coast')return;
      const a=avatar.object.position,heading=Math.atan2(a.x-OLIVE_PLOT.x,a.z-OLIVE_PLOT.z);
      avatar.object.rotation.y=heading+Math.PI;yaw=heading+.42;pitch=.26;distance=5.6;
      hover=null;resizePending=true;updateCamera(1,true);
    },
    faceRainGarden(){
      if(room||trip||photo||region!=='meadow')return;
      const a=avatar.object.position,heading=Math.atan2(a.x-RAIN_GARDEN.x,a.z-RAIN_GARDEN.z);
      avatar.object.rotation.y=heading+Math.PI;
      // View the planting shelves on a diagonal so that the nearer clump leaves the other in sight.
      yaw=heading-.14;pitch=.74;distance=walkCamera==='shoulder'?6.4:5.5;
      hover=null;resizePending=true;updateCamera(1,true);
    },
    facePaddyAnnex(){
      if(room||trip||photo||region!=='meadow')return;
      const a=avatar.object.position;
      yaw=Math.atan2(a.x-PADDY_ANNEX.x,a.z-PADDY_ANNEX.z);pitch=.53;distance=walkCamera==='shoulder'?7.1:8;
      avatar.object.rotation.y=yaw+Math.PI;hover=null;resizePending=true;updateCamera(1,true);
    },
    caseWork(kind,row){if(room?.kind==='cottage'&&room.work?.start(kind,row)){resizePending=true;return true;}return false;},
    mistWork(kind,i,row){if(room?.kind==='mist'&&room.work?.start(kind,i,row)){resizePending=true;return true;}return false;},
    islandWork(kind,i,row){if(room?.work?.start(kind,i,row)){resizePending=true;return true;}return false;},
    beginPhoto(){
      if(photo)return;closeFieldSight();chores.clear();room?.work?.clear();
      // A grower can photograph a seedling directly from its planting panel,
      // before the next walking frame refreshes the nearby cultivar.
      markerDirty=true;setNearest();
      inspectionTag.hide();
      const candidate=nearbyCropFrame({player:avatar.object.position,eye:camera.position,local:localCultivar,ground:(x,z)=>surface().groundHeight(x,z),
        plots,garden:!room&&!trip?state.regions[region]:null,nearest,runnerCups});
      photo={yaw,pitch,distance,mode:walkCamera,angle:avatar.object.rotation.y,visible:avatar.object.visible,halo:halo.visible,candidate,subject:null};halo.visible=false;paintFirstMarker();syncTrialTags();
      composePhoto();
    },
    endPhoto(){
      if(!photo)return;
      releasePhotoSubject();
      ({yaw,pitch,distance,mode:walkCamera}=photo);avatar.object.rotation.y=photo.angle;avatar.object.visible=photo.visible;shoulderAvoidance.reset();halo.visible=photo.halo;photo=null;paintFirstMarker();syncTrialTags();
      resizePending=true;composePhoto();
    },
    get photoPlant(){return photo?.subject?.kind==='gardener'?null:photo?.subject??null;},
    get photoPortrait(){return photo?.subject?.kind==='gardener';},
    get portraitAvailable(){return !room||room.outdoors;},
    get photoCandidate(){return photo?.candidate??null;},
    togglePhotoPlant(){
      if(!photo?.candidate)return false;
      const target=photo.subject&&photo.subject.kind!=='gardener'?null:{...photo.candidate};
      focusPhotoOn(target);return !!target;
    },
    togglePhotoPortrait(){
      if(!photo||room&&!room.outdoors)return false;
      const target=photo.subject?.kind==='gardener'?null:gardenerPortrait(avatar.object);
      if(target)avatar.object.visible=true;
      focusPhotoOn(target);return !!target;
    },
    photoPose(){
      const {x,z}=avatar.object.position;
      const result={x,z,angle:avatar.object.rotation.y,yaw,pitch,distance,mode:walkCamera};
      if(walkCamera==='shoulder'&&camera.userData.shoulderWidth<1)result.shoulderWidth=camera.userData.shoulderWidth;
      if(photo?.subject){
        const {x,y,z,reach,kind}=photo.subject;
        result.focus={x,y,z,reach,...(kind?{kind}:{})};
        if(kind==='gardener'){
          const stance=photo.subject.stance??capturePortraitStance(avatar.object);
          if(stance)result.focus.stance=stance;
          result.focus.gear={...avatar.portraitTool(),lamp:lamp.level};
        }
      }
      return result;
    },
    photoFraming(){
      return photo?.guide?measurePhotoFraming(camera,canvas.getBoundingClientRect(),photo.guide):null;
    },
    photoFrame(frame,ratio,renderPreview=true){
      if(!photo||frame.width<1||frame.height<1)return;
      if(photo.ratio&&ratio!==photo.ratio)photo.framing=null;
      const old=photo.guide,changed=!old||old.width!==frame.width||old.height!==frame.height||old.left!==frame.left||old.top!==frame.top;
      photo.guide=frame;photo.ratio=ratio;if(changed)fitFieldPhoto();
      composePhoto(renderPreview);
    },
    photoReframe(pose,framing,ratio){
      if(!photo)return;
      releasePhotoSubject();
      photo.autoCrop=false;photo.framing=framing;photo.ratio=ratio;
      photo.shoulderWidth=pose.shoulderWidth??1;
      ({yaw,pitch,distance,mode:walkCamera}=pose);
      photo.subject=pose.focus?{...pose.focus}:null;
      avatar.object.rotation.y=pose.angle;
      if(pose.focus?.kind==='gardener'){
        photo.restoreStance=applyPortraitStance(avatar.object,pose.focus.stance);
        if(pose.focus.gear){
          const removeTool=avatar.wearPortraitTool(pose.focus.gear);
          lamp.setPhotoLevel(pose.focus.gear.lamp);
          photo.restoreGear=()=>{removeTool();lamp.setPhotoLevel(null);};
        }
      }
      shoulderAvoidance.reset();composePhoto();
    },
    canWalkPhotoSpot(pose){return !!walkable(pose.x,pose.z);},
    walkPhotoSpot(pose,arrive){
      if(!walkable(pose.x,pose.z))return false;
      const p=avatar.object.position;
      if(Math.hypot(p.x-pose.x,p.z-pose.z)<.0001){arrive();return true;}
      // The last walking step also animates the body. Finish it before posing for the camera.
      return route({x:pose.x,z:pose.z},()=>queueMicrotask(arrive));
    },
    photoOrbit(dx,dy){if(photo){orbit(dx,dy);composePhoto();}},
    photoZoom(amount){if(photo){
      photo.autoCrop=false;
      if(photo.subject)photo.subject.reach=clamp(photo.subject.reach*Math.exp(amount*.19),.31,6);
      else distance=clamp(distance+amount,2.7,26);
      composePhoto();
    }},
    photoAvatar(show){if(photo){
      avatar.object.visible=Boolean(show);
      if(!show&&photo.subject?.kind==='gardener')focusPhotoOn(null);
      else composePhoto();
    }},
    photoCapture(frame,size){
      if(!photo)throw new Error('먼저 정원 카메라를 여세요.');
      return captureFrame(renderer,visibleScene(),camera,frame,size,draw);
    },
    beginTrail,resumeTrail,followTrail,climateRegion,
    get trail(){return trip;},
    approachTrail(done){leaveRoom();const bridge=world.landmarks.find(p=>p.id==='bridge');return !!bridge&&route(bridge,()=>{markerDirty=true;setNearest();done();});},
    stopWalking(){keyboard.resetHistory();resetPath();},
    resetFrameHistory(){keyboard.clear();adaptiveQuality.sample(0);resizePending=true;},
    qualityStatus(){return {scale:renderer.getPixelRatio()/baseRatio,simplified:lightGeometry};},
    pause(value,keepWalk=false){
      if(value){oxWatch=null;room?.closeBasilView?.();}
      walkingDrive.stop();adaptiveQuality.sample(0);
      if(value){
        if(!keepWalk){callbacks.cancelJourney?.();order.cancel();}
        if(inspectionTag.visible){inspectionTag.hide();resizePending=true;}
      }else keeper?.endTalk();
      paused=value;touch.reset();keyboard.clear();pad={x:0,y:0};controller={x:0,y:0,run:false};
      if(!keepWalk)resetPath();
      drag=null;hover=null;
    },
    position,
    get landmarks(){return world?.landmarks??[];},get target(){return nearest;},
    cancelOrder(){order.cancel();},
    startOrder(b,cells,kind){leaveRoom();return order.start(b,cells,kind);},
    tendCell(b,c){leaveRoom();return doAt({b,c});},
    displayTool(value,cropId){avatar.setTool(value,cropId);},
    setTool(value,cropId){
      order.cancel();
      if(tool!==value){
        waterResult=null;
        if(onArrival?.requestedTool||facingJob?.requestedTool)resetPath();
      }
      tool=value;if(value!=='inspect')inspectionTag.dispose();avatar.setTool(value,cropId);markerDirty=true;setNearest();
    },
    walkBedEdge(b,done){
      if(room||trip||!BEDS[b])return false;
      const pos=avatar.object.position,[x,z]=BEDS[b];
      const choices=[{x,z:z+1.53},{x,z:z-1.53},{x:x-2.57,z},{x:x+2.57,z}].filter(p=>walkable(p.x,p.z))
        .sort((a,c)=>Math.hypot(a.x-pos.x,a.z-pos.z)-Math.hypot(c.x-pos.x,c.z-pos.z));
      for(const point of choices)if(route(point,()=>{markerDirty=true;setNearest();done?.();}))return true;
      return false;
    },
    runnerWork(action,b,c){
      if(room||trip||!BEDS[b])return;
      const at=runnerCupPosition(b,c,bedHeight);at.y+=.17;
      const gesture=action==='water'?'orchard-water':action==='lift'||action==='clear'?'field-pick':'tie';
      const label={pin:'기는줄기 고정',water:'번식 화분 물주기',lift:'새 포기 떼기',clear:'시든 줄기 정리'}[action];
      if(label&&chores.start(gesture,{tree:{target:at,root:at},label}))resizePending=true;
    },
    coverWork(cmd,b,selected,previous){
      if(room||trip||!BEDS[b])return;
      const kind=cmd==='cover-clear-yes'?'cover-clear':cmd;
      const [x,z]=BEDS[b],p=avatar.object.position;
      const at=new THREE.Vector3(clamp(p.x,x-1.91,x+1.91),.36,clamp(p.z,z-.83,z+.83));
      if(chores.start(kind,{tree:{target:at,root:at},species:kind==='cover-sow'?selected:previous})){openWorkSash(b,at,1.9);resizePending=true;}
    },
    graftWork(action,slot,label,previous){
      if(room||trip||!grove)return false;
      const tree=treeWorkTarget(slot,'graft-'+action);
      if(action==='harvest'&&tree&&previous?.branch){
        tree.fruitId=previous.branch.fruitId;tree.variety=previous.branch.varietyId;
      }
      const kind={cut:'orchard-prune',attach:'tie',harvest:'orchard-harvest'}[action];
      if(!tree||!kind)return false;
      const started=chores.start(kind,{tree,label,graft:true});if(started)resizePending=true;return started;
    },
    quickWork(work){
      if(room||trip)return;
      const {kind,id,action:job,cropId}=work;
      if(kind==='orchard'&&job==='graft-harvest'){
        this.graftWork('harvest',id,'접가지 열매 따기',{branch:{fruitId:work.cropId,varietyId:work.varietyId}});return;
      }
      if(kind==='orchard'){
        const name='orchard-'+job,tree=treeWorkTarget(id,name);
        if(tree)chores.start(name,{tree});return;
      }
      const at=new THREE.Vector3();
      let gesture,picked=null;
      if(kind==='pot'){
        const pot=potYard.gardens[region].find(p=>p.id===id);if(!pot)return;
        at.set(pot.x,world.groundHeight(pot.x,pot.z)+.46,pot.z);
        gesture=job==='water'?'orchard-water':job==='harvest'?'field-pick':'field-sow';
        if(job==='harvest'){
          const plant=yard.view.meshFor(id)?.children.find(child=>child.userData.harvestAnchor);
          const target=fieldOrgans.workPoint('pot/'+region+'/'+id,'harvest',avatar.object.position);
          if(target)at.copy(target);else if(plant)at.copy(plant.localToWorld(plant.userData.harvestAnchor.clone()));else at.y+=.18;
          picked={cropId,varietyId:work.varietyId};
        }
        if(job==='transplant')carrier.dig();
      }else if(kind==='ox-field'){
        const p=OX_PLOT.at(0,(work.row-1)*OX_PLOT.spacing);
        at.set(p.x,world.groundHeight(p.x,p.z)+.12,p.z);
        gesture=job==='water'?'orchard-water':job==='harvest'?'field-pick':'field-sow';
      }else if(kind==='olive'){
        const {x,z}=OLIVE_PLOT;
        const picking=job==='harvest';
        at.set(x-.72,world.groundHeight(x,z)+(picking?1.70:.18),z+.28);
        gesture=picking?'field-pick':job==='water'?'orchard-water':'field-sow';
      }else if(kind==='potato'){
        const plot=POTATO_PLOTS[id];if(!plot)return;
        const x=plot.x-plot.width/2+.08;
        at.set(x,world.groundHeight(x,plot.z)+.14,plot.z);
        gesture=job==='water'?'orchard-water':job==='harvest'?'field-pick':'field-sow';
      }else if(kind==='paddy'){
        const plot=PADDY_PLOTS[id];if(!plot)return;
        at.set(plot.x-plot.width/2-.12,plot.bankY+.36,plot.z);
        if(job==='straw'){
          const straw=strawPosition(plot);at.set(straw.x,straw.y,straw.z);
        }else if(job==='harvest'){
          const stalk=riceField?.inspectCultivar(plot.id)?.anchor;
          if(stalk){at.copy(stalk);at.y-=.11;}
          picked={cropId:'rice',varietyId:work.varietyId};
        }
        gesture=job==='harvest'||job==='straw'?'field-pick':'sluice-lever';
      }else return;
      if(chores.start(gesture,{tree:{target:at,root:at},picked}))resizePending=true;
    },
    chore(kind,{slot,b,c,donor}){
      if(room||trip)return;
      const tree=slot==null?null:treeWorkTarget(slot,kind);
      if(chores.start(kind,{tree,b,c,donor})){
        if(Number.isInteger(c))openWorkSash(b,cellPosition(b,c),1.8);
        if(kind==='pollinate'&&Number.isInteger(donor))openWorkSash(b,cellPosition(b,donor),1.8);
        resizePending=true;
      }
    },
    work(value,b,c,cropId,varietyId){
      if(value==='water'&&Number.isInteger(c))bedAppearances[b]?.water(c,window.matchMedia('(prefers-reduced-motion: reduce)').matches);
      chores.clear();
      if(value==='transplant'){carrier.dig();value='plant';}
      if(value==='harvest'&&cropId)avatar.harvested(cropId,varietyId);
      action=value;actionTimer=.85;waterResult=null;
      const at=cellPosition(b,c),previous=value==='harvest'?plots.get(cellKey(b,c)):null;
      const plant=previous?.mesh,soilY=soilSurfaces[b](at.x,at.z);
      const pick=plant?.userData.harvestAnchor;
      if(['plant','water','harvest'].includes(value))openWorkSash(b,at,1);
      if(pick){
        const key='bed/'+region+'/'+b+'/'+c;
        const target=fieldOrgans.workPoint(key,'harvest',avatar.object.position)??plant.localToWorld(pick.clone());
        const individual=fieldOrgans.take(key);
        if(individual)plant.visible=false;
        // Keep the original, rooted crop visible until the hand or jaws reach
        // it. The harvested cell is already empty for input and saving.
        previous.mesh=null;changingLeaves.delete(plant);
        avatar.setWorkTarget(value,target.x,target.y,target.z,true,()=>{
          individual?.userData.dispose();plant.removeFromParent();plant.userData.dispose?.();
        });
      }else avatar.setWorkTarget(value,at.x,soilY+(value==='harvest'?.19:.006),at.z);
      const effect=ecology.action(value,{...at,y:soilY},avatar.object.position,value==='plant'?()=>avatar.workGrip(1,waterTip):waterOrigin);
      if(value==='water')waterResult={cell:{b,c},effect};
      if(value==='inspect'){avatar.update(.23,false,value,0);resizePending=true;}},
    get place(){return place;},
    get localCultivar(){return localCultivar;},
    get observations(){return room?room.fauna?.getObservations()??[]:trip?[]:ecology.getObservations();},
    interact(at=performance.now()){
      order.cancel();waterResult=null;setNearest();
      if(nearest)doAt(nearest);else if(place)callbacks.visit(place);else if(room)callbacks.guide();
      else if(trip)followTrail();else returnToBeds();
      keyboard.resetHistory(at);
    },
    setPad(x,y){pad={x,y};},
    controllerMove(x,y,run){controller={x,y,run};},
    controllerLook(dx,dy){if(!paused)orbit(dx,dy);},
    controllerZoom(metres){if(!paused)changeWalkZoom(1,metres);},
    navigate(point,done){if(!point)return false;leaveRoom();keeper?.cancelInvite();return route(point,done?()=>{markerDirty=true;setNearest();done();}:null);},
    get orchardSpots(){return grove.spots;},
    get keeper(){return trip||room?null:keeper?.marker;},
    get nearbyKeeper(){return trip?null:nearbyKeeper;},
    beginKeeperTalk(){keeper?.beginTalk();avatar.greetAt?.(keeper?.marker);},
    goKeeper(){
      if(!keeper||trip)return;leaveRoom();
      const mark=keeper.marker;
      if(!keeper.invite()){route(keeper.home,null);callbacks.hint(mark.name+'는 오두막에서 쉬고 있어요.');return;}
      this.visitFixture(mark);callbacks.hint(mark.name+'에게 걸어갑니다.');
    },
    visitFixture(spot,arrive){
      leaveRoom();
      const a=avatar.object.position,options=[];
      for(let i=0;i<8;i++){const angle=i*Math.PI/4;options.push({x:spot.x+Math.cos(angle)*1.15,z:spot.z+Math.sin(angle)*1.15});}
      options.sort((p,q)=>Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(a.x-q.x,a.z-q.z));
      for(const point of options){
        const found=findPath(a,point,walkable,room||trip?undefined:world.canCross);
        if(found.length){
          keyboard.resetHistory();facingJob=null;path=found;hover=null;onArrival=arrive?()=>{markerDirty=true;setNearest();arrive();}:null;return true;
        }
      }
      callbacks.hint('이 설비에 다가갈 수 있는 길이 없어요.');
      return false;
    },
    metrics(){return {calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries};}
  };
}
