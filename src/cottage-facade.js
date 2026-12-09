import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {finishSurface} from './world-surface.js';
import {scannedMaterial} from './surface-maps.js';

function opening(cx,bottom,width,height,arch=0){
  const p=new THREE.Path(),xl=cx-width/2,xr=cx+width/2,top=bottom+height;
  p.moveTo(xl,bottom);p.lineTo(xl,top-arch);
  if(arch)p.quadraticCurveTo(cx,top+arch,xr,top-arch);else p.lineTo(xr,top);
  p.lineTo(xr,bottom);p.lineTo(xl,bottom);return p;
}
function wall(width,depth,height,holes){
  const shape=new THREE.Shape();
  shape.moveTo(-width*.5,.36);shape.lineTo(width*.5,.36);shape.lineTo(width*.5,height);
  shape.lineTo(-width*.5,height);shape.closePath();shape.holes=holes;
  const g=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.012,bevelThickness:.013,bevelSegments:1,curveSegments:14});
  return g;
}
function move(g,x,y,z,rx=0,ry=0,rz=0){
  g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);return g;
}
function batch(parent,geoms,mat,name){
  if(!geoms.length)return;
  // Primitives vary in indexed storage. A merged façade has one draw per finish.
  const shapes=geoms.map(g=>g.index?g.toNonIndexed():g);
  const g=mergeGeometries(shapes);const mesh=new THREE.Mesh(g,mat);mesh.name=name;
  mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
  for(const f of new Set([...shapes,...geoms]))f.dispose();return mesh;
}
const box=(w,h,d)=>new RoundedBoxGeometry(w,h,d,1,Math.min(.009,w*.08,h*.08,d*.08));
function strip(cx,cy,z,w,h,depth,angle=0){
  return move(box(w,h,depth),cx,cy,z,0,0,angle);
}
function archedBoard(width,height,zmin,zmax,cx,tint,r){
  const xl=-width/2,xr=width/2;
  const top=x=>height+.11-.19*(x/(width*.5))**2;
  const g=[],colors=[],uv=[],indices=[];
  for(let i=0;i<7;i++){
    const l=xl+(xr-xl)*i/7+.002,h=xl+(xr-xl)*(i+1)/7-.002;
    const bl=.405,points=[[l,bl],[h,bl],[h,top(h)],[l,top(l)]];
    const o=g.length/3,offset=r();const c=new THREE.Color(tint).multiplyScalar(.90+.13*r());
    for(const depth of [zmin,zmax])for(const [x,y] of points){
      g.push(x+cx,y,depth);colors.push(c.r,c.g,c.b);uv.push(y*.66+offset,.058+i*.13+(x-l)*.64);
    }
    indices.push(o+4,o+5,o+6,o+4,o+6,o+7,o+2,o+1,o,o+3,o+2,o);
    for(let j=0;j<4;j++){
      const n=(j+1)%4;indices.push(o+j,o+n,o+4+j,o+n,o+4+n,o+4+j);
    }
  }
  const shape=new THREE.BufferGeometry();shape.setAttribute('position',new THREE.Float32BufferAttribute(g,3));shape.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));shape.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));shape.setIndex(indices);return shape;
}
function doorMaterial(){
  // Painted timber retains the photographed grain in luminance at its worn edges.
  const mat=scannedMaterial('wood',{relief:.48,vertexColors:true});const scan=mat.onBeforeCompile;
  mat.onBeforeCompile=shader=>{
    scan(shader);
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
      vec4 sampleWood=texture2D(map,vMapUv);
      float value=dot(sampleWood.rgb,vec3(.27,.59,.14));
      diffuseColor.rgb*=vec3(clamp(.65+value*1.52,.56,1.29));
    #endif`);
  };
  mat.customProgramCacheKey=()=>'paint-on-sawn-grain';return mat;
}
function shutterDetails(s,cx,y,z,w,h,p){
  for(const side of [-1,1]){
    const sx=cx+side*(w/2+.23);
    s.part('timber',sx,y,z,.335,h+.055,.067,p.shutter,0,side*.12);
    for(let i=0;i<7;i++)s.part('timber',sx,y-.36*h+i*.12*h,z+.051,.281,.067,.071,p.shade,-.43,side*.12);
    for(const n of [-1,1])s.part('timber',sx+n*.15,y,z+.048,.036,h+.02,.068,p.shutter,0,side*.12);
    for(const q of [-1,1])s.part('box',sx+side*.10,y+q*h*.36,z+.076,.093,.043,.033,'#51554c');
  }
}
export function cottageFacade(parent,s,p,r){
  const thick=.19,w=4.8,d=3.5,front=d/2,doorX=-.92;
  const frontWin={x:1.15,y:1.62,w:.88,h:.94};
  const sideWin={x:.18,y:1.60,w:.77,h:.83};
  const wallMat=finishSurface(new THREE.MeshStandardMaterial({color:p.plaster,roughness:.94}),'plaster',false);
  const doorHole=opening(doorX,.37,1.06,1.995,.115);
  const cut=v=>opening(v.x,v.y-v.h/2,v.w,v.h);
  const frontWall=move(wall(w,thick,2.80,[doorHole,cut(frontWin)]),0,0,front-thick);
  const backWall=move(wall(w,thick,2.80,[]),0,0,-front+thick,0,Math.PI);
  const east=move(wall(d,thick,2.80,[cut(sideWin)]),w/2-thick,0,0,0,Math.PI/2);
  const west=move(wall(d,thick,2.80,[]),-w/2+thick,0,0,0,-Math.PI/2);
  const walls=batch(parent,[frontWall,backWall,east,west],wallMat,'창과 문의 안쪽까지 이어진 회벽');
  walls.userData.cameraObstacle=true;
  const lead=[],trim=[],glass=[],interior=[],curtain=[],bronze=[];
  function windowBay(spec,rotate=false){
    const {x,y,w,h}=spec;
    const gGlass=[],gDark=[],gTrim=[],gCurtain=[],gLead=[];
    const head=y+h*.5,sill=y-h*.5;
    gDark.push(strip(x,y,-.146,w+.005,h+.005,.030));
    // Two pleated linen curtains hang inside the pane and leave a dark centre.
    for(const side of [-1,1])for(let i=0;i<4;i++){
      const xx=x+side*(w*.48-w*i*.046);
      gCurtain.push(strip(xx,y+.009,-.098+(i%2)*.014,w*.060,h*.93,.017));
    }
    for(const side of [-1,1])gTrim.push(strip(x+side*(w*.5-.022),y,-.013,.051,h+.03,.108));
    for(const yy of [sill+.015,head-.015])gTrim.push(strip(x,yy,-.014,w+.049,.051,.11));
    gTrim.push(strip(x,sill-.048,.017,w+.20,.071,.26));
    gGlass.push(strip(x,y,-.044,w-.058,h-.055,.008));
    gLead.push(strip(x,y,.009,.031,h-.048,.035),strip(x,y+.018,.009,w-.05,.027,.034));
    // Side windows face local +X.
    for(const [source,target] of [[gGlass,glass],[gLead,lead],[gDark,interior],[gCurtain,curtain],[gTrim,trim]]){
      for(const g of source){if(rotate)move(g,2.4,0,0,0,Math.PI/2);else move(g,0,0,front);target.push(g);}
    }
    if(rotate)s.frame(2.4,0,0,Math.PI/2,()=>shutterDetails(s,x,y,.038,w,h,p));
    else shutterDetails(s,x,y,front+.038,w,h,p);
  }
  windowBay(frontWin);windowBay(sideWin,true);
  const dark=new THREE.MeshStandardMaterial({color:'#282c27',roughness:.99});
  const cloth=new THREE.MeshStandardMaterial({color:'#b6af91',roughness:1});
  const glassMat=new THREE.MeshPhysicalMaterial({color:'#b7d7d2',transparent:true,opacity:.40,depthWrite:false,roughness:.105,metalness:.13,clearcoat:1,clearcoatRoughness:.12});
  const pane=batch(parent,glass,glassMat,'하늘빛을 받는 납유리');pane.castShadow=false;
  batch(parent,curtain,cloth,'창 안쪽의 리넨 커튼');batch(parent,interior,dark,'실내로 들어간 창틀');
  batch(parent,trim,new THREE.MeshStandardMaterial({color:'#a59170',roughness:.83}),'창턱과 이중 창틀');
  batch(parent,lead,new THREE.MeshStandardMaterial({color:'#777564',roughness:.56,metalness:.31}),'창살과 이음대');
  const door=new THREE.Group();door.name='경첩으로 여는 정원 문';door.position.set(doorX-.493,0,front-.061);parent.add(door);
  const panel=archedBoard(.976,2.24,-.039,.036,.489,p.shutter,r);panel.computeVertexNormals();
  const doorFace=new THREE.Mesh(panel,doorMaterial());doorFace.castShadow=doorFace.receiveShadow=true;door.add(doorFace);
  const iron=new THREE.MeshStandardMaterial({color:'#383d36',roughness:.69,metalness:.62});
  const straps=[];
  for(const yy of [.70,1.91]){
    straps.push(strip(.18,yy,.049,.37,.047,.020),move(new THREE.CylinderGeometry(.025,.025,.12,10),.010,yy,.059));
    for(const xx of [.06,.28])straps.push(move(new THREE.SphereGeometry(.013,8,6),xx,yy,.068));
  }
  batch(door,straps,iron,'단조 무쇠 경첩');
  bronze.push(strip(.838,1.16,.055,.068,.143,.014),move(new THREE.SphereGeometry(.033,12,8),.839,1.17,.080),strip(.81,1.18,.107,.113,.025,.026));
  batch(door,bronze,new THREE.MeshStandardMaterial({color:'#bf9c61',roughness:.43,metalness:.72}),'황동 문손잡이');
  const jamb=[];
  for(const side of [-1,1])jamb.push(strip(doorX+side*.531,1.34,front+.012,.089,1.94,.15));
  for(let i=0;i<13;i++){
    const x=-.535+i*1.07/12,at=2.406-.19*(x/.54)**2;
    jamb.push(strip(doorX+x,at,front+.013,.099,.087,.15,Math.atan(-.38*x/(.54**2))));
  }
  batch(parent,jamb,finishSurface(new THREE.MeshStandardMaterial({color:'#6f604a',roughness:.88}),'plaster',false),'문의 둥근 인방과 문설주');
  return {door,cloth,glassMat};
}
