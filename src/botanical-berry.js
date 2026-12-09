import * as THREE from 'three';
import {point,polar} from './model-form.js';
import {detailPatch} from './botanical-detail.js';

const tau=2*Math.PI,up=point(0,1,0);
const profile=[[-1.072,.02],[-.993,.191],[-.83,.440],[-.59,.670],[-.33,.838],[-.07,.963],[.19,1],[.40,.94],[.54,.78],[.635,.55]];
const bounds=[-1.04,-.78,-.50,-.20,.086,.346,.59];
const rimOffsets=[[-.73,-.71],[-1,0],[-.72,.72],[0,1],[.72,.72],[1,0],[.72,-.71],[0,-1]];

function radius(y){
  let k=1;while(k<profile.length-1&&profile[k][0]<y)k++;
  const [low,r0]=profile[k-1],[high,r1]=profile[k],t=THREE.MathUtils.clamp((y-low)/(high-low),0,1);
  // A cubic with adjacent secant tangents rounds the growing receptacle from
  // the broad shoulder to the tip without horizontal banding in a close photo.
  const before=profile[Math.max(0,k-2)],after=profile[Math.min(profile.length-1,k+1)];
  const a=(r1-before[1])/(high-before[0])*(high-low),b=(after[1]-r0)/(after[0]-low)*(high-low);
  return (2*t**3-3*t*t+1)*r0+(t**3-2*t*t+t)*a+(-2*t**3+3*t*t)*r1+(t**3-t*t)*b;
}

export function strawberryFruit(f,seat,heading,size,ripeness,index){
  const axis=polar(heading,.16,1).normalize(),turn=new THREE.Quaternion().setFromUnitVectors(up,axis);
  const h=size*(index%2?1.08:1.18),center=seat.clone().addScaledVector(axis,-.543*h);
  f.harvestPoint??=center;
  const hue=t=>new THREE.Color(f.palette?.[t]??t);
  const base=hue('#d54238'),pale=hue('#d9d5ad'),green=hue('#a6b776'),pink=hue('#de8a69');
  const seedInk=hue('#ab9b57').lerp(hue('#f1c36e'),THREE.MathUtils.smoothstep(ripeness,.28,.89));
  const seedShadow=seedInk.clone().multiplyScalar(.72),ink=new THREE.Color(),uv=[],start=f.positions.length/3;
  const columns=12,step=tau/columns;
  // A swelling green receptacle whitens before the cultivar blush appears.
  // The sheltered shoulder around the calyx retains its pale colour longest.
  const flesh=new THREE.Color(),shadow=new THREE.Color();
  function pigment(y,a){
    if(ripeness>=.96)return base;
    const collar=THREE.MathUtils.smoothstep(y,.28,.64),light=.5+.5*Math.cos(a-heading);
    const front=ripeness+.095*light-.12*collar+.035*Math.cos(2*a+.6);
    flesh.copy(green).lerp(pale,THREE.MathUtils.smoothstep(front,.09,.45));
    flesh.lerp(pink,THREE.MathUtils.smoothstep(front,.36,.71));
    flesh.lerp(base,THREE.MathUtils.smoothstep(front,.57,.92));
    return flesh.lerp(base,THREE.MathUtils.smoothstep(ripeness,.88,.96));
  }
  function sample(y,a){
    const co=Math.cos(a),si=Math.sin(a),w=radius(y)*(1+.014*Math.cos(3*a+heading)*Math.sin((y+1.07)*1.67));
    const p=point(size*w*co,h*y,size*w*si*.958).applyQuaternion(turn).add(center);
    const slope=(radius(y+.004)-radius(y-.004))/.008;
    const n=point(co,-slope*size/h,si/.958).normalize().applyQuaternion(turn);
    return {p,n};
  }
  function write(p,n,tint,u,v){
    const i=f.positions.length/3;f.positions.push(p.x,p.y,p.z);f.normals.push(n.x,n.y,n.z);
    f.colors.push(tint.r,tint.g,tint.b);uv.push(Math.max(.001,Math.min(.999,u)),Math.max(.001,Math.min(.999,v)));return i;
  }
  function vertex(y,a,u,v,depth=0,dark=false,flexX=0,flexY=0){
    const {p,n}=sample(y,a);p.addScaledVector(n,depth*size);
    if(flexX||flexY){
      const side=point(-Math.sin(a),0,Math.cos(a)).applyQuaternion(turn),tangent=side.clone().cross(n);
      n.addScaledVector(side,-flexX*.23).addScaledVector(tangent,-flexY*.20).normalize();
    }
    const surface=pigment(y,a);
    return write(p,n,dark?shadow.copy(surface).multiplyScalar(.76):surface,u,v);
  }
  // A real achene lies inside its own shallow concavity. The flesh outside
  // the rim remains continuous on both sides of the fruit and at its seam.
  const bands=bounds.map((y,row)=>Array.from({length:columns+1},(_,k)=>{
    const a=heading+step*(k+row*.43),u=k/columns;
    return vertex(y,a,u,(y+1.072)/1.715);
  }));
  const first=f.indices.length;
  for(let row=0;row<bands.length-1;row++)for(let k=0;k<columns;k++){
    const low=bounds[row],high=bounds[row+1],a=heading+step*(k+.5+(row+.5)*.43)+.014*Math.sin(k*1.76+row);
    const y=(low+high)*.5+.013*Math.sin(k*1.61+row*2.05),u=(k+.5)/columns,v=(y+1.072)/1.715;
    const outer=[bands[row][k],bands[row+1][k],bands[row+1][k+1],bands[row][k+1]];
    if(row===0&&k%2===1){
      f.indices.push(outer[0],outer[1],outer[2],outer[0],outer[2],outer[3]);continue;
    }
    const ratio=radius(y),angle=.20*Math.sin(k*1.29+row),ct=Math.cos(angle),st=Math.sin(angle);
    const width=.070/Math.max(.2,ratio),length=.068*size/h;
    const rim=rimOffsets.map(([x,z])=>{
      const across=x*ct-z*.63*st,along=z*ct+x*st*.63;
      return vertex(y+along*length,a+across*width,u+across*.013,v+along*.037,-.004,false,across,along);
    });
    const pit=vertex(y,a,u,v,-.036,true);
    for(let j=0;j<4;j++){
      const before=rim[2*j],middle=rim[2*j+1],after=rim[(2*j+2)%8],b=outer[(j+1)%4];
      f.indices.push(outer[j],middle,before,outer[j],after,middle,outer[j],b,after);
    }
    for(let j=0;j<8;j++)f.indices.push(rim[j],rim[(j+1)%8],pit);
    const {p,n}=sample(y,a),side=point(-Math.sin(a),0,Math.cos(a)).applyQuaternion(turn);
    const vertical=side.clone().cross(n).normalize(),l=size*.049,w=size*.026;
    const basePos=p.clone().addScaledVector(n,-.022*size);
    const tilt=vertical.clone().multiplyScalar(ct).addScaledVector(side,st);
    const cross=side.clone().multiplyScalar(ct).addScaledVector(vertical,-st);
    const top=write(basePos.clone().addScaledVector(tilt,l),n,seedInk,u,v);
    const left=write(basePos.clone().addScaledVector(cross,-w),n,seedInk,u,v);
    const bottom=write(basePos.clone().addScaledVector(tilt,-l*.76),n,seedShadow,u,v);
    const right=write(basePos.clone().addScaledVector(cross,w),n,seedShadow,u,v);
    const crown=write(basePos.clone().addScaledVector(n,.025*size),n,ink.copy(seedInk).multiplyScalar(1.12),u,v);
    f.indices.push(left,top,crown,bottom,left,crown,right,bottom,crown,top,right,crown);
  }
  if(f.detailPatches){
    const far=[];
    for(let row=0;row<bands.length-1;row++)for(let k=0;k<columns;k++)
      far.push(bands[row][k],bands[row+1][k],bands[row+1][k+1],bands[row][k],bands[row+1][k+1],bands[row][k+1]);
    detailPatch(f,first,far);
  }
  // Continue both ends of the receptacle into its pole and recessed calyx seat.
  const lower=bands[0],top=bands.at(-1),last=bounds.length-1;
  const tip=write(center.clone().addScaledVector(axis,-1.078*h),axis.clone().negate(),pigment(-1.078,heading),.5,.001);
  const cap=write(center.clone().addScaledVector(axis,.544*h),axis,pigment(.544,heading),.5,.97);
  const shoulder=Array.from({length:columns+1},(_,k)=>vertex(.635,heading+step*(k+last*.43),k/columns,.99));
  for(let k=0;k<columns;k++){
    f.indices.push(tip,lower[k],lower[k+1]);
    f.indices.push(top[k],shoulder[k],top[k+1],top[k+1],shoulder[k],shoulder[k+1]);
    f.indices.push(shoulder[k],cap,shoulder[k+1]);
  }
  f.surface(start,'berry',uv);f.studySurface(start,'berry-skin',uv);
  for(let j=0;j<10;j++){
    const angle=heading+tau*j/10,short=j%2;
    const root=seat.clone().add(polar(angle,size*.058,size*.018));
    f.leaf(root,angle,size*(short?.47:.77),size*(short?.084:.132),size*(short?.11:-.105),j%3?'#65854a':'#718c50',{narrow:true,arch:.23});
  }
}
