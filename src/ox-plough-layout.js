// The blade moves along the furrow. The animal leads the point by 1.785 m.
const centre={x:-4.60,z:12.40},angle=65*Math.PI/180,length=5.50,spacing=1.12;
const c=Math.cos(angle),s=Math.sin(angle);
function at(u,v){return {x:centre.x+u*c-v*s,z:centre.z+u*s+v*c};}
export const OX_PLOT={...centre,id:'oxField',name:'구름재 공동 경작지',length,spacing,angle,at,pin:at(0,-2.12)};
export function oxRowAt(x,z,margin=0){
  const dx=x-centre.x,dz=z-centre.z,u=dx*c+dz*s,v=-dx*s+dz*c;
  if(Math.abs(u)>length/2+margin)return null;
  const i=Math.round(v/spacing)+1;
  return i>=0&&i<3&&Math.abs(v-(i-1)*spacing)<=.48+margin?i:null;
}
function straight(row,f){
  const d=row===1?-1:1,p=at(d*(-length/2+length*f+1.785),(row-1)*spacing);
  return {...p,angle:angle+(d<0?Math.PI:0)};
}

// Steering bends in 12-degree steps, sampled every 40 cm on the actual highland terrain.
// The long first-to-third journey skirts the crop planted in the intervening row.
function turningPath(first,last,bends){
  const points=[straight(first,1)];
  for(const bend of bends){
    const p=points.at(-1),delta=bend*Math.PI/15,mid=p.angle+delta*.5;
    points.push({x:p.x+.4*Math.cos(mid),z:p.z+.4*Math.sin(mid),angle:p.angle+delta});
  }
  const end=straight(last,0),prev=points.at(-1);
  end.angle=prev.angle+Math.atan2(Math.sin(end.angle-prev.angle),Math.cos(end.angle-prev.angle));
  points.push(end);return points;
}
const turns={
  '0/1':turningPath(0,1,[0,0,-1,-2,-2,-2,-2,-2,-2,-2,-2,-2,0,0,0,0,1,1,0,0,0,1,0,0]),
  '1/2':turningPath(1,2,[0,-1,-2,-2,-2,0,-1,-1,-1,0,0,0,1,0,0,0,0,1,0,0,0,0,2,2,0,0,0,-2,0,-2,-2,-2,-2,-2,-2,-2,-2,0,-1,0,0,0,0,-1,0,0,1,-1,0,1,0,0,2,1,0,0,0,2,2,0,0,-1,1,0,1]),
  '0/2':turningPath(0,2,[0,0,1,2,2,0,0,0,1,0,1,1,2,2,-1,0,0,0,0,0,0,0,0,2,0,0,0,0,0,0,0,0,-1,0,0,0,-1,0,0,0,0,1,2,2,2,0,1,1,1,0,0,0,0,1,0,-1,0,1,0,2,0,1,0,0,1,2,1,0,-1,0,1,1])
};
export function oxPoseForJob(job){
  if(!job)return null;
  let p,distance=job.fraction*length;
  if(job.turning){
    const curve=turns[job.row+'/'+job.next],time=job.fraction*(curve.length-1);
    const index=Math.min(curve.length-2,Math.floor(time)),a=curve[index],b=curve[index+1],f=time-index;
    p={x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,angle:a.angle+(b.angle-a.angle)*f};
    distance=length+time*.4;
  }else p=straight(job.row,job.fraction);
  return {x:p.x,z:p.z,heading:Math.PI/2-p.angle,distance,working:!job.turning,walking:true};
}
