import {CircleGeometry,DoubleSide,Group,Mesh,MeshBasicMaterial,Raycaster,RingGeometry,Vector2,Vector3} from 'three';
import {careSiteKey} from './care-sites.js';
import {carePlantSource,careSourceBounds,careSourceRevision,careSurfaceHit,presentCareSites} from './care-lens-specimen.js';

const cameraDirection=new Vector3();
const p=new Vector3(),q=new Vector3(),uv=new Vector2(),raycaster=new Raycaster();
const visible=o=>{for(let n=o;n;n=n.parent)if(!n.visible)return false;return true;};
function clippedRect(a,b){
  const x=Math.max(a.left,b.left),y=Math.max(a.top,b.top),right=Math.min(a.left+a.width,b.left+b.width),bottom=Math.min(a.top+a.height,b.top+b.height);
  return {left:x,top:y,width:Math.max(0,right-x),height:Math.max(0,bottom-y)};
}
const contains=(r,x,y)=>x>=r.left&&x<=r.left+r.width&&y>=r.top&&y<=r.top+r.height;
function project(p,camera,canvas){
  q.copy(p).project(camera);return {x:canvas.left+(q.x+1)*canvas.width*.5,y:canvas.top+(1-q.y)*canvas.height*.5,z:q.z};
}
function projectedBox(box,camera,canvas){
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    const v=project(p.set(x,y,z),camera,canvas);
    if(v.z>1||v.z< -1)continue;
    x0=Math.min(x0,v.x);x1=Math.max(x1,v.x);y0=Math.min(y0,v.y);y1=Math.max(y1,v.y);
  }
  return Number.isFinite(x0)?{left:x0,top:y0,width:Math.max(1,x1-x0),height:Math.max(1,y1-y0)}:null;
}
function samples(source){
  const list=[];
  for(const part of source.parts){
    const collect=mesh=>{
      if(!mesh.isMesh)return;
      mesh.updateWorldMatrix(true,false);
      const g=mesh.geometry,pos=g.attributes.position,[lo,hi]=part.range??[0,pos.count],ix=g.index?.array;
      const from=g.drawRange.start,to=Math.min(from+g.drawRange.count,ix?.length??pos.count);
      const stride=Math.max(1,Math.floor((to-from)/3*(hi-lo)/Math.max(1,pos.count)/56));
      const mass=new Vector3();let used=0;
      for(let j=from;j<to;j+=3){
        const a=ix?ix[j]:j,b=ix?ix[j+1]:j+1,c=ix?ix[j+2]:j+2;
        if(a<lo||b<lo||c<lo||a>=hi||b>=hi||c>=hi)continue;
        if(used++%stride)continue;
        mass.set(0,0,0);
        for(const i of [a,b,c]){mesh.getVertexPosition(i,p);part.pose?.(i,p);mass.add(p);}
        mass.multiplyScalar(1/3);if(part.instance)mass.applyMatrix4(part.instance);mass.applyMatrix4(mesh.matrixWorld);
        if(mass.y<(part.floor??-Infinity)||source.limitRadius&&mass.distanceToSquared(source.root)>source.limitRadius**2)continue;
        list.push(mass.clone());
      }
    };
    if(part.mesh.isMesh)collect(part.mesh);else part.mesh.traverseVisible(collect);
  }
  return list;
}

export function createCareSelectionPicker({context,camera,canvas,clearance,blocked}){
  let cache=new Map(),catalog=[],last=-Infinity,sceneId=null;
  function refresh(force=false){
    const ctx=context(),id=ctx.room??ctx.trip??ctx.region,now=performance.now();
    if(!force&&id===sceneId&&now-last<80)return catalog;
    const next=new Map(),active=[];
    for(const info of presentCareSites(ctx)){
      const source=carePlantSource(ctx,info.address);if(!source)continue;
      const old=cache.get(info.key),revision=careSourceRevision(source,info.growth);
      const shape=old?.revision===revision?old:{revision,bounds:careSourceBounds(source),points:null};
      if(shape.bounds.isEmpty())continue;
      Object.assign(shape,{source,info});active.push(shape);next.set(info.key,shape);
    }
    sceneId=id;cache=next;catalog=active;last=now;return active;
  }
  function rayHit(ray,allowHidden=false){
    let best=null;
    const near=camera.near/Math.max(.1,ray.direction.dot(camera.getWorldDirection(cameraDirection)));
    for(const data of refresh()){
      const {info,source,bounds}=data;
      if(!allowHidden&&!source.parts.some(part=>visible(part.mesh)))continue;
      if(!ray.intersectsBox(bounds))continue;
      const hit=careSurfaceHit(ray,source,near);
      if(hit&&(!best||hit.distance<best.distance))best={...hit,site:info.address,key:info.key};
    }
    if(!best)return null;
    if(clearance&&clearance(ray.origin,best.point)<best.distance-.43)return null;
    if(blocked?.(ray,best.point,best.site))return null;
    return best;
  }
  function fromPixel(x,y,r){
    uv.set((x-r.left)*2/r.width-1,1-(y-r.top)*2/r.height);raycaster.setFromCamera(uv,camera);
    return rayHit(raycaster.ray);
  }
  function inRect(input,stage){
    if(!input||!Number.isFinite(input.left+input.top+input.width+input.height)||input.width<1||input.height<1)return [];
    const r=canvas.getBoundingClientRect(),rect=clippedRect(input,stage?clippedRect(stage,r):r);
    if(rect.width<1||rect.height<1)return [];
    const selected=[],cx=rect.left+rect.width*.5,cy=rect.top+rect.height*.5,byKey=new Map();
    const first=fromPixel(cx,cy,r);if(first)byKey.set(first.key,first.site);
    for(const data of refresh()){
      if(!data.source.parts.some(part=>visible(part.mesh)))continue;
      const screen=projectedBox(data.bounds,camera,r);if(!screen)continue;
      const overlap=clippedRect(rect,screen);if(overlap.width<1||overlap.height<1)continue;
      if(!byKey.has(data.info.key)){
        data.points??=samples(data.source);
        const tests=data.points.map(p=>project(p,camera,r)).filter(p=>p.z>=-1&&p.z<=1&&contains(rect,p.x,p.y));
        tests.sort((a,b)=>(a.x-cx)**2+(a.y-cy)**2-((b.x-cx)**2+(b.y-cy)**2));
        for(let i=0;i<Math.min(6,tests.length);i++){
          const probe=tests[Math.floor(i*tests.length/Math.min(6,tests.length))],found=fromPixel(probe.x,probe.y,r);
          if(found?.key===data.info.key){byKey.set(found.key,found.site);break;}
        }
      }
      if(byKey.has(data.info.key))selected.push({site:data.info.address,distance:camera.position.distanceToSquared(data.source.root)});
    }
    return selected.sort((a,b)=>a.distance-b.distance).map(s=>s.site);
  }
  return {refresh,rayHit,inRect,invalidate(){last=-Infinity;},clear(){catalog=[];cache.clear();sceneId=null;last=-Infinity;}};
}

// World-space confirmation for a drag. Each marker sits above its own live
// crown and remains depth-tested as the camera or an intervening wall moves.
export function createCareGroupMarks(scene){
  const host=new Group();host.name='모둠 선택 표시';scene.add(host);
  const backing=new CircleGeometry(1,26),line=new RingGeometry(.66,.88,26),inner=new CircleGeometry(.19,13);
  const dark=new MeshBasicMaterial({color:'#344638',side:DoubleSide}),cream=new MeshBasicMaterial({color:'#e8e5c3',side:DoubleSide});
  const fresh=new MeshBasicMaterial({color:'#98b9aa',side:DoubleSide});
  const spots=new Map();
  function set(sites,catalog,selected){
    const keys=new Set(sites.map(careSiteKey));for(const [key,o] of spots)if(!keys.has(key)){o.removeFromParent();spots.delete(key);}
    for(const data of catalog){
      const key=data.info.key;if(!keys.has(key))continue;
      let o=spots.get(key);
      if(!o){
        o=new Group();const x=new Mesh(backing,dark),y=new Mesh(line,cream),z=new Mesh(inner,cream);
        y.position.z=.018;z.position.z=.018;o.add(x,y,z);spots.set(key,o);host.add(o);
      }
      const chosen=!selected||selected.has(key);
      o.children[1].material=chosen?cream:fresh;o.children[2].visible=chosen;
      const c=data.bounds.getCenter(new Vector3());c.y=data.bounds.max.y;
      o.userData.careCrown=c;o.position.copy(c);
    }
  }
  return {set,frame(camera,height){
    for(const o of spots.values()){
      const at=o.userData.careCrown,depth=at.clone().applyMatrix4(camera.matrixWorldInverse).z;
      const radius=Math.max(.014,-depth/Math.max(1,height*camera.projectionMatrix.elements[5]*.5)*8.4);
      o.quaternion.copy(camera.quaternion);o.scale.setScalar(radius);o.position.copy(at);o.position.y+=radius*1.7;
    }
  },dispose(){host.removeFromParent();spots.clear();for(const g of [backing,line,inner])g.dispose();dark.dispose();cream.dispose();fresh.dispose();}};
}
