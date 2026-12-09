import * as THREE from 'three';
import {scannedMaterial} from './surface-maps.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const normal=new THREE.Vector3(),edge=new THREE.Vector3(),faceCenter=new THREE.Vector3();
const white=new THREE.Color(0xffffff);
export class Stonework{
  constructor(random){
    this.random=random;this.position=[];this.color=[];this.uv=[];
  }
  face(points,inside,tint,offset,shade=1){
    if(points.length<3)return;
    normal.subVectors(points[1],points[0]).cross(edge.subVectors(points[2],points[0])).normalize();
    if(normal.lengthSq()<.01)return;
    faceCenter.set(0,0,0);for(const p of points)faceCenter.add(p);
    faceCenter.divideScalar(points.length).sub(inside);
    const backwards=faceCenter.dot(normal)<0,ax=Math.abs(normal.x),ay=Math.abs(normal.y),az=Math.abs(normal.z);
    for(let i=1;i<points.length-1;i++){
      for(const k of backwards?[0,i+1,i]:[0,i,i+1]){
        const p=points[k];this.position.push(p.x,p.y,p.z);
        // Usable stone faces average 0.6–1.2 m across. A single boulder scan
        // covers several of them; the veining should not repeat on every block.
        const u=ax>ay&&ax>az?p.z:p.x,vertical=ay>ax&&ay>az?p.z:p.y;
        this.uv.push(u*.78+offset[0],vertical*.78+offset[1]);
        this.color.push(tint.r*shade,tint.g*shade,tint.b*shade);
      }
    }
  }
  block(x,y,z,w,h,d,color,options={}){
    const r=this.random,offset=[r(),r()],tint=new THREE.Color(color),jitter=options.wear??1;
    const sx=w/2,sz=d/2,sy=h/2,chip=Math.min(.078,sx*.32,sz*.32,sy*.60)*jitter;
    const bevel=Math.min(.036,h*.14,w*.08,d*.08)*jitter;
    const outline=[[-sx+chip,-sz],[sx-chip*.72,-sz],[sx,-sz+chip],[sx,sz-chip*.84],
      [sx-chip,sz],[-sx+chip*.8,sz],[-sx,sz-chip],[-sx,-sz+chip*.9]];
    const euler=new THREE.Euler(options.pitch??0,options.yaw??0,options.roll??0,'YXZ');
    const center=v(x,y,z),origin=p=>p.applyEuler(euler).add(center);
    const rings=[];
    for(let row=0;row<4;row++){
      const top=row>=2,middle=row===1||row===2;
      rings.push(outline.map(([u,s])=>{
        const abrasion=(middle?0:bevel)*(.64+.52*r());
        return origin(v(u-Math.sign(u)*abrasion,(top?1:-1)*(sy-(middle?bevel:0)),s-Math.sign(s)*abrasion));
      }));
    }
    this.face(rings[0],center,tint,offset,.84);this.face(rings[3],center,tint,offset);
    for(let row=0;row<3;row++)for(let i=0;i<8;i++){
      const k=(i+1)%8;
      this.face([rings[row][i],rings[row][k],rings[row+1][k],rings[row+1][i]],center,tint,offset,row===0?.86:row===2?1.03:.98);
    }
  }
  // The outline is given in the longitudinal section [z, elevation].
  // Both front edges are softly dressed while the arch itself remains open.
  extrude(outline,x0,x1,color,bevel=.009){
    if(outline.length<3)return;
    const r=this.random,tint=new THREE.Color(color),offset=[r(),r()];
    const cz=outline.reduce((n,p)=>n+p[0],0)/outline.length,cy=outline.reduce((n,p)=>n+p[1],0)/outline.length;
    const center=v((x0+x1)*.5,cy,cz);
    const rings=[x0,x0+bevel,x1-bevel,x1].map((x,i)=>outline.map(([z,y])=>{
      const d=Math.hypot(z-cz,y-cy)||1,cut=(i===0||i===3)?Math.min(bevel,d*.16):0;
      return v(x,y+(cy-y)*cut/d,z+(cz-z)*cut/d);
    }));
    this.face(rings[0],center,tint,offset,.99);this.face(rings[3],center,tint,offset,.99);
    for(let row=0;row<3;row++)for(let i=0;i<outline.length;i++){
      const k=(i+1)%outline.length;this.face([rings[row][i],rings[row][k],rings[row+1][k],rings[row+1][i]],center,tint,offset,row===1?.96:1.02);
    }
  }
  mesh(group,name,relief=.7,substrate='stone'){
    if(!this.position.length)return null;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.position,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.color,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));g.computeVertexNormals();g.computeBoundingSphere();
    const m=scannedMaterial(substrate,{color:white,vertexColors:true,relief});
    const mesh=new THREE.Mesh(g,m);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
}
