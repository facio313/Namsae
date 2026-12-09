import * as THREE from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {TimberForm,paintedTimber} from './marine-timber.js';
import {createFerryHull} from './ferry-hull.js';
import {DOCK,dockHeight,RIVER_Y,terrainHeight} from './world-terrain.js';

const tau=Math.PI*2;
function mooringLine(parent,fixed,loose){
  const g=new THREE.BufferGeometry(),count=14,sides=5,n=(count+1)*sides;
  const pos=new THREE.Float32BufferAttribute(n*3,3).setUsage(THREE.DynamicDrawUsage),idx=[];
  for(let i=0;i<count;i++)for(let j=0;j<sides;j++){
    const a=i*sides+j,b=i*sides+(j+1)%sides;idx.push(a,b,a+sides,b,b+sides,a+sides);
  }
  g.setAttribute('position',pos);g.setIndex(idx);
  // The cord is only 25mm thick. A five-sided cross section keeps it visible
  // against the sea without building and discarding geometry as the hull rolls.
  const m=new THREE.MeshStandardMaterial({color:'#aa9779',roughness:.97});
  const mesh=new THREE.Mesh(g,m);mesh.name='계류 말뚝에서 선수에 이르는 밧줄';parent.add(mesh);
  const start=new THREE.Vector3(),end=new THREE.Vector3(),u=new THREE.Vector3(),v=new THREE.Vector3(),dir=new THREE.Vector3(),p=new THREE.Vector3();
  return boat=>{
    start.copy(fixed);end.copy(loose).applyMatrix4(boat.matrixWorld);
    dir.subVectors(end,start);u.set(-dir.z,0,dir.x).normalize();
    for(let i=0;i<=count;i++){
      const t=i/count;p.lerpVectors(start,end,t);p.y-=.124*Math.sin(t*Math.PI);
      dir.subVectors(end,start);dir.y-=.124*Math.PI*Math.cos(t*Math.PI);
      v.crossVectors(dir,u).normalize();
      for(let j=0;j<sides;j++){
        const a=j/sides*tau,c=.014*Math.cos(a),s=.014*Math.sin(a);
        pos.setXYZ(i*sides+j,p.x+u.x*c+v.x*s,p.y+u.y*c+v.y*s,p.z+u.z*c+v.z*s);
      }
    }
    pos.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();
  };
}
function netRack(f,rope,rnd,x,z){
  const ground=terrainHeight('coast',x,z);
  const poles=[[-.80,1.37],[.80,1.43]];
  for(const [xx,h] of poles){
    f.stem(point(x+xx,terrainHeight('coast',x+xx,z+.044)-.095,z+.044),point(x+xx*.94,ground+h+.12,z),.055,.042,'#a18a6b',9);
    f.stem(point(x+xx*.93,ground+h-.13,z),point(x+xx*.92,ground+h+.078,z),.049,.046,'#7e6c56',8);
  }
  const at=(u,v)=>{
    const sag=Math.sin(u*Math.PI),length=.70+.12*sag;
    return point(x+THREE.MathUtils.lerp(-.75,.75,u)+.048*Math.sin(v*2.2)*sag,
      ground+1.37+.06*u-.176*sag-v*length+.019*Math.sin(v*10.2+u*7.4)*sag,
      z+.13*Math.sin(u*Math.PI)+.09*Math.sin(v*Math.PI*.8)+.028*Math.sin(u*14+v*5));
  };
  // Each strand goes to the next knot. Staggered courses give real diamonds
  // rather than an opaque sheet, including the loose lower selvage.
  const rows=9,cols=11;
  for(let k=0;k<rows;k++)for(let j=0;j<=cols;j++){
    const u=(j+(k%2)*.5)/(cols+.5),p=at(u,k/rows);
    for(const side of [-.5,.5]){
      const nx=u+side/(cols+.5);if(nx<0||nx>1)continue;
      rope.stem(p,at(nx,(k+1)/rows),.006,.006,(j+k)%4?'#a49d80':'#817e68',5);
    }
    if(k===0||k===rows-1)rope.stem(p,at(Math.min(1,u+1/(cols+.5)),k/rows),.011,.011,'#aa9d80',6);
  }
  for(const [i,u] of [.12,.35,.60,.84].entries()){
    const p=at(u,0);f.oval(p,point(.052,.064,.051),i%2?'#bf996f':'#d4bd8f',[0,0,rnd()-.5]);
    rope.stem(p.clone().add(point(0,-.055,0)),p.clone().add(point(0,.060,0)),.010,.010,'#8e8068',5);
  }
}
function deckBoard(f,x,center,width,depth,tint,offset){
  const ramp=DOCK.z+DOCK.length/2-5*DOCK.length/14,shore=DOCK.z+DOCK.length/2;
  const lo=center-depth/2,hi=center+depth/2,breaks=[lo,...[ramp,shore].filter(z=>z>lo&&z<hi),hi];
  const grain=p=>[(p.x-x)*.68+offset,(p.z-center)*.68+offset*.43];
  const quad=(a,b,c,d,col)=>{f.triangle(a,b,c,col,null,grain);f.triangle(a,c,d,col,null,grain);};
  const left=x-width/2,right=x+width/2,at=(x,z,dy)=>point(x,dockHeight(z)+dy,z);
  for(let i=1;i<breaks.length;i++){
    const a=breaks[i-1],b=breaks[i];
    quad(at(left,a,0),at(left,b,0),at(right,b,0),at(right,a,0),tint);
    quad(at(left,a,-.124),at(right,a,-.124),at(right,b,-.124),at(left,b,-.124),'#81705b');
    for(const xx of [left,right])quad(at(xx,a,0),at(xx,b,0),at(xx,b,-.124),at(xx,a,-.124),'#988971');
  }
  for(const z of [lo,hi])quad(at(left,z,0),at(right,z,0),at(right,z,-.124),at(left,z,-.124),tint);
}
export function coastLanding(parent,rnd){
  const {x,z,length}=DOCK,root=new THREE.Group();root.name='파도곶 목조 잔교';parent.add(root);
  const wood=new TimberForm(),rope=new Form(),iron=new Form();
  const lo=z-length/2,hi=z+length/2,deckStep=length/14;
  for(let i=0;i<15;i++){
    const zz=lo+i*deckStep,width=2.06+.035*rnd();
    deckBoard(wood,x+(rnd()-.5)*.022,zz,width,deckStep-.012,
      ['#a4967b','#9d8b6f','#b0a58b','#ad9b7d'][i%4],rnd());
    for(const side of [-1,1])for(const off of [-1,1]){
      const sx=x+side*.74,sz=zz+off*.081;
      iron.oval(point(sx,dockHeight(sz)+.002,sz),point(.014,.004,.014),'#6a6c62');
    }
  }
  const supports=[];
  for(const row of [0,4,8,14])for(const side of [-1,1]){
    const zz=lo+deckStep*row,xx=x+side*.958,top=dockHeight(zz)+.47+rnd()*.05,floor=Math.min(terrainHeight('coast',xx,zz),dockHeight(zz)-.58),r=.086+.013*rnd();
    wood.stem(point(xx,floor-.20,zz),point(xx,top,zz),r*1.09,r,'#8d7c60',12);
    wood.stem(point(xx,top-.028,zz),point(xx,top+.010,zz),r*1.10,r*1.03,'#afa28b',12);
    for(const y of [top-.146,top-.080])iron.stem(point(xx,y,zz),point(xx,y+.020,zz),r*1.04,r*1.04,'#6c7167',12);
    supports.push({xx,zz,top,r});
  }
  for(const side of [-1,1])for(let k=0;k<2;k++){
    const za=k?lo+deckStep*9:lo,zb=k?hi:lo+deckStep*9;
    const ya=dockHeight(za)-.18,yb=dockHeight(zb)-.18,e=zb-za;
    wood.box(point(x+side*.72,(ya+yb)/2,(za+zb)/2),point(.15,.18,Math.hypot(e,yb-ya)+.17),'#807355',[-Math.atan2(yb-ya,e),0,0]);
  }
  for(let i=0;i<3;i++)for(const side of [-1,1]){
    const a=supports[i*2+(side>0?1:0)],b=supports[(i+1)*2+(side>0?1:0)];
    wood.stem(point(a.xx,dockHeight(a.zz)-.59,a.zz),point(b.xx,dockHeight(b.zz)-.19,b.zz),.046,.046,'#837962',8);
  }
  const post=supports[0],fixed=point(post.xx,post.top-.13,post.zz);
  for(let k=0;k<2;k++)for(let j=0;j<14;j++){
    const a=j/14*tau,b=(j+1)/14*tau;
    rope.stem(point(post.xx+Math.sin(a)*(post.r+.016),fixed.y+k*.028,post.zz+Math.cos(a)*(post.r+.016)),
      point(post.xx+Math.sin(b)*(post.r+.016),fixed.y+k*.028+.002,post.zz+Math.cos(b)*(post.r+.016)),.014,.014,'#ae9a78',6);
  }
  netRack(wood,rope,rnd,x+2.12,z+2.77);
  root.add(wood.mesh(paintedTimber(),'해풍에 깎인 판재와 말뚝'),rope.mesh(makeMaterial(),'그물코와 삼끈'));
  const m=makeMaterial();m.metalness=.63;m.roughness=.61;root.add(iron.mesh(m,'녹이 슨 못과 철띠'));
  const boat=createFerryHull();root.add(boat);
  const bowLine=mooringLine(root,fixed,point(0,.57,-1.83));
  const aft=supports[2],sternLine=mooringLine(root,point(aft.xx,aft.top-.12,aft.zz),point(0,.48,1.80));
  const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  let previous=-1;
  function update(t,conditions){
    const clock=reduced?0:t,wind=conditions?.weatherId==='rain'?1.4:1;
    boat.position.set(x-2.04+.017*Math.sin(clock*.79),RIVER_Y+.052+wind*.026*Math.sin(clock*1.26),z-2.77);
    boat.rotation.set(wind*.014*Math.sin(clock*1.18),-.105+.007*Math.sin(clock*.54),wind*.021*Math.sin(clock*.92+.45));
    // The tether is thinner than a pixel at walking distance. Reuse its mesh
    // and update at 15Hz while the hull itself moves smoothly every frame.
    if(previous<0||Math.abs(clock-previous)>.066){boat.updateWorldMatrix(true,false);bowLine(boat);sternLine(boat);previous=clock;}
  }
  update(0);return update;
}
