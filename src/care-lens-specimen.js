import {Box3,MathUtils,Matrix3,Matrix4,Ray,Vector3} from 'three';
import {careAddress,careSiteKey,resolveCareSite} from './care-sites.js';
import {MIST_BEDS} from './mist-layout.js';
import {ISLAND_PITS} from './island-layout.js';
import {PADDY_PLOTS,PADDY_MUD_TOP,RICE_BANK_HILL,RICE_HILLS} from './rice-paddy-layout.js';
import {WINGS} from './conservatory-layout.js';
import {BORDER_CROWNS} from './border-layout.js';
import {coverPlantCount} from './cover-layout.js';
import {meshContact} from './terrain-contact.js';
import {cropBreezePose,orchardBreezePose} from './botanical-breeze.js';

const point=()=>new Vector3();
const identity=new Matrix4();
const leafTiles=new Set([1,2,3,4,5,6,12,13,22,23,27]);
const ids=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
export function presentCareSites(ctx){
  const {region:regionId,room,trip}=ctx;
  if(trip||!regionId)return [];
  const slots=(kind,n,r=regionId)=>ids(n,slot=>({kind,regionId:r,slot}));
  let addresses;
  if(room?.kind==='cottage')addresses=[...slots('tray',3),{kind:'case',regionId}];
  else if(room?.kind==='conservatory')addresses=Object.keys(WINGS).flatMap(wing=>slots('hall',2).map(a=>({...a,wing})));
  else if(room?.kind==='island'||room?.kind==='mist')addresses=slots(room.kind,3,room.kind);
  else if(room)return [];
  else addresses=[
    ...ids(4,bed=>ids(6,cell=>({kind:'bed',regionId,bed,cell}))).flat(),
    ...ids(4,bed=>ctx.borders?.gardens?.[regionId]?.[bed]?.flowerId?ids(BORDER_CROWNS,crown=>({kind:'border',regionId,bed,crown})):[]).flat(),
    ...ids(4,bed=>{const row=ctx.cover?.gardens?.[regionId]?.[bed];
      return row?.species&&row.stage!=='stubble'?ids(coverPlantCount(row.species),tuft=>({kind:'cover',regionId,bed,tuft})):[];}).flat(),
    ...ids(4,bed=>({kind:'runner',regionId,bed,cell:ctx.runners?.gardens?.[regionId]?.[bed]?.anchorCell})),
    ...ids(3,potId=>({kind:'pot',regionId,potId})),...slots('tree',2),...slots('graft',2),
    ...(regionId==='meadow'?slots('rice',ctx.paddy?.plots?.length??0).flatMap(terrace=>ids(RICE_HILLS,hill=>({...terrace,hill}))):[])];
  return addresses.map(a=>resolveCareSite(ctx,a)).filter(Boolean);
}

function corePlant(plant){
  if(!plant)return null;
  const body=plant.isMesh?plant:plant.children.find(n=>n.isMesh);
  if(!body)return null;
  const root=plant.getWorldPosition(point());
  const pose=cropBreezePose(plant,body);return {root,parts:[{mesh:body,floor:root.y-.015,pose,poseMargin:pose ? .025 : 0}]};
}

const terraceContacts=new WeakMap();
function terraceSoil(mesh){
  let contact=terraceContacts.get(mesh);if(contact)return contact;
  const at=point(),local=meshContact(mesh.geometry,.23);
  contact={soilMesh:mesh,soilHeight(x,z){
    mesh.updateWorldMatrix(true,false);
    at.set(x,mesh.matrixWorld.elements[13],z);mesh.worldToLocal(at);
    const y=local(at.x,at.z);if(!Number.isFinite(y))return NaN;
    at.y=y;return at.applyMatrix4(mesh.matrixWorld).y;
  }};
  terraceContacts.set(mesh,contact);return contact;
}

export function carePlantSource(ctx,address,fine=false,native=false){
  const site=careAddress(address);
  if(!site||ctx.trip)return null;
  const detailed=!native&&ctx.organSource?.(site);
  if(detailed)return detailed;
  const {kind,regionId,slot}=site,{room}=ctx;
  if(room?.kind==='mist'||room?.kind==='island'){
    if(kind!==room.kind||regionId!==kind)return null;
    const bed=(kind==='mist'?MIST_BEDS:ISLAND_PITS)[slot],part=room.inspectCultivar(bed.id)?.photoPart?.();
    if(!part)return null;
    const root=part.root??part.mesh.getWorldPosition(point()),soilMesh=room.careSoilMesh?.(site);
    return {parts:[part],root,soilRoot:room.careSoilPoint?.(site)??root,...(soilMesh?terraceSoil(soilMesh):{})};
  }
  if(regionId!==ctx.region)return null;
  if(room)return room.careSpecimen?.(site)??null;
  if(kind==='border')return ctx.borderPlants?.careSpecimen(site)??null;
  if(kind==='cover')return ctx.coverView?.careSpecimen(site)??null;
  if(kind==='bed'){
    const source=corePlant(ctx.plots.get(site.bed*6+site.cell)?.mesh);
    if(source&&ctx.bedHeight)source.soilHeight=(x,z)=>ctx.bedHeight(site.bed,x,z);
    return source;
  }
  if(kind==='pot'){
    const source=corePlant(ctx.yard?.view.plantFor(site.potId));
    if(source&&ctx.yard.view.soilHeight)source.soilHeight=(x,z)=>ctx.yard.view.soilHeight(site.potId,x,z);
    return source;
  }
  if(kind==='tree'||kind==='graft'){
    const source=ctx.grove?.careSpecimen(site);
    if(!source)return null;
    for(const part of source.parts){
      if(part.kind==='leaf'||kind==='graft'){
        const pose=orchardBreezePose(part.mesh);
        if(pose){part.pose=pose;part.poseMargin=.016;}
      }
    }
    return source;
  }
  if(kind==='runner'){
    const cup=ctx.runnerCups?.photoAt(site.bed,site.cell);
    return cup?{root:cup.root,soilHeight:cup.soilHeight,parts:[{mesh:cup.mesh,range:cup.crownRange}]}:null;
  }
  if(kind==='rice'){
    const p=PADDY_PLOTS[slot],part=ctx.riceField?.inspectCultivar(p.id,site.hill??RICE_BANK_HILL)?.photoPart?.(fine);
    if(!part)return null;
    const root=part.mesh.localToWorld(point().applyMatrix4(part.instance));root.y=p.bedY+PADDY_MUD_TOP;
    return {parts:[part],root};
  }
  return null;
}

export function careFixturePart(fixture){
  return fixture.isObject3D?{mesh:fixture}:fixture;
}

function meshParts(source){
  return source.parts.flatMap(part=>{
    if(part.mesh.isMesh)return [part];
    const parts=[];part.mesh.traverseVisible(n=>{if(n.isMesh)parts.push({...part,mesh:n});});
    return parts;
  }).filter(part=>part.mesh.geometry?.attributes.position?.count);
}

function partMatrix(part,out){
  part.mesh.updateWorldMatrix(true,false);
  return out.multiplyMatrices(part.mesh.matrixWorld,part.instance??identity);
}
function localVertex(part,i,p){
  part.mesh.getVertexPosition(i,p);
  part.pose?.(i,p);
  return p;
}
function aboveRoots(source,p){
  if(!source.limitRadius)return true;
  const {root,limitRadius:r}=source;
  return (p.x-root.x)**2+(p.z-root.z)**2<=r*r&&p.y>=root.y-.016;
}
function leafVertex(part,c,i){
  if(part.kindAt)return part.kindAt(i)==='leaf';
  if(part.kind)return part.kind==='leaf';
  const g=part.mesh.geometry,uv=g.attributes.uv;
  if(uv&&(part.mesh.material?.map?.name==='잎맥과 과피'||g.attributes.cropStudyUv)){
    const tile=Math.floor(uv.getX(i)*4)+4*Math.floor(uv.getY(i)*7);
    if(tile!==0)return leafTiles.has(tile);
  }
  if(!c)return true;
  return c.getY(i)>c.getX(i)*1.055&&c.getY(i)>c.getZ(i)*1.19;
}

function isCalyx(geometry,vertex){
  return geometry.userData.calyces?.some(([start,end])=>vertex>=start&&vertex<end)??false;
}

const leafSets=new WeakMap();
function leafTriangles(part){
  const g=part.mesh.geometry,{position,color}=g.attributes,ix=g.index?.array;
  const [lo,hi]=part.range??[0,position.count],start=g.drawRange.start,end=Math.min(start+g.drawRange.count,ix?.length??position.count);
  const key=[lo,hi,part.kind??'',start,end].join('/');
  if(!leafSets.has(g))leafSets.set(g,new Map());
  const pool=leafSets.get(g);if(pool.has(key))return pool.get(key);
  if(part.kind&&part.kind!=='leaf'&&!part.kindAt)return [];
  if(part.kind==='leaf'&&!part.kindAt&&!part.range){
    const total=Math.floor((end-start)/3),count=Math.min(132,total),triangles=[];
    for(let k=0;k<count;k++){
      const j=start+3*Math.floor((k+.47)*total/count);
      triangles.push([ix?ix[j]:j,ix?ix[j+1]:j+1,ix?ix[j+2]:j+2]);
    }
    pool.set(key,triangles);return triangles;
  }
  const all=[];
  for(let j=start;j<end;j+=3){
    const a=ix?ix[j]:j,b=ix?ix[j+1]:j+1,c=ix?ix[j+2]:j+2;
    if(a<lo||a>=hi||b<lo||b>=hi||c<lo||c>=hi||!leafVertex(part,color,a))continue;
    all.push(j);
  }
  const count=Math.min(132,all.length),triangles=[];
  for(let k=0;k<count;k++){
    const j=all[Math.floor((k+.47)*all.length/count)];
    triangles.push([ix?ix[j]:j,ix?ix[j+1]:j+1,ix?ix[j+2]:j+2]);
  }
  pool.set(key,triangles);return triangles;
}
const va=point(),vb=point(),vc=point(),edge=point(),normalEdge=point(),followMatrix=new Matrix4();
function leafContacts(source,part,eye,list){
  const moving=!!part.pose||part.mesh.morphTargetInfluences?.length>0;
  const matrix=partMatrix(part,new Matrix4());
  for(const indices of leafTriangles(part)){
    const [a,b,c]=indices;
    function vertices(transform){
      localVertex(part,a,va).applyMatrix4(transform);localVertex(part,b,vb).applyMatrix4(transform);localVertex(part,c,vc).applyMatrix4(transform);
    }
    vertices(matrix);
    const w=vb.distanceTo(va),l=vc.distanceTo(va),across=vb.distanceTo(vc);
    const norm=edge.subVectors(vb,va).cross(normalEdge.subVectors(vc,va)),area2=norm.length();
    if(area2<1e-10)continue;
    const y=va.clone().multiplyScalar(.33).addScaledVector(vb,.34).addScaledVector(vc,.33);
    if(y.y<(part.floor??-Infinity)||!aboveRoots(source,y))continue;
    const normal=norm.clone().divideScalar(area2),facing=normal.dot(edge.subVectors(eye,y).normalize()),sign=facing<0?-1:1;
    normal.multiplyScalar(sign);
    const record={sampleId:part.mesh.id+'-'+a+'-'+b+'-'+c,point:y,normal,facing:Math.abs(facing),clearRadius:area2/(w+l+across),width:Math.min(w,l,across)};
    if(isCalyx(part.mesh.geometry,a))record.calyx=true;
    if(moving)record.follow=(at,n)=>{
      vertices(partMatrix(part,followMatrix));
      at.copy(va).multiplyScalar(.33).addScaledVector(vb,.34).addScaledVector(vc,.33);
      n.subVectors(vb,va).cross(normalEdge.subVectors(vc,va)).normalize().multiplyScalar(sign);
    };
    list.push(record);
  }
}

// A fruit's green calyx can host an aphid. A lesion removed with the leaf
// shears belongs to a leaf blade, even when the calyx is closer to the eye.
export function carePruningLeaf(entry,leaf=entry?.leaf,used){
  if(leaf&&!leaf.calyx&&!used?.has(leaf))return leaf;
  return entry?.leaves?.find(candidate=>!candidate.calyx&&!used?.has(candidate));
}

export function careMetricLeaf(entry,metric){
  return metric==='disease'?carePruningLeaf(entry)??entry?.leaf:entry?.leaf;
}

// Field replacements need the same fitted extent as an inspected plant but
// never use its leaf-contact list. Chunk large morphing or instanced meshes.
export function* measurePlantingBounds(source){
  const bounds=new Box3(),p=point(),matrix=new Matrix4();
  for(const part of meshParts(source)){
    partMatrix(part,matrix);
    const [start,end]=part.range??[0,part.mesh.geometry.attributes.position.count];
    for(let first=start;first<end;first+=1024){
      const limit=Math.min(first+1024,end);
      for(let i=first;i<limit;i++){
        localVertex(part,i,p).applyMatrix4(matrix);
        if(p.y>=(part.floor??-Infinity)&&aboveRoots(source,p))bounds.expandByPoint(p);
      }
      yield;
    }
  }
  return bounds.isEmpty()?null:{bounds,root:source.root};
}

// Bounds, leaf contact points and hit testing all use the currently rendered
// vertices, including phenology, wilt morphs and the chosen instanced rice hill.
export function measureCarePlant(source,site,metrics,eye){
  if(!source)return null;
  const root=source.root.clone(),parts=meshParts(source),bounds=new Box3(),p=point(),normal=point(),dir=point();
  const leaves=[],faces=[],fallback=[],outline=[],extrema=Array.from({length:6},()=>point()),matrix=new Matrix4(),normalMatrix=new Matrix3();
  const sampleLimit=180;
  for(const part of parts)leafContacts(source,part,eye,faces);
  for(const part of parts){
    const g=part.mesh.geometry,{position,color,normal:n}=g.attributes,[start,end]=part.range??[0,position.count];
    const stride=Math.max(1,Math.floor((end-start)/sampleLimit));
    partMatrix(part,matrix);normalMatrix.getNormalMatrix(matrix);
    for(let i=start;i<end;i++){
      localVertex(part,i,p).applyMatrix4(matrix);
      if(p.y<(part.floor??-Infinity)||!aboveRoots(source,p))continue;
      if(p.x<bounds.min.x)extrema[0].copy(p);if(p.x>bounds.max.x)extrema[1].copy(p);
      if(p.y<bounds.min.y)extrema[2].copy(p);if(p.y>bounds.max.y)extrema[3].copy(p);
      if(p.z<bounds.min.z)extrema[4].copy(p);if(p.z>bounds.max.z)extrema[5].copy(p);
      bounds.expandByPoint(p);
      if((i-start)%stride!==0)continue;
      outline.push(p.clone());
      if(faces.length)continue;
      if(n)normal.fromBufferAttribute(n,i).applyNormalMatrix(normalMatrix);
      else normal.set(0,1,0);
      const facing=normal.dot(dir.subVectors(eye,p).normalize());
      const item={point:p.clone(),normal:normal.clone(),facing};
      (leafVertex(part,color,i)?leaves:fallback).push(item);
    }
  }
  if(bounds.isEmpty())return null;
  const size=bounds.getSize(point()),center=bounds.getCenter(point()),radius=Math.max(.035,Math.max(size.x,size.z)*.5);
  const accessible=faces.length?faces:leaves.length?leaves:fallback;
  const height=Math.max(.03,size.y),length=Math.max(.10,size.length());
  for(const l of accessible)l.score=Math.min(.13,(l.clearRadius??0)*5)+l.facing*.37+(l.point.y-center.y)/height*.32-
    l.point.distanceTo(eye)/length*.19;
  accessible.sort((a,b)=>b.score-a.score);
  const leaf=accessible[0]??{point:center,normal:point().set(0,1,0)};
  outline.push(...extrema);
  return {site,key:careSiteKey(site),metrics,outline,root,soilRoot:source.soilRoot??root,soilHeight:source.soilHeight,soilMesh:source.soilMesh,bounds,parts,radius,leaf,leaves:accessible,limitRadius:source.limitRadius};
}

const blocksOf=new WeakMap();
const inv=new Matrix4(),world=new Matrix4(),ray=new Ray(),a=point(),b=point(),c=point(),hit=point(),box=new Box3();
// A pointer may move over a mature canopy every frame. Index tiny groups of
// nearby triangles once. Include all valid wilt deltas and exclude reduced-
// detail copies packed after the original draw range.
export function triangleBlocks(g,lo,hi,poseMargin=0,wholeBounds=false){
  const position=g.attributes.position,ix=g.index?.array,morphs=g.morphAttributes.position??[];
  const start=g.drawRange.start,end=Math.min(start+g.drawRange.count,ix?.length??position.count);
  // Equipment needs the whole canopy envelope. Uniform margins commute with
  // union, while rice and cover-crop wind depend on each block's own height.
  const span=wholeBounds&&!g.attributes.riceAge&&!g.userData.coverOrgans?Math.max(144,end-start):144;
  const key=[lo,hi,start,end,position.version,poseMargin,span].join('/');
  const layout=[start,end,position.version].join('/');
  if(blocksOf.get(g)?.layout!==layout)blocksOf.set(g,{layout,memo:new Map()});
  const {memo}=blocksOf.get(g);
  if(memo.has(key))return memo.get(key);
  const blocks=[],seen=ix?new Uint32Array(hi-lo):null;
  const young=g.attributes.youngOffset,anchor=g.attributes.headAnchor;
  for(let from=start;from<end;from+=span){
    const to=Math.min(end,from+span),bounds=new Box3();
    for(let j=from;j<to;j++){
      const i=ix?ix[j]:j;
      if(i<lo||i>=hi)continue;
      // Shared indexed vertices have the same full morph envelope throughout
      // this block. Triangle intersections still visit the original indices.
      if(seen){
        if(seen[i-lo]===from+1)continue;
        seen[i-lo]=from+1;
      }
      a.fromBufferAttribute(position,i);
      if(!morphs.length&&!young&&!anchor){bounds.expandByPoint(a);continue;}
      b.copy(a);c.copy(a);
      for(const m of morphs){
        hit.fromBufferAttribute(m,i);if(!g.morphTargetsRelative)hit.sub(a);
        b.x+=Math.min(0,hit.x);b.y+=Math.min(0,hit.y);b.z+=Math.min(0,hit.z);
        c.x+=Math.max(0,hit.x);c.y+=Math.max(0,hit.y);c.z+=Math.max(0,hit.z);
        if(g.attributes.plantFlex&&poseMargin){
          b.x-=.26*Math.abs(hit.x);b.y-=.26*Math.abs(hit.y);b.z-=.26*Math.abs(hit.z);
          c.x+=.26*Math.abs(hit.x);c.y+=.26*Math.abs(hit.y);c.z+=.26*Math.abs(hit.z);
        }
      }
      bounds.expandByPoint(b).expandByPoint(c);
      if(young)bounds.expandByPoint(b.fromBufferAttribute(young,i).add(a));
      if(anchor?.getY(i)>0){
        b.fromBufferAttribute(anchor,i);
        const r=a.distanceTo(b);
        bounds.expandByPoint(c.copy(b).addScalar(r)).expandByPoint(c.copy(b).addScalar(-r));
      }
    }
    if(!bounds.isEmpty()){
      // Include the largest rain gust and added ventilation after converting
      // the displacement back into the smallest native instance scale.
      if(g.attributes.riceAge){
        const d=.104*Math.max(bounds.min.y**2,bounds.max.y**2);
        bounds.min.x-=d;bounds.min.z-=d;bounds.max.x+=d;bounds.max.z+=d;
      }
      if(g.userData.coverOrgans){
        const top=Math.max(0,bounds.max.y),wind=.51*top*top+.017*top;
        bounds.min.x-=wind;bounds.min.z-=wind;bounds.max.x+=wind;bounds.max.z+=wind;
        bounds.min.y=Math.min(bounds.min.y,bounds.min.y*.67);bounds.max.y=Math.max(bounds.max.y,bounds.max.y*1.04);
      }
      if(poseMargin)bounds.expandByScalar(poseMargin);
      blocks.push({from,to,bounds});
    }
  }
  blocks.bounds=new Box3();for(const block of blocks)blocks.bounds.union(block.bounds);
  memo.set(key,blocks);return blocks;
}

// All sight lines in one camera search see the same animation frame. Keep
// its transforms and compute a bent vertex only when a ray first reaches it.
export function prepareCareSight(source){
  const sightParts=meshParts(source).map(part=>{
    const g=part.mesh.geometry,transform=partMatrix(part,new Matrix4());
    const frozen={...part,transform,inverse:transform.clone().invert()};
    if(!part.pose&&!part.mesh.isSkinnedMesh&&!g.morphAttributes.position?.length)return frozen;
    const [lo,hi]=part.range??[0,g.attributes.position.count];
    let seen=null,vertices=null;
    frozen.vertexAt=(i,out)=>{
      if(!seen){seen=new Uint8Array(hi-lo);vertices=new Float64Array((hi-lo)*3);}
      const n=i-lo;
      if(seen[n])return out.fromArray(vertices,n*3);
      localVertex(part,i,out);out.toArray(vertices,n*3);seen[n]=1;return out;
    };
    return frozen;
  });
  return {...source,sightParts};
}

export function careSurfaceHit(worldRay,source,minDistance=0){
  let best=null;
  for(const part of source.sightParts??meshParts(source)){
    const g=part.mesh.geometry,{position,color}=g.attributes,[lo,hi]=part.range??[0,position.count];
    if(part.transform){world.copy(part.transform);ray.copy(worldRay).applyMatrix4(part.inverse);}
    else{partMatrix(part,world);ray.copy(worldRay).applyMatrix4(inv.copy(world).invert());}
    if(!g.boundingBox)g.computeBoundingBox();
    if(!part.pose&&!ray.intersectsBox(g.boundingBox))continue;
    const ix=g.index?.array;
    const blocks=part.pose&&!part.poseMargin&&!g.attributes.riceAge?[{from:g.drawRange.start,to:Math.min(g.drawRange.start+g.drawRange.count,ix?.length??position.count)}]:triangleBlocks(g,lo,hi,part.poseMargin);
    if(blocks.bounds&&!ray.intersectsBox(blocks.bounds))continue;
    for(const block of blocks){
      if(block.bounds&&!ray.intersectsBox(block.bounds))continue;
      for(let j=block.from;j<block.to;j+=3){
        const i0=ix?ix[j]:j,i1=ix?ix[j+1]:j+1,i2=ix?ix[j+2]:j+2;
        if(i0<lo||i0>=hi||i1<lo||i1>=hi||i2<lo||i2>=hi)continue;
        if(part.vertexAt){part.vertexAt(i0,a);part.vertexAt(i1,b);part.vertexAt(i2,c);}
        else{localVertex(part,i0,a);localVertex(part,i1,b);localVertex(part,i2,c);}
        if(!ray.intersectTriangle(a,b,c,false,hit))continue;
        hit.applyMatrix4(world);
        if(hit.y<(part.floor??-Infinity)||!aboveRoots(source,hit))continue;
        const distance=worldRay.origin.distanceTo(hit);
        if(distance>=minDistance&&(!best||distance<best.distance)){
          best={distance,point:hit.clone(),part:part.kindAt?.(i0)??(leafVertex(part,color,i0)?'leaf':'stem')};
          if(isCalyx(g,i0))best.organ='calyx';
        }
      }
    }
  }
  return best;
}

export function careSourceBounds(source){
  const bounds=new Box3();
  for(const part of meshParts(source)){
    const g=part.mesh.geometry,[lo,hi]=part.range??[0,g.attributes.position.count];
    let local;
    if(part.range||part.pose&&(g.attributes.riceAge||part.poseMargin))local=triangleBlocks(g,lo,hi,part.poseMargin,true).bounds;
    else{if(!g.boundingBox)g.computeBoundingBox();local=g.boundingBox;}
    bounds.union(box.copy(local).applyMatrix4(partMatrix(part,world)));
  }
  if(source.limitRadius){
    const r=source.limitRadius,root=source.root;
    bounds.intersect(new Box3(root.clone().add(new Vector3(-r,-.016,-r)),root.clone().add(new Vector3(r,r*2,r))));
  }
  return bounds;
}

export function careSourceRevision(source,growth){
  return [Math.round((growth??0)*35),...source.root.toArray().map(n=>Math.round(n*1000)),
    ...meshParts(source).map(p=>[p.mesh.id,p.mesh.geometry.id,p.mesh.geometry.attributes.position.version,
      Math.round((p.mesh.morphTargetInfluences?.[0]??0)*10),p.poseKey??'',p.range?.join('-')??''].join('.'))].join('/');
}

export function metricValue(metrics,id,otherwise=0){
  const row=Array.isArray(metrics)?metrics.find(m=>m.id===id):metrics?.[id];
  const value=typeof row==='number'?row:row?.value;
  return Number.isFinite(value)?value:otherwise;
}
export function careRootPatch(entry){
  return MathUtils.clamp(entry.radius*.66,.064,entry.site.kind==='tree'?.52:.34);
}
