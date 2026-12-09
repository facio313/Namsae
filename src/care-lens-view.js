import {MathUtils,Plane,Raycaster,Vector2,Vector3} from 'three';
import {careSiteKey,resolveCareSite} from './care-sites.js';
import {presentCareSites,carePlantSource,measureCarePlant,careRootPatch,careSourceRevision,careMetricLeaf} from './care-lens-specimen.js';
import {careCameraPose,careFrameRect,careNorthAngle,careSurveyBounds,clearSurveyCanopy,takeCarePose,writeCarePose} from './care-lens-framing.js';
import {careCanTool,planWateringShot} from './care-lens-watering.js';
import {createCareSceneDetails} from './care-lens-details.js';

import {createCareReadingMarks} from './care-lens-readings.js';
import {createCareSelectionPicker,createCareGroupMarks} from './care-lens-selection.js';
import {careLeafView,careOpeningView,careSoilView,clearCareFixtures} from './care-lens-sight.js';
import {createSoilCanopyWindow} from './care-lens-window.js';
import {createCareSilhouettes} from './care-lens-optics.js';
import {careSoilLayers} from './plant-care-water.js';
import {careSoilSample,soilDepthOf} from './care-lens-anchors.js';
import {careWindBearing} from './garden-wind.js';
import {BED_SURFACE_POINTS} from './soil-water-spots.js';
import {bedGroundOffset,validBedOffset} from './care-soil-position.js';

const clamp=MathUtils.clamp,up=new Vector3(0,1,0);
const fixedBedSide={north:1,east:5,south:7,west:3};
export function createCareLens({camera,canvas,context,visibleScene,avatar,reducedMotion,light,toggle,ground,clearance,blocked,onPrepare,onTargets,onPreview,onWindow}){
  const soilHits=[],raycaster=new Raycaster(),uv=new Vector2(),plane=new Plane(),point=new Vector3();
  const silhouettes=createCareSilhouettes(),canopyWindow=createSoilCanopyWindow();
  const picker=createCareSelectionPicker({context,camera,canvas,clearance,blocked});
  let marks=null,scopeMarks=null,scoped=false,candidateKeys=new Set(),scopeEntries=[],located=null,readingMarks=null,metric='moisture';
  const view={yaw:0,pitch:.55,zoom:1},leafAt=new Vector3(),leafNormal=new Vector3();
  let entries=[],active=false,returning=false,layer='plant',soilDepth,workFrame=null,stageRect=null,frame=null;
  const recentMeasurements=[];
  let saved,from,to,t=0,details,oldNear,oldVisible,entryYaw=0,entryPitch=.54,framed=false,transitionStart=0;
  let northObserver=null,lastNorth,groundObserver=null,groundViewChanged=false;
  function updateNorth(){
    if(!northObserver)return;
    const degrees=careNorthAngle(camera);
    if(degrees!==lastNorth){lastNorth=degrees;northObserver(degrees);}
  }
  const area=()=>canvas.getBoundingClientRect();
  function scopeFrame(){
    const candidates=picker.refresh(true).filter(x=>candidateKeys.has(x.info.key));
    scopeEntries=candidates.map(({info,bounds,source})=>({
      site:info.address,key:info.key,root:source.root,bounds,radius:Math.max(.04,bounds.getSize(new Vector3()).length()*.28)
    }));
    if(!scopeEntries.length)scopeEntries=entries;
    scopeMarks??=createCareGroupMarks(visibleScene());
    scopeMarks.set(scopeEntries.map(e=>e.site),candidates,new Set(entries.map(e=>e.key)));
    return careSurveyBounds(scopeEntries,'plant');
  }
  function fitScope(){
    const origin={...view,pitch:Math.max(.85,view.pitch)};
    Object.assign(view,careOpeningView(entries,frame,origin,area(),stageRect,camera.fov,context,ground,clearance,scopeEntries));
  }
  function focused(){return located?entries.filter(e=>e.key===located):entries;}
  function shownLayer(){return scoped||entries.length>1&&!located&&!Number.isFinite(soilDepth)?'plant':layer;}
  function survey(yaw=view.yaw){
    return careSurveyBounds(focused(),shownLayer(),yaw,soilDepth,metric);
  }
  function decorate(){
    const list=focused(),which=shownLayer(),sample=!workFrame&&which==='soil'&&list[0]?.site.kind==='bed';
    if(!sample)canopyWindow.set(null);
    silhouettes.sync(list,workFrame?'plant':which);
    if(sample)canopyWindow.set(list[0]);
    details.set(list,which,view.yaw);details.showCore(!workFrame);readingMarks?.set(entries,metric,located);
  }
  function target(){
    const canvasRect=area(),stage=careFrameRect(canvasRect,stageRect);
    const pose=careCameraPose(frame,workFrame?{...view,yaw:workFrame.yaw,pitch:workFrame.pitch,zoom:1}:view,stage,canvasRect,camera.fov,ground,clearance);
    const ctx=context();
    if(!workFrame&&ctx.room?.kind==='cottage'&&entries[0]?.site.kind==='tray')
      return clearCareFixtures(pose,ctx.room.careFixtures?.(entries[0].site));
    if((scoped||entries.length>1&&!located)&&shownLayer()==='plant')return clearSurveyCanopy(pose,frame,entries[0].leaf.point,ctx.scenicSight);
    return pose;
  }
  function transition(duration){
    from=takeCarePose(camera);to=target();t=duration?0:1;transitionStart=performance.now();
    groundViewChanged=true;
  }
  function restoreInspection(cancel=true){
    if(!workFrame)return false;
    if(cancel)details.stopWork();
    workFrame=null;frame=survey();decorate();transition(!reducedMotion());return true;
  }
  function measure(targets){
    const ctx=context();
    return targets.map(target=>{
      const site=target.site??target.address??target;
      const source=carePlantSource(ctx,site,true);
      if(!source)return null;
      const revision=careSourceRevision(source,target.growth),key=careSiteKey(site);
      const previous=entries.find(e=>e.key===key),old=previous?.revision===revision?previous:null;
      const m=target.metrics??target.readings??null,root=source.organRoot;
      // Only field organ meshes have immutable local geometry. Reuse their
      // measurements when the specimen, world transform and eye still match.
      const cached=!old&&root&&recentMeasurements.find(r=>r.root===root&&r.revision===revision&&
        r.item.limitRadius===source.limitRadius&&r.item.root.equals(source.root)&&r.matrix.equals(root.matrixWorld)&&r.eye.equals(camera.position));
      const item=old??(cached?{...cached.item,soilRoot:source.soilRoot??source.root,soilHeight:source.soilHeight,soilMesh:source.soilMesh}:
        measureCarePlant(source,site,m,camera.position));
      if(item&&root&&!old&&!cached){
        recentMeasurements.unshift({root,revision,matrix:root.matrixWorld.clone(),eye:camera.position.clone(),item});
        if(recentMeasurements.length>2)recentMeasurements.pop();
      }
      if(item&&!old&&site.kind==='bed'&&previous?.sampleAt)item.sampleAt=previous.sampleAt.clone();
      const soilKey=old?.soilKey??(site.kind==='graft'?resolveCareSite(ctx,site)?.soilKey:key)??key;
      return item?{...item,soilKey,careRow:target,metrics:m,revision,layers:target.layers??careSoilLayers({address:site}),growth:target.growth,development:target.development,infiltration:target.infiltration,surface:target.surface,varietyId:target.varietyId,settings:target.settings,wind:target.wind??(ctx.conditions?{bearing:careWindBearing({...target,address:site},ctx.conditions)}:null),signs:target.signs,soil:target.soil,cropId:target.cropId}:null;
    }).filter(Boolean);
  }
  function setTargets(targets,options={},opening=false){
    picker.invalidate();
    if(options.candidates)candidateKeys=new Set(options.candidates.map(c=>c.key??careSiteKey(c.site??c.address??c)));
    if(!Array.isArray(targets)||!targets.length)return false;
    onPrepare?.(targets.map(t=>t.site??t.address??t));
    const next=measure(targets);
    if(!next.length){onPrepare?.(entries.map(e=>e.site));return false;}
    const changed=entries.map(e=>e.key).join('|')!==next.map(e=>e.key).join('|');
    const geometryChanged=changed||entries.some((e,i)=>e.revision!==next[i]?.revision);
    if(changed&&workFrame){details.stopWork();workFrame=null;}
    entries=next;if(changed)onTargets?.(entries.map(e=>e.site));
    if(options.layer&&['plant','leaf','soil','air'].includes(options.layer))layer=options.layer;
    if(options.viewport)stageRect=options.viewport;
    if(located&&!entries.some(e=>e.key===located))located=null;
    frame=workFrame?.frame??(scoped?scopeFrame():survey());
    if(opening||changed){view.zoom=1;if(scoped)fitScope();}
    if(opening){
      const v=camera.position.clone().sub(frame.center);
      view.yaw=v.x*v.x+v.z*v.z>.01?Math.atan2(v.x,v.z):.45;
      view.pitch=clamp(Math.atan2(v.y,Math.hypot(v.x,v.z)),.37,.96);
      entryYaw=view.yaw;entryPitch=view.pitch;framed=Boolean(options.startAtCore);
      // Returning to a marked core will frame the soil in the open inspector.
      if(!framed)Object.assign(view,careOpeningView(entries,frame,view,area(),stageRect,camera.fov,context,ground,clearance));
      frame=survey();
    }
    decorate();
    if(opening||changed)transition(!reducedMotion());
    else if(geometryChanged){to=target();if(t>=1)transition(false);}
    return true;
  }
  function finish(){
    if(!saved)return;
    writeCarePose(camera,saved,saved,1,area());
    camera.near=oldNear;camera.updateProjectionMatrix();
    camera.userData.gardenPhotoFocus=null;camera.userData.plantFocusDistance=0;
    avatar.visible=oldVisible;returning=false;active=false;saved=null;entries=[];stageRect=null;
    toggle(false);
  }
  function close(instant=false){
    if(!active&&!returning)return;
    groundObserver=null;
    northObserver=null;workFrame=null;active=false;returning=true;onTargets?.([]);onPreview?.(null);onWindow?.(null,camera);scopeMarks?.dispose();scopeMarks=null;scoped=false;camera.userData.careSurvey=false;readingMarks?.dispose();readingMarks=null;canopyWindow.set(null);silhouettes.clear();onPrepare?.([]);camera.userData.careInspection=false;camera.userData.careContact=false;details?.dispose();details=null;
    from=takeCarePose(camera);to=saved;t=0;transitionStart=performance.now();
    if(instant||reducedMotion())finish();
  }
  function orbit(yaw,pitch){
    if(!active||!Number.isFinite(yaw)||!Number.isFinite(pitch))return false;
    restoreInspection();framed=true;view.yaw+=yaw;view.pitch=clamp(view.pitch+pitch,.12,1.38);
    if(shownLayer()==='soil')frame=survey();
    details.orient(view.yaw);transition(false);return true;
  }
  function frameStep(dt){
    if(!active&&!returning)return false;
    const duration=returning?.43:.54,moving=t<1;
    t=reducedMotion()?1:Math.min(1,Math.max(t+dt/duration,(performance.now()-transitionStart)/(duration*1000)));
    if(active&&shownLayer()==='leaf'){
      const leaf=careMetricLeaf(focused()[0],metric);
      if(leaf?.follow){
        leaf.follow(leafAt,leafNormal);
        // Keep optical zoom and the user's orbit. Only the minute translation
        // of the chosen lamina is carried into the settled optical axis.
        leafNormal.subVectors(leafAt,frame.center);for(const box of frame.boxes)box.translate(leafNormal);
        frame.center.copy(leafAt);to.eye.add(leafNormal.subVectors(leafAt,to.center));to.center.copy(leafAt);
      }
    }
    writeCarePose(camera,from,to,t,area());
    if(returning){if(t>=1)finish();return true;}
    updateNorth();
    camera.userData.careContact=entries.length===1&&!scoped&&(shownLayer()==='leaf'||!!workFrame);
    camera.userData.careInspection=true;camera.userData.gardenPhotoFocus=frame.center;
    camera.userData.plantFocusDistance=camera.position.distanceTo(frame.center);
    onWindow?.(details.soilBox,camera);
    if(details.soilBox&&focused()[0]?.site.kind==='bed')canopyWindow.frame(details.soilBox,camera,details.coreOutline);
    details.tick(Math.min(dt,.18),reducedMotion(),camera);
    if(workFrame&&!details.pouring)restoreInspection(false);
    readingMarks?.frame(camera,area(),stageRect);scopeMarks?.frame(camera,area().height);
    if(groundObserver&&shownLayer()==='ground'&&(moving||groundViewChanged))groundObserver();
    groundViewChanged=false;
    return true;
  }
  function hit(x,y,withGround=active){
    if(!Number.isFinite(x)||!Number.isFinite(y))return null;
    const r=area();
    uv.set((x-r.left)*2/Math.max(1,r.width)-1,1-(y-r.top)*2/Math.max(1,r.height));
    camera.updateMatrixWorld();raycaster.setFromCamera(uv,camera);
    raycaster.near=camera.near/Math.max(.1,raycaster.ray.direction.dot(camera.getWorldDirection(point)));
    let best=active?details.hit(raycaster):null;
    const crop=picker.rayHit(raycaster.ray);
    if(crop&&(!best||crop.distance<best.distance)&&!(best?.part==='soil'&&canopyWindow.cleared(careSiteKey(crop.site),raycaster.ray,crop.point)))best=crop;
    if(withGround)for(const entry of entries){
      const site=entry.site;
      const root=entry.soilRoot;
      if(entry.soilMesh){
        soilHits.length=0;
        const surface=raycaster.intersectObject(entry.soilMesh,false,soilHits)[0];
        if(!surface)continue;
        point.copy(surface.point);
      }else{
        plane.setFromNormalAndCoplanarPoint(up,root);
        if(!raycaster.ray.intersectPlane(plane,point))continue;
        if(entry.soilHeight){
          const y=entry.soilHeight(point.x,point.z);
          if(!Number.isFinite(y))continue;
          plane.constant=-y;
          if(!raycaster.ray.intersectPlane(plane,point)||!Number.isFinite(entry.soilHeight(point.x,point.z)))continue;
        }
      }
      const wide=shownLayer()==='ground'&&site.kind==='bed'&&(!located||entry.key===located),offset=wide?bedGroundOffset(root,point):null;
      if(wide ? !offset : Math.hypot(root.x-point.x,root.z-point.z)>careRootPatch(entry))continue;
      if(blocked?.(raycaster.ray,point,site))continue;
      const distance=camera.position.distanceTo(point);
      if(!best||distance<best.distance)best={site,part:'soil',point:point.clone(),distance,depth:0,soilLayer:'surface',soilFace:'ground',coreOffsetMm:offset};
    }
    if(!best)return null;
    const {site,part,point:p}=best;
    return {site,part,point:{x:p.x,y:p.y,z:p.z},...(best.coreOffsetMm?{coreOffsetMm:best.coreOffsetMm}:{}),...(best.organ?{organ:best.organ}:{}),...(best.mark?{mark:best.mark}:{}),...(best.soilLayer?{depth:best.depth,soilLayer:best.soilLayer,depthCm:best.depthCm??0,soilFace:best.soilFace??'sample'}:{})};
  }
  function hitCoreDepth(site,cm){
    const key=careSiteKey(site),r=area(),stage=careFrameRect(r,stageRect);
    for(const u of [.07,-.25,.28,-.54,.56,-.77,.78]){
      const point=details.corePoint(key,cm,u);if(!point)continue;
      const q=point.clone().project(camera);
      const x=(q.x+1)*r.width*.5,y=(1-q.y)*r.height*.5;
      if(q.z< -1||q.z>1||x<stage.x||y<stage.y||x>stage.x+stage.width||y>stage.y+stage.height)continue;
      const actual=hit(r.left+x,r.top+y,true);
      if(actual?.soilFace==='sample'&&careSiteKey(actual.site)===key&&Math.abs(actual.depthCm-cm)<.004&&
        !blocked?.(raycaster.ray,point,site))return actual;
    }
    return null;
  }
  return {
    get active(){return active;},get rendering(){return active||returning;},get center(){return frame?.center;},get sites(){return entries.map(e=>e.site);},
    open(targets,options){
      if(returning)finish();marks?.dispose();marks=null;
      if(active)return setTargets(targets,options);
      saved=takeCarePose(camera);oldNear=camera.near;oldVisible=avatar.visible;layer='plant';soilDepth=undefined;scoped=false;located=null;candidateKeys=new Set();stageRect=null;
      details=createCareSceneDetails(visibleScene(),light(),avatar);readingMarks=createCareReadingMarks(visibleScene());metric='moisture';
      if(!setTargets(targets,options,true)){readingMarks.dispose();readingMarks=null;details.dispose();details=null;saved=null;return false;}
      active=true;avatar.visible=false;camera.near=.018;camera.updateProjectionMatrix();toggle(true);
      if(reducedMotion())frameStep(0);return true;
    },
    update(targets,options){return active&&setTargets(targets,options);},
    close,orbit,hit,
    followWalkingCamera(dt){
      if(!returning)return;
      // Blend toward the walking camera's current pose while its input and
      // collisions run, even when a tap ends before this return completes.
      saved.eye.copy(camera.position);saved.quaternion.copy(camera.quaternion);
      frameStep(dt);
    },
    drawWithFill(draw){
      try{return details?details.drawWithFill(draw):draw();}finally{silhouettes.afterDraw();canopyWindow.afterDraw();}
    },
    northIndicator(observer){northObserver=observer;lastNorth=undefined;if(active)updateNorth();},
    watchGroundView(observer){groundObserver=observer;groundViewChanged=true;},
    coreOffset(site){return active&&shownLayer()==='soil'?details.coreOffset(careSiteKey(site)):null;},
    coreHit(site,cm){
      if(!active||workFrame||shownLayer()!=='soil'||!Number.isFinite(cm))return null;
      const row=focused().find(entry=>entry.key===careSiteKey(site));
      const maxDepth=row?.layers.at(-1)?.depth[1];
      if(!Number.isFinite(maxDepth)||cm<0||cm>maxDepth)return null;
      const contact=hitCoreDepth(site,cm);
      if(contact||t>=1)return contact;
      // The depth button can be pressed while the camera is still travelling.
      // Finish that move and test visibility from the intended viewpoint.
      t=1;frameStep(0);
      return hitCoreDepth(site,cm);
    },
    scope(enabled){
      if(!active)return false;
      if(scoped===!!enabled)return true;
      restoreInspection();scoped=!!enabled;located=null;camera.userData.careSurvey=scoped;layer='plant';soilDepth=undefined;view.zoom=1;
      if(scoped){frame=scopeFrame();fitScope();framed=!!stageRect;}
      else {
        scopeMarks?.dispose();scopeMarks=null;scopeEntries=[];frame=careSurveyBounds(entries,'plant');
        Object.assign(view,careOpeningView(entries,frame,view,area(),stageRect,camera.fov,context,ground,clearance));
      }
      canopyWindow.set(null);silhouettes.sync(entries,'plant');details.set(entries,'plant',view.yaw);transition(!reducedMotion());return true;
    },
    sitesInRect(rect){return picker.inRect(rect,active?stageRect:null);},
    markGroup(sites){
      if(!Array.isArray(sites)||!sites.length){marks?.dispose();marks=null;return;}
      marks??=createCareGroupMarks(visibleScene());marks.set(sites,picker.refresh());marks.frame(camera,area().height);
    },
    marksFrame(){marks?.frame(camera,area().height);},
    resetScene(){marks?.dispose();marks=null;picker.clear();recentMeasurements.length=0;},
    toolPreview(cmd){
      if(!active)return false;
      if(workFrame&&(cmd?.phase==='press'||cmd?.phase==='read'))restoreInspection();
      const structure=onPreview?.(cmd);
      if(structure&&!cmd.hit?.point){details.toolPreview(null,null,camera);return true;}
      const key=careSiteKey(cmd?.hit?.site);
      let item=entries.find(e=>e.key===key);
      if(!item&&key&&cmd?.actionId==='measure'){
        const near=picker.refresh().find(c=>c.info.key===key);
        if(near)item={site:near.info.address,key,root:near.source.root,soilRoot:near.source.soilRoot??near.source.root,wind:context().conditions?{bearing:careWindBearing(near.info,context().conditions)}:null,radius:Math.max(.03,near.bounds.getSize(new Vector3()).length()*.26)};
      }
      if(cmd?.waterSpot&&item&&cmd.hit)cmd={...cmd,hit:{site:item.site,waterSpot:cmd.waterSpot}};
      const canvasRect=area();
      details.toolPreview(cmd,item,camera,{canvas:canvasRect,stage:careFrameRect(canvasRect,stageRect)});return true;
    },
    pick(x,y){return hit(x,y)?.site??null;},
    nearest(){
      const ctx=context(),p=avatar.position;
      let best=3.2,result=null;
      for(const info of presentCareSites(ctx)){
        const distance=Math.hypot(info.position.x-p.x,info.position.z-p.z);
        if(distance>=best||!carePlantSource(ctx,info.address))continue;
        best=distance;result=info.address;
      }
      return result;
    },
    metric(id){
      if(!active)return false;
      const old=metric;metric=id;readingMarks?.set(entries,metric,located);
      if(shownLayer()==='leaf'&&old!==id&&(['pests','disease'].includes(old)||['pests','disease'].includes(id))){
        frame=survey();transition(!reducedMotion());
      }
      return true;
    },
    locate(site,id){
      if(!active)return false;
      restoreInspection();
      const key=careSiteKey(site);
      if(!site){located=null;if(id)metric=id;layer='plant';soilDepth=undefined;view.zoom=1;frame=survey();decorate();transition(!reducedMotion());return true;}
      if(!entries.some(e=>e.key===key))return false;
      if(scoped){scopeMarks?.dispose();scopeMarks=null;scoped=false;camera.userData.careSurvey=false;}
      located=key;if(id)metric=id;layer='plant';soilDepth=undefined;view.zoom=1;frame=survey();
      decorate();transition(!reducedMotion());return true;
    },
    focus(value,spot){
      if(!active||!['plant','leaf','soil','air','ground'].includes(value))return false;
      if(value==='ground'&&(focused().length!==1||focused()[0].site.kind!=='bed'))return false;
      restoreInspection();const entry=focused()[0],maxCm=entry?.layers?.at(-1)?.depth[1];
      const depth=Number.isFinite(spot?.depthCm)&&maxCm?clamp(spot.depthCm/maxCm,0,1):
        Number.isFinite(spot?.depth)?clamp(spot.depth,0,1):soilDepthOf(typeof spot==='string'?spot:spot?.soilLayer,entry?.layers);
      const p=spot?.point;let moved=false;
      if(value==='soil'&&(spot?.coreOffsetMm||spot?.coreSide)){
        // Named points stay in the soil as the canopy grows or a successor is planted.
        const offset=spot.coreOffsetMm??BED_SURFACE_POINTS[fixedBedSide[spot.coreSide]];
        if(entry.site.kind!=='bed'||!validBedOffset(offset))return false;
        const root=entry.soilRoot,x=root.x+offset.x/1000,z=root.z+offset.z/1000;
        const y=entry.soilHeight?entry.soilHeight(x,z):root.y;
        if(!Number.isFinite(y))return false;
        const at=new Vector3(x,y,z);moved=!entry.sampleAt||entry.sampleAt.distanceToSquared(at)>1e-12;entry.sampleAt=at;
      }else if(value==='soil'&&p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z)){
        const root=entry.soilRoot,y=entry.soilHeight?entry.soilHeight(p.x,p.z):root.y;
        if(Number.isFinite(y)&&Math.abs(y-p.y)<.025&&Math.hypot(p.x-root.x,p.z-root.z)<=careRootPatch(entry)){
          const at=new Vector3(p.x,y,p.z);moved=!entry.sampleAt||entry.sampleAt.distanceToSquared(at)>1e-6;entry.sampleAt=at;
        }
      }
      const reset=value==='ground'||value==='plant'&&(located||view.zoom!==1);
      if(layer===value&&soilDepth===depth&&!reset&&!moved)return true;
      if(value==='plant')located=null;
      const was=shownLayer(),previousDepth=soilDepth;layer=value;soilDepth=value==='soil'?depth:undefined;view.zoom=1;
      if(value==='ground')view.pitch=Math.max(.90,view.pitch);
      if(shownLayer()==='soil'&&(was!=='soil'||previousDepth!==soilDepth||moved)){
        const first=focused()[0];
        if(was!=='soil'){delete first.sampleYaw;delete first.sampleReach;}
        Object.assign(view,careSoilView(first,view,area(),stageRect,camera.fov,context,ground,clearance,survey));
        if(was!=='soil')first.sampleYaw=view.yaw;
        if(first.site.kind==='bed'&&!first.sampleAt)first.sampleAt=careSoilSample(first,view.yaw).base;
      }
      if(shownLayer()==='leaf'&&was!=='leaf'){
        Object.assign(view,careLeafView(focused()[0],view,area(),stageRect,camera.fov,context,ground,clearance,survey));
      }
      frame=survey();decorate();transition(!reducedMotion());return true;
    },
    zoom(factor,openOrganDetail){
      if(!active||!Number.isFinite(factor)||factor<=0)return false;
      const next=view.zoom*factor;
      if(next<.35&&factor<1&&!workFrame&&!scoped&&focused().length===1&&['plant','leaf'].includes(shownLayer())&&openOrganDetail?.())return true;
      restoreInspection();view.zoom=clamp(next,.35,2.5);transition(false);return true;
    },
    viewport(rect){
      if(!active)return false;
      if(stageRect&&rect&&['left','top','width','height'].every(k=>Math.abs(stageRect[k]-rect[k])<.5))return true;
      const before=stageRect??area();
      stageRect=rect?{left:rect.left,top:rect.top,width:rect.width,height:rect.height}:null;
      if(!workFrame&&shownLayer()==='soil'&&rect&&Math.abs(Math.log((before.width/before.height)/(rect.width/rect.height)))>.20){
        Object.assign(view,careSoilView(focused()[0],view,area(),stageRect,camera.fov,context,ground,clearance,survey));
        frame=survey();details.orient(view.yaw);
      }
      if(scoped&&(!framed||rect&&Math.abs(Math.log((before.width/before.height)/(rect.width/rect.height)))>.14)){
        fitScope();framed=true;
      }else if(!scoped&&!framed&&layer==='plant'){
        framed=true;const origin={...view,yaw:entryYaw,pitch:entryPitch};
        Object.assign(view,careOpeningView(entries,frame,origin,area(),stageRect,camera.fov,context,ground,clearance));
        details.orient(view.yaw);
      }
      transition(t<1&&!reducedMotion());return true;
    },
    resized(){if(active)transition(false);},step:frameStep,
    feedback(action,amount,at,treated){
      if(!active)return false;
      onPreview?.(null);
      const key=careSiteKey(at?.site);
      const order=Array.isArray(treated)?treated.map(careSiteKey):[key??entries[0]?.key];
      const route=order.map(id=>entries.find(e=>e.key===id)).filter(Boolean);
      if(!route.length)return false;
      const tapped=route.findIndex(e=>e.key===key);
      if(tapped>0)route.unshift(route.splice(tapped,1)[0]);
      if(action!=='removePests'&&action!=='pruneSick'){
        // The trunk and its graft share one physical root, soil and equipment.
        // Start at the tapped side so a local ground gesture keeps its point.
        const ground=new Set();
        for(let i=0;i<route.length;){
          if(ground.has(route[i].soilKey))route.splice(i,1);
          else{ground.add(route[i].soilKey);i++;}
        }
      }
      // A gap due to the treatment filter can separate two treated plants.
      // Visit the nearest remaining one without treating the plant in between.
      for(let i=1;i<route.length-1;i++){
        let nearest=i;
        for(let j=i+1;j<route.length;j++)if(route[i-1].root.distanceToSquared(route[j].root)<route[i-1].root.distanceToSquared(route[nearest].root))nearest=j;
        [route[i],route[nearest]]=[route[nearest],route[i]];
      }
      const hit=route[0].key===key?at:null;
      restoreInspection();
      const canFrame=careCanTool(action)&&route.length===1&&shownLayer()==='soil';
      if(canFrame&&reducedMotion()){
        // The freshly updated physical core already shows the water state.
        // Keep the reader's exact depth, optical scale and inspection angle.
        details.stopWork();details.toolPreview(null,null,camera);return true;
      }
      const shot=canFrame?planWateringShot(route[0],hit,view,area(),stageRect,camera,ground,clearance,context()):null;
      details.feedback(action,clamp(Number.isFinite(amount)?amount:.5,0,1),route[0],hit,route.slice(1),camera,shot);
      if(shot){
        workFrame=shot;frame=shot.frame;details.showCore(false);
        canopyWindow.set(null);silhouettes.sync(focused(),'plant');transition(!reducedMotion());
      }
      return true;
    }
  };
}
