import {Color} from 'three';
import {point} from './model-form.js';

// Tiny block prints on the kraft seed envelopes. The already allocated print
// surface is re-inked when the selected crop changes.
const pigment={line:'#506244',leaf:'#75864b',lightLeaf:'#9aa766',cream:'#e2c985',red:'#b75e46',
  pink:'#c47062',orange:'#c57d3f',ochre:'#b89445',violet:'#796387',lavender:'#9c7eae'};
const figures=new Map();
function figure(id){
  if(figures.has(id))return figures.get(id);
  const triangles=[];
  function poly(vertices,ink){
    const center=vertices.reduce((c,p)=>[c[0]+p[0]/vertices.length,c[1]+p[1]/vertices.length],[0,0]);
    for(let i=0;i<vertices.length;i++)triangles.push({points:[center,vertices[i],vertices[(i+1)%vertices.length]],ink});
  }
  function ellipse(x,y,rx,ry,angle,ink,steps=10){
    const c=Math.cos(angle),s=Math.sin(angle);
    poly(Array.from({length:steps},(_,i)=>{const a=2*Math.PI*i/steps,u=rx*Math.cos(a),v=ry*Math.sin(a);return [x+u*c-v*s,y+u*s+v*c];}),ink);
  }
  function leaf(x,y,dx,dy,w,ink){
    const len=Math.hypot(dx,dy),px=-dy/len*w,pz=dx/len*w;
    poly([[x,y],[x+dx*.37+px,y+dy*.37+pz],[x+dx,y+dy],[x+dx*.47-px,y+dy*.47-pz]],ink);
  }
  function calyx(y){for(let i=0;i<3;i++)leaf(0,y,(i-1)*.47,.18-(i-1)**2*.34,.085,pigment.leaf);}
  switch(id){
    case 'carrot':
      poly([[-.65,-.72],[-.43,-.20],[.01,.35],[.25,.39],[.39,.25],[.32,.04],[-.22,-.43]],pigment.orange);
      leaf(.19,.29,.01,.47,.08,pigment.leaf);leaf(.19,.29,.43,.37,.12,pigment.lightLeaf);leaf(.19,.29,.42,.05,.08,pigment.leaf);
      break;
    case 'tomato':
      ellipse(0,-.08,.59,.49,-.08,pigment.red,14);calyx(.32);
      ellipse(-.24,.12,.12,.045,.4,pigment.cream,6);break;
    case 'pea':
      poly([[-.76,-.26],[-.56,-.49],[-.16,-.47],[.39,-.22],[.72,.19],[.67,.48],[.26,.38],[-.15,.21],[-.51,.03]],pigment.leaf);
      for(let j=0;j<3;j++)ellipse(-.38+j*.32,-.20+j*.17,.12,.11,0,pigment.cream,8);break;
    case 'strawberry':
      poly([[-.52,.22],[-.40,.44],[-.12,.42],[.10,.36],[.39,.40],[.50,.19],[.40,-.2],[.05,-.62],[-.15,-.62],[-.46,-.14]],pigment.pink);
      calyx(.36);
      for(const [x,y] of [[-.25,.08],[.08,.12],[.26,-.08],[-.11,-.25]])ellipse(x,y,.028,.048,.10,pigment.cream,5);break;
    case 'pumpkin':
      for(const [x,r,y] of [[-.32,.26,-.1],[.32,.26,-.09],[0,.31,-.07]])ellipse(x,y,r,.42,-x*.35,x===0?pigment.orange:pigment.ochre);
      leaf(.012,.23,.13,.35,.07,pigment.line);break;
    case 'lettuce':
      for(let j=0;j<6;j++){const a=j*Math.PI/3;ellipse(Math.cos(a)*.26,Math.sin(a)*.26,.36,.26,a,j%2?pigment.lightLeaf:pigment.leaf,7);}
      break;
    case 'eggplant':
      poly([[-.48,-.50],[-.53,-.26],[-.42,.06],[-.15,.18],[.09,.18],[.19,.44],[.43,.31],[.36,-.02],[.14,-.35],[-.18,-.56]],pigment.violet);
      leaf(.19,.30,.28,.32,.11,pigment.leaf);leaf(.17,.29,-.22,.01,.09,pigment.leaf);break;
    case 'corn':
      ellipse(.00,.03,.25,.57,-.22,pigment.ochre);
      leaf(-.18,-.57,-.34,.77,.17,pigment.leaf);leaf(-.18,-.57,.57,.43,.17,pigment.lightLeaf);
      for(let i=0;i<3;i++)ellipse(.02+i*.025,-.13+i*.18,.043,.043,0,pigment.cream,6);break;
    case 'lavender':
      for(const [x,tilt,h] of [[-.21,-.13,.46],[.04,.12,.65],[.22,.24,.32]]){
        leaf(-.10,-.57,x+tilt+.10,h+.57,.022,pigment.leaf);
        for(let i=0;i<3;i++)ellipse(x+i*tilt*.19,h-i*.12,.078,.080,i*.3,i%2?pigment.lavender:pigment.violet,7);
      }break;
  }
  figures.set(id,triangles);return triangles;
}

const trianglesPerPrint=88;
export function reserveSeedPrint(form){
  const start=form.positions.length/3;
  for(let i=0;i<trianglesPerPrint;i++)form.triangle(point(0,-.13,.052),point(.001,-.13,.052),point(0,-.129,.052),'#e2d4a9');
  return start;
}
const color=new Color();
export function inkSeedPrint(mesh,start,id){
  const stamp=figure(id),position=mesh.geometry.attributes.position,colors=mesh.geometry.attributes.color;
  for(let i=0;i<trianglesPerPrint;i++){
    const triangle=stamp[i],vertices=triangle?.points;
    color.set(triangle?.ink??'#d3c59d');
    for(let j=0;j<3;j++){
      const idx=start+i*3+j,x=vertices?.[j][0]??0,y=vertices?.[j][1]??0;
      position.setXYZ(idx,x*.070+.002,-.130+y*.070,.0526+i*.000011);
      colors.setXYZ(idx,color.r,color.g,color.b);
    }
  }
  position.needsUpdate=true;colors.needsUpdate=true;
}
