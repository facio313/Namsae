import * as THREE from 'three';
import {BotanicalForm,botanicalMaterial} from './botanical-surface.js';
import {point} from './model-form.js';

// Juvenile common ivy bears palmately veined, three- to five-lobed leaves.
// Its climbing shoots cling to the wall; distinct petioles hold the blades away.
const outline=[[0,.17],[-.47,-.06],[-.73,.07],[-.62,.27],[-.97,.42],[-.58,.51],[-.48,.70],[-.22,.62],[0,1.05],[.22,.64],[.48,.74],[.61,.50],[.98,.43],[.64,.27],[.72,.07],[.49,-.05]];
function leaf(f,petiole,size,angle,tilt,tint,world){
  const start=f.positions.length/3,coordinates=[],base=new THREE.Color(tint);
  const ca=Math.cos(angle),sa=Math.sin(angle);
  function add(x,y,bulge,shade){
    // Rotate each leaf against the wall and bow its midrib towards the viewer.
    const p=world(petiole.x+(x*ca-(y-.14)*sa)*size,petiole.y+(x*sa+(y-.14)*ca)*size,
      petiole.z+size*(bulge+(y-.14)*tilt));
    f.positions.push(p.x,p.y,p.z);
    const o=world(0,0,0),n=world(-x*.25,-(y-.4)*.17,1).sub(o).normalize();
    f.normals.push(n.x,n.y,n.z);f.colors.push(base.r*shade,base.g*shade,base.b*shade);
    coordinates.push(x*.49+.5,(y+.07)/1.15);
  }
  add(0,.31,.17,1.10);
  for(const [x,y] of outline)add(x*.59,y,.12*(1-Math.abs(x))-.065*Math.abs(x),.94+.06*y);
  for(let j=0;j<outline.length;j++)f.indices.push(start,start+(j+1)%outline.length+1,start+j+1);
  f.surface(start,'palmate',coordinates);
}
export function cottageIvy(parent,region,r){
  const f=new BotanicalForm(),tones=region==='highland'?['#48663e','#658048','#7b8e55','#638258']:['#42633c','#59804a','#6b8947','#4e7040','#728e51'];
  const foliage=()=>tones[Math.floor(r()*tones.length)];
  const front=(x,y,z)=>point(x,y,1.80+z),side=(x,y,z)=>point(2.445+z,y,-x);
  const vine=(startX,startY,length,spread,world,axis=1)=>{
    const shoots=4;
    for(let j=0;j<shoots;j++){
      const h=length*(j===0?1:.56+.39*r()),w=spread*(j===0?.12:1)*(j%2?1:-1),nodes=Math.round(h/.105);
      let old=point(startX,startY,.015);
      for(let i=1;i<=nodes;i++){
        const t=i/nodes,meander=Math.sin(t*6.8+j*.68)*(.035+.062*t);
        const next=axis===1?point(startX+w*t**1.52+meander,startY+h*t,.018+.013*Math.sin(t*8)):
          point(startX-h*t,startY+w*t*.36+meander,.028+.01*Math.sin(t*4));
        f.stem(world(old.x,old.y,old.z),world(next.x,next.y,next.z),.015*(1-.70*t),.012*(1-.80*t),'#716446',6);
        const sign=(i+j)%2?1:-1,petiole=next.clone().add(point(sign*(.036+.025*r()),-.014+r()*.030,.040+.025*r()));
        f.stem(world(next.x,next.y,next.z),world(petiole.x,petiole.y,petiole.z),.0041,.0022,'#798256',4);
        leaf(f,petiole,(.10+.054*r())*(1-.24*t),sign*(.44+r()*.79)+(axis===1?.05:.78),.14+r()*.33,foliage(),world);
        if(i%4===2&&i>3){
          const small=next.clone().add(point(-sign*.064,.015,.054));
          f.stem(world(next.x,next.y,next.z),world(small.x,small.y,small.z),.0036,.002,'#81855d',4);
          leaf(f,small,.067+r()*.031,-sign*(.53+r()*.54),.31,foliage(),world);
        }
        old=next;
      }
    }
  };
  vine(2.12,.23,2.49,.38,front);vine(-2.10,.22,1.40,.27,front);
  vine(2.15,2.64,1.10,.32,front,-1);vine(.79,.21,2.53,.46,side);
  const mat=botanicalMaterial();mat.roughness=.66;
  const mesh=f.mesh(mat,'손바닥 잎맥의 송악과 부착 뿌리');mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
}
