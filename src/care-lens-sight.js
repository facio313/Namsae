import {MathUtils,Ray,Vector3} from 'three';
import {carePlantSource,careFixturePart,careSourceBounds,careSurfaceHit,prepareCareSight,presentCareSites} from './care-lens-specimen.js';
import {careCameraPose,careFrameRect} from './care-lens-framing.js';
import {careSoilSample} from './care-lens-anchors.js';
import {careSiteKey} from './care-sites.js';

const clamp=MathUtils.clamp,ray=new Ray(),guardRay=new Ray(),hit=new Vector3(),eyeOffset=new Vector3();
function neighbouringCanopies(ctx,selected,center){
  const boxes=[];
  for(const row of presentCareSites(ctx)){
    if(selected.has(row.key)||Math.hypot(row.position.x-center.x,row.position.z-center.z)>5.5)continue;
    const source=carePlantSource(ctx,row.address);
    if(!source)continue;
    const box=careSourceBounds(source);
    // Bound the dense middle of the canopy. Light can still pass between
    // the last projecting leaflets or between widely spaced orchard branches.
    if(box.isEmpty())continue;
    const size=box.getSize(new Vector3());box.expandByVector(size.multiplyScalar(-.11));
    boxes.push(box);
  }
  return boxes;
}
function sightPoints(entries){
  const points=[];
  for(const e of entries){
    const center=e.bounds.getCenter(new Vector3()),height=e.bounds.max.y-e.bounds.min.y;
    points.push(center,e.root.clone().add(new Vector3(0,height*.15,0)),e.leaf.point);
    if(e.site?.kind==='graft'){
      points.push(e.root);
      const leaves=e.leaves??[],count=Math.min(6,leaves.length);
      for(let i=0;i<count;i++)points.push(leaves[Math.floor(i*leaves.length/count)].point);
    }
    const samples=e.outline??[];
    for(let i=1;i<5&&samples.length;i++)points.push(samples[Math.floor(samples.length*i/5)]);
  }
  return points;
}

// A changing drawer specimen or an orbit can bring the eye behind the
// display cabinet. Read the actual boards from the seedling outwards and
// keep the camera and the near plane on the working side of the first one.
export function clearCareFixtures(pose,fixtures){
  if(!fixtures?.length)return pose;
  const {center,eye,distance}=pose;
  ray.set(center,eyeOffset.subVectors(eye,center).normalize());
  let allowed=distance;
  for(const fixture of fixtures){
    const contact=careSurfaceHit(ray,{root:center,parts:[careFixturePart(fixture)]},.003);
    if(contact)allowed=Math.min(allowed,Math.max(.038,contact.distance-.035));
  }
  if(allowed<distance){
    pose.eye.copy(center).addScaledVector(ray.direction,allowed);
    pose.zoom*=allowed/distance;pose.distance=allowed;
  }
  return pose;
}

// Choose once on entry. Ordinary orbit never snaps the lens away from the
// gardener's chosen angle, even while water or health values update.
export function careOpeningView(entries,frame,view,canvas,openRect,fov,context,ground,clearance,peers=[]){
  const ctx=context(),stage=careFrameRect(canvas,openRect),center=frame.center;
  const selected=new Set(entries.map(e=>e.key)),hosts=[];
  for(const e of entries){
    if(e.site?.kind!=='graft')continue;
    const site={...e.site,kind:'tree'},key=careSiteKey(site);if(selected.has(key))continue;
    const stock=carePlantSource(ctx,site);if(stock){hosts.push({stock,union:e.root});selected.add(key);}
  }
  const neighbours=neighbouringCanopies(ctx,selected,center),points=sightPoints(entries);
  const supports=new Set(ctx.trellisObjects?.filter(o=>Math.hypot(o.position.x-center.x,o.position.z-center.z)<4.2)),fixtures=new Set();
  for(const e of entries)for(const fixture of ctx.room?.careFixtures?.(e.site)??[])fixtures.add(fixture);
  const training=[...supports,...fixtures].map(object=>({root:center,parts:[careFixturePart(object)],workingRoom:fixtures.has(object)}));
  const interior=ctx.room&&!ctx.room.outdoors,wide=Math.max(entries.length,peers.length)>1;
  const canopyPoints=[center];
  if(peers.length){
    canopyPoints.push(entries[0].leaf.point);
    for(const i of [0,peers.length-1])canopyPoints.push(peers[i].bounds.getCenter(new Vector3()));
  }
  let best=Infinity,picked=null;
  const firstPitch=clamp(view.pitch,interior?.43:.46,wide?.85:.70);
  for(const turn of [0,.52,-.52,1.05,-1.05,1.58,-1.58,2.10,-2.10,2.64,-2.64,Math.PI]){
    const yaw=view.yaw+turn;
    for(const pitch of (wide?[firstPitch,.95,1.13,1.28]:[firstPitch,.83,1.04])){
      // Occlusion and clearance can only add to the angular penalty.
      let score=Math.abs(turn)*.037+Math.abs(firstPitch-pitch)*.23;
      if(score>=best)continue;
      const p=careCameraPose(frame,{yaw,pitch,zoom:1},stage,canvas,fov,ground);
      const reach=p.eye.distanceTo(center),free=clearance?.(center,p.eye)??reach;
      score+=(1-clamp(free/Math.max(.04,reach),0,1))*2.9;
      if(score>=best)continue;
      if(ctx.scenicSight){
        let cover=0;for(const at of canopyPoints)cover=Math.max(cover,ctx.scenicSight(p.eye,at));
        score+=cover*3.7;if(score>=best)continue;
      }
      if(ctx.sunDirection){eyeOffset.subVectors(p.eye,center).normalize();
        score+=Math.max(0,-eyeOffset.dot(ctx.sunDirection))*.065;}
      for(const sample of points){
        ray.set(p.eye,eyeOffset.subVectors(sample,p.eye).normalize());
        const distance=p.eye.distanceTo(sample);
        let blocked=ctx.gearBlock?.(ray,sample)?1.17:0;
        // A scion grows inside the host canopy. Looking through the central
        // trunk can hide the tied union even when its fruit is in plain view.
        for(const {stock,union} of hosts){
          const near=careSurfaceHit(ray,stock)?.distance,atUnion=sample===union;
          const margin=atUnion ? .10 : .014;
          if(near<distance-margin)blocked=Math.max(blocked,atUnion?2.2:1.08);
        }
        for(const box of neighbours){
          const at=ray.intersectBox(box,hit);if(!at)continue;
          const d=at.distanceTo(p.eye);
          if(d<distance-.04)blocked=Math.max(blocked,.92);
          else if(d<distance+1.5)blocked=Math.max(blocked,.12);
        }
        if(blocked<1.14)for(const object of training){
          // A small refit from a swaying seedling or a moving phone panel
          // must not put the eye just behind a cabinet back or reed slat.
          const reserve=object.workingRoom?Math.min(.085,distance*.15):0;
          if(reserve){guardRay.copy(ray);guardRay.origin.addScaledVector(ray.direction,-reserve);}
          const z=careSurfaceHit(reserve?guardRay:ray,object)?.distance;
          if(z!=null&&z<distance+reserve-.02){blocked=1.14;break;}
        }
        score+=blocked/points.length;
        if(score>=best)break;
      }
      if(score<best){best=score;picked={yaw,pitch};}
    }
  }
  return picked??view;
}

export function careSoilView(entry,view,canvas,openRect,fov,context,ground,clearance,frameFor){
  const ctx=context(),stage=careFrameRect(canvas,openRect);
  const all=[],fixedBed=entry.site.kind==='bed';
  const nearbyFrame=fixedBed&&(ctx.trellisObjects??[]).some(o=>Math.hypot(o.position.x-entry.root.x,o.position.z-entry.root.z)<4.2);
  function add(source){if(source)all.push({source:entry.site.kind==='bed'?prepareCareSight(source):source,box:careSourceBounds(source)});}
  for(const row of presentCareSites(ctx)){
    const d=Math.hypot(row.position.x-entry.root.x,row.position.z-entry.root.z);
    // The selected plant parts at this opening are already parted by the
    // soil window. Neighbouring leaves and solid gardening fixtures still count.
    if(d>3.3||fixedBed&&row.key===entry.key)continue;
    const source=carePlantSource(ctx,row.address);
    add(source);
    // A close lens can switch a rice hill to the detailed leaf mesh after
    // the approach has started. Preserve the opening in both canopy shapes.
    if(row.address.kind==='rice'&&d<1.6){
      const fine=carePlantSource(ctx,row.address,true);
      if(fine&&fine.parts[0].mesh!==source?.parts[0].mesh)add(fine);
    }
  }
  for(const mesh of ctx.trellisObjects??[]){
    if(Math.hypot(mesh.position.x-entry.root.x,mesh.position.z-entry.root.z)<4.2)add({root:entry.root,parts:[{mesh}]});
  }
  // This plaque also blocks the final probe ray. Include its visible face,
  // backing and stake at their actual painted width when choosing the soil view.
  const sign=fixedBed?ctx.bedSigns?.[entry.site.bed]:null;
  if(sign){
    const parts=[];
    sign.traverseVisible(mesh=>{if(mesh.isMesh)parts.push({mesh});});
    if(parts.length)add({root:entry.root,parts});
  }
  for(const fixture of ctx.room?.careFixtures?.(entry.site)??[])add({root:entry.root,parts:[careFixturePart(fixture)]});
  let best=Infinity,choice={yaw:view.yaw,pitch:.40};
  const across=entry.sampleAt?[undefined]:Number.isFinite(entry.sampleYaw)?[entry.sampleReach]:entry.site.kind==='rice'?[undefined,.40,.29]:[undefined];
  const broadTurns=[0,.60,-.60,1.20,-1.20,1.82,-1.82,2.46,-2.46,Math.PI];
  const between=[.30,-.30,.90,-.90,Math.PI/2,-Math.PI/2,2.14,-2.14,2.80,-2.80];
  for(const reach of across){
    entry.sampleReach=reach;
    // A specific spot can lie between a trellis and a hanging fruit. Check
    // the gaps between the broad approaches only if part of the core is hidden.
    const refine=entry.site.kind==='bed'&&entry.sampleAt;
    const turns=refine?[...broadTurns,...between]:broadTurns;
    for(const [index,turn] of turns.entries()){
      const fine=index>=broadTurns.length;
      if(fine&&best<(nearbyFrame ? .012 : .036))break;
      const yaw=view.yaw+turn,frame=frameFor(yaw),sample=careSoilSample(entry,yaw);
      const side=new Vector3(Math.cos(yaw),0,-Math.sin(yaw)),front=new Vector3(Math.sin(yaw),0,Math.cos(yaw));
      // Sample the actual exposed fracture across its width and height. The
      // camera may be aimed at only one depth while other strata stay visible.
      const probes=[];
      // The flax net and its upright poles can fit between two probes.
      // Test halfway across the central gaps when a bed has a training frame.
      const acrossFace=nearbyFrame?[0,-.035,.035,-.07,.07,-.105,.105,-.14,.14,-.175,.175,-.21,.21]:[0,-.14,.14,-.07,.07,-.21,.21];
      for(const x of acrossFace)for(const y of [.46,.70,.24,.80,.10]){
        const at=sample.base.clone().addScaledVector(side,x*sample.size).addScaledVector(front,.031*sample.size);
        at.y+=y*sample.size;probes.push(at);
      }
      for(const pitch of (fine?[.24,.39,.58,.86]:[.39,.56,.74])){
        const pose=careCameraPose(frame,{yaw,pitch,zoom:1},stage,canvas,fov,ground,clearance),distance=pose.eye.distanceTo(frame.center);
        let score=Math.abs(turn)*.003+Math.abs(pitch-.43)*.035+(reach===undefined?0:.001);
        const free=clearance?.(frame.center,pose.eye)??distance;score+=1.7*Math.max(0,1-free/distance);
        if(score>=best)continue;
        const near=all.filter(({box})=>box.distanceToPoint(sample.center)<distance+sample.size);
        for(const at of probes){
          ray.set(pose.eye,eyeOffset.subVectors(at,pose.eye).normalize());const range=at.distanceTo(pose.eye);
          if(ctx.gearBlock?.(ray,at)||near.some(o=>ray.intersectsBox(o.box)&&(careSurfaceHit(ray,o.source,.017)?.distance??Infinity)<range-.008))score+=1/probes.length;
          if(score>=best)break;
        }
        if(score<best){best=score;choice={yaw,pitch,sampleReach:reach};}
      }
    }
  }
  entry.sampleReach=choice.sampleReach;return {yaw:choice.yaw,pitch:choice.pitch};
}

// Find a reachable leaf surface, including its own overlapping foliage. The
// camera keeps this one triangle while it moves in the breeze.
export function careLeafView(entry,view,canvas,openRect,fov,context,ground,clearance,frameFor){
  const ctx=context(),stage=careFrameRect(canvas,openRect),sources=[];
  const reach=Math.max(.63,entry.radius*1.48);
  const add=(source,near=false)=>{if(source){const box=careSourceBounds(source);if(!near||box.distanceToPoint(entry.root)<reach)sources.push({source,box});}};
  add({root:entry.root,parts:entry.parts,limitRadius:entry.limitRadius});
  for(const row of presentCareSites(ctx)){
    if(row.key!==entry.key&&Math.hypot(row.position.x-entry.root.x,row.position.z-entry.root.z)<reach+3)
      add(carePlantSource(ctx,row.address),true);
  }
  for(const mesh of ctx.trellisObjects??[])if(Math.hypot(mesh.position.x-entry.root.x,mesh.position.z-entry.root.z)<reach+2.25)add({root:entry.root,parts:[{mesh}]});
  for(const fixture of ctx.room?.careFixtures?.(entry.site)??[])add({root:entry.root,parts:[careFixturePart(fixture)]});
  const original=entry.leaf,leaves=entry.leaves??[],candidates=[];
  for(const leaf of leaves){
    if(candidates.some(l=>l.point.distanceToSquared(leaf.point)<Math.max(.000006,(leaf.clearRadius??.003)**2)))continue;
    candidates.push(leaf);if(candidates.length===18)break;
  }
  if(!candidates.length)return view;
  const at=new Vector3(),n=new Vector3(),direction=new Vector3(),front=new Vector3();
  const h=Math.cos(view.pitch);front.set(Math.sin(view.yaw)*h,Math.sin(view.pitch),Math.cos(view.yaw)*h);
  let best=Infinity,selected=original,aim=view;
  for(const [i,leaf] of candidates.entries()){
    at.copy(leaf.point);n.copy(leaf.normal);leaf.follow?.(at,n);
    entry.leaf={...leaf,point:at};const frame=frameFor();
    for(const blend of [.15,.65,1]){
      direction.copy(front).lerp(n,blend).normalize();
      const yaw=Math.atan2(direction.x,direction.z),pitch=clamp(Math.asin(clamp(direction.y,-1,1)),.18,1.26);
      const pose=careCameraPose(frame,{yaw,pitch,zoom:1},stage,canvas,fov,ground,clearance);
      ray.set(pose.eye,eyeOffset.subVectors(at,pose.eye).normalize());
      const distance=pose.eye.distanceTo(at),facing=-n.dot(ray.direction);
      const clear=clearance?.(at,pose.eye)??distance;
      let score=Math.max(0,1-clear/distance)*2+(1-Math.max(0,facing))*.21+(1-direction.dot(front))*.048+i*.003;
      if(score>=best)continue;
      const margin=Math.max(.0006,Math.min(.003,(leaf.clearRadius??.002)*.22));
      if(ctx.gearBlock?.(ray,at)||sources.some(o=>ray.intersectsBox(o.box)&&(careSurfaceHit(ray,o.source,.016)?.distance??Infinity)<distance-margin))score+=1;
      if(score<best){best=score;selected=leaf;aim={yaw,pitch};}
    }
  }
  entry.leaf=selected;return aim;
}
