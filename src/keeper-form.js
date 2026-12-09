import * as THREE from 'three';
import {Form,point} from './model-form.js';
import {frontSurface} from './gardener-surface.js';
export {frontSurface};

export {point as P};
export const TAU=2*Math.PI;

// Weight the finish with the rigid joint. This keeps glaze, glass, canvas and
// brass in a single opaque mesh. Later, nested marks override their substrate.
export class KeeperForm extends Form {
  constructor(){super();this.coatings=[];this.distant=[];}
  shape(geometry,position,scale,tint,rotation){
    const start=this.indices.length,base=this.positions.length/3;
    super.shape(geometry,position,scale,tint,rotation);
    // A thread or rivet smaller than one pixel at the far threshold has no
    // silhouette there. Keep its authored mesh for close views and photos.
    const sizes=[scale.x,scale.y,scale.z].sort((a,b)=>a-b);
    if(sizes[1]<.0125&&sizes[2]<.25){
      this.distant.push({start,end:this.indices.length,indices:[]});
    }else if(geometry.type==='SphereGeometry'){
      const w=geometry.parameters.widthSegments,h=geometry.parameters.heightSegments;
      if(w%2||h%2)return;
      const indices=[];
      for(let row=0;row<h;row+=2)for(let col=0;col<w;col+=2){
        const b=base+row*(w+1)+col,a=b+2,c=b+2*(w+1),d=c+2;
        if(row>0)indices.push(a,b,d);
        if(row<h-2)indices.push(b,c,d);
      }
      this.distant.push({start,end:this.indices.length,indices});
    }
  }
  farIndices(){
    const far=[];let from=0;
    for(const change of this.distant){
      for(let i=from;i<change.start;i++)far.push(this.indices[i]);
      far.push(...change.indices);
      from=change.end;
    }
    for(let i=from;i<this.indices.length;i++)far.push(this.indices[i]);
    return far;
  }
  coat(finish,draw){
    const range={from:this.positions.length/3,to:0,finish};
    this.coatings.push(range);
    draw();
    range.to=this.positions.length/3;
  }
  finishes(){
    const types=new Uint8Array(this.positions.length/3);
    for(const {from,to,finish} of this.coatings)types.fill(finish,from,to);
    return types;
  }
}

export function line(f,a,b,r,color,top=r,sides=6){f.stem(a,b,r,top,color,sides);}
export function cord(f,xyz,r,color,sides=6){
  for(let i=1;i<xyz.length;i++)line(f,point(...xyz[i-1]),point(...xyz[i]),r,color,r,sides);
}
export function ring(f,center,rx,rz,r,color,segments=18){
  let previous=point(center.x+rx,center.y,center.z);
  for(let i=1;i<=segments;i++){
    const a=i*TAU/segments,next=point(center.x+Math.cos(a)*rx,center.y,center.z+Math.sin(a)*rz);
    line(f,previous,next,r,color,r,5);previous=next;
  }
}
export function quad(f,a,b,c,d,color){
  f.triangle(a,b,c,color);f.triangle(a,c,d,color);
}
// Thread on a garment follows its surface. A ribbon is enough here; reserve
// capped tubes for a free silhouette, a handle, or a rope that leaves the cloth.
export function radialStitch(f,a,b,width,color){
  const start=f.indices.length;
  const outward=point((a.x+b.x)*.5,0,(a.z+b.z)*.5);
  const axis=b.clone().sub(a).cross(outward).normalize().multiplyScalar(width);
  quad(f,a.clone().sub(axis),a.clone().add(axis),b.clone().add(axis),b.clone().sub(axis),color);
  if(width<.0032)f.distant.push({start,end:f.indices.length,indices:[]});
}
export function strip(f,edges,color){
  for(let i=1;i<edges.length;i++){
    const [a,b]=edges[i-1],[d,c]=edges[i];
    quad(f,point(...a),point(...b),point(...c),point(...d),Array.isArray(color)?color[i-1]:color);
  }
}

// A spun pot, rolled brim or gathered coat. The section can shift and bend
// around the axis; normals are computed from the surface rather than a cylinder.
export function profile(f,center,rings,colors,segments=20,deform=null){
  const start=f.positions.length/3,tint=new THREE.Color(),rows=[];
  for(const [j,[y,rx,rz,ox=0,oz=0]] of rings.entries()){
    const row=[];
    for(let k=0;k<segments;k++){
      const a=k*TAU/segments,p=point(ox+Math.cos(a)*rx,y,oz+Math.sin(a)*rz);
      if(deform)deform(p,a,j);
      row.push(p.add(center));
    }
    rows.push(row);
  }
  for(let j=0;j<rows.length;j++)for(let k=0;k<segments;k++){
    const row=rows[j],p=row[k],previous=rows[Math.max(j-1,0)],next=rows[Math.min(j+1,rows.length-1)];
    const n=next[k].clone().sub(previous[k]).cross(row[(k+1)%segments].clone().sub(row[(k+segments-1)%segments])).normalize();
    f.positions.push(p.x,p.y,p.z);f.normals.push(n.x,n.y,n.z);
    const color=typeof colors==='string'?colors:colors[Math.min(colors.length-1,j)];
    tint.set(color);
    const variance=.992+.014*Math.sin(k*TAU/segments*3+.7*j);
    f.colors.push(tint.r*variance,tint.g*variance,tint.b*variance);
    if(j){
      const a=start+(j-1)*segments+k,b=start+(j-1)*segments+(k+1)%segments;
      f.indices.push(a,a+segments,b,b,a+segments,b+segments);
    }
  }
  return rows;
}

export function fittedPlate(f,rows,xy,color,{lift=.0015,thickness=.007,rim=color,bevel=.09}={}){
  const polygon=xy.map(([x,y])=>new THREE.Vector2(x,y));
  const center=polygon.reduce((v,p)=>v.add(p),new THREE.Vector2()).multiplyScalar(1/polygon.length);
  const inner=polygon.map(p=>p.clone().lerp(center,bevel*.35));
  const sampled=new Map();
  function surface(uv){
    const key=Math.round(uv.x*1e5)+','+Math.round(uv.y*1e5);
    if(sampled.has(key))return sampled.get(key);
    const z=frontSurface(rows,uv.x,uv.y);
    if(z===null)throw new RangeError('A fitting extends beyond its shell');
    const p=point(uv.x,uv.y,z);sampled.set(key,p);return p;
  }
  const face=uv=>surface(uv).clone().add(point(0,0,lift+thickness));
  const edge=uv=>surface(uv).clone().add(point(0,0,lift));
  // Subdivide the facing onto the actual shell. A broad, flat triangle would
  // cut through a convex oilskin coat and leave holes across the lapel.
  function tile(a,b,c){
    const ab=a.distanceToSquared(b),bc=b.distanceToSquared(c),ca=c.distanceToSquared(a);
    if(Math.max(ab,bc,ca)<.025*.025){f.triangle(face(a),face(b),face(c),color);return;}
    if(ab>=bc&&ab>=ca){const m=a.clone().lerp(b,.5);tile(a,m,c);tile(m,b,c);}
    else if(bc>=ca){const m=b.clone().lerp(c,.5);tile(a,b,m);tile(a,m,c);}
    else{const m=c.clone().lerp(a,.5);tile(a,b,m);tile(m,b,c);}
  }
  const faces=THREE.ShapeUtils.triangulateShape(inner,[]);
  for(const [a,b,c] of faces)tile(inner[a],inner[b],inner[c]);
  for(let j=0;j<polygon.length;j++){
    const k=(j+1)%polygon.length,segments=Math.max(1,Math.ceil(polygon[j].distanceTo(polygon[k])/.020));
    for(let i=0;i<segments;i++){
      const u=i/segments,v=(i+1)/segments;
      quad(f,edge(polygon[j].clone().lerp(polygon[k],u)),edge(polygon[j].clone().lerp(polygon[k],v)),
        face(inner[j].clone().lerp(inner[k],v)),face(inner[j].clone().lerp(inner[k],u)),rim);
    }
  }
}

export function iris(f,x,y,z,rx,ry,tint){
  f.coat(3,()=>f.oval(point(x,y,z-.001),point(rx*1.05,ry*1.06,.0050),'#50695b'));
  f.coat(5,()=>f.oval(point(x,y,z+.0036),point(rx*.82,ry*.81,.0024),tint));
  f.coat(3,()=>f.oval(point(x+.0015,y,z+.0060),point(rx*.35,ry*.48,.0012),'#3d4d40'));
  f.coat(5,()=>f.oval(point(x-rx*.24,y+ry*.28,z+.0074),point(rx*.14,ry*.16,.0010),'#e4edd5'));
}

export function optic(f,x,y,z,rx,ry,rim){
  const p=(d,sx,sy,sz,color)=>f.oval(point(x,y,z+d),point(rx*sx,ry*sy,sz),color);
  f.coat(0,()=>p(-.003,1.1,1.12,.025,'#435349'));
  f.coat(2,()=>p(.007,1.01,1.03,.021,rim));
  f.coat(3,()=>p(.018,.86,.85,.017,'#263e39'));
  // Lens cap naturally reads under grazing daylight as well as indoors.
  f.coat(3,()=>p(.023,.65,.63,.014,'#46675b'));
}

export function fastener(f,x,y,z,r,color='#b19762'){
  const start=point(x,y,z),end=point(x,y,z+.009);
  f.coat(2,()=>line(f,start,end,r,color,r*.95,9));
  line(f,point(x-r*.45,y+r*.18,end.z+.0008),point(x+r*.40,y-r*.15,end.z+.0008),r*.095,'#6e6652');
}
