import {joinBladeRows} from './botanical-detail.js';
import {Color,Vector3} from 'three';

const mid=[0],three=[-1,0,1],five=[-1,-.40,0,.40,1];
const stations=[[0,mid],[.086,three],[.22,three],[.407,five],[.625,five],[.805,three],[.939,three],[1,mid]];
const p=new Vector3(),along=new Vector3(),across=new Vector3(),aux=new Vector3(),ink=new Color();

// The parallel veins run without a joint from the clasping base to the free
// tip. Invest the transverse folds where the lance widens. The two pointed
// ends do not duplicate vertices, keeping an entire planted bed affordable.
export function gingerBlade(f,base,angle,length,width,rise,tint,arch,drift,twist){
  const ca=Math.cos(angle),sa=Math.sin(angle),phase=angle*2.64+base.y*3.7;
  const start=f.positions.length/3,uv=[],study=[];
  ink.set(f.palette?.[tint]??tint);
  function sample(t,s,out){
    const theta=Math.PI*Math.max(0,Math.min(1,t)),body=.026+.974*Math.sin(theta)**.75;
    const edge=Math.abs(s),half=width*body*(1+.048*s*Math.sin(1.8*t+phase));
    const curvature=drift*t*t+length*.024*Math.sin(theta)*Math.cos(phase);
    const turn=twist*(.18+.82*t)+.24*Math.sin(4.6*t+phase)*t;
    const lifting=half*(.36*(1-t)+.12+.093*Math.sin(t*5.9+phase))*edge**1.6;
    const side=curvature+s*half*Math.cos(turn)-lifting*Math.sin(turn);
    const y=rise*t+arch*length*Math.sin(theta)+s*half*Math.sin(turn)+lifting*Math.cos(turn);
    const front=length*t+.032*width*s*Math.sin(theta+phase)*t;
    return out.set(base.x+ca*front-sa*side,base.y+y,base.z+sa*front+ca*side);
  }
  let previous=[],prevSides=null;
  for(const [t,sides] of stations){
    const ring=[];
    for(const s of sides){
      ring.push(f.positions.length/3);sample(t,s,p);f.positions.push(p.x,p.y,p.z);
      sample(t,s+.03,across).sub(sample(t,s-.03,aux));
      sample(Math.min(1,t+.006),s,along).sub(sample(Math.max(0,t-.006),s,aux));
      across.cross(along).normalize();f.normals.push(across.x,across.y,across.z);
      const gain=.985+.043*(1-Math.abs(s))+.031*Math.sin(t*Math.PI+s*.56);
      f.colors.push(ink.r*gain,ink.g*gain,ink.b*gain);
      uv.push(.5+s*.48,t);study.push(.5+s*.49,t);
    }
    joinBladeRows(f.indices,previous,prevSides,ring,sides);
    previous=ring;prevSides=sides;
  }
  f.surface(start,'parallel',uv);f.studySurface(start,'ginger',study,angle);
}
