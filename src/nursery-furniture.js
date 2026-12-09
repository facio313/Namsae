import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {milledBoard} from './raised-bed.js';
import {scannedMaterial} from './surface-maps.js';
import {bedSurface} from './bed-surface.js';

export function nurseryFurniture({r,local,timers}){
  const timber=[],earth=[],metal=[];
  const weather={wet:{value:0},snow:{value:0}};
  function board(x,y,z,len,h,d,yaw=0,tilt=0){
    const n=timber.length,shades=['#decbb0','#d1b695','#c6ae8d','#e0c5a1','#c9bc9f'];
    const g=milledBoard(len,h,d,0,0,0,yaw,false,n,r(),shades[n%shades.length]);
    if(tilt)g.rotateX(tilt);
    g.translate(x,y,z);timber.push(g);
  }
  function strap(x,y,z,w,h,d,tilt=0){
    const g=new THREE.BoxGeometry(w,h,d);g.rotateX(tilt);g.translate(x,y,z);metal.push(g);
  }
  function bolt(x,y,z,side){
    const g=new THREE.CylinderGeometry(.007,.008,.005,7);g.rotateX(Math.PI*.5);g.translate(x,y,z+side*.001);metal.push(g);
  }
  function bed(x,y,z,w,d){
    const g=new THREE.PlaneGeometry(w,d,18,10);g.rotateX(-Math.PI/2);
    const {position,uv}=g.attributes,hydration=new Float32Array(position.count);
    for(let i=0;i<position.count;i++){
      const u=position.getX(i),v=position.getZ(i);
      position.setY(i,.0037*Math.sin(u*24+v*17)+.0028*Math.cos(u*31-v*27)+.002*(r()-.5));
      uv.setXY(i,u*1.09+x*.17,v*1.09+z*.18);hydration[i]=.23;
    }
    g.translate(x,y,z);g.computeVertexNormals();g.setAttribute('hydration',new THREE.Float32BufferAttribute(hydration,1));earth.push(g);
  }
  function glass(x,y,z,w,d,tilt){
    // Two lights share a narrow rebated glazing bar, with the lower edges in the sash.
    const pane=new THREE.PlaneGeometry(w*.5-.034,d-.069);pane.rotateX(-Math.PI*.5);
    const m=new THREE.MeshPhysicalMaterial({color:'#cadad0',metalness:0,roughness:.12,clearcoat:.84,clearcoatRoughness:.11,transparent:true,opacity:.22,side:THREE.DoubleSide,depthWrite:false});
    m.onBeforeCompile=s=>{
      s.uniforms.sashWet=weather.wet;
      s.fragmentShader='uniform float sashWet;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        float edge=1.-abs(dot(normalize(vViewPosition),normal));
        diffuseColor.a=.076+.39*pow(clamp(edge,0.,1.),2.4)+sashWet*.044;
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey=()=>'nursery-coldframe-glass';
    for(const side of [-1,1]){const part=new THREE.Mesh(pane,m);part.position.set(x+side*w*.25,y,z);part.rotation.x=-tilt;part.name='육묘상 유리';local.add(part);}
  }
  function finish(){
    const woodMat=bedSurface(scannedMaterial('wood',{vertexColors:true,relief:.67}),weather,false);
    const soilMat=bedSurface(scannedMaterial('soil',{color:'#a99b89',relief:.59}),weather,true);
    const iron=new THREE.MeshStandardMaterial({color:'#716b56',metalness:.51,roughness:.71});
    for(const [pieces,m,name] of [[timber,woodMat,'육묘상 맞댄 판재'],[earth,soilMat,'육묘상 흙바닥'],[metal,iron,'육묘상 경첩과 못']]){
      const mesh=new THREE.Mesh(mergeGeometries(pieces),m);mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;local.add(mesh);
      for(const part of pieces)part.dispose();
    }
    timers.push((_,c)=>{weather.wet.value=c?.wetness??0;weather.snow.value=c?.snowCover??0;});
  }
  return {board,bed,bolt,strap,glass,finish};
}
