import * as THREE from 'three';
import {springSpout,spoutLanding} from './spring-spout.js';
import {Stonework} from './stonework.js';
import {washedStoneGeometry} from './river-stones.js';
import {WoodlandSprigs} from './woodland-sprigs.js';
import {randomSource} from './model-form.js';
import {surfaceMap,scannedMaterial} from './surface-maps.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
function apron(w){
  const width=1.91,depth=1.10,r=.115,s=new THREE.Shape();
  s.moveTo(-width+r,-depth);s.lineTo(width-r,-depth);s.quadraticCurveTo(width,-depth,width,-depth+r);
  s.lineTo(width,depth-r);s.quadraticCurveTo(width,depth,width-r,depth);
  s.lineTo(-width+r,depth);s.quadraticCurveTo(-width,depth,-width,depth-r);s.lineTo(-width,-depth+r);s.quadraticCurveTo(-width,-depth,-width+r,-depth);
  if(w.id!=='highland'){
    const hole=new THREE.Path();
    const coast=w.id==='coast';hole.absellipse(coast?-1.14:-.59,coast?.69:.713,coast?.44:.69,coast?.21:.295,0,Math.PI*2,true,0);s.holes.push(hole);
  }
  const h=w.soil-.058,g=new THREE.ExtrudeGeometry(s,{depth:h,bevelEnabled:false,curveSegments:20});
  g.rotateX(-Math.PI/2);
  const pos=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    uv.setXY(i,x*.91+.27,(Math.abs(n.getY(i))>.65?z:y)*.91+.23);
  }
  const id=w.id==='coast'?'sand':w.id==='meadow'?'litter':'moor';
  const mat=new THREE.MeshStandardMaterial({map:surfaceMap(id),color:w.id==='coast'?'#f0e7d7':'#dbdfc8',roughness:w.id==='coast'?.9:.95});
  const surface=new THREE.Mesh(g,mat);surface.name=w.name+' 지표';surface.castShadow=surface.receiveShadow=true;return surface;
}
function curb(root,w,r){
  const stone=new Stonework(r),tint=w.id==='coast'?['#e6dac0','#e7d7b8','#d8c9aa']:w.id==='meadow'?['#c2c5ab','#bcc5b1','#ced2bc']:['#d5d7ca','#c1c7be','#c9c8b7'];
  const rows=w.id==='highland'?3:2,top=w.soil-.018,stride=top/rows;
  for(let row=0;row<rows;row++)for(const alongX of [true,false])for(const sign of [-1,1]){
    const len=alongX?3.96:2.04;let along=-len*.5;
    while(along<len*.50-.004){
      let span=.37+r()*.36;if(along===-len*.5&&row%2)span*=.67;
      span=Math.min(span,len*.50-along);if(len*.5-along-span<.19)span=len*.50-along;
      const u=along+span*.5,cap=row===rows-1,wid=cap?.167:.150,x=alongX?u:sign*1.90,z=alongX?sign*1.095:u;
      stone.block(x,(row+.5)*stride,z,alongX?span-.009:wid,stride-.005,alongX?wid:span-.009,tint[Math.floor(r()*3)],{wear:w.id==='coast'?.65:.97});along+=span;
    }
  }
  stone.mesh(root,w.name+' 돌쌓기',.52,w.id==='coast'?'sandstone':'stone');
}
function roundedPebbles(parent,w,r){
  const shapes=[],stone=washedStoneGeometry(12);
  const add=(x,y,z,rx,ry,rz)=>{
    const g=stone.clone();g.scale(rx,ry,rz);g.rotateY(r()*Math.PI*2);g.translate(x,y,z);
    const pos=g.attributes.position,norm=g.attributes.normal,uv=[],color=[];
    const t=new THREE.Color().setHSL(.12+r()*.055,.04+r()*.07,.62+r()*.25,THREE.SRGBColorSpace);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),n=norm.getY(i);
      uv.push(x*.76+.12,(Math.abs(n)>.65?z:pos.getY(i))*.76+.13);color.push(t.r,t.g,t.b);
    }
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));shapes.push(g);
  };
  if(w.id==='highland'){
    for(let i=0;i<13;i++){
      const x=-1.64+(i%8)*.46+(i>7?.17:0),z=-.77+(r()-.5)*.32,h=.13+r()*.23;
      add(x,w.soil-.059+h*.31,z,.14+r()*.22,h,.13+r()*.18);
    }
    for(let j=0;j<3;j++)add(1.38+j*.018,w.soil+.040+j*.13,-.58,.203-j*.047,.11-j*.015,.171-j*.034);
  }else{
    const coast=w.id==='coast',cx=coast?-1.14:-.59,cz=coast?-.69:-.713,rx=coast?.47:.74,rz=coast?.244:.314;
    for(let i=0;i<(coast?17:24);i++){
      const a=i/(coast?17:24)*Math.PI*2,p=coast?.048:.079,scale=.74+r()*.60;
      add(cx+rx*Math.cos(a),w.soil-.053+r()*.018,cz+rz*Math.sin(a),p*scale*1.39,p*scale*.72,p*scale*.83);
    }
    for(let i=0;i<46;i++){
      const a=r()*Math.PI*2,d=Math.sqrt(r())*.88,p=.013+r()*.032;
      add(cx+rx*Math.cos(a)*d,w.soil-.185+p*.4,cz+rz*Math.sin(a)*d,p*1.3,p*.7,p);
    }
  }
  stone.dispose();
  const mesh=new THREE.Mesh(mergeGeometries(shapes),scannedMaterial('stone',{vertexColors:true,relief:.36}));
  mesh.name=w.name+' 하천석과 자갈';mesh.receiveShadow=mesh.castShadow=true;parent.add(mesh);for(const g of shapes)g.dispose();
}
function waterPocket(group,w){
  const coast=w.id==='coast',cx=coast?-1.14:-.59,cz=coast?-.69:-.713,rx=coast?.449:.699,rz=coast?.216:.30;
  const shape=new THREE.CircleGeometry(1,56);shape.rotateX(-Math.PI/2);shape.scale(rx,1,rz);
  const bottom=new THREE.Mesh(shape,new THREE.MeshStandardMaterial({color:coast?'#a8b5a0':'#7c8872',roughness:.76}));
  bottom.position.set(cx,w.soil-.181,cz);bottom.receiveShadow=true;group.add(bottom);
  const mat=new THREE.MeshPhysicalMaterial({color:coast?'#7ca9a1':'#628f81',roughness:.17,metalness:.16,transparent:true,opacity:.70,
    clearcoat:.85,clearcoatRoughness:.14,depthWrite:false});
  const surface=w.soil-.074,landing=coast?null:spoutLanding(surface),inlet=landing?new THREE.Vector2(landing.x-cx,landing.z-cz):new THREE.Vector2(-rx*.80,-rz*.14);
  const flow=coast?null:springSpout(group,surface);
  const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t={value:0};mat.onBeforeCompile=s=>{
    s.uniforms.springInlet={value:inlet};
    s.uniforms.springTime=t;s.vertexShader='varying vec2 springXZ;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nspringXZ=position.xz;');
    s.fragmentShader='varying vec2 springXZ;uniform float springTime;uniform vec2 springInlet;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec2 offset=springXZ-springInlet;float distanceToInlet=max(.008,length(offset));
      float w=sin(distanceToInlet*49.-springTime*4.)*exp(-distanceToInlet*5.);
      normal=normalize(normal+mat3(viewMatrix)*vec3(offset.x/distanceToInlet*w*.084,0.,offset.y/distanceToInlet*w*.084));
    `);
  };mat.customProgramCacheKey=()=>'display-spring-ripples';
  const water=new THREE.Mesh(shape,mat);water.position.set(cx,surface,cz);water.name='오목한 수반의 수면';group.add(water);
  return clock=>{t.value=reduced?0:clock;flow?.(clock);};
}

function mountainPine(group,r){
  const twigs=[],leaves=new WoodlandSprigs(),root=v(-1.27,.633,-.81);
  const branch=(points,radius)=>{
    const curve=new THREE.CatmullRomCurve3(points);
    const segments=points.length*3,rings=7,frames=curve.computeFrenetFrames(segments,false),pos=[],uv=[],index=[];
    for(let i=0;i<=segments;i++){
      const t=i/segments,c=curve.getPointAt(t),rr=radius*(1-t*.70)*(1+.037*Math.sin(t*19.9));
      for(let j=0;j<=rings;j++){
        const a=j/rings*Math.PI*2,p=c.clone().addScaledVector(frames.normals[i],rr*Math.cos(a)).addScaledVector(frames.binormals[i],rr*Math.sin(a));
        pos.push(p.x,p.y,p.z);uv.push(t*2,j/rings*.34);
        if(i<segments&&j<rings){const n=i*(rings+1)+j;index.push(n,n+1,n+rings+1,n+1,n+rings+2,n+rings+1);}
      }
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();twigs.push(g);return curve;
  };
  const trunk=branch([root,v(-1.34,.82,-.81),v(-1.43,.96,-.76),v(-1.39,1.105,-.72),v(-1.19,1.24,-.74),v(-1.17,1.44,-.77),v(-1.04,1.57,-.72),v(-1.01,1.69,-.68)],.059);
  for(let i=0;i<12;i++){
    const t=.22+i*.060,base=trunk.getPointAt(t),a=i*2.399+.41,dir=v(Math.cos(a),0,Math.sin(a)),reach=(.58-.34*t)*(.80+.36*r());
    const tip=base.clone().addScaledVector(dir,reach);tip.y+=.10+(i%3)*.02;
    branch([base,base.clone().addScaledVector(dir,reach*.33).add(v(0,-.035,0)),base.clone().addScaledVector(dir,reach*.8).add(v(0,.022,0)),tip],.024*(1-t*.48));
    for(let j=0;j<7;j++){
      const amount=.39+j*.086,anchor=base.clone().lerp(tip,amount);anchor.y-=Math.sin(amount*Math.PI)*.056;
      const b=a+(j%2?1:-1)*(.25+.52*r()),d=v(Math.cos(b),.32+r()*.24,Math.sin(b)).normalize(),size=.103+r()*.10;
      const end=anchor.clone().addScaledVector(d,size*.66);branch([anchor,anchor.clone().lerp(end,.55),end],.006);
      for(let k=0;k<3;k++){
        const c=b+(k-1)*.57,axis=v(Math.cos(c)*size*.69,size*(.33+.3*r()),Math.sin(c)*size*.69);
        const side=v(-Math.sin(c)*size*.24,size*.08,Math.cos(c)*size*.24);
        leaves.branch(end.toArray(),axis.toArray(),side.toArray(),[.13,.96,.18],'#79926d','#99aa85',3,true);
      }
    }
  }
  const bark=new THREE.Mesh(mergeGeometries(twigs),scannedMaterial('wood',{color:'#958477',relief:.65}));
  bark.name='바람에 굽은 소나무의 가지';bark.castShadow=bark.receiveShadow=true;group.add(bark);
  for(const g of twigs)g.dispose();const tuft=leaves.finish(group);if(tuft)tuft.name='분재의 침엽 새가지';
}
export function exhibitHabitat(group,w){
  const r=randomSource({meadow:2971,coast:6272,highland:4938}[w.id]);
  group.add(apron(w));curb(group,w,r);roundedPebbles(group,w,r);
  if(w.id==='highland'){mountainPine(group,r);return null;}
  return waterPocket(group,w);
}
