// A droplet departs along the rose normal. The second-order term bends it
// toward its own point on the soil without changing that initial direction.
export function waterFlight(out,start,end,axis,t,tangent){
  const span=Math.hypot(end.x-start.x,end.z-start.z);
  const travel=Math.max(.04,span)/Math.max(.16,Math.hypot(axis.x,axis.z));
  out.lerpVectors(start,end,t*t).addScaledVector(axis,travel*t*(1-t));
  if(tangent)tangent.subVectors(end,start).multiplyScalar(2*t).addScaledVector(axis,travel*(1-2*t));
  return out;
}
