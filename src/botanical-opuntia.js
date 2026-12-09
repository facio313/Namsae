import {BufferAttribute,Color,Quaternion,Vector3} from 'three';
import {point} from './model-form.js';
import {skin} from './botanical-organs.js';

const tau=2*Math.PI,up=point(0,1,0),tone=new Color();
const pad=[[-1,.045,0],[-.93,.28,.010],[-.76,.54,.028],[-.49,.73,.040],[-.18,.88,.045],
  [.12,.974,.034],[.35,1,.012],[.56,.94,-.012],[.75,.79,-.020],[.89,.56,-.016],[.97,.30,-.010],[1,.02,0]];
const pear=[[-1,.025,0],[-.91,.29,-.012],[-.72,.49,-.025],[-.43,.68,-.034],[-.11,.84,-.025],
  [.17,.97,-.01],[.41,1,0],[.63,.94,.014],[.79,.79,.021],[.91,.60,.025],[.94,.44,.026],[.77,.22,.022],[.72,.028,.011]];
function radiusAt(profile,y){
  for(let i=1;i<profile.length;i++){
    if(y>profile[i][0])continue;
    const [y0,w0,b0=0]=profile[i-1],[y1,w1,b1=0]=profile[i],t=(y-y0)/(y1-y0);
    return [w0+(w1-w0)*t,b0+(b1-b0)*t];
  }
  return [0,0];
}
function thorn(form,at,out,tangent,length,radius,ink){
  const tip=at.clone().addScaledVector(out,length).addScaledVector(tangent,length*.60);
  const side=out.clone().cross(tangent).normalize().multiplyScalar(radius);
  const root=at.clone().addScaledVector(tangent,-radius);
  form.triangle(root,at.clone().add(side),tip,ink);form.triangle(at.clone().sub(side),root,tip,ink);
}

export function opuntiaPad(model,from,to,width,thick,twist,tint,early){
  const f=model.form,dir=to.clone().sub(from),height=dir.length()*.53,center=from.clone().lerp(to,.5),axis=dir.normalize();
  const turn=new Quaternion().setFromUnitVectors(up,axis).multiply(new Quaternion().setFromAxisAngle(up,twist));
  thick*=early?.73:.64;
  const start=f.colors.length,base=new Color(tint),bloom=new Color(early?'#a6b9ad':'#a0b8a3'),cork=new Color('#85866c');
  const olive=new Color(early?'#93a16a':'#8c9c62');
  const ink=(t,q)=>tone.copy(base).lerp(bloom,(early?.20:.105)+.061*Math.sin(t*Math.PI)*(.5+.5*Math.cos(q*2)))
    .lerp(olive,.09+.07*Math.sin(t*8.3+Math.cos(q)*1.7+twist))
    .lerp(cork,.31*Math.max(0,1-t*4)*(height>.15?1:.32));
  const sides=16;
  skin(f,center,pad,point(width,height,thick),ink,{axis,twist,sides,pattern:'pad-wax'});
  // Each broad face carries one planar photograph. Unwrapping it around
  // the narrow edge instead stretches the areoles over the middle of a pad.
  const chart=[];
  for(const [y,r,bend] of pad)for(let i=0;i<=sides;i++){
    const a=tau*i/sides,x=r*Math.cos(a)+bend;
    chart.push(.5+.456*x*(Math.sin(a)<0?-1:1),.5+.482*y);
  }
  f.studySurface(start/3,'cactus-pad',chart);
  model.leaves.push({start,end:f.colors.length});
  const adult=width>.12,rows=adult?5:3;
  // Each areole sits on the same curved face as the pad. Wool and the short
  // radial spines get progressively smaller toward the young growing margin.
  for(const face of [-1,1])for(let row=0;row<rows;row++){
    const y=-.63+row/(rows-1)*1.35,[r,bend]=radiusAt(pad,y),count=2+(row%2);
    for(let i=0;i<count;i++){
      const across=(i-(count-1)/2)*.59+.033*Math.sin(row*2.6+i+twist);
      const faceZ=face*Math.sqrt(1-across*across),x=width*(r*across+bend),z=thick*r*faceZ;
      const normal=point(across/width,y*.27/height,faceZ/thick).normalize().applyQuaternion(turn);
      const at=point(x,y*height,z).applyQuaternion(turn).add(center).addScaledVector(normal,.0012);
      const vertical=axis.clone().addScaledVector(normal,-axis.dot(normal)).normalize(),side=normal.clone().cross(vertical).normalize();
      const w=width*(.025+.006*(row%2)),n=new Vector3().copy(normal).multiplyScalar(w*.20);
      const top=at.clone().addScaledVector(vertical,w*1.39),low=at.clone().addScaledVector(vertical,-w*.84);
      const l=at.clone().sub(side.clone().multiplyScalar(w)),rr=at.clone().addScaledVector(side,w),ridge=at.clone().add(n);
      const wool=(i+row)%2?'#c0b68e':'#b6aa84';
      f.triangle(top,l,ridge,wool);f.triangle(l,low,ridge,'#a69574');f.triangle(low,rr,ridge,'#b4a77e');f.triangle(rr,top,ridge,wool);
      // A sunken, darker wool cushion is visible below each pale glochid.
      const cushion=at.clone().addScaledVector(normal,w*.25);
      const tl=cushion.clone().addScaledVector(vertical,w*.46),bl=cushion.clone().addScaledVector(vertical,-w*.35);
      const lf=cushion.clone().addScaledVector(side,w*.44),rt=cushion.clone().addScaledVector(side,-w*.44);
      f.triangle(tl,rt,lf,'#887a58');f.triangle(lf,rt,bl,'#9b8c69');
      if((i+row)%3===0){
        thorn(f,at,normal,vertical,width*(adult?.11:.065),w*.24,'#d4c798');
        if(adult)thorn(f,at,normal,side,width*.068,w*.20,'#bfa978');
      }
    }
  }
  if(adult)for(const sign of [-1,1])for(const y of [-.38,.13,.58]){
    const [r,b]=radiusAt(pad,y),n=point(sign,.35*y,0).normalize().applyQuaternion(turn);
    const pt=point(width*(r*sign+b),y*height,0).applyQuaternion(turn).add(center);
    thorn(f,pt,n,axis,width*(y>.50?.095:.166),width*.0069,'#c8bc8e');
    thorn(f,pt,n,axis.clone().negate(),width*.078,width*.0053,'#b6a780');
  }
  model.pads.push({start:start/3,end:f.positions.length/3,turn,center,width,height});
}

// Water is stored between the two waxy faces of a cladode. A dry pad
// becomes thinner through its middle. The narrow basal and terminal joints,
// every fruit, and the woody support retain their planted positions.
export function padWaterPose(model,mesh){
  const geometry=mesh.geometry,{position,normal}=geometry.attributes;
  const delta=new Float32Array(position.count*3),normals=new Float32Array(delta.length);
  const p=new Vector3(),q=new Vector3(),n=new Vector3();
  for(const {start,end,turn,center,width,height} of model.pads){
    const inverse=turn.clone().invert();
    for(let i=start;i<end;i++){
      p.fromBufferAttribute(position,i).sub(center).applyQuaternion(inverse);
      const y=p.y/height,x=p.x/width;
      // Fade out to the pad's rim and the attachment of the next cladode.
      const envelope=Math.max(0,1-y*y),wave=Math.cos(x*17+1.4*y),depth=envelope*envelope*(.14+.033*wave);
      const dx=-p.z*envelope*envelope*.033*Math.sin(x*17+1.4*y)*17/width;
      const dy=p.z*(-4*y*envelope*(.14+.033*wave)-envelope*envelope*.033*Math.sin(x*17+1.4*y)*1.4)/height;
      q.set(0,0,-p.z*depth).applyQuaternion(turn).toArray(delta,i*3);
      n.fromBufferAttribute(normal,i).applyQuaternion(inverse);
      // Inverse-transpose of the same local deformation as the epidermis.
      const nz=n.z/(1-depth);
      n.set(n.x+dx*nz,n.y+dy*nz,nz).normalize().applyQuaternion(turn);
      n.sub(q.fromBufferAttribute(normal,i)).toArray(normals,i*3);
    }
  }
  geometry.morphTargetsRelative=true;
  const t=new BufferAttribute(delta,3);t.name='pad-dry';
  geometry.morphAttributes.position=[t];geometry.morphAttributes.normal=[new BufferAttribute(normals,3)];
  mesh.updateMorphTargets();geometry.computeBoundingSphere();
}

export function opuntiaPear(model,center,size,tilt,j,early,ripe){
  const f=model.form,start=f.colors.length,axis=point(-Math.sin(tilt),Math.cos(tilt),0);
  const turn=new Quaternion().setFromUnitVectors(up,axis),w=.065*size,h=.087*size;
  skin(f,center,pear,point(w,h,w*.94),'#8fa461',{axis,sides:16,lobes:5,amplitude:.015,phase:j,pattern:'cuticle',study:'pear-skin'});
  const end=f.colors.length,skinTone=new Float32Array(end-start),tint=new Color(ripe);
  const cheek=new Color(early?'#eec183':'#d56b76'),neck=new Color(early?'#aab06d':'#92745d');
  for(let k=start;k<end;k+=3){
    const y=((f.positions[k]-center.x)*axis.x+(f.positions[k+1]-center.y)*axis.y)/h;
    const sun=.5+.5*(.44*f.normals[k]+.54*f.normals[k+1]+.70*f.normals[k+2]);
    const base=Math.max(0,Math.min(1,(-.36-y)/.60));
    tone.copy(tint).lerp(cheek,.22*sun*sun).lerp(neck,.41*base*base).toArray(skinTone,k-start);
  }

  const at=(r,y,a)=>point(Math.cos(a)*w*r,h*y,Math.sin(a)*w*.94*r).applyQuaternion(turn).add(center);
  // The spent flower leaves a depressed crown of dry tissue. Its open lip
  // is part of the fruit skin, not a pebble placed on the top of it.
  for(let k=0;k<11;k++){
    const a=tau*k/11,b=tau*(k+1)/11;
    f.triangle(at(.35,.852,a),at(.026,.733,0),at(.35,.852,b),k%3?'#a77150':'#bd9168');
    if(k%2===0)f.triangle(at(.38,.895,a),at(.49,.945,a+.20),at(.43,.907,b),'#ac825f');
  }
  for(let row=0;row<4;row++){
    const y=-.61+row*.43,[r,b]=radiusAt(pear,y),count=row===0?5:7;
    for(let i=0;i<count;i++){
      const a=tau*(i+.5*(row%2))/count+.37*j,co=Math.cos(a),si=Math.sin(a);
      const n=point(co,y*.38,si).normalize().applyQuaternion(turn);
      const p=point((r*co+b)*w,y*h,si*r*w*.94).applyQuaternion(turn).add(center).addScaledVector(n,.0011*size);
      const tangent=point(-si,0,co).applyQuaternion(turn),wool=(.0030+.0010*Math.sin(3.77*i+2.24*row)**2)*size;
      const vertical=axis.clone().addScaledVector(n,-axis.dot(n)).normalize();
      const l=p.clone().addScaledVector(tangent,wool),rr=p.clone().addScaledVector(tangent,-wool);
      const top=p.clone().addScaledVector(vertical,wool*1.23),bot=p.clone().addScaledVector(vertical,-wool*.86);
      const cushion=p.clone().addScaledVector(n,wool*.33);
      f.triangle(l,top,cushion,early?'#966646':'#824f50');f.triangle(top,rr,cushion,'#aa8059');
      f.triangle(rr,bot,cushion,early?'#946744':'#78474b');f.triangle(bot,l,cushion,'#976a52');
      const stem=cushion.clone().addScaledVector(tangent,wool*.25);
      thorn(f,stem,n,vertical,wool*.92,wool*.23,'#d6b78a');
    }
  }
  model.fruit.push({start,end,organEnd:f.colors.length,seat:center.clone().addScaledVector(axis,-h),skin:skinTone,offset:.09*Math.sin(j*2.27)});
}
