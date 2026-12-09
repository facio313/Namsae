import {Color,Vector3} from 'three';
import {detailGrid} from './botanical-detail.js';

// A continuous tapered axis for petioles, sheaths and curved panicles.
// Adjacent sections share rings and normals through each change of direction.
export function stalk(form,nodes,radii,colors,{sides=7,pattern,groove=0,capEnd=false}={}){
  if(nodes.length<2)return;
  const start=form.positions.length/3,uv=[],u=new Vector3(0,0,1),v=new Vector3(),axis=new Vector3(),normal=new Vector3(),color=new Color();
  for(let j=0;j<nodes.length;j++){
    const lo=Math.max(0,j-1),hi=Math.min(nodes.length-1,j+1);
    axis.subVectors(nodes[hi],nodes[lo]);const span=axis.length();
    if(span<.000001)axis.set(0,1,0);else axis.multiplyScalar(1/span);
    if(Math.abs(axis.dot(u))>.94)u.set(1,0,0);
    u.addScaledVector(axis,-axis.dot(u)).normalize();v.crossVectors(u,axis).normalize();
    color.set(form.palette?.[colors[j]]??colors[j]);
    const p=nodes[j],slope=(radii[lo]-radii[hi])/Math.max(.0001,span),t=j/(nodes.length-1);
    for(let i=0;i<=sides;i++){
      const a=i/sides*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
      normal.copy(u).multiplyScalar(c).addScaledVector(v,s);
      const radius=radii[j]*(1-groove*Math.max(0,c)**5*(1-.65*t));
      form.positions.push(p.x+normal.x*radius,p.y+normal.y*radius,p.z+normal.z*radius);
      normal.addScaledVector(axis,slope).normalize();form.normals.push(normal.x,normal.y,normal.z);
      form.colors.push(color.r,color.g,color.b);if(pattern)uv.push(i/sides,t);
      if(j<nodes.length-1&&i<sides){const k=start+j*(sides+1)+i;form.indices.push(k,k+sides+1,k+1,k+1,k+sides+1,k+sides+2);}
    }
  }
  detailGrid(form,start,nodes.length-1,sides+1,true,2,sides<7?1:2,true);
  if(capEnd){
    const end=nodes.at(-1),ring=start+(nodes.length-1)*(sides+1),center=form.positions.length/3;
    form.positions.push(end.x,end.y,end.z);form.normals.push(axis.x,axis.y,axis.z);form.colors.push(color.r,color.g,color.b);
    if(pattern)uv.push(.5,1);
    for(let i=0;i<sides;i++)form.indices.push(center,ring+i+1,ring+i);
  }
  if(pattern)form.surface?.(start,pattern,uv);
}
