import {gardenText,paintGardenTexture} from './garden-lettering.js';
import * as THREE from 'three';
import {NURSERY_STAIR,nurseryStairPoint,nurseryTreadY} from './world-habitats.js';
import {seeded,pick,TAU} from './world-geometry.js';

function inscription(group,x,y,z,yaw){
  if(typeof document==='undefined')return;
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=88;
  const g=canvas.getContext('2d');if(!g)return;
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=2;
  paintGardenTexture(tex,()=>{
    g.fillStyle='#385449';g.fillRect(0,0,256,88);
    g.strokeStyle='#9d9f76';g.lineWidth=2;g.strokeRect(5,5,246,78);
    g.fillStyle='#faf0ce';g.font='700 54px '+gardenText;g.textAlign='center';g.textBaseline='middle';
    g.fillText('비안개숲',114,43,184);
    g.beginPath();g.moveTo(214,31);g.lineTo(229,45);g.lineTo(234,34);g.moveTo(229,45);g.lineTo(217,47);
    g.lineWidth=3.7;g.strokeStyle='#e8d19a';g.stroke();
  });
  const mat=new THREE.MeshStandardMaterial({map:tex,roughness:.91});
  // The world's normal material disposal also releases this locally owned lettering.
  mat.addEventListener('dispose',()=>tex.dispose());
  const label=new THREE.Mesh(new THREE.PlaneGeometry(.86,.296),mat);
  label.name='비안개숲 돌계단 문패';label.position.set(x,y,z);label.rotation.y=yaw;group.add(label);
}

export function nurseryMistEntrance({s,height,block,local,detail}){
  const q=NURSERY_STAIR,r=seeded(48330),yaw=Math.atan2(q.dx,q.dz),span=q.run/q.count;
  const slates=['#6b7870','#70817a','#7e897c','#62756b','#728177'];
  for(let i=0;i<q.count;i++){
    const u=span*(i+.5),p=nurseryStairPoint(u),yy=nurseryTreadY(i);
    // A shallow segmented flight sits directly on the sculpted source-side ground.
    s.part('masonry',p.x,yy-.049,p.z,q.width,.126,span-.008,pick(slates,r),0,yaw);
    const lip=nurseryStairPoint((i+1)*span-.036);
    s.part('box',lip.x,yy+.007,lip.z,q.width*.91,.016,.034,'#8d9989',0,yaw);
    for(const side of [-1,1]){
      const b=nurseryStairPoint(u,side*(q.width/2+.13)),h=height(b.x,b.z);
      s.part('rock',b.x,h+.096,b.z,.157,.198+i*.007,.210,pick(slates,r),0,yaw+(r()-.5)*.30);
      s.part('rock',b.x-.011,h+.244,b.z-.013,.127,.051,.162,pick(['#7a9257','#748850','#88995e'],r),0,yaw);
    }
  }
  // A low handrail keeps the existing crossing to the nursery benches clear.
  const line=[.19,.92,1.60].map(u=>{
    const p=nurseryStairPoint(u,.80),h=height(p.x,p.z);
    s.beam(p.x,h-.06,p.z,p.x+.016,h+.64,p.z,.049,'#858955','round');
    s.part('round',p.x+.010,h+.47,p.z,.056,.055,.056,'#b4a171');return [p.x,h+.52,p.z];
  });
  for(let i=1;i<line.length;i++)s.beam(...line[i-1],...line[i],.041,'#9aa068','round');
  for(const w of [-.77,.77]){const p=nurseryStairPoint(q.run*.5,w);block(p.x,p.z,.16,q.run*.96,yaw);}
  const p=nurseryStairPoint(.20,-.91),y=height(p.x,p.z),facing=yaw+Math.PI;
  s.part('limb',p.x,y+.43,p.z,.055,.91,.058,'#82755a');
  s.part('box',p.x,y+.91,p.z,.923,.369,.082,'#786a4c',0,facing,.0);
  s.part('box',p.x,y+1.105,p.z,.986,.059,.167,'#929375',0,facing);
  inscription(local,p.x+Math.sin(facing)*.044,y+.912,p.z+Math.cos(facing)*.044,facing);
  block(p.x,p.z,.28,.22,facing);

  for(const [u,w,scale] of [[1.62,-.88,1.0],[1.94,-.96,.71],[1.77,.88,.76],[.89,.97,.53]]){
    const at=nurseryStairPoint(u,w),yy=height(at.x,at.z),n=scale>.8?4:3;
    for(let j=0;j<n;j++){
      const a=j/n*TAU+r()*.39,bx=at.x+Math.cos(a)*.058,bz=at.z+Math.sin(a)*.058,h=scale*(.58+r()*.49),dx=scale*.21*Math.cos(a),dz=scale*.21*Math.sin(a);
      s.beam(bx,yy-.025,bz,bx+dx,yy+h,bz+dz,.021,'#6f8553','round');
      for(const t of [.33,.63,.88]){
        const cx=bx+dx*t,cy=yy+h*t,cz=bz+dz*t;
        s.part('round',cx,cy,cz,.025,.027,.025,'#a8ad76');
        for(let k=0;k<3;k++){
          const b=a+.93*(k-1),lx=Math.cos(b)*(.22+.07*r())*scale,lz=Math.sin(b)*(.22+.07*r())*scale;
          const end=[cx+lx,cy-.033-r()*.065,cz+lz],mid=[cx+lx*.52,cy+.045,cz+lz*.52];
          detail.tri([cx,cy,cz],[mid[0]-lz*.116,mid[1]-.01,mid[2]+lx*.116],end,'#407052','#639261','#729b65');
          detail.tri([cx,cy,cz],end,[mid[0]+lz*.116,mid[1]-.019,mid[2]-lx*.116],'#437a56','#729b65','#467d57');
        }
      }
    }
  }
}
