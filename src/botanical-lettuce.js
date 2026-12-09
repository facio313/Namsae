import {Color} from 'three';
import {detailPatch} from './botanical-detail.js';

const tau=2*Math.PI;
const ink=new Color(),spring=new Color('#689c4a'),tender=new Color('#aec770'),wine=new Color('#8a3a49');
const radii=[.16,.32,.50,.67,.80,.90,.96,1];
const clamp=v=>Math.max(0,Math.min(1,v));

// A loose lettuce leaf has a narrow wrapping base and a broad, rounded lip.
// Concentric bands follow that lip, including the edge that crosses the
// central vein. There is no fan of coincident vertices at the distal end.
export function lettuceBlade(f,base,a,reach,width,rise,phase,tones,inner){
  const counts=inner>.86?[12,12,24,24,48,48,96,96]:[18,18,36,36,72,72,144,144];
  const start=f.positions.length/3,first=f.indices.length,uv=[],study=[],ends=[];
  const ca=Math.cos(a),sa=Math.sin(a),red=f.cultivar==='early';
  const rib=new Color(f.palette?.[tones[0]]??tones[0]),field=new Color(f.palette?.[tones[1]]??tones[1]);
  const rim=new Color(f.palette?.[tones[2]]??tones[2]);
  if(red)field.lerp(inner>.62?tender:spring,.65);
  const centre=.52;
  function point(theta,r){
    const extent=(1-Math.cos(theta))*.5;
    const edgeWidth=Math.sin(theta)*(.45+extent*.91);
    const x=r*edgeWidth,z=centre+(extent-centre)*r;
    const envelope=Math.sin(Math.PI*z);
    const nominal=.012+2*Math.sqrt(Math.max(0,z*(1-z)))*(.45+z*.91);
    const s=Math.max(-1,Math.min(1,x/nominal)),k=Math.abs(s);
    const tipWeight=clamp((z-.09)/.46),outer=r**3.4*tipWeight;
    const order=red?10:8;
    const curlWave=theta*order+phase+.72*Math.sin(3*theta+phase*.42)+.31*Math.sin(5*theta-phase);
    const ruffle=Math.sin(curlWave),scallop=.5-.5*Math.cos(4*theta+.5*phase);
    const lip=width*outer*(red?.073:.055)*(ruffle+.12*Math.sin(2*curlWave+.72));
    const roundRim=width*outer*(.031*scallop+.021*Math.cos(curlWave));
    const across=width*x*(1+.11*outer*scallop)+reach*.063*Math.sin(phase)*z*z+Math.sin(theta)*roundRim;
    const along=reach*(z+inner*(.19*envelope-.11*z*z))-.72*Math.cos(theta)*roundRim;
    const riseAt=rise*(1.19*Math.sin(Math.PI*.57*z)-.17*z*z);
    const drape=reach*(.058*envelope*(1-.55*inner)-(.032-.018*inner)*z*z);
    const cup=width*x*x*(.075+.125*inner);
    const midrib=width*(.024+.055*(1-z))*Math.exp(-18*k)*envelope;
    const secondary=z*5.15-k*(.42+.28*k)+Math.sign(s)*.06*Math.cos(phase);
    const between=.5-.5*Math.cos(tau*secondary);
    const pillow=width*.071*between*Math.sin(Math.PI*k)**.8*envelope;
    const twist=width*x*z*(.047+.064*Math.sin(phase));
    const y=riseAt+drape+cup+lip+midrib+pillow+twist;
    f.positions.push(base.x+ca*along-sa*across,base.y+y,base.z+sa*along+ca*across);
    const edge=outer*(.64+.36*scallop);
    const pale=Math.exp(-12*k)*(.84-.48*z);
    ink.copy(field).lerp(rib,pale).lerp(rim,.61*edge);
    if(red)ink.lerp(wine,clamp((.27+.91*(1-inner)**.57)*edge*(.85+.15*Math.cos(theta*3+phase))));
    ink.multiplyScalar(.98+.064*between*envelope+.019*k);
    f.colors.push(ink.r,ink.g,ink.b);uv.push(.50+.45*x,z);study.push(.5+s*.5,z);
  }
  point(0,0);
  for(let row=0;row<radii.length;row++){
    ends.push(f.positions.length/3);
    for(let i=0;i<counts[row];i++)point(tau*i/counts[row],radii[row]);
  }
  function connect(out,bands){
    const ring=(pair,k)=>ends[pair[0]]+(k*pair[1])%counts[pair[0]];
    let prev=bands[0],n=counts[prev[0]]/prev[1];
    for(let i=0;i<n;i++)out.push(start,ring(prev,i),ring(prev,i+1));
    for(let k=1;k<bands.length;k++){
      const next=bands[k],m=counts[next[0]]/next[1];
      let i=0,j=0;
      // Join successive concentric rings at their true angular positions.
      // The last two carry fine, smooth rolls. The midrib needs fewer samples.
      while(i<n||j<m){
        const a=ring(prev,i),b=ring(next,j);
        if((j+1)*n<=(i+1)*m&&j<m){out.push(a,b,ring(next,j+1));j++;}
        else{out.push(a,b,ring(prev,i+1));i++;}
      }
      prev=next;n=m;
    }
  }
  connect(f.indices,counts.map((_,i)=>[i,1]));
  const p=f.positions,normals=new Float32Array((p.length/3-start)*3);
  for(let i=first;i<f.indices.length;i+=3){
    const a=f.indices[i]*3,b=f.indices[i+1]*3,c=f.indices[i+2]*3;
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2];
    const vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    for(const id of [a,b,c]){
      const j=id-start*3;normals[j]+=nx;normals[j+1]+=ny;normals[j+2]+=nz;
    }
  }
  for(let i=0;i<normals.length;i+=3){
    const x=normals[i],y=normals[i+1],z=normals[i+2],n=Math.hypot(x,y,z)||1;
    f.normals.push(x/n,y/n,z/n);
  }
  if(f.detailPatches){
    const medium=[],far=[];
    // At walking distance preserve the rolled outer lip and its main fold.
    // The broad margin fills only a few pixels in the distant garden.
    connect(medium,[[1,2],[3,2],[5,3],[7,3]]);connect(far,[[2,3],[5,6],[7,12]]);
    detailPatch(f,first,medium,far);
  }
  f.surface(start,'lettuce',uv);f.studySurface?.(start,'lettuce',study,a);f.bend(start*3,base,a,.17+.23*(1-inner),reach);
  return start;
}
