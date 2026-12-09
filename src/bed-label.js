import {gardenText,afterGardenFonts} from './garden-lettering.js';
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {Form,makeMaterial,point,randomSource} from './model-form.js';
import {paintedTimber,TimberForm} from './marine-timber.js';
import {PIGMENTS} from './field-signs.js';

function roundedFace(w,h,r){
  const s=new THREE.Shape(),x=-w/2,y=-h/2;
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);
  s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);
  s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);s.closePath();
  const g=new THREE.ShapeGeometry(s,5),p=g.attributes.position,uv=g.attributes.uv;
  for(let i=0;i<p.count;i++)uv.setXY(i,.5+p.getX(i)/w,.5+p.getY(i)/h);
  return g;
}
export function fieldLabel(number){
  const canvas=document.createElement('canvas');canvas.width=600;canvas.height=240;
  const ctx=canvas.getContext('2d'),texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
  const root=new THREE.Group(),head=new THREE.Group();head.rotation.x=-.16;root.rotation.y=.13;root.add(head);
  const metal=new THREE.MeshStandardMaterial({color:'#867b61',metalness:.58,roughness:.57});
  const backing=new THREE.Mesh(new RoundedBoxGeometry(.40,.178,.021,2,.012),metal);
  const enamel=new THREE.Mesh(roundedFace(.392,.169,.014),new THREE.MeshStandardMaterial({map:texture,roughness:.51,metalness:.14}));
  const pins=new Form(),oak=new TimberForm();
  for(const xx of [-.165,.165]){
    pins.oval(point(xx,0,.015),point(.009,.009,.0035),'#bdad85');
    pins.box(point(xx,0,.0182),point(.010,.0017,.0015),'#605a4a',[0,0,xx<0?-.54:.74]);
  }
  const hardware=pins.mesh(makeMaterial(),'작은 일자 나사');hardware.material.roughness=.53;hardware.material.metalness=.59;
  head.add(backing,enamel,hardware);enamel.position.z=.0114;enamel.receiveShadow=backing.receiveShadow=true;
  oak.box(point(0,-.195,-.021),point(.038,.46,.031),'#b29b73',[0,0,-.028]);
  root.add(oak.mesh(paintedTimber(),'다듬어 깎은 정원 표찰 말뚝'));
  enamel.material.addEventListener('dispose',()=>texture.dispose());
  let previous='',sign;
  function draw(){
    const named=Boolean(sign.name),w=named?860:520,h=240,sx=named?1.88:1;
    canvas.width=w;canvas.height=h;
    head.scale.x=sx;head.position.x=(sx-1)*.097;
    const ink=PIGMENTS[sign.pigment]?.color??PIGMENTS.original.color;
    ctx.fillStyle=ink;ctx.fillRect(0,0,w,h);
    const edge=ctx.createLinearGradient(0,0,0,h);edge.addColorStop(0,'rgba(238,232,211,.18)');edge.addColorStop(.10,'rgba(211,208,180,.035)');
    edge.addColorStop(.86,'rgba(26,27,18,.02)');edge.addColorStop(1,'rgba(26,24,18,.18)');ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
    ctx.beginPath();ctx.roundRect(8,8,w-16,h-16,20);ctx.strokeStyle='rgba(236,226,192,.68)';ctx.lineWidth=2.4;ctx.stroke();
    const rnd=randomSource(number*29);
    for(let i=0;i<108;i++){
      const x=rnd()*w,y=rnd()*h;if(x>17&&x<w-17&&y>15&&y<h-15)continue;
      ctx.fillStyle='rgba(103,89,71,.67)';ctx.fillRect(x,y,1+rnd()*4,.7+rnd()*1.8);
    }
    const num=String(number).padStart(2,'0');ctx.textBaseline='middle';ctx.fillStyle='#f5ecd1';ctx.textAlign='center';
    if(named){
      ctx.font='600 64px '+gardenText;ctx.fillText(num,w*.175,h*.52);
      ctx.fillStyle='rgba(239,228,196,.53)';ctx.fillRect(w*.258,h*.29,2.5,h*.42);
      ctx.font='700 83px '+gardenText;ctx.fillStyle='#f5ecd1';
      const x=w*.572,room=w*.54;
      if(ctx.measureText(sign.name).width<=room)ctx.fillText(sign.name,x,h*.516);
      else{
        const letters=Array.from(sign.name),middle=Math.ceil(letters.length/2);
        ctx.font='600 73px '+gardenText;
        ctx.fillText(letters.slice(0,middle).join('').trim(),x,h*.35,room);
        ctx.fillText(letters.slice(middle).join('').trim(),x,h*.68,room);
      }
    }else{ctx.font='700 135px '+gardenText;ctx.fillText(num,w*.5,h*.53,w*.55);}
    texture.needsUpdate=true;
  }
  root.userData.paint=(value={name:'',pigment:'original'})=>{
    const key=value.name+'|'+value.pigment;if(previous===key)return;
    sign=value;previous=key;draw();
  };
  root.userData.paint();afterGardenFonts(draw,texture);return root;
}
