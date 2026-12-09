import {Euler,Matrix4,Quaternion,Vector3} from 'three';

// Slice the actual river stone at the stream surface, including its tilt. A
// round estimate leaves a bright ring in open water beside flat, leaning rocks.
export function stoneWaterline(geometry,stone,level,rotationOrder='YXZ'){
  const transform=new Matrix4().compose(
    new Vector3(stone.x,stone.y,stone.z),
    new Quaternion().setFromEuler(new Euler(stone.pitch??0,stone.yaw??0,stone.roll??0,rotationOrder)),
    new Vector3(stone.r,stone.h/.79,stone.rz??stone.r)
  );
  const pos=geometry.attributes.position,index=geometry.index;
  const vertices=Array.from({length:pos.count},(_,i)=>new Vector3().fromBufferAttribute(pos,i).applyMatrix4(transform));
  const segments=[];
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for(let i=0;i<index.count;i+=3){
    const cut=[];
    for(let k=0;k<3;k++){
      const a=vertices[index.getX(i+k)],b=vertices[index.getX(i+(k+1)%3)];
      if((a.y>level)===(b.y>level))continue;
      const t=(level-a.y)/(b.y-a.y);
      cut.push([a.x+t*(b.x-a.x),a.z+t*(b.z-a.z)]);
    }
    if(cut.length!==2)continue;
    for(const [x,z] of cut){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);}
    segments.push(cut);
  }
  if(!segments.length)return null;
  const cx=(minX+maxX)*.5,cz=(minZ+maxZ)*.5;
  return {width:maxZ-minZ,point(angle,outset=0){
    const dx=Math.cos(angle),dz=Math.sin(angle);
    let farthest=0;
    for(const [[ax,az],[bx,bz]] of segments){
      const sx=bx-ax,sz=bz-az,den=dx*sz-dz*sx;
      if(Math.abs(den)<1e-10)continue;
      const along=((ax-cx)*sz-(az-cz)*sx)/den;
      const u=((ax-cx)*dz-(az-cz)*dx)/den;
      if(u>=-1e-6&&u<=1.000001&&along>farthest)farthest=along;
    }
    return [cx+dx*(farthest+outset),cz+dz*(farthest+outset)];
  }};
}
