// The stone pass opens onto a sheltered saddle where tall trees give way to
// wind-pruned shrubs. Coordinates follow the existing arch and its approach.
const cx=-1.5,cz=-18.7,cs=Math.cos(.43),sn=Math.sin(.43);
const unit=x=>Math.max(0,Math.min(1,x));
const smooth=(a,b,x)=>{const t=unit((x-a)/(b-a));return t*t*(3-2*t);};

function local(x,z){const dx=x-cx,dz=z-cz;return [dx*cs-dz*sn,dx*sn+dz*cs];}
const world=(x,z)=>[cx+x*cs+z*sn,cz-x*sn+z*cs];
const stones=[world(0,-2.19),world(0,1.54),[.61,-15.86],[2.34,-14.23],[3.24,-12.26]];

export function highlandOpening(x,z){
  const [u,v]=local(x,z),back=Math.max(0,-v),drift=.10*back+.28*Math.sin(back*.43);
  return (1-smooth(3.2,6.7,v))*(1-smooth(3.65+back*.19,7.1+back*.24,Math.abs(u-drift)));
}
export function highlandSward(x,z){
  const [u,v]=local(x,z),edge=Math.abs(u-.10*Math.max(0,-v));
  return (1-smooth(7.2,12.8,v))*(1-smooth(8.3,14.5,edge));
}
export function gatePavingDistance(x,z){
  let sq=Infinity;
  for(let i=1;i<stones.length;i++){
    const a=stones[i-1],b=stones[i],dx=b[0]-a[0],dz=b[1]-a[1],t=unit(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz));
    sq=Math.min(sq,(x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2);
  }
  return Math.sqrt(sq);
}
