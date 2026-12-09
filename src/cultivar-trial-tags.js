import {Path,Shape,ShapeGeometry} from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {BEDS,cellPosition} from './navigation.js';

// Raised, double-sided letters keep the two labels readable without textures.
function lettering(letter){
  const a=new Shape(),hole=()=>new Path();
  if(letter==='A'){
    a.moveTo(-.53,-.62);a.lineTo(-.13,.62);a.lineTo(.13,.62);a.lineTo(.53,-.62);
    a.lineTo(.30,-.62);a.lineTo(.20,-.28);a.lineTo(-.20,-.28);a.lineTo(-.30,-.62);a.closePath();
    const counter=hole();counter.moveTo(-.131,-.067);counter.lineTo(0,.385);counter.lineTo(.131,-.067);counter.closePath();a.holes.push(counter);
  }else{
    a.moveTo(-.47,-.62);a.lineTo(-.47,.62);a.lineTo(.05,.62);
    a.bezierCurveTo(.50,.62,.59,.25,.28,.055);a.bezierCurveTo(.66,-.13,.52,-.62,.06,-.62);a.closePath();
    const top=hole();top.moveTo(-.245,.42);top.lineTo(-.245,.14);top.lineTo(.015,.14);
    top.bezierCurveTo(.30,.14,.29,.42,.035,.42);top.closePath();a.holes.push(top);
    const low=hole();low.moveTo(-.245,-.06);low.lineTo(-.245,-.42);low.lineTo(.035,-.42);
    low.bezierCurveTo(.35,-.42,.33,-.06,.025,-.06);low.closePath();a.holes.push(low);
  }
  return new ShapeGeometry(a,6);
}

function makeTag(letter,material){
  const f=new Form(),round=letter==='A',center=.43;
  const outline=round?Array.from({length:24},(_,i)=>{
    const a=i*Math.PI/12;return [Math.cos(a)*.145,Math.sin(a)*.143];
  }):[[-.148,-.092],[-.119,-.125],[.119,-.125],[.148,-.092],[.148,.069],[.095,.124],[-.095,.124],[-.148,.069]];
  const edge=round?'#805536':'#435f51',lip=round?'#e1ae68':'#adbb99',glaze=round?'#a55b35':'#356f63';
  const v=(pair,z,scale=1)=>point(pair[0]*scale,center+pair[1]*scale,z);
  f.stem(point(.013,-.012,0),point(0,.404,0),.019,.026,'#9f8058',5);
  f.stem(point(.002,.278,0),point(0,.30,0),.028,.029,'#c2ab77',6);
  for(let i=0;i<outline.length;i++){
    const a=outline[i],b=outline[(i+1)%outline.length];
    f.triangle(v(a,-.025),v(b,-.025),v(b,.025),edge);
    f.triangle(v(a,-.025),v(b,.025),v(a,.025),edge);
    for(const sign of [-1,1]){
      const rimA=v(a,sign*.025),rimB=v(b,sign*.025);
      const innerA=v(a,sign*.031,.91),innerB=v(b,sign*.031,.91);
      if(sign===1){
        f.triangle(rimA,rimB,innerB,lip);f.triangle(rimA,innerB,innerA,lip);
        f.triangle(point(0,center,.031),innerA,innerB,glaze);
      }else{
        f.triangle(rimB,rimA,innerB,lip);f.triangle(innerB,rimA,innerA,lip);
        f.triangle(point(0,center,-.031),innerB,innerA,glaze);
      }
    }
  }
  const glyph=lettering(letter);
  for(const sign of [-1,1]){
    f.shape(glyph,point(0,center+.008,sign*.033),point(.122,.123,1),'#fff0cd',sign<0?[0,Math.PI,0]:null);
  }
  glyph.dispose();
  const mesh=f.mesh(material,'비교 재배 표찰 '+letter);
  mesh.castShadow=false;mesh.raycast=()=>{};
  return mesh;
}

export function createTrialTags(parent,soilHeight=()=>.355){
  const tags={A:null,B:null};
  let material=null,disposed=false;
  function remove(letter){
    const mesh=tags[letter];if(!mesh)return;
    mesh.removeFromParent();mesh.geometry.dispose();tags[letter]=null;
  }
  function sync(regionId,records){
    if(disposed)return;
    for(const letter of ['A','B']){
      const r=records?.[letter];
      if(!regionId||r?.regionId!==regionId||r.status!=='growing'||!Number.isInteger(r.b)||r.b<0||r.b>=BEDS.length||
         !Number.isInteger(r.c)||r.c<0||r.c>=6){remove(letter);continue;}
      if(!tags[letter]){
        material??=makeMaterial();tags[letter]=makeTag(letter,material);parent.add(tags[letter]);
      }
      const mesh=tags[letter],at=cellPosition(r.b,r.c),out=r.c<3?-1:1;
      mesh.position.set(at.x+(letter==='A'?-.21:.21),.355,at.z+out*.475);
      mesh.position.y=soilHeight(r.b,mesh.position.x,mesh.position.z);
      // The two-sided glaze faces both natural approaches to a corner cell.
      mesh.rotation.order='YXZ';mesh.rotation.y=Math.atan2(((r.c%3)-1)*.65,out);
      mesh.rotation.x=-.20;
    }
    if(!tags.A&&!tags.B&&material){material.dispose();material=null;}
  }
  function dispose(){
    if(disposed)return;sync(null,null);disposed=true;
  }
  return {sync,dispose};
}
