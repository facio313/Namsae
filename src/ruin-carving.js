import * as THREE from 'three';

const tau=Math.PI*2,vec=(x,y,z)=>new THREE.Vector3(x,y,z);

// A turning profile forms the torus, scotia and echinus of a carved capital.
// The same run of stone continues around the back of the column.
export function turnedStone(stone,x,y,z,profile,color,random,phase=0){
  const sides=40,center=vec(x,y+(profile[0][1]+profile.at(-1)[1])*.5,z);
  const off=[random(),random()],tint=new THREE.Color(color);
  const rings=profile.map(([rad,h])=>Array.from({length:sides},(_,i)=>{
    const a=tau*i/sides,k=rad*(1+.008*Math.sin(7*a+phase)+.004*Math.cos(13*a));
    return vec(x+k*Math.cos(a),y+h,z+k*Math.sin(a));
  }));
  for(let j=1;j<rings.length;j++)for(let i=0;i<sides;i++){
    const n=(i+1)%sides;stone.face([rings[j-1][i],rings[j-1][n],rings[j][n],rings[j][i]],center,tint,off);
  }
}
function carving(stone,points,r0,r1,tint,random){
  const c=new THREE.Color(tint),off=[random(),random()];
  const rings=points.map((p,i)=>{
    const axis=new THREE.Vector3().subVectors(points[Math.min(i+1,points.length-1)],points[Math.max(i-1,0)]).normalize();
    const n=vec(0,0,1);if(Math.abs(axis.z)>.88)n.set(1,0,0);
    n.addScaledVector(axis,-axis.dot(n)).normalize();const t=vec(0,0,0).crossVectors(axis,n).normalize();
    const r=THREE.MathUtils.lerp(r0,r1,i/(points.length-1));
    return Array.from({length:6},(_,j)=>p.clone().addScaledVector(n,Math.cos(j*tau/6)*r).addScaledVector(t,Math.sin(j*tau/6)*r));
  });
  for(let i=1;i<rings.length;i++)for(let j=0;j<6;j++){
    const n=(j+1)%6;stone.face([rings[i-1][j],rings[i-1][n],rings[i][n],rings[i][j]],points[i],c,off);
  }
}

export function scrollCapital(stone,x,y,z,size,yaw,random){
  const cs=Math.cos(yaw),sn=Math.sin(yaw),scale=size;
  const at=(a,b,c)=>vec(x+(a*cs+c*sn)*scale,y+b*scale,z+(-a*sn+c*cs)*scale);
  for(const face of [-1,1])for(const side of [-1,1]){
    const xx=side*.338,zz=face*.416,local=at(xx,.141,zz);
    stone.block(local.x,local.y,local.z,.269*scale,.218*scale,.127*scale,'#e8e0c5',{wear:.9,yaw});
    const pts=[];
    for(let i=0;i<=26;i++){
      const a=i/26*1.76*tau,rad=.116*Math.exp(-.193*a)+.006;
      pts.push(at(xx+side*Math.sin(a)*rad,.149+Math.cos(a)*rad,zz+face*.071));
    }
    carving(stone,pts,.021*scale,.011*scale,'#eee2c9',random);
  }
  for(const sign of [-1,1])for(let i=-3;i<=3;i++){
    const local=at(i*.111,.303,sign*.427);
    stone.block(local.x,local.y,local.z,.074*scale,.068*scale,.088*scale,'#efe4c8',{wear:.5,yaw});
  }
}
