import {meshContact} from './terrain-contact.js';
import * as THREE from 'three';
import {randomSource} from './model-form.js';

const tints=['#c5a873','#cebb90','#afa077','#aa956d','#bca779','#a4926b','#99825b','#887b60','#c6b38a'];
export function strawMulch(soil,seed){
  const r=randomSource(seed),surface=soil.userData.contact??meshContact(soil,.24),p=[],colour=[],idx=[],c=new THREE.Color();
  for(let flock=0;flock<105;flock++){
    const cx=(r()-.5)*3.93,cz=(r()-.5)*1.87,heading=r()*Math.PI*2,bunch=4+Math.floor(r()*5);
    for(let i=0;i<bunch;i++){
      const x=cx+(r()-.5)*.32,z=cz+(r()-.5)*.26,a=heading+(r()-.5)*1.62,dx=Math.cos(a),dz=Math.sin(a);
      const blade=r()<.29,len=(blade?.084:.065)+r()*(blade?.194:.166),width=(blade?.0042:.0025)+r()*(blade?.0065:.0037);
      if(Math.abs(x)+len*.55>2.01||Math.abs(z)+len*.55>.97)continue;
      const base=p.length/3,bow=(r()-.5)*.053,lift=.0015+r()*.0045,node=.37+r()*.35;
      const tint=tints[Math.floor(r()*tints.length)];c.set(tint);
      const points=[0,node-.020,node,node+.020,1],shape=blade?.56:.86;
      for(const [j,u] of points.entries()){
        const sag=Math.sin(Math.PI*u),xx=x+(u-.5)*len*dx-bow*dz*sag,zz=z+(u-.5)*len*dz+bow*dx*sag;
        const h=surface(xx,zz)+lift,ww=width*(.81+.19*sag)*(j===2?1.21:1)*(blade?1.27-.53*u:1);
        const shade=j===2?.72:j===1||j===3?1.06:1;
        for(const k of [-1,0,1]){
          p.push(xx-dz*ww*k,h+ww*(k===0?shape:0),zz+dx*ww*k);
          const l=shade*(k===0?1.06:k<0?.89:.96);colour.push(c.r*l,c.g*l,c.b*l);
        }
        if(j){const n=base+j*3-3;idx.push(n,n+1,n+3,n+1,n+4,n+3,n+1,n+2,n+4,n+2,n+5,n+4);}
      }
      // A hollow culm shows a small pale, broken end even when the straw is dry.
      if(!blade){
        const j=base+12,k=p.length/3;
        p.push(p[j*3+3]+dx*width*.45,p[j*3+4]-.0012,p[j*3+5]+dz*width*.45);
        colour.push(c.r*.74,c.g*.68,c.b*.56);idx.push(j,k,j+1,j+1,k,j+2);
      }
    }
  }
  const g=new THREE.BufferGeometry();g.setIndex(idx);
  g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colour,3));g.computeVertexNormals();g.computeBoundingSphere();
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,metalness:.01,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(g,m);mesh.name='흙 표면 위에 얹은 볏짚';mesh.receiveShadow=true;return mesh;
}
