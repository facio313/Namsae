import * as THREE from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {gardenProp} from './garden-props.js';
import {POT_YARD} from './pot-yard-layout.js';

const left=POT_YARD.x-POT_YARD.width/2-.10,right=POT_YARD.x+POT_YARD.width/2+.10;
const back=POT_YARD.z-POT_YARD.depth/2,front=11.17;
const colors={
  meadow:{pole:'#846643',tie:'#ad9260',reed:['#bda26c','#c7b17a','#b19661'],stone:['#a8986d','#a79a78','#8e8863']},
  coast:{pole:'#8e7055',tie:'#c0a578',reed:['#d3b580','#c4a679','#c9b68c'],stone:['#ba9275','#b7a27d','#a59174']},
  highland:{pole:'#776a55',tie:'#a99a7c',reed:['#b9a57b','#b4a37a','#a99a70'],stone:['#92978c','#9d9d8e','#868d83']},
};

export function addPotYardShelter(group,scenery,region,height,random){
  const palette=colors[region],obstacles=[],roof=new Form();
  const top=Math.max(...[left,right].flatMap(x=>[back,front].map(z=>height(x,z))))+2.45;
  const yRoof=z=>top-.14*(z-back);
  for(const x of [left,right]){
    for(const z of [back,front]){
      const base=height(x,z),h=yRoof(z);
      scenery.beam(x,base,z,x,h+.05,z,.075,palette.pole);
      scenery.beam(x,h-.40,z,x+(x===left?.37:-.37),h-.04,z,.042,palette.pole);
      scenery.part('box',x,h-.025,z,.19,.08,.19,palette.tie);
      obstacles.push({x,z,r:.105});
    }
    scenery.beam(x,yRoof(back),back-.10,x,yRoof(front),front+.10,.068,palette.pole);
  }
  for(const z of [back,front])scenery.beam(left-.11,yRoof(z),z,right+.11,yRoof(z),z,.07,palette.pole);
  for(let j=0;j<3;j++){
    const x0=left+j*(right-left)/3+.07,x1=left+(j+1)*(right-left)/3-.07;
    for(let i=0;i<17;i++){
      const x=x0+(i+.5)*(x1-x0)/17,w=.044+random()*.008;
      const z0=back-.055-random()*.025,z1=front+.06+random()*.045;
      const p=(dx,z)=>point(x+dx,yRoof(z)+.067-(dx>0?.013:0),z);
      const color=palette.reed[(j+i)%3];
      roof.triangle(p(-w,z0),p(-w,z1),p(w,z1),color);
      roof.triangle(p(-w,z0),p(w,z1),p(w,z0),color);
      if(i%4===0)roof.stem(p(0,z0),p(0,z1),.016,.013,palette.reed[(i+1)%3],5);
    }
    for(const z of [back+.2,front-.18]){
      const y=yRoof(z)+.079;
      roof.stem(point(x0,y,z),point(x1,y,z),.018,.018,palette.tie,5);
    }
  }
  const mat=makeMaterial(),matting=roof.mesh(mat,'토분 마당 북쪽의 갈대발');group.add(matting);
  // A working surface just outside the pot-placement rectangle.
  const benchX=right-.57,benchZ=back-.63,benchY=height(benchX,benchZ);
  scenery.part('timber',benchX,benchY+.79,benchZ,1.41,.078,.52,'#aa8962');
  for(const dx of [-.55,.55])for(const dz of [-.16,.16]){
    const ground=height(benchX+dx,benchZ+dz);
    scenery.part('timber',benchX+dx,(ground+benchY+.76)*.5,benchZ+dz,.075,benchY+.76-ground,.075,'#786349');
  }
  gardenProp(group,'gloves',benchX+.35,benchY+.83,benchZ,.08,.32);
  gardenProp(group,'basket',benchX-.30,benchY+.83,benchZ,.22,-.18);
  const ladderX=left+.70,ladderZ=back-.70;
  gardenProp(group,'ladder',ladderX,height(ladderX,ladderZ),ladderZ,1.13,-.29);
  obstacles.push({x:benchX-.37,z:benchZ,r:.28},{x:benchX+.37,z:benchZ,r:.28},{x:ladderX,z:ladderZ,r:.33});
  const z=POT_YARD.z+POT_YARD.depth/2+.11;
  for(let i=0;i<10;i++){
    const x=left+.33+i*(right-left-.68)/9,y=height(x,z),size=.59+random()*.09;
    scenery.part('rock',x,y+.14,z,size,.30+random()*.08,.50,palette.stone[i%3],.06,random()*.45,.04);
    if(i%3!==2)scenery.part('rock',x+.09,y+.29,z-.015,size*.68,.16,.39,palette.stone[(i+1)%3],-.05,-.2,.05);
    obstacles.push({x,z,r:.24});
  }
  function cutaway(camera,focus,placing=false){
    let hide=placing;
    if(!placing&&camera&&focus){
      // Intersect the line of sight with the actual sloping roof plane.
      const below=focus.y-yRoof(focus.z),above=camera.y-yRoof(camera.z);
      if(below<0&&above>0){
        const f=-below/(above-below),x=THREE.MathUtils.lerp(focus.x,camera.x,f),z=THREE.MathUtils.lerp(focus.z,camera.z,f);
        hide=x>=left-.12&&x<=right+.12&&z>=back-.12&&z<=front+.12;
      }
    }
    matting.visible=!hide;
  }
  return {obstacles,cutaway};
}
