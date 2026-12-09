import * as THREE from 'three';
import {finishSurface} from './world-surface.js';

const profiles={
 meadow:{color:'#427b73',high:'#61928a',rise:.050,roughness:.47},
 coast:{color:'#a9694c',high:'#ba8062',rise:.063,roughness:.68},
 highland:{color:'#626e70',high:'#798481',rise:.016,roughness:.84},
};
// A pan tile turns up to a roll at one edge. The overlapping lower lip is
// thick enough to catch sunlight and cast its own shadow along the eaves.
export function cottageRoof(parent,region,w,ridge,eave,reach,r){
  const profile=profiles[region],pos=[],col=[],ids=[];
  const deep=new THREE.Color(profile.color),light=new THREE.Color(profile.high),tint=new THREE.Color();
  const rows=region==='highland'?10:9,cols=region==='highland'?19:22,row=reach/rows,colWidth=w/cols;
  const drop=ridge-eave;
  function vertex(x,y,z,c,n=1){pos.push(x,y,z);col.push(c.r*n,c.g*n,c.b*n);return pos.length/3-1;}
  function quad(a,b,c,d,side){if(side>0)ids.push(a,b,d,b,c,d);else ids.push(a,d,b,b,d,c);}
  for(const side of [-1,1])for(let j=0;j<rows;j++){
    const shingle=region==='highland',offset=shingle&&j%2?.5:0;
    for(let i=0;i<cols+offset;i++){
      const left=Math.max(-w*.5,(-cols*.5+i-offset)*colWidth),right=Math.min(w*.5,left+(i===0?1-offset:1)*colWidth);
      if(right-left<.01)continue;
      const base=pos.length/3,sides=shingle?5:11,z0=Math.max(0,j*row-.051),z1=(j+1)*row+.031;
      const weather=.55+.28*Math.sin(i*.39+j*.53)+.13*(r()-.5);
      tint.copy(deep).lerp(light,weather*.64).multiplyScalar(.95+r()*.09);
      const mag=profile.rise*(.95+.08*r()),warp=(r()-.5)*.006;
      for(let k=0;k<2;k++){
        const v=k;
        for(let n=0;n<=sides;n++){
          const u=n/sides;
          const roll=shingle?Math.sin(u*Math.PI)*.19:Math.exp(-((u-.81)**2)/.016)*.88-.19*Math.sin(Math.PI*u*1.04)+.14*(1-u);
          const cut=shingle&&k===1?.036*(1-Math.sin(Math.PI*u)**.27):0;
          const z=THREE.MathUtils.lerp(z0,z1,v)-cut;
          const lift=mag*roll+.023*v+warp*u;
          vertex(THREE.MathUtils.lerp(left+.0015,right-.002,u),ridge+.085-drop*z/reach+lift,side*z,tint,.99+.035*v);
          if(k===0&&n<sides){
            const a=base+k*(sides+1)+n,b=a+sides+1;
            quad(a,b,b+1,a+1,side);
          }
        }
      }
      const nose=base+sides+1;
      for(let n=0;n<=sides;n++){
        const at=(nose+n)*3;vertex(pos[at],pos[at+1]-.023,pos[at+2]-.008*side,tint,.78);
        if(n<sides)quad(nose+n,nose+sides+1+n,nose+sides+2+n,nose+n+1,side);
      }
    }
  }
  const ridgeCaps=Math.ceil(w/.38),length=w/ridgeCaps;
  for(let i=0;i<ridgeCaps;i++){
    tint.copy(deep).lerp(light,.27+r()*.3);
    const start=pos.length/3,seg=14;
    for(let k=0;k<3;k++){
      const x=-w*.5+i*length+[-.012,.030,length+.017][k],rad=k===1?.132:.124;
      for(let j=0;j<=seg;j++){
        const a=j/seg*Math.PI,sz=rad*Math.cos(a),h=rad*Math.sin(a);
        vertex(x,ridge+.075+h,sz,tint,k===0?.84:1);
        if(k<2&&j<seg){const b=start+k*(seg+1)+j;quad(b,b+1,b+seg+2,b+seg+1,-1);}
      }
    }
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setIndex(ids);g.computeVertexNormals();
  const mat=finishSurface(new THREE.MeshStandardMaterial({vertexColors:true,roughness:profile.roughness,metalness:.025,side:THREE.DoubleSide}),'shingle',false);
  const roof=new THREE.Mesh(g,mat);roof.name='겹쳐 구운 기와와 용마루';roof.castShadow=roof.receiveShadow=true;parent.add(roof);return roof;
}
