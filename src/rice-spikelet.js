import * as THREE from 'three';
import {point,polar} from './model-form.js';

// The lemma closes around the narrower palea. The seam runs lengthwise;
// both ends close to a single vertex so the hull stays solid when it turns.
const outline=[[0,0],[.095,.43],[.24,.81],[.45,1],[.69,.94],[.85,.67],[.95,.31],[1,0]];
const innerOutline=[[0,0],[.16,.65],[.40,.98],[.67,.95],[.87,.59],[1,0]];
const light=new THREE.Color();

export function filledSpikelet(form,at,heading,width,length,tint,awn,outer=true){
  const profile=outer?outline:innerOutline,divisions=outer?7:5;
  const axis=polar(heading,width*.77,-length),direction=axis.clone().normalize();
  const across=polar(heading+Math.PI/2,1,0),face=across.clone().cross(direction).normalize();
  const p=point(0,0,0),n=p.clone(),uv=[],start=form.positions.length/3;
  light.set(tint);
  let previous=[];
  for(const [i,[t,radius]] of profile.entries()){
    const ring=[],sides=radius?divisions:1;
    const [lo,hi]=[profile[Math.max(0,i-1)],profile[Math.min(profile.length-1,i+1)]];
    const slope=width*(hi[1]-lo[1])/(length*(hi[0]-lo[0]));
    for(let j=0;j<sides;j++){
      const a=j/divisions*Math.PI*2,side=Math.cos(a),belly=Math.sin(a),depth=belly>0?.68:.48;
      const seam=1-.082*Math.exp(-((side+.32)**2)*40);
      p.copy(at).addScaledVector(axis,t).addScaledVector(across,radius*width*(side+.08*(1-t)))
        .addScaledVector(face,radius*width*depth*belly*seam);
      if(!radius)n.copy(direction).multiplyScalar(t>0?1:-1);
      else n.copy(across).multiplyScalar(side).addScaledVector(face,belly/depth)
        .addScaledVector(direction,-slope).normalize();
      ring.push(form.positions.length/3);form.positions.push(p.x,p.y,p.z);form.normals.push(n.x,n.y,n.z);
      const ridge=1+.045*belly-.046*(1-seam)/.082;
      form.colors.push(light.r*ridge,light.g*ridge,light.b*ridge);uv.push(.5+radius*side*.48,t);
    }
    if(previous.length===1){
      for(let j=0;j<divisions;j++)form.indices.push(previous[0],ring[j],ring[(j+1)%divisions]);
    }else if(ring.length===1){
      for(let j=0;j<divisions;j++)form.indices.push(previous[j],ring[0],previous[(j+1)%divisions]);
    }else if(previous.length){
      for(let j=0;j<divisions;j++){
        const k=(j+1)%divisions;form.indices.push(previous[j],ring[j],previous[k],previous[k],ring[j],ring[k]);
      }
    }
    previous=ring;
  }
  form.surface(start,'hull',uv);
  const end=form.colors.length;
  if(awn){
    const root=at.clone().addScaledVector(axis,.951),mid=root.clone().addScaledVector(axis,.51).addScaledVector(face,width*.36);
    const tip=mid.clone().addScaledVector(axis,.77).addScaledVector(face,width*.62);
    form.stem(root,mid,width*.085,width*.048,awn,3);form.stem(mid,tip,width*.048,width*.012,awn,3);
  }
  return end;
}
