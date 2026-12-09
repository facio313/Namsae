import {distanceToPaths} from './path-distance.js';

// All coordinates are physical, in metres. Z decreases from the canonical first
// region to its neighbour. Both directions share this same terrain and bridge.
const SPECS={
  estuary:{
    id:'estuary',name:'갈대나루길',regions:['meadow','coast'],seed:641,
    bridge:{x:.6,half:3.90,width:2.05,style:'pier'},middle:{id:'reedLanding',name:'갈대 나루',x:.6,z:0},
    route:[[-4.7,30],[-2.8,25.2],[1.7,20.1],[3.8,16.2],[3.2,11.5],[.6,5.4],[.6,0],[.6,-5.4],[-2.6,-9.7],[-4.5,-14.4],[-3.8,-18.2],[-.75,-21.4],[3.18,-25.5],[4.25,-30.5]],
  },
  pass:{
    id:'pass',name:'물소리 고갯길',regions:['meadow','highland'],seed:329,
    bridge:{x:1.4,half:3.88,width:2.11,style:'arch'},middle:{id:'stoneSpan',name:'샘돌다리',x:1.4,z:0},
    route:[[-2.4,29.7],[-6.6,25.2],[-8.1,20.5],[-7.5,16.1],[-4.2,12.2],[.10,8.4],[1.4,5.1],[1.4,0],[1.4,-5.1],[5.5,-8.4],[8.25,-12.8],[7.61,-16.8],[4.5,-20.6],[.3,-24.7],[-2.5,-30]],
  },
  headland:{
    id:'headland',name:'바람곶 벼룻길',regions:['coast','highland'],seed:857,
    bridge:{x:-1.8,half:4.36,width:1.88,style:'rope'},middle:{id:'windSpan',name:'바람 틈새다리',x:-1.8,z:0},
    route:[[5.8,30.3],[6.8,25.1],[4.3,20.5],[.7,17.6],[-3.3,14.7],[-4.5,10],[-1.8,5.85],[-1.8,0],[-1.8,-5.85],[-4.65,-10.5],[-5.20,-14.7],[-2.8,-19.2],[.58,-22.5],[4.5,-26.2],[5.6,-30.3]],
  },
};
export const TRAIL_SPECS=Object.freeze(SPECS);
export function trailSpec(from,to){
  return Object.values(SPECS).find(s=>from!==to && s.regions.includes(from) && s.regions.includes(to))??null;
}
export function describeTrail(from,to){
  const spec=trailSpec(from,to);if(!spec)return null;
  const points=spec.route.map(([x,z])=>({x,z}));
  if(from!==spec.regions[0])points.reverse();
  const heading=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
  const first=points[0],last=points.at(-1),a=heading(first,points[1]),b=heading(points.at(-2),last);
  const start={...first,angle:a,yaw:a+Math.PI},end={...last,angle:b,yaw:b+Math.PI};
  const length=points.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-points[i-1].x,p.z-points[i-1].z):0,0);
  return {id:spec.id,name:spec.name,from,to,points,length,start,end,landmarks:[
    {id:'trailStart',name:'출발 이정표',regionId:from,...first},{...spec.middle},{id:'trailEnd',name:'도착 이정표',regionId:to,...last},
  ]};
}

// Shared by the visual world and sound field. These are canonical-space
// functions, so reversing a trip never moves a stream or swaps its banks.
export function trailWaterways(spec){
  const {id,bridge}=spec,bx=bridge.x,coastal=id!=='pass';
  const progress=z=>{
    const t=Math.max(0,Math.min(1,(30-z)/60));
    return t*t*(3-2*t);
  };
  const creekZ=x=>{
    const d=x-bx,t=Math.max(0,Math.min(1,(Math.abs(d)-8)/14));
    return .55*Math.sin(d*.28)+d*(id==='estuary'?-.10:.12)+5.7*Math.sin(d*.115)*t*t*(3-2*t);
  };
  const creekWidth=x=>(id==='headland'?3.22:id==='pass'?2.32:2.65)+.28*Math.sin((x-bx)*.24);
  const seaY=id==='estuary'?-.09:-.55;
  const shore=z=>id==='estuary'?10.0+25.4*(1-progress(z))+1.8*Math.sin(z*.12):
    -10.8-19.4*progress(z)-1.60*Math.sin(z*.19);
  const seaDistance=(x,z)=>id==='estuary'?x-shore(z):shore(z)-x;
  const onDeck=(x,z)=>Math.abs(x-bx)<=bridge.width*.5-.13 && Math.abs(z)<=bridge.half+.035;
  return {progress,creekZ,creekWidth,seaY,shore,seaDistance,coastal,onDeck};
}

const routeDistances=new Map(Object.values(SPECS).map(({route})=>[route,distanceToPaths([route])]));
export function pathDistance(route,x,z) {
  const distance=routeDistances.get(route)??distanceToPaths([route]);
  return distance(x,z);
}
