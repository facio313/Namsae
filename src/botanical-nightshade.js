import {Color,Vector3} from 'three';
import {detailPatch} from './botanical-detail.js';

const tau=Math.PI*2;
const sepalInk=new Color(),antherInk=new Color(),lobeInk=new Color();

function append(f,position,normal,ink){
  f.positions.push(position.x,position.y,position.z);
  f.normals.push(normal.x,normal.y,normal.z);
  f.colors.push(ink.r,ink.g,ink.b);
}

// The corolla is one folded sheet. In eggplant its broad lobes have adjoining
// membranes halfway to the tip. Tomato has deeply divided, reflexed lobes and
// greenish tissue just outside the tube.
function corolla(f,at,axes,size,purple){
  const {normal,cross,vertical}=axes,n=40,first=f.positions.length/3,initial=f.indices.length;
  const tints=purple?['#d3c3d0',f.palette?.['#b49dc6']??'#b49dc6']:['#b6ab5b','#f2c256'];
  const throat=new Color(tints[0]),petal=new Color(tints[1]),uv=[];
  const radial=new Vector3(),face=new Vector3(),vertex=new Vector3();
  const levels=[.065,.32,.64,.84,1];
  for(let j=0;j<levels.length;j++)for(let i=0;i<n;i++){
    const t=levels[j],angle=tau*i/n+.36,alignment=Math.cos(tau*i/n*5),lobe=(.5+.5*alignment)**(purple?1.16:1.8);
    const reach=(purple?.47+.53*lobe:.22+.78*lobe),r=size*t*reach;
    radial.copy(cross).multiplyScalar(Math.cos(angle)).addScaledVector(vertical,Math.sin(angle));
    const curl=purple?.085*Math.sin(Math.PI*t)-.066*t*t*lobe:.18*Math.sin(Math.PI*t)-.54*t*t*lobe;
    const fold=(purple?.066:.038)*Math.sin(10*angle+.23)*t*t*(1-lobe*.62);
    vertex.copy(at).addScaledVector(radial,r).addScaledVector(normal,(curl+fold)*size);
    face.copy(normal).addScaledVector(radial,(purple?.16:.95)*t*t*lobe-.13*(1-t)).normalize();
    lobeInk.copy(throat).lerp(petal,Math.min(1,t*(purple?1.48:2.1)));
    lobeInk.multiplyScalar(.96+.07*t+.034*lobe*t);
    append(f,vertex,face,lobeInk);
    uv.push(.50+Math.cos(angle)*reach*t*.465,.50+Math.sin(angle)*reach*t*.465);
  }
  const index=(j,i)=>first+j*n+i%n;
  function band(out,j,k,stride){
    for(let i=0;i<n;i+=stride){
      const next=(i+stride)%n;
      out.push(index(j,i),index(j,next),index(k,i),index(j,next),index(k,next),index(k,i));
    }
  }
  for(let j=0;j<levels.length-1;j++)band(f.indices,j,j+1,1);
  if(f.detailPatches){
    const medium=[],far=[];
    band(medium,0,2,2);band(medium,2,4,2);
    band(far,0,4,4);
    detailPatch(f,initial,medium,far);
  }
  f.surface(first,'petal',uv);
}

function stamens(f,at,{normal,cross,vertical},size,purple){
  const first=f.indices.length,spurs=[],center=new Vector3(),ring=new Vector3(),side=new Vector3(),p=new Vector3(),n=new Vector3();
  // Each anther follows the style. Narrow tomato anthers meet in a beaked
  // cone; the rounded eggplant anthers leave separate tips round the stigma.
  const profile=purple?[[0,.10,.048],[.11,.135,.094],[.35,.107,.086],[.41,.093,.038]]:[[0,.066,.037],[.10,.099,.064],[.36,.062,.048],[.48,.039,.012]];
  for(let j=0;j<5;j++){
    const angle=tau*j/5+.36;
    ring.copy(cross).multiplyScalar(Math.cos(angle)).addScaledVector(vertical,Math.sin(angle));
    side.copy(normal).cross(ring).normalize();
    const start=f.positions.length/3;
    for(let k=0;k<profile.length;k++){
      const [depth,reach,width]=profile[k];
      center.copy(at).addScaledVector(normal,size*depth).addScaledVector(ring,size*reach);
      for(let q=0;q<5;q++){
        const a=tau*q/5,c=Math.cos(a),s=Math.sin(a);
        p.copy(center).addScaledVector(ring,size*width*c*.66).addScaledVector(side,size*width*s);
        n.copy(ring).multiplyScalar(c).addScaledVector(side,.66*s).addScaledVector(normal,k===3?.49:k===0?-.34:0).normalize();
        antherInk.set(k===3?'#f4c448':q===2?'#d49929':'#e7ae32');
        append(f,p,n,antherInk);
      }
    }
    for(let k=0;k<profile.length-1;k++)for(let q=0;q<5;q++){
      const a=start+k*5+q,b=start+k*5+(q+1)%5;
      f.indices.push(a,b,a+5,b,b+5,a+5);
    }
    const last=start+15;
    for(let q=1;q<4;q++)f.indices.push(last,last+q,last+q+1);
    spurs.push([start,start+5,last]);
  }
  if(f.detailPatches){
    const medium=[],far=[];
    for(let i=0;i<5;i++){
      const [b,c,t]=spurs[i],[d,e,u]=spurs[(i+1)%5];
      medium.push(b,d,c,d,e,c,c,e,t,e,u,t);far.push(b,d,t,d,u,t);
    }
    detailPatch(f,first,medium,far);
  }
  const end=at.clone().addScaledVector(normal,size*(purple?.47:.45));
  f.stem(at,end,size*.027,size*.025,purple?'#a0a36d':'#afaf61',4);
  if(purple)f.stem(end,end.clone().addScaledVector(normal,size*.027),size*.032,size*.041,'#9a9d6e',4);
}

export function nightshadeFlower(f,center,axes,size,purple){
  const {normal,cross,vertical}=axes,foot=center.clone().addScaledVector(normal,-size*.14);
  for(let k=0;k<5;k++){
    const a=tau*k/5+.36+Math.PI/5,radial=cross.clone().multiplyScalar(Math.cos(a)).addScaledVector(vertical,Math.sin(a));
    const side=normal.clone().cross(radial).multiplyScalar(size*.085);
    const shoulder=center.clone().addScaledVector(radial,size*.19),tip=foot.clone().addScaledVector(radial,size*(purple?.46:.65)).addScaledVector(normal,-size*.12);
    sepalInk.set(purple?'#899976':'#89a15d');
    f.triangle(foot,shoulder.clone().add(side),tip,sepalInk);f.triangle(foot,tip,shoulder.clone().sub(side),sepalInk);
  }
  corolla(f,center,axes,size,purple);stamens(f,center,axes,size,purple);
}
