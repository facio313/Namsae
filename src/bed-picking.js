import {Box3,Matrix4,Ray,Vector3} from 'three';
import {BEDS} from './navigation.js';

// Crop meshes are grown in botanical order, so a small consecutive group of
// faces usually describes a petal or a leaflet. Include its full wilt motion.
function leafBounds(geometry){
  const points=geometry.attributes.position,array=points.array,indices=geometry.index.array;
  const morphs=geometry.morphAttributes.position??[],start=geometry.drawRange.start;
  const end=Math.min(indices.length,start+geometry.drawRange.count),blocks=[];
  for(let from=start;from<end;from+=192){
    const to=Math.min(end,from+192),box=new Box3();
    for(let j=from;j<to;j++){
      const i=indices[j]*3,x=array[i],y=array[i+1],z=array[i+2];
      let x0=x,x1=x,y0=y,y1=y,z0=z,z1=z;
      for(const morph of morphs){
        const m=morph.array,dx=m[i]-(geometry.morphTargetsRelative?0:x);
        const dy=m[i+1]-(geometry.morphTargetsRelative?0:y),dz=m[i+2]-(geometry.morphTargetsRelative?0:z);
        x0+=Math.min(0,dx);x1+=Math.max(0,dx);
        y0+=Math.min(0,dy);y1+=Math.max(0,dy);
        z0+=Math.min(0,dz);z1+=Math.max(0,dz);
      }
      box.min.set(Math.min(box.min.x,x0),Math.min(box.min.y,y0),Math.min(box.min.z,z0));
      box.max.set(Math.max(box.max.x,x1),Math.max(box.max.y,y1),Math.max(box.max.z,z1));
    }
    blocks.push({from,to,box});
  }
  return blocks;
}

function cropIntersection(){
  const cached=new WeakMap(),inverse=new Matrix4(),ray=new Ray();
  const a=new Vector3(),b=new Vector3(),c=new Vector3(),hit=new Vector3(),nearest=new Vector3();
  return (worldRay,plant)=>{
    const mesh=plant.children[0],g=mesh?.geometry;
    if(!g?.index)return null;
    ray.copy(worldRay).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
    if(!g.boundingSphere)g.computeBoundingSphere();
    if(!ray.intersectsSphere(g.boundingSphere))return null;
    let blocks=cached.get(g);
    if(!blocks){blocks=leafBounds(g);cached.set(g,blocks);}
    let dist=Infinity;
    const indices=g.index.array;
    for(const {from,to,box} of blocks){
      if(!ray.intersectsBox(box))continue;
      for(let j=from;j<to;j+=3){
        mesh.getVertexPosition(indices[j],a);mesh.getVertexPosition(indices[j+1],b);mesh.getVertexPosition(indices[j+2],c);
        if(!ray.intersectTriangle(a,b,c,false,hit))continue;
        const d=ray.origin.distanceToSquared(hit);
        if(d<dist){dist=d;nearest.copy(hit);}
      }
    }
    return Number.isFinite(dist)?nearest.applyMatrix4(mesh.matrixWorld):null;
  };
}

// The same mesh that shows the leaf, fruit, or soil decides which cell is
// under the pointer. The height of mature plants matters in a shoulder view.
export function createBedPicker(beds,plots,individual){
  const surfaces=beds.children.map((bed,b)=>({
    b,shells:[bed.getObjectByName('Cultivated soil'),bed.getObjectByName('Joined larch boards')],
    box:new Box3(new Vector3(BEDS[b][0]-2.15,-.02,BEDS[b][1]-1.11),new Vector3(BEDS[b][0]+2.15,.42,BEDS[b][1]+1.11))
  }));
  const hits=[],onPlant=cropIntersection();
  return (raycaster,maxDistance=Infinity)=>{
    let distance=maxDistance,target=null;
    for(const {b,box,shells} of surfaces){
      if(!raycaster.ray.intersectsBox(box))continue;
      hits.length=0;raycaster.intersectObjects(shells,false,hits);
      const hit=hits[0];
      if(!hit||hit.distance>=distance)continue;
      const [x,z]=BEDS[b],col=Math.max(0,Math.min(2,Math.round((hit.point.x-x)/1.29)+1));
      distance=hit.distance;target={b,c:(hit.point.z>=z?3:0)+col,point:hit.point};
    }
    for(const [key,{mesh}] of plots){
      if(!mesh?.visible)continue;
      const specimen=individual?.(key);
      hits.length=0;
      if(specimen)raycaster.intersectObject(specimen,true,hits);
      const point=specimen?hits[0]?.point:onPlant(raycaster.ray,mesh);
      if(!point)continue;
      const d=raycaster.ray.origin.distanceTo(point);
      if(d>=distance)continue;
      distance=d;target={b:Math.floor(key/6),c:key%6,point:point.clone()};
    }
    return target;
  };
}
