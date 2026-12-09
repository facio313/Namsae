import {BORDER_CROWNS,BORDER_CROWN_WIDTH,BORDER_TROUGH_OFFSET,borderCrownPose} from './border-layout.js';
export {BORDER_CROWNS,borderCrownPose} from './border-layout.js';

export const BEDS = [[-3, 0], [3, 0], [-3, 3.8], [3, 3.8]];
export const SPAWN = {x: 0, z: 1.9};
export const BED_CELL_SPACING={x:1.29,z:1};
export function cellPosition(bed, cell) {
  return {x:BEDS[bed][0]+((cell%3)-1)*BED_CELL_SPACING.x,z:BEDS[bed][1]+(cell<3?-.5:.5)*BED_CELL_SPACING.z};
}
export function runnerCupSite(bed,cell){
  const plant=cellPosition(bed,cell);
  return {x:plant.x+(cell%3===2?-.30:.30),z:BEDS[bed][1]+(cell<3?-.86:.86)};
}
export function borderCrownPosition(bed,crown,flowerId){
  if(!BEDS[bed]||!Number.isInteger(crown)||crown<0||crown>=BORDER_CROWNS)return null;
  const pose=borderCrownPose(bed,crown,flowerId);
  const x=BEDS[bed][0]+BORDER_TROUGH_OFFSET+(pose?.x??0)*BORDER_CROWN_WIDTH;
  const z=BEDS[bed][1]+(pose?.z??(-.72+1.44*crown/(BORDER_CROWNS-1)));
  return {x,z};
}
export function borderApproachCell(crown){return crown<3?2:5;}
export function insideBed(x, z, margin = 0) {
  const halfWidth=2.15+margin,halfDepth=1.10+margin;
  for(const bed of BEDS){
    if(Math.abs(x-bed[0])<halfWidth&&Math.abs(z-bed[1])<halfDepth)return true;
  }
  return false;
}
export function approachSpot(bed,cell,player) {
  const [cx,cz]=BEDS[bed];
  const at=cellPosition(bed,cell);
  const choices=[{x:at.x,z:cz+(cell<3?-1.53:1.53)}];
  if(cell%3 !== 1) choices.push({x:cx+(cell%3===0?-2.57:2.57),z:at.z});
  return choices.sort((a,b)=>Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z))[0];
}
// Test the closest point of a walking segment against each round footprint.
// A path that only grazes a tree can enter its roots between floor samples.
export function clearsRoundObstacles(a,b,obstacles,padding,raisedDeck){
  const dx=b.x-a.x,dz=b.z-a.z,squared=dx*dx+dz*dz;
  const minX=Math.min(a.x,b.x),maxX=Math.max(a.x,b.x),minZ=Math.min(a.z,b.z),maxZ=Math.max(a.z,b.z);
  for(const o of obstacles){
    const r=o.r+padding;
    if(o.x+r<minX||o.x-r>maxX||o.z+r<minZ||o.z-r>maxZ)continue;
    const fraction=squared?Math.max(0,Math.min(1,((o.x-a.x)*dx+(o.z-a.z)*dz)/squared)):0;
    const x=a.x+fraction*dx,z=a.z+fraction*dz;
    if((o.x-x)**2+(o.z-z)**2<r*r&&!raisedDeck?.(x,z))return false;
  }
  return true;
}

export function clearSegment(a,b,walkable,across) {
  if(across&&!across(a,b))return false;
  const dx=b.x-a.x,dz=b.z-a.z;
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.16));
  let previousX=a.x,previousZ=a.z;
  for(let i=1;i<=steps;i++){
    const t=i/steps, x=a.x+dx*t, z=a.z+dz*t;
    if(!walkable(x,z))return false;
    // A diagonal can cut the corner of a raised bed between two legal
    // samples. Check the other corners of the swept rectangle as well.
    if(dx!==0 && dz!==0 && (!walkable(x,previousZ) || !walkable(previousX,z)))return false;
    previousX=x;previousZ=z;
  }
  return true;
}
// A half-metre grid keeps narrow garden aisles accessible to click movement.
export function findPath(start,goal,walkable,across) {
  if(!walkable(goal.x,goal.z))return [];
  if(clearSegment(start,goal,walkable,across))return [goal];
  const step=.5;
  const grid=n=>Math.round(n/step);
  const key=(x,z)=>x+','+z;
  const sx=grid(start.x),sz=grid(start.z);
  const root={x:sx,z:sz,g:0,f:0,parent:null};
  const open=[root], best=new Map([[key(sx,sz),0]]);
  const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
  let steps=0;
  while(open.length && steps++<10000){
    let low=0;
    for(let i=1;i<open.length;i++)if(open[i].f<open[low].f)low=i;
    const n=open[low];open[low]=open[open.length-1];open.pop();
    if(n.g>best.get(key(n.x,n.z)))continue;
    const p=n.parent?{x:n.x*step,z:n.z*step}:start;
    if(Math.hypot(p.x-goal.x,p.z-goal.z)<1.1 && clearSegment(p,goal,walkable,across)){
      const path=[goal];
      for(let o=n;o.parent;o=o.parent)path.unshift({x:o.x*step,z:o.z*step});
      const out=[];
      let from=start;
      for(let i=0;i<path.length;){
        let end=i;
        while(end+1<path.length && clearSegment(from,path[end+1],walkable,across))end++;
        out.push(path[end]);from=path[end];i=end+1;
      }
      return out;
    }
    for(const [dx,dz] of dirs){
      const x=n.x+dx,z=n.z+dz, wx=x*step,wz=z*step;
      if(Math.abs(wx)>45||Math.abs(wz)>45)continue;
      const k=key(x,z),g=n.g+Math.hypot(dx,dz)*step;
      if(g>=(best.get(k)??Infinity) || !clearSegment(p,{x:wx,z:wz},walkable,across))continue;
      best.set(k,g);open.push({x,z,g,f:g+Math.hypot(goal.x-wx,goal.z-wz),parent:n});
    }
  }
  return [];
}
