import {Color,MathUtils,Vector3} from 'three';
import {Form,point,makeMaterial,randomSource} from './model-form.js';
import {mistEarthHeight} from './mist-layout.js';
import {islandGround} from './island-layout.js';

const TAU=Math.PI*2;
const lerp=MathUtils.lerp;

// A level patch at the crown supports the animal. Around it the rock rounds
// over into the actual bank. Small cracks and moss sit outside the footfalls.
export function faunaPerch(parent,kind,site){
  const frog=kind==='mist',ground=frog?mistEarthHeight:islandGround,rng=randomSource(frog?3117:9703);
  const form=new Form(),n=22,rx=frog?.292:.398,rz=frog?.226:.317,y0=ground(site.x,site.z);
  const rim=[],theta=frog?.28:-.23,cs=Math.cos(theta),ss=Math.sin(theta);
  let level=y0+.061;
  for(let i=0;i<n;i++){
    const a=TAU*i/n+(rng()-.5)*.083,w=1+.073*Math.sin(a*3+.22)+.057*Math.cos(5*a)+.035*(rng()-.5);
    const u=rx*w*Math.cos(a),v=rz*w*Math.sin(a),x=u*cs+v*ss,z=-u*ss+v*cs;
    const base=ground(site.x+x,site.z+z)-y0;
    level=Math.max(level,y0+base+.027);rim.push({x,z,base,a,drop:.014+rng()*.020});
  }
  const height=level-y0,noise=(x,z)=>Math.sin(x*18+z*23)*.45+Math.cos(z*31-x*9+.5)*.33+Math.sin(x*56-z*52+.34)*.22;
  const footRadius=frog?.64:.70;
  const radii=[.17,.34,.51,.65,.77,.89,.99];
  const rings=radii.map(radius=>rim.map(({x,z,drop},i)=>{
    const scale=radius*(1+(rng()-.5)*.018),edge=MathUtils.smoothstep(radius,footRadius,1);
    const noiseY=(.0004+.0012*edge)*noise(x*radius,z*radius);
    return point(x*scale,height+noiseY-edge*(drop+.004*Math.sin(i*1.7)),z*scale);
  }));
  const center=point(0,height,0),colors=(v,slope=0)=>{
    const n=noise(v.x,v.z),shaded=slope>.45;
    const base=new Color(frog?(shaded?'#606c60':'#809076'):(shaded?'#62615c':'#898377'));
    const moss=new Color(frog?'#97a479':'#a8987c');
    base.lerp(moss,Math.max(0,n)*.48);base.multiplyScalar(1+n*.094-slope*.12);return base;
  };
  function facet(a,b,c,na,nb,nc,slope=0){
    const start=form.colors.length;
    form.triangle(a,b,c,0xffffff,[na,nb,nc]);
    [a,b,c].forEach((v,i)=>colors(v,slope).toArray(form.colors,start+i*3));
  }
  const up=point(0,1,0);
  const normals=rings.map((ring,j)=>ring.map((v,i)=>{
    const across=ring[(i+1)%n].clone().sub(ring[(i-1+n)%n]),out=(rings[Math.min(rings.length-1,j+1)][i]).clone().sub(j?rings[j-1][i]:center);
    return across.cross(out).normalize();
  }));
  for(let i=0;i<n;i++){
    const k=(i+1)%n;
    facet(center,rings[0][k],rings[0][i],up,normals[0][k],normals[0][i]);
    for(let j=1;j<rings.length;j++){
      const inner=rings[j-1],outer=rings[j],ni=normals[j-1],no=normals[j];
      facet(inner[i],outer[k],outer[i],ni[i],no[k],no[i]);facet(inner[i],inner[k],outer[k],ni[i],ni[k],no[k]);
    }
  }
  const last=rings.at(-1),shoulders=rim.map((r,i)=>point(r.x*(1.01+rng()*.06),
    lerp(last[i].y,r.base-.012,.43+rng()*.18),r.z*(1.01+rng()*.06)));
  const bottom=rim.map(({x,z,base})=>point(x*(1.08+rng()*.13),base-.037-rng()*.013,z*(1.08+rng()*.13)));
  for(let i=0;i<n;i++){
    const k=(i+1)%n;
    const sideNormal=new Vector3(rim[i].x*.8,.046,rim[i].z).normalize(),neighbor=new Vector3(rim[k].x*.8,.046,rim[k].z).normalize();
    facet(last[i],shoulders[k],shoulders[i],normals.at(-1)[i],neighbor,sideNormal,.7);
    facet(last[i],last[k],shoulders[k],normals.at(-1)[i],normals.at(-1)[k],neighbor,.7);
    facet(shoulders[i],bottom[k],bottom[i],sideNormal,neighbor,sideNormal,1);
    facet(shoulders[i],shoulders[k],bottom[k],sideNormal,neighbor,neighbor,1);
  }
  // Trails of lichen and mineral grains follow the break leading to the bank.
  const low=frog?['#7c925f','#9aab73','#a8af7c','#8c9b69']:['#a99f89','#aba18a','#9e9c83','#b0a68d'];
  for(let patch=0;patch<(frog?7:5);patch++){
    const i=Math.floor(rng()*n),a=rings[3][i],b=rings[4][(i+1)%n],c=rings[4][i],scale=frog?.013:.009;
    for(let grain=0;grain<(frog?10:7);grain++){
      const base=a.clone().lerp(b,rng()*.83).lerp(c,rng()*.73);base.y+=.0009;
      const r=scale*(.21+.52*rng());form.rock(base,point(r,.0012+r*.13,r*(.6+.55*rng())),low[grain%4],false,[0,rng()*2.8,0]);
    }
  }
  for(let fissure=0;fissure<3;fissure++){
    const id=Math.floor(rng()*n);let start=rings[2][id].clone();start.y+=.0009;
    for(let j=3;j<rings.length;j++){
      const next=(id+Math.round(Math.sin(j*2+fissure))+n)%n,end=rings[j][next].clone();
      end.y+=.0008;const delta=end.clone().sub(start),side=point(-delta.z,0,delta.x).normalize().multiplyScalar(.00066+j*.00013);
      const l=start.clone().add(side),r=start.clone().sub(side),l2=end.clone().add(side),r2=end.clone().sub(side);
      form.triangle(l,l2,r,frog?'#62775c':'#706d62');form.triangle(r,l2,r2,frog?'#657961':'#747266');start=end;
    }
  }
  const mesh=form.mesh(makeMaterial(),frog?'물가의 이끼돌':'햇볕에 마른 현무암');
  mesh.position.set(site.x,y0,site.z);mesh.material.roughness=frog?.66:.92;parent.add(mesh);return level+.0015;
}
