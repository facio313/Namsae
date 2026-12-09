// The woodland renderer already spatially indexes every authored terminal
// shoot. Use those same finite clusters when choosing an inspection position.
export function shootSightCost(bins,cellSize,from,to,winter=0){
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
  const length2=dx*dx+dy*dy+dz*dz;if(length2<.001)return 0;
  const margin=1.45;
  const x0=Math.floor((Math.min(from.x,to.x)-margin)/cellSize),x1=Math.floor((Math.max(from.x,to.x)+margin)/cellSize);
  const z0=Math.floor((Math.min(from.z,to.z)-margin)/cellSize),z1=Math.floor((Math.max(from.z,to.z)+margin)/cellSize);
  let coverage=0;
  for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
    const batch=bins.get(x+','+z);if(!batch)continue;
    for(const shoot of batch){
      const px=shoot.x-from.x,py=shoot.y-from.y,pz=shoot.z-from.z;
      const u=Math.max(0,(px*dx+py*dy+pz*dz)/length2);if(u>1)continue;
      // Adjacent shoots fill a crown. A single twig on the edge lets the
      // gardener retain their chosen approach. An eye inside a crown does not.
      const radius=Math.min(1.38,shoot.bound*.58+.045),r2=radius*radius;
      const ex=px-u*dx,ey=py-u*dy,ez=pz-u*dz,d2=ex*ex+ey*ey+ez*ez;
      if(d2>=r2)continue;
      const retained=shoot.habit===3?1:1-.84*winter;
      coverage+=(1-d2/r2)*retained*(1.06-u*.25);
      if(coverage>=2.4)return 1;
    }
  }
  return coverage/2.4;
}
