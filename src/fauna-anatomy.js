import {Color,DynamicDrawUsage,Matrix3,Matrix4,Quaternion,Vector3} from 'three';
import {Form,point} from './model-form.js';

const turn=Math.PI*2;

// Longitudinal sections give the animal a single continuous back and belly.
// [z, centerY, halfWidth, halfHeight]; side markings follow the actual skin.
export function contours(form,sections,sides,skin,blend=false){
  const rows=sections.map(([z,y,w,h,taper=0])=>Array.from({length:sides},(_,i)=>{
    const a=turn*i/sides,horizontal=w*(1-taper*Math.max(0,-Math.sin(a)));
    return point(horizontal*Math.cos(a),y+h*Math.sin(a),z);
  }));
  const normals=rows.map((row,j)=>row.map((_,i)=>{
    const around=row[(i+1)%sides].clone().sub(row[(i+sides-1)%sides]);
    const along=rows[Math.min(j+1,rows.length-1)][i].clone().sub(rows[Math.max(0,j-1)][i]);
    return around.cross(along).normalize();
  }));
  const color=new Color();
  const vertexTints=blend?rows.map((row,j)=>row.map((_,i)=>new Color(skin(sections[j][0],Math.sin(turn*i/sides),j,i)))):null;
  for(let j=1;j<rows.length;j++)for(let i=0;i<sides;i++){
    const k=(i+1)%sides,sine=Math.sin(turn*(i+.5)/sides),z=(sections[j-1][0]+sections[j][0])*.5;
    const tint=skin(z,sine,j,i);
    color.set(tint);
    const from=rows[j-1],to=rows[j],a=normals[j-1],b=normals[j];
    const start=form.colors.length;
    form.triangle(from[i],from[k],to[k],color,[a[i],a[k],b[k]]);
    form.triangle(from[i],to[k],to[i],color,[a[i],b[k],b[i]]);
    if(vertexTints){
      const l=vertexTints[j-1],r=vertexTints[j];
      [l[i],l[k],r[k],l[i],r[k],r[i]].forEach((t,index)=>t.toArray(form.colors,start+index*3));
    }
  }
  for(const j of [0,sections.length-1]){
    const ring=rows[j],middle=point(0,sections[j][1],sections[j][0]);
    for(let i=0;i<sides;i++){
      const next=(i+1)%sides,tint=skin(sections[j][0],Math.sin(turn*(i+.5)/sides),j,i);
      if(j===0)form.triangle(middle,ring[next],ring[i],tint);
      else form.triangle(middle,ring[i],ring[next],tint);
    }
  }
}

export class FaunaForm extends Form {
  constructor(){super();this.links=[];}
  link(name,start,end,draw){
    const first=this.positions.length/3;
    draw();
    this.links.push({name,start,end,first,last:this.positions.length/3});
  }
}

// The same posed CPU vertices are seen by the colorless visibility query and
// the lit scene. Only the limb ranges are streamed; a sleeping animal keeps
// its last buffers and all three instanced meshes throughout its life.
export function fitFaunaLimbs(form,geometry){
  if(!form.links.length)return null;
  const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal');
  const pos=p.array.slice(),norm=n.array.slice(),links=new Map();
  p.setUsage(DynamicDrawUsage);n.setUsage(DynamicDrawUsage);
  for(const link of form.links){
    const direction=link.end.clone().sub(link.start),length=direction.length();
    links.set(link.name,{...link,direction:direction.divideScalar(length),length,lastStart:null,lastEnd:null});
  }
  const ray=new Vector3(),quaternion=new Quaternion(),rotation=new Matrix4();
  const basis=new Matrix3(),normalBasis=new Matrix3(),offset=new Vector3();
  let first=Infinity,last=0;
  function set(name,start,end){
    const b=links.get(name);
    if(b.lastStart&&start.distanceToSquared(b.lastStart)<4e-10&&end.distanceToSquared(b.lastEnd)<4e-10)return;
    ray.subVectors(end,start);
    const length=ray.length(),scale=length/b.length;
    if(length<.00001)return;
    if(!b.lastStart){b.lastStart=start.clone();b.lastEnd=end.clone();}
    else{b.lastStart.copy(start);b.lastEnd.copy(end);}
    ray.divideScalar(length);quaternion.setFromUnitVectors(b.direction,ray);
    rotation.makeRotationFromQuaternion(quaternion);
    basis.setFromMatrix4(rotation);normalBasis.copy(basis);
    const transformed=basis.elements,normals=normalBasis.elements;
    // Stretch only along the bone; normal vectors use the inverse stretch.
    // Build both affine matrices once for the joint, not for every vertex.
    for(let col=0;col<3;col++)for(let row=0;row<3;row++){
      const i=col*3+row,coefficient=ray.getComponent(row)*b.direction.getComponent(col);
      transformed[i]+=coefficient*(scale-1);normals[i]+=coefficient*(1/scale-1);
    }
    offset.copy(b.start).applyMatrix3(basis).negate().add(start);
    for(let i=b.first*3;i<b.last*3;i+=3){
      const x=pos[i],y=pos[i+1],z=pos[i+2],nx=norm[i],ny=norm[i+1],nz=norm[i+2];
      p.array[i]=transformed[0]*x+transformed[3]*y+transformed[6]*z+offset.x;
      p.array[i+1]=transformed[1]*x+transformed[4]*y+transformed[7]*z+offset.y;
      p.array[i+2]=transformed[2]*x+transformed[5]*y+transformed[8]*z+offset.z;
      n.array[i]=normals[0]*nx+normals[3]*ny+normals[6]*nz;
      n.array[i+1]=normals[1]*nx+normals[4]*ny+normals[7]*nz;
      n.array[i+2]=normals[2]*nx+normals[5]*ny+normals[8]*nz;
    }
    first=Math.min(first,b.first);last=Math.max(last,b.last);
  }
  function flush(){
    if(last===0)return;
    for(const attribute of [p,n]){
      // Pending updates may span several simulation frames before a draw.
      for(const range of attribute.updateRanges){
        first=Math.min(first,range.start/3);last=Math.max(last,(range.start+range.count)/3);
      }
      attribute.clearUpdateRanges();attribute.addUpdateRange(first*3,(last-first)*3);attribute.needsUpdate=true;
    }
    first=Infinity;last=0;
  }
  return {set,flush};
}

export function limb(name,form,hip,knee,ankle,toe,{upper,lower,sole,radii,pad,claws=false,front=false,web=false,bands=false}){
  const side=Math.sign(hip.x),[thigh,shin,heel,digit]=radii;
  form.link(name+' thigh',hip,knee,()=>{
    const muscle=hip.clone().lerp(knee,.50),axis=knee.clone().sub(hip);
    const q=new Quaternion().setFromUnitVectors(point(0,1,0),axis.clone().normalize());
    form.oval(muscle,point(thigh,axis.length()*.65,thigh*.92),upper,q);
    form.stem(hip,knee,thigh*.63,shin*.81,upper,9);
    if(bands){
      for(const t of [.34,.62]){
        const top=hip.clone().lerp(knee,t),edge=top.clone();
        top.x+=side*thigh*.43;top.y+=thigh*.88;
        edge.x+=side*thigh*.91;edge.y+=thigh*.47;edge.z+=shin*.27;
        form.stem(top,edge,thigh*.09,thigh*.044,'#71975c',7);
      }
    }
  });
  form.link(name+' shin',knee,ankle,()=>{
    form.stem(knee,ankle,shin,heel,lower,9);
    const joint=knee.clone().lerp(ankle,.12);
    form.rock(joint,point(shin*1.02,shin*.93,shin*1.02),lower,true);
  });
  form.link(name+' foot',ankle,toe,()=>{
    form.stem(ankle,toe,heel,heel*.60,sole,8);
    const count=claws||!front?5:4;
    const scale=toe.distanceTo(ankle),angle=claws?.90:1.14;
    const forward=toe.clone().sub(ankle);forward.y=0;forward.normalize();
    const across=point(forward.z*side,0,-forward.x*side);
    let last=null;
    for(let i=0;i<count;i++){
      const u=i/(count-1),s=(u-.46)*angle*2,span=Math.sin((u+.03)*Math.PI)*.63+.86;
      const finger=forward.clone().multiplyScalar(Math.cos(s)).addScaledVector(across,Math.sin(s));
      const base=toe.clone().addScaledVector(across,(u-.5)*heel*1.4),knuckle=base.clone().addScaledVector(finger,scale*.46*span);
      knuckle.y=ankle.y*.33;
      const tip=knuckle.clone().addScaledVector(finger,scale*(claws?.46:.60)*span);
      tip.addScaledVector(across,(u-.5)*scale*.13);tip.y=claws?.0014:.0019;
      form.stem(base,knuckle,digit*1.03,digit*.74,sole,6);
      form.stem(knuckle,tip,digit*.79,digit*(claws?.40:.63),pad,6);
      if(claws){
        const nail=tip.clone().addScaledVector(finger,digit*1.75);nail.y=.0007;
        form.stem(tip,nail,digit*.46,digit*.10,'#9d906d',5);
      }else form.oval(tip,point(digit*1.95,digit*.75,digit*1.66),pad);
      if(web&&last){
        const bridge=knuckle.clone().lerp(tip,.10),other=last.clone().lerp(base,.16);
        form.triangle(base,bridge,other,sole);
      }
      last=knuckle;
    }
  });
  return {name,hip,knee,ankle,toe};
}

// The splayed elbow is solved in the original bend plane. During stance a
// foot stays on the stone even while the pelvis moves over it.
export function footSolver(leg){
  const {hip,knee,ankle,toe}=leg,upper=hip.distanceTo(knee),lower=knee.distanceTo(ankle);
  const axis=new Vector3(),out=new Vector3(),elbow=new Vector3(),hipNow=new Vector3(),foot=new Vector3(),end=new Vector3();
  return function pose(rig,bodyX,bodyY,bodyZ,x,y,z,heelLift=0,toeX=x,toeZ=z){
    hipNow.copy(hip);hipNow.x+=bodyX;hipNow.y+=bodyY;hipNow.z+=bodyZ;
    foot.copy(ankle);foot.x+=x;foot.y+=y+heelLift;foot.z+=z;
    end.copy(toe);end.x+=toeX;end.y+=y;end.z+=toeZ;
    axis.subVectors(foot,hipNow);const distance=Math.max(.0001,axis.length());axis.divideScalar(distance);
    out.subVectors(knee,hip);out.addScaledVector(axis,-out.dot(axis)).normalize();
    const along=Math.max(0,Math.min(upper,(upper*upper-lower*lower+distance*distance)/(2*distance)));
    elbow.copy(hipNow).addScaledVector(axis,along).addScaledVector(out,Math.sqrt(Math.max(0,upper*upper-along*along)));
    rig.set(leg.name+' thigh',hipNow,elbow);rig.set(leg.name+' shin',elbow,foot);rig.set(leg.name+' foot',foot,end);
  };
}
