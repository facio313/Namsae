// Paths are fixed before the terrain is sampled. Store each segment's basis
// once for the ground mesh, vegetation placement and footstep queries.
export function distanceToPaths(paths){
  const segments=[];
  for(const path of paths)for(let i=1;i<path.length;i++){
    const [x,z]=path[i-1],[endX,endZ]=path[i];
    const dx=endX-x,dz=endZ-z;
    segments.push({x,z,dx,dz,lengthSquared:dx*dx+dz*dz});
  }
  return (x,z)=>{
    let best=Infinity;
    for(const segment of segments){
      const a=x-segment.x,b=z-segment.z;
      const t=Math.max(0,Math.min(1,(a*segment.dx+b*segment.dz)/segment.lengthSquared));
      const u=a-t*segment.dx,v=b-t*segment.dz;
      best=Math.min(best,u*u+v*v);
    }
    return Math.sqrt(best);
  };
}
