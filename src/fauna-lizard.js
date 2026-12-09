import {MathUtils,Vector3} from 'three';
import {point,randomSource} from './model-form.js';
import {FaunaForm,contours,limb,footSolver} from './fauna-anatomy.js';

export const LIZARD_FOCUS_HEIGHT=.043;

const TAU=Math.PI*2,brown='#ac8858',flank='#836949',belly='#ddc8a0',ivory='#dec996';
const p=point;

function bodySkin(z,sin,j,i){
  if(sin<-.25)return belly;
  if(sin<.12)return ivory;
  if(sin<.42)return flank;
  if(sin<.64)return '#d1bd89';
  return (i+j)%5===0?'#b59767':brown;
}
const trunk=[[-.076,.025,.012,.010],[-.061,.030,.024,.015],[-.046,.033,.032,.020],[-.022,.034,.035,.024],
  [0,.035,.036,.024],[.024,.036,.034,.022],[.042,.038,.027,.018],[.054,.039,.018,.014]];
const headRings=[[-.024,.002,.010,.008],[-.012,.002,.021,.013],[.001,.004,.027,.016],[.016,.004,.028,.017],
  [.032,.002,.024,.014],[.046,.001,.017,.010],[.058,0,.008,.006],[.064,-.001,.001,.002]];

// Pigment lies against the actual polygonal surface. Both ends of a spot
// follow the taper of the animal instead of projecting above its back.
function skinPoint(sections,sides,z,angle){
  let j=1;
  while(j<sections.length-1&&sections[j][0]<z)j++;
  const a=sections[j-1],b=sections[j],t=MathUtils.clamp((z-a[0])/(b[0]-a[0]),0,1);
  const width=MathUtils.lerp(a[2],b[2],t),height=MathUtils.lerp(a[3],b[3],t);
  const v=angle*sides/TAU,i=Math.floor(v),left=i*TAU/sides,right=(i+1)*TAU/sides;
  const nx=MathUtils.lerp(Math.cos(left),Math.cos(right),v-i),ny=MathUtils.lerp(Math.sin(left),Math.sin(right),v-i);
  const normal=p(nx/width,ny/height,0).normalize();
  return {at:p(nx*width,MathUtils.lerp(a[1],b[1],t)+ny*height,z).addScaledVector(normal,.00032),normal};
}
function paintSpot(form,rings,count,z,theta,span,depth,slant,color){
  const centre=skinPoint(rings,count,z,theta),edge=[];
  for(let i=0;i<8;i++){
    const a=TAU*i/8,shift=Math.cos(a);
    edge.push(skinPoint(rings,count,z+depth*(Math.sin(a)+slant*shift),theta+span*shift));
  }
  for(let i=0;i<edge.length;i++){
    const a=edge[i],b=edge[(i+1)%edge.length];
    form.triangle(centre.at,a.at,b.at,color,[centre.normal,a.normal,b.normal]);
  }
}
function dorsalPattern(form){
  const rng=randomSource(1762);
  for(const side of [-1,1])for(let i=0;i<12;i++){
    const z=-.057+i*.0081+(rng()-.5)*.0017,outer=.52+rng()*.18;
    const angle=a=>side>0?a:Math.PI-a;
    paintSpot(form,trunk,24,z,angle(outer),.13+rng()*.13,.0023+rng()*.0016,side*.47,i%4?'#806447':'#8c7050');
    if(i%3!==1)paintSpot(form,trunk,24,z+.0015,angle(1.05+rng()*.13),.09+rng()*.085,.0016+rng()*.0014,-side*.53,'#cbb78b');
  }
}
function headSkin(f){
  contours(f,headRings,20,(_z,h)=>h<-.22?belly:h<.10?'#927452':h<.34?'#c3a77c':'#b4925b',true);
  paintSpot(f,headRings,20,.018,Math.PI/2,.32,.0068,0,'#ba9865');
  paintSpot(f,headRings,20,.035,Math.PI/2,.28,.0056,0,'#bfa16f');
  for(const s of [-1,1]){
    const angle=a=>s>0?a:Math.PI-a;
    paintSpot(f,headRings,20,.010,angle(.98),.17,.0052,s*.30,'#a6885a');
    paintSpot(f,headRings,20,.028,angle(.97),.15,.0041,-s*.26,'#c2a676');
    // The eye sits within the orbital rim, with the ear opening behind it.
    f.oval(p(s*.026,.0075,.018),p(.0038,.0057,.0075),'#806642');
    f.oval(p(s*.0278,.0082,.019),p(.0037,.0048,.0060),'#ba9a59');
    f.oval(p(s*.030,.0087,.0198),p(.0022,.0035,.0036),'#302f28');
    f.rock(p(s*.0312,.0102,.021),p(.0010,.0010,.0010),'#e8dbbc');
    f.oval(p(s*.0247,.0010,-.003),p(.0018,.0030,.0028),'#71563c');
    f.oval(p(s*.014,.0046,.050),p(.0018,.0012,.0019),'#6f5238');
    const lip=[p(s*.025,-.004,.007),p(s*.025,-.004,.024),p(s*.014,-.0036,.049),p(s*.003,-.002,.061)];
    for(let i=1;i<lip.length;i++)f.stem(lip[i-1],lip[i],.00087,.00051,'#816851',5);
    const brow=[p(s*.025,.0104,.011),p(s*.026,.0131,.020),p(s*.0197,.0117,.034)];
    for(let i=1;i<brow.length;i++)f.stem(brow[i-1],brow[i],.00115,.00091,'#c8b287',6);
  }
}

// Alternating diagonal footfalls. During the stance portion z changes by the
// exact opposite of the trunk's displacement, anchoring the toe on the stone.
const stride=.040,stance=.62;
export function reptileStep(travel,phase){
  const u=((travel/stride+phase)%1+1)%1;
  if(u<=stance)return {z:stride*(stance*.5-u),y:0,stance:true,heel:0};
  const t=(u-stance)/(1-stance),ease=t*t*(3-2*t),lift=Math.sin(Math.PI*t);
  return {z:stride*(-stance*.5+stance*ease),y:.0092*lift,stance:false,heel:.0032*lift};
}
const smooth=(x,a,b)=>MathUtils.smoothstep(x,a,b);

export function rockLizard(){
  const body=new FaunaForm(),head=new FaunaForm(),tail=new FaunaForm(),legs=[];
  contours(body,trunk,24,bodySkin,true);
  dorsalPattern(body);headSkin(head);
  for(const s of [-1,1])for(const front of [false,true]){
    const hip=p(s*.024,.033,front?.035:-.044),knee=p(s*(front?.046:.057),.023,front?.012:-.025);
    const ankle=p(s*(front?.054:.052),.0065,front?.041:-.063),toe=p(s*(front?.059:.061),.0032,front?.052:-.054);
    const leg=limb((s<0?'left':'right')+(front?' front':' back'),body,hip,knee,ankle,toe,
      {upper:brown,lower:flank,sole:'#b39667',radii:front?[.0077,.0055,.0038,.0012]:[.0107,.0070,.0047,.0015],pad:'#bda57a',claws:true});
    legs.push({pose:footSolver(leg),ankle,toe,phase:(s<0)!==front?.5:0});
  }
  const chain=[[0,.000,.008,.017],[.003,-.002,-.025,.016],[.006,-.005,-.054,.013],[.008,-.010,-.081,.0089],
    [.010,-.015,-.109,.0061],[.011,-.019,-.135,.0035],[.010,-.022,-.159,.0008]];
  const bones=[];
  for(let i=1;i<chain.length;i++){
    const [x,y,z,r]=chain[i-1],[x2,y2,z2,r2]=chain[i],a=p(x,y,z),b=p(x2,y2,z2),name='tail '+i;
    tail.link(name,a,b,()=>{
      const mid=a.clone().lerp(b,.63);
      tail.stem(a,mid,r,r*.37+r2*.63,i<4?brown:'#bd9f70',12);
      tail.stem(mid,b,r*.37+r2*.63,r2,i%2?'#9d7c51':'#b49866',12);
    });
    bones.push({name,a,b});
  }
  const ends=chain.map(()=>new Vector3());
  const face=-.72,turnDistance=4*stride,arc=2*stride/Math.PI,route=turnDistance+Math.PI*arc;
  const track={x:0,z:0,h:0},past={x:0,z:0,h:0},next={x:0,z:0,h:0},from=new Vector3(),to=new Vector3(),fromToe=new Vector3(),toToe=new Vector3();
  function along(path,q){
    const distance=((path%(2*route))+2*route)%(2*route);
    if(distance<=turnDistance){q.x=-arc;q.z=distance-turnDistance/2;q.h=0;}
    else if(distance<=route){q.h=(distance-turnDistance)/arc;q.x=-arc*Math.cos(q.h);q.z=turnDistance/2+arc*Math.sin(q.h);}
    else if(distance<=route+turnDistance){q.h=Math.PI;q.x=arc;q.z=turnDistance/2-(distance-route);}
    else{q.h=Math.PI+(distance-route-turnDistance)/arc;q.x=-arc*Math.cos(q.h);q.z=-turnDistance/2+arc*Math.sin(q.h);}
  }
  function touchdown(path,foot,q,v){
    along(path,q);const z=foot.z+stance*stride*.5,c=Math.cos(q.h),s=Math.sin(q.h);
    v.set(q.x+foot.x*c+z*s,0,q.z-foot.x*s+z*c);
  }
  function pose(t,still,rigs,world,write,site,shelf,focus){
    const c=((t%22)+22)%22;
    const out=smooth(c,10.2,11.10)*turnDistance;
    const turn=smooth(c,15.95,17.26)*Math.PI*arc;
    const back=smooth(c,17.5,18.42)*turnDistance;
    const home=smooth(c,19.63,21.70)*Math.PI*arc;
    const walk=still?0:out+turn+back+home;
    along(walk,track);const {x,z,h:heading}=track;
    const cadence=walk/stride*TAU,running=still?0:
      Math.sin(out/turnDistance*Math.PI)+Math.sin(back/turnDistance*Math.PI)+
      .64*(Math.sin(turn/arc)+Math.sin(home/arc));
    const sway=.0029*running*Math.sin(cadence),breath=still?0:.00085*Math.sin(t*1.6),bodyY=breath+.0011*running;
    const bodyZ=.00091*running*Math.sin(cadence*2);
    const cos=Math.cos(face),sin=Math.sin(face);
    world.position.set(site.x+x*cos+z*sin,shelf,site.z-x*sin+z*cos);
    world.rotation.set(0,face+heading,0);world.updateMatrix();
    const ch=Math.cos(heading),sh=Math.sin(heading);
    for(const leg of legs){
      const u=((walk/stride+leg.phase)%1+1)%1,start=walk-u*stride,s=reptileStep(walk,leg.phase);
      touchdown(start,leg.ankle,past,from);touchdown(start,leg.toe,past,fromToe);
      if(!s.stance){
        touchdown(start+stride,leg.ankle,next,to);touchdown(start+stride,leg.toe,next,toToe);
        const v=(u-stance)/(1-stance),blend=v*v*(3-2*v);from.lerp(to,blend);fromToe.lerp(toToe,blend);
      }
      const dx=from.x-track.x,dz=from.z-track.z,tx=fromToe.x-track.x,tz=fromToe.z-track.z;
      leg.pose(rigs[0],0,0,0,dx*ch-dz*sh-leg.ankle.x-sway,s.y-bodyY,
        dx*sh+dz*ch-leg.ankle.z-bodyZ,s.heel,tx*ch-tz*sh-leg.toe.x-sway,tx*sh+tz*ch-leg.toe.z-bodyZ);
    }
    rigs[0].flush();
    // Tail inertia propagates toward the tip instead of pivoting the tail as
    // a rigid stick. All neighboring sections share exactly the same joint.
    for(let i=0;i<chain.length;i++){
      const u=i/(chain.length-1),[bx,by,bz]=chain[i];
      ends[i].set(bx+u*u*(.020*Math.sin(t*.63-u*1.5)*(still?0:1)+running*.018*Math.sin(cadence-u*3.2)),
        by+.0025*u*Math.sin(t*.71)*(still?0:1),bz);
    }
    bones.forEach((bone,i)=>rigs[2].set(bone.name,ends[i],ends[i+1]));rigs[2].flush();
    write(0,sway,bodyY,bodyZ,0,0,0);
    write(1,sway,.040+bodyY,.049+bodyZ,-.11-.040*Math.sin(t*.86)*(still?0:1),
      still?0:.13*Math.sin(t*.62)-running*.052*Math.sin(cadence),0);
    write(2,sway,.025+bodyY,-.070+bodyZ,0,0,0);
    focus.copy(world.position);focus.y+=LIZARD_FOCUS_HEIGHT;
    return c<10.2||c>=19.6?'basking':'resting';
  }
  return {shapes:[body,head,tail],pose};
}
