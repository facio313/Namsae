import outlines from './crop-leaf-outlines.json' with {type:'json'};
import {BufferAttribute,Color} from 'three';
import {point,polar} from './model-form.js';

const tau=2*Math.PI;
const ink=new Color();
const half=outlines.grape;
const rim=[...half,...half.slice(1,-1).reverse().map(([x,z])=>[-x,z])];
const smallHalf=[0,2,4,6,8,10,13,16,18,20,23,26,30].map(i=>half[i]);
const youngRim=[...smallHalf,...smallHalf.slice(1,-1).reverse().map(([x,z])=>[-x,z])];
const at=(p,a,d,h)=>p.clone().add(polar(a,d,h));

export function grapeBlade(model,base,angle,length,droop,tint,young=false){
  const f=model.form,ca=Math.sin(angle),sa=Math.cos(angle),start=f.positions.length/3,uv=[];
  const tilt=.26*Math.sin(angle*2.13+base.x*3),interior=.235;
  function height(x,z){
    const t=Math.max(0,z),width=Math.abs(x);
    const upper=Math.abs(width-.50*z-.28*z*z),side=Math.abs(z-.45*width+.22*width*width);
    const basal=Math.abs(z+.82*width-.64*width*width);
    const shaft=Math.min(z>0?width:1,z>0?upper:1,side,basal),fan=Math.min(1,Math.hypot(x,z)*5.7);
    // The sheet folds along its radiating veins; the softer areas between
    // the veins rise unevenly before the tip bends down under its own weight.
    const fold=-.033*Math.exp(-((shaft/.042)**2))*fan;
    const buckle=(.018+.013*Math.sin(2.2*angle))*Math.sin(8.8*z+.8*Math.sin(angle))*x*x;
    return .107*Math.sin(t*Math.PI)-droop*(.39*t+.42*t*t)-.101*x*x+tilt*x+fold+buckle+(young?.32*width:0);
  }
  function add(x,z){
    const cross=x*length,forward=z*length,delta=.002;
    const dx=(height(x+delta,z)-height(x-delta,z))/(2*delta),dz=(height(x,z+delta)-height(x,z-delta))/(2*delta);
    const nx=-ca*dz+sa*dx,nz=-sa*dz-ca*dx,n=Math.hypot(nx,1,nz);
    f.positions.push(base.x+ca*forward-sa*cross,base.y+length*height(x,z),base.z+sa*forward+ca*cross);
    f.normals.push(nx/n,1/n,nz/n);ink.set(tint);
    const shade=1.02-.053*Math.abs(x)+.025*Math.sin(z*7+angle)+.030*Math.sin(3.1*x+2.6*z+angle);
    f.colors.push(ink.r*shade,ink.g*shade,ink.b*shade);uv.push(.5+x*.721,(z+.218)/1.23);
  }
  // A ray from the interior can only strike one margin. Express successive
  // teeth by distance along that ray, preserving the gaps between the lobes.
  add(0,interior);
  const outline=young?youngRim:rim,n=outline.length,boundary=[],inner=[];
  let previous=Math.PI+.001;
  for(const [x,z] of outline){
    let theta=Math.atan2(x,z-interior);
    if(theta>previous+.7)theta-=tau;
    theta=Math.min(theta,previous-.0016);previous=theta;
    const radius=Math.hypot(x,z-interior);
    boundary.push([Math.sin(theta)*radius,Math.cos(theta)*radius]);
  }
  // The soft inner lamina needs fewer sections than the sharply toothed rim.
  for(let i=0;i<n;i+=5){
    inner.push(i);const [x,z]=boundary[i];add(x*.43,interior+z*.43);
  }
  const outside=start+1+inner.length;
  for(const [x,z] of boundary)add(x,interior+z);
  for(let k=0;k<inner.length;k++){
    const a=start+1+k,b=start+1+(k+1)%inner.length,last=inner[k+1]??n;
    f.indices.push(start,a,b);
    for(let j=inner[k];j<last;j++)f.indices.push(a,outside+j,outside+(j+1)%n);
    f.indices.push(a,outside+last%n,b);
  }
  f.surface(start,'vine',uv);f.studySurface(start,'grape',uv,angle);
  model.leaves.push({start:start*3,end:f.colors.length});
  model.flex.push({start,end:f.positions.length/3,base,length});
}

export function grapeCluster(model,top,early,r,seed,colors){
  const f=model.form,s=early?.87:1,lean=seed*1.86+.4;
  const bloom=new Color(early?'#d9dfad':'#a094b0'),deep=new Color(early?'#849452':'#44374e');
  const axis=t=>at(top,lean,s*(.008+.021*t+.007*Math.sin(t*Math.PI)),s*(-.038-.194*t));
  const path=[top,axis(0),axis(.37),axis(.72),axis(1)];
  for(let k=1;k<path.length;k++)f.stem(path[k-1],path[k],s*(.009-.0013*k),s*(.008-.0012*k),'#949761',5);
  // Irregular shoulders taper into a single distal grape. Place the berries
  // first so no two pedicels terminate inside the same fruit.
  const count=[4,5,4,3,2,1],radius=[.038,.046,.041,.032,.019,.005];
  for(let row=0;row<count.length;row++){
    const t=row/(count.length-1),centerline=axis(t),forks=new Map();
    for(let i=0;i<count[row];i++){
      const a=tau*(i+.49*(row%2))/count[row]+lean+.31*row+.10*(r()-.5);
      const reach=radius[row]*s*(.95+.12*r()),width=(.0177+.0038*r())*s*(1-.05*t),height=width*(early?1.13:1.06);
      const center=at(centerline,a,reach,-(.010+.008*r())*s);
      // Adjacent berries share a branch of the rachis. Only the short
      // individual pedicel continues from that fork into the berry.
      const group=Math.floor(i/2);
      let shoulder=forks.get(group);
      if(!shoulder){
        const turn=a+(i+1<count[row]?Math.PI/count[row]:0);
        shoulder=at(centerline,turn,reach*.55,.008*s);forks.set(group,shoulder);
        f.stem(centerline,shoulder,.0031*s,.00215*s,'#99a06c',3);
      }
      const seat=at(center,a+Math.PI,width*.15,height*.96);
      f.stem(shoulder,seat,.0027*s,.0018*s,'#9eaa77',3);
      const start=f.colors.length;
      f.mappedShape(model.shapes.berry,center,point(width,height,width*(.94+.055*r())),i%3?'#95a16a':'#a3ae78',[.08*Math.sin(a),a,.08*Math.cos(a)],'bloom');
      const tint=new Color(colors[(i+row+seed)%colors.length]),end=f.colors.length,skin=new Float32Array(end-start);
      for(let k=start;k<end;k+=3){
        const nx=f.normals[k],ny=f.normals[k+1],nz=f.normals[k+2];
        const sun=.5+.5*(.38*nx+.64*ny+.66*nz);
        const patch=.5+.5*Math.cos(2.9*nx-2.1*nz+ny*3.2+a);
        ink.copy(tint).lerp(bloom,(.055+.14*sun)*(.55+.45*patch)).lerp(deep,.24*(1-sun)**2).toArray(skin,k-start);
        const gain=.93+.11*sun;f.colors[k]*=gain;f.colors[k+1]*=gain;f.colors[k+2]*=gain;
      }
      model.fruit.push({start,end,seat,skin,offset:.18*Math.sin(i*2.32+row*1.59+seed*.79)});
    }
  }
}

// Bend only the thin blade beyond its petiole. Retain the berries, supports
// and the wood on their original picking and harvesting positions.
export function grapeWaterPose(model,mesh){
  if(!model.flex.length)return;
  const pos=mesh.geometry.attributes.position,normal=mesh.geometry.attributes.normal;
  const delta=new Float32Array(pos.count*3),normals=new Float32Array(delta.length);
  for(const {start,end,base,length} of model.flex){
    for(let i=start;i<end;i++){
      const dx=pos.getX(i)-base.x,dz=pos.getZ(i)-base.z,d=Math.hypot(dx,dz);
      const t=Math.min(1,d/length),q=t*t;
      delta[i*3]=-dx*.065*q;delta[i*3+1]=-length*.22*q;delta[i*3+2]=-dz*.065*q;
      const nx=normal.getX(i),ny=normal.getY(i),nz=normal.getZ(i);
      const x=nx+.32*t*(dx/Math.max(.001,d))*ny,z=nz+.32*t*(dz/Math.max(.001,d))*ny,n=Math.hypot(x,ny,z)||1;
      normals[i*3]=x/n-nx;normals[i*3+1]=ny/n-ny;normals[i*3+2]=z/n-nz;
    }
  }
  const geometry=mesh.geometry;
  geometry.morphTargetsRelative=true;const wilt=new BufferAttribute(delta,3);wilt.name='vine-dry';
  geometry.morphAttributes.position=[wilt];geometry.morphAttributes.normal=[new BufferAttribute(normals,3)];
  mesh.updateMorphTargets();geometry.computeBoundingSphere();
}
