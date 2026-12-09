import {Box3,Matrix4,Ray,Vector3} from 'three';

const pitch=.31,reach=.31,halfTurn=Math.PI/7;

const surfaceBlocks=new WeakMap();

// Consecutive indices already describe neighbouring bark rings or a single
// leaf. A short ray entering the crown only has to inspect the nearby blocks.
function tissueSight(mesh,range){
  if(!mesh.visible)return ()=>false;
  const g=mesh.geometry,p=g.attributes.position,indices=g.index.array;
  const first=range?.start??g.drawRange.start,last=Math.min(indices.length,first+(range?.count??g.drawRange.count));
  let saved=surfaceBlocks.get(g);
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  if(saved?.version!==p.version||saved.first!==first){
    const blocks=[];
    for(let from=first;from<last;from+=96){
      const to=Math.min(last,from+96),box=new Box3();
      for(let i=from;i<to;i++)box.expandByPoint(a.fromBufferAttribute(p,indices[i]));
      blocks.push({from,to,box});
    }
    saved={blocks,version:p.version,first};surfaceBlocks.set(g,saved);
  }
  const ray=new Ray(),end=new Vector3(),hit=new Vector3(),inverse=new Matrix4().copy(mesh.matrixWorld).invert();
  return (origin,direction,length)=>{
    if(length<=0)return false;
    end.copy(origin).addScaledVector(direction,length).applyMatrix4(inverse);
    ray.origin.copy(origin).applyMatrix4(inverse);ray.direction.subVectors(end,ray.origin).normalize();
    const limit=end.distanceToSquared(ray.origin);
    for(const block of saved.blocks){
      if(!block.box.containsPoint(ray.origin)&&(!ray.intersectBox(block.box,hit)||hit.distanceToSquared(ray.origin)>limit))continue;
      for(let i=block.from;i<block.to;i+=3){
        a.fromBufferAttribute(p,indices[i]);b.fromBufferAttribute(p,indices[i+1]);c.fromBufferAttribute(p,indices[i+2]);
        if(ray.intersectTriangle(a,b,c,false,hit)&&hit.distanceToSquared(ray.origin)<limit)return true;
      }
    }
    return false;
  };
}

// Inspect the centre and shoulders of the fruit from the same elevation as
// the macro camera, using this tree's existing distant silhouette indices.
export function orchardPhotoPart(slot,scion,name,graftLabel,eye){
  const fruiting=!!(slot.fruitOrgans?.length||scion?.fruit.length);
  const bearers=[{mesh:slot.meshes[fruiting?'fruit':'flowers'],organs:fruiting?slot.fruitOrgans:slot.blossoms,label:name}];
  if(scion)bearers.push({mesh:scion.mesh,organs:fruiting?scion.fruit:scion.blossoms,label:graftLabel});
  const options=[];
  for(const {mesh,organs,label} of bearers)for(const organ of organs??[]){
    const center=mesh.localToWorld(organ.at.clone()),frame=organ.frame?mesh.localToWorld(organ.frame.clone()):center;
    const delta=eye.clone().sub(frame);delta.y=0;const yaw=Math.atan2(delta.x,delta.z);
    const toward=delta.normalize().multiplyScalar(Math.cos(pitch));toward.y=Math.sin(pitch);
    const facing=organ.normal?.dot(toward)??1;
    const score=(center.x-eye.x)**2+(center.z-eye.z)**2+.19*(center.y-eye.y)**2+1.1*(1-facing);
    options.push({mesh,organ,center,frame,yaw,score,label});
  }
  if(!options.length)return scion?.stage==='union'?{mesh:scion.mesh,name:graftLabel}:{mesh:slot.group};
  options.sort((a,b)=>a.score-b.score);
  const wood=tissueSight(slot.meshes.wood,slot.releaseDetail.wood?.distantRange);
  const leaves=tissueSight(slot.meshes.leaf,slot.releaseDetail.leaf?.distantRange);
  const out=new Vector3(),horizontal=new Vector3(),vertical=new Vector3(),at=new Vector3(),sight=new Vector3();
  function occlusion(option,yaw){
    const {center,organ}=option,radius=organ.radius??.034;
    out.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
    horizontal.set(Math.cos(yaw),0,-Math.sin(yaw));vertical.crossVectors(out,horizontal);
    const camera=option.frame.clone().addScaledVector(out,reach);
    let cost=0;
    for(const [x,y,weight] of [[0,0,8],[-.49,.33,3],[.49,.33,3],[-.38,-.48,2],[.38,-.48,2]]){
      at.copy(center).addScaledVector(horizontal,x*radius).addScaledVector(vertical,y*radius);
      sight.subVectors(at,camera).normalize();
      const far=camera.distanceTo(at)-radius*(fruiting?.91:.23);
      if(wood(camera,sight,far))cost+=weight*2;
      if(leaves(camera,sight,far))cost+=weight;
    }
    return cost;
  }
  let best=options[0],bestTurn=0,bestCost=Infinity;
  const nearest=options.slice(0,5);
  for(const turn of [0,-halfTurn,halfTurn,-2*halfTurn,2*halfTurn]){
    for(const option of nearest){
      const cost=occlusion(option,option.yaw+turn)+Math.abs(turn)*.35;
      if(cost<bestCost){bestCost=cost;best=option;bestTurn=turn;}
      if(cost===0)break;
    }
    if(bestCost<=Math.abs(turn)*.35)break;
  }
  return {mesh:best.mesh,range:[best.organ.first,best.organ.last],name:best.label,viewYaw:best.yaw+bestTurn};
}
