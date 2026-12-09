import * as THREE from 'three';
import {HABITATS} from './world-habitats.js';
import {TAU,Triangles,seeded} from './world-geometry.js';
import {finishSurface} from './world-surface.js';

// Tide-pool local coordinates. Each spine extends from the measured seabed
// to an exposed crown. The same footprints drive foam and broken reflections.
const spines=[
  [-6.90,-8.30,1.30,.73,1.86,.49],[-7.99,-7.90,.71,.55,.75,.68],
  [2.90,-11.50,1.05,.83,1.41,.28],[3.83,-11.23,.50,.66,.48,.41],
  [-10.60,-4.60,.54,.59,.55,.81]
];
const seaY=-.718;
export function coastalReefProfiles(){
  const site=HABITATS.coast;
  return spines.map(([x,z,r,aspect,h])=>new THREE.Vector4(x+site.cx,z+site.cz,r*Math.sqrt(aspect),h));
}
export function addCoastalReefs(local,height) {
  const faces=new Triangles(),r=seeded(11949);
  function outcrop(x,z,size,aspect,h,angle){
    const count=10,skew=.15+r()*.21,c=Math.cos(angle),s=Math.sin(angle);
    const outline=Array.from({length:count},(_,i)=>{
      const a=(i+(r()-.5)*.32)*TAU/count,rad=.85+.24*r();
      const u=rad*Math.cos(a)*size*1.22,w=rad*Math.sin(a)*aspect*size;
      return {dx:c*u-s*w,dz:s*u+c*w,ridge:.80+.20*r(),peak:.46+.49*(.5+.5*Math.cos(a+.55))+.12*r(),j:.94+.10*r()};
    });
    const rings=[[],[],[],[],[],[]],floor=Math.min(height(x,z)-.23,seaY-.59);
    for(const v of outline){
      const ring=(k,dx,dz,y)=>rings[k].push([x+dx,y,z+dz]);
      ring(0,v.dx*1.22,v.dz*1.22,floor);
      ring(1,v.dx,v.dz,seaY-.075);
      ring(2,v.dx*.965,v.dz*.965,seaY+h*(.10+.043*v.ridge));
      ring(3,v.dx*v.ridge+skew*size*.50,v.dz*v.ridge,seaY+h*(.33+.23*v.peak));
      ring(4,v.dx*.64*v.j+skew*size*.73,v.dz*.64,seaY+h*v.peak);
      ring(5,v.dx*.31+skew*size,v.dz*.31,seaY+h*(.41+.61*v.peak));
    }
    const center=[x+skew*size,seaY+h*.93,z+.041*size];
    const stone=new THREE.Color(),colors=['#42595b','#394f54','#526363','#737f78','#8a9080','#989a88'];
    for(let i=0;i<count;i++){
      const j=(i+1)%count,shade=.88+.15*r()+.075*Math.sin(i*2.38);
      const tones=colors.map(t=>stone.set(t).multiplyScalar(shade).clone());
      for(let k=0;k<5;k++){
        const a=rings[k][i],b=rings[k][j],d=rings[k+1][i],e=rings[k+1][j];
        faces.tri(a,d,b,tones[k],tones[k+1],tones[k]);faces.tri(b,d,e,tones[k],tones[k+1],tones[k+1]);
      }
      faces.tri(rings[5][i],center,rings[5][j],tones[5],tones[4],tones[5]);
    }
  }
  for(const [x,z,size,aspect,h,angle] of spines){
    outcrop(x,z,size,aspect,h,angle);
    for(let k=0;k<4;k++){
      const a=angle+TAU*(k+r()*.48)/4,reach=size*(.95+.57*r());
      outcrop(x+Math.cos(a)*reach,z+Math.sin(a)*reach,size*(.23+.26*r()),.52+.25*r(),size*(.043+.18*r()),angle+(r()-.5)*.77);
    }
  }
  const mesh=faces.mesh(local,{name:'파도곶의 젖은 여와 드러난 바위등',cast:true,receive:true});
  finishSurface(mesh.material,'rock',false);
  return mesh;
}
