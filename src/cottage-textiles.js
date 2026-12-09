import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {surfaceMap} from './surface-maps.js';

function woven(id,color,frequency=14){
  const mat=new THREE.MeshStandardMaterial({name:id,map:surfaceMap(id),normalMap:surfaceMap('linen','surface'),color,side:THREE.DoubleSide,roughness:.96});
  mat.normalScale.setScalar(.37);mat.defines={USE_PACKED_NORMALMAP:''};
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',THREE.ShaderChunk.normal_fragment_maps.replaceAll('vNormalMapUv','(vNormalMapUv*'+frequency.toFixed(1)+')'));
  };
  mat.customProgramCacheKey=()=>'linen-woven-'+frequency;
  return mat;
}
function grid(width,height,point,material,name){
  const p=[],uv=[],indices=[];
  for(let j=0;j<=height;j++)for(let i=0;i<=width;i++){
    const u=i/width,v=j/height;
    p.push(...point(u,v));uv.push(u,1-v);
    if(i<width&&j<height){const a=j*(width+1)+i,b=a+1,c=a+width+1,d=c+1;indices.push(a,c,b,b,c,d);}
  }
  const geom=new THREE.BufferGeometry();geom.setAttribute('position',new THREE.Float32BufferAttribute(p,3));geom.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geom.setIndex(indices);geom.computeVertexNormals();
  const mesh=new THREE.Mesh(geom,material);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;return mesh;
}
let fringeShape;
function rugFringe(){
  if(fringeShape)return fringeShape.clone();
  // The same 232 bundles of warp threads finish all three cottage rugs.
  const tassels=[];
  for(const end of [-1,1])for(let i=0;i<58;i++){
    const x=-1.414+i*.0418,z=-.05+end*1.407;
    for(let s=0;s<2;s++){
      const wave=Math.sin(i*6.77+s*3.1);
      const pts=[new THREE.Vector3(x+s*.008,.012,z),new THREE.Vector3(x+s*.006+wave*.005,.017,z+end*.026),
        new THREE.Vector3(x+s*.007+wave*.013,.006,z+end*(.060+.009*wave))];
      tassels.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),3,.0043,4,false));
    }
  }
  const shape=mergeGeometries(tassels);
  for(const g of tassels)g.dispose();
  fringeShape=shape.clone();return shape;
}
const tint={meadow:'#fffdf1',coast:'#dcf4ff',highland:'#efe2ed'};
export function hearthRug(floor,region){
  const rug=grid(28,32,(u,v)=>{
    const edge=Math.min(u,1-u,v,1-v);
    const hem=Math.exp(-edge*101),wobble=(Math.sin(v*33.+u*27.)+.26*Math.cos(u*41.));
    return [-.22+(u-.5)*2.48+.002*hem*wobble,.012+hem*(.005+.004*wobble),-.05+(v-.5)*2.82];
  },woven('hearth-rug',tint[region],17),'손으로 짠 양모 러그');
  rug.userData.walkableRug=true;floor.add(rug);
  const ends=new THREE.Mesh(rugFringe(),new THREE.MeshStandardMaterial({color:'#b7ac8c',roughness:.99}));
  ends.receiveShadow=true;ends.userData.walkableRug=true;floor.add(ends);
}

function clothPoint(u,v){
  const x=(u-.5)*2.035,z=-.536+v*1.983,abs=Math.abs(x);
  // Over the mattress the batting rises between stitches. Excess fabric rolls
  // over the edge, hangs under gravity and gathers at the two bottom corners.
  const side=Math.max(0,abs-.756),foot=Math.max(0,z-1.181);
  const sCurve=Math.min(Math.PI*.5,side/.078),fCurve=Math.min(Math.PI*.5,foot/.072);
  const xx=Math.sign(x)*(Math.min(.756,abs)+.078*Math.sin(sCurve));
  const zz=Math.min(z,1.181)+.072*Math.sin(fCurve);
  const pinch=Math.sin(u*Math.PI*6)**2*Math.sin(v*Math.PI*5)**2;
  const ripple=Math.sin(zz*22+u*7)*.012+Math.sin(zz*37-1.4)*.005;
  const fall=.078*(1-Math.cos(sCurve))+Math.max(0,side-.078*Math.PI*.5);
  const toe=.072*(1-Math.cos(fCurve))+Math.max(0,foot-.072*Math.PI*.5);
  const y=.706+.028*pinch+.009*Math.cos(x*2.2+zz*3.7)-Math.max(fall,toe)-Math.min(fall,toe)*.41;
  return [xx+Math.sign(x)*ripple*Math.min(1,side/.16),y,zz+Math.sin(x*16)*Math.min(foot,.16)*.11];
}
export function bedLinens(bed,region){
  const quilt=grid(72,60,clothPoint,woven('cabin-quilt',tint[region],11),'누비이불과 늘어진 모서리');
  bed.add(quilt);
  const material=new THREE.MeshStandardMaterial({color:'#e0d6bd',roughness:.95,normalMap:surfaceMap('linen','surface'),side:THREE.DoubleSide});
  material.normalScale.setScalar(.25);material.defines={USE_PACKED_NORMALMAP:''};
  const signPow=(n,k)=>Math.sign(n)*Math.pow(Math.abs(n),k);
  const pillow=grid(42,24,(u,v)=>{
    const axis=u*Math.PI*2,lat=(v-.5)*Math.PI;
    const ex=signPow(Math.cos(lat),.64)*signPow(Math.cos(axis),.56),ez=signPow(Math.cos(lat),.64)*signPow(Math.sin(axis),.58);
    const tuck=1-.11*Math.abs(ex*ez);
    const y=.731+.136*signPow(Math.sin(lat),.82)*tuck+.008*Math.sin(ez*17+ex*6)*Math.abs(ez*ex)**1.4;
    return [ex*.590+.022*ez,y,-.879+ez*.302-.033*ex];
  },material,'접힌 리넨 베갯잇');
  // The seam follows the plump pillow's own outline.
  const pts=[];for(let i=0;i<48;i++){
    const a=i*Math.PI/24,x=signPow(Math.cos(a),.56),z=signPow(Math.sin(a),.58);
    pts.push(new THREE.Vector3(x*.59+.022*z,.73,-.879+z*.302-.033*x));
  }
  const piping=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,true),72,.006,5,true),new THREE.MeshStandardMaterial({color:'#bcb49b',roughness:.95}));
  bed.add(pillow,piping);
}

export function windowLinens(wall,openings,color){
  const pieces=[],rings=[],cords=[];
  function shape(x,y,w,h,side,u,v){
    const tie=.57,upper=Math.max(0,(tie-v)/tie),lower=Math.max(0,(v-tie)/(1-tie));
    const width=.064+w*(.305*upper**.84+.225*lower**1.03);
    const anchor=x+side*w*(.559+.019*Math.sin(v*4.5));
    const fold=(u-.5)*width;
    const ripple=Math.sin(u*Math.PI*7+.36*Math.sin(v*4.0))*(.013+.035*upper+.027*lower);
    return [anchor+side*(fold-.095*w*upper-.038*w*lower),y+h*.597-v*h*1.126
      -.025*Math.sin(u*Math.PI)**2*upper+.011*Math.cos(u*16)*lower,
      .211+ripple+.044*Math.sin(v*Math.PI)+.031*lower*Math.cos(u*8)];
  }
  const linen=new THREE.MeshStandardMaterial({color,map:surfaceMap('linen'),normalMap:surfaceMap('linen','surface'),
    roughness:.94,side:THREE.DoubleSide});
  linen.normalScale.setScalar(.32);linen.defines={USE_PACKED_NORMALMAP:''};
  linen.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#ifdef USE_MAP
      vec3 thread=texture2D(map,vMapUv).rgb;diffuseColor.rgb*=.59+1.16*dot(thread,vec3(.24,.62,.14));
      #endif`);
  };linen.customProgramCacheKey=()=>'curtain-linen';
  for(const [x,y,w,h] of openings)for(const side of [-1,1]){
    const p=(u,v)=>shape(x,y,w,h,side,u,v);
    const cloth=grid(32,24,p,linen,'커튼');
    const uv=cloth.geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.72,uv.getY(i)*3.88);
    pieces.push(cloth.geometry);
    for(let n=0;n<5;n++){
      const [px,py]=p(n/4,0);const ring=new THREE.TorusGeometry(.023,.004,5,12);ring.rotateY(Math.PI/2);
      ring.translate(px,py+.033,.195);rings.push(ring);
    }
    // A braided tie encircles the compressed fabric. Its loose ends fall from
    // the knot instead of cutting across the open centre of the aperture.
    const [xx,yy,zz]=p(.5,.57),path=[];
    for(let k=0;k<16;k++){
      const a=k*Math.PI/8;path.push(new THREE.Vector3(xx+Math.cos(a)*.048,yy+.007*Math.sin(a*2),zz+Math.sin(a)*.037));
    }
    cords.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path,true),28,.007,5,true));
    for(const s of [-1,1]){
      const a=new THREE.Vector3(xx,.0,zz+.036);a.y=yy;
      const b=new THREE.Vector3(xx+side*.024*s,yy-.060,zz+.048);
      const c=new THREE.Vector3(xx+side*.035*s,yy-.12+(s+1)*.009,zz+.034);
      cords.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a,b,c]),9,.0058,5,false));
    }
  }
  for(const [parts,material,name] of [[pieces,linen,'주름을 잡아 묶은 리넨 커튼'],
    [rings,new THREE.MeshStandardMaterial({color:'#ad9773',roughness:.49,metalness:.61}),'커튼 봉의 고리'],
    [cords,new THREE.MeshStandardMaterial({color:'#b4a37f',roughness:.93}),'꼰 매듭과 늘어진 끈']]){
    const mesh=new THREE.Mesh(mergeGeometries(parts),material);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;wall.add(mesh);
    parts.forEach(g=>g.dispose());
  }
}
