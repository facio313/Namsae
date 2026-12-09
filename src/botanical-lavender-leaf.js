import {Color,Vector3} from 'three';
import {joinBladeRows,detailPatch} from './botanical-detail.js';

const ink=new Color(),p=new Vector3(),edge=new Vector3(),axis=new Vector3(),scratch=new Vector3();
const point=[0],narrow=[-1,0,1],wide=[-1,-.55,0,.55,1];
const sections=[[0,point],[.095,narrow],[.27,wide],[.55,wide],[.79,wide],[.935,narrow],[.978,narrow],[1,point]];

// A lavender blade narrows into a short base. Its nearly parallel margins
// turn underneath the downy upper face and meet in an obtuse, rounded apex.
export function lavenderBlade(f,base,angle,length,width,rise,tint,options){
  const ca=Math.cos(angle),sa=Math.sin(angle),phase=angle*1.74;
  const arch=options.arch??.095,twist=options.twist??0,drift=options.curl??0;
  const start=f.positions.length/3,first=f.indices.length,uv=[],study=[];
  ink.set(f.palette?.[tint]??tint);
  function sample(t,s,out){
    const upper=t<=.76?1:Math.sqrt(Math.max(0,1-((t-.76)/.24)**2));
    const body=.012+.988*(1-Math.exp(-t*11))*(.96+.04*Math.sin(t*Math.PI))*upper;
    const half=width*body,w=Math.abs(s),fold=.28+.15*t;
    const across=half*s*(1-.065*w*w)+drift*t*t;
    const up=rise*t+length*arch*Math.sin(Math.PI*t);
    const ridge=half*(.33-.16*w*w-fold*w**4.4)+half*s*twist*t;
    const ahead=length*t+length*.016*s*t*Math.sin(phase);
    return out.set(base.x+ca*ahead-sa*across,base.y+up+ridge,base.z+sa*ahead+ca*across);
  }
  const rings=[];
  for(const [t,sides] of sections){
    const row=[];
    for(const s of sides){
      row.push(f.positions.length/3);sample(t,s,p);f.positions.push(p.x,p.y,p.z);
      sample(t,s+.02,edge).sub(sample(t,s-.02,scratch));
      sample(Math.min(1,t+.002),s,axis).sub(sample(Math.max(0,t-.002),s,scratch));edge.cross(axis).normalize();
      f.normals.push(edge.x,edge.y,edge.z);
      const fine=.981+.044*(1-Math.abs(s))+.045*Math.abs(s)**3+.021*t;
      f.colors.push(ink.r*fine,ink.g*fine,ink.b*fine);uv.push(.50+.46*s,t);study.push(.50+.49*s,t);
    }
    if(rings.length)joinBladeRows(f.indices,rings.at(-1),sections[rings.length-1][1],row,sides);
    rings.push(row);
  }
  if(f.detailPatches){
    const mid=[],far=[];
    function simplified(out,stations){
      let prev=null;
      for(const j of stations){
        const row=rings[j],r=row.length===1?row:[row[0],row[(row.length-1)/2],row.at(-1)];
        if(prev)joinBladeRows(out,prev,prev.length===1?point:narrow,r,r.length===1?point:narrow);
        prev=r;
      }
    }
    simplified(mid,[0,2,4,7]);simplified(far,[0,3,7]);detailPatch(f,first,mid,far);
  }
  f.surface(start,'velvet',uv);f.studySurface(start,'lavender',study,angle);
}
