import * as THREE from 'three';
import {glazingMaterial,paneCoordinates} from './glasshouse-glazing.js';
import {roofVent,glasshouseLens} from './glasshouse-vent.js';
import {makeWorkSashes} from './glasshouse-sashes.js';
import {Form, makeMaterial, point} from './model-form.js';

const SILL=.423, EAVE=1.79, RIDGE=2.29;
const xEnds=[-2.06,2.06], bays=[-2.06,-1.03,0,1.03,2.06], halfDepth=.996;
const steel='#708a7d', cap='#92a49a', joint='#67786c', brass='#b8a071';

// The frame stays inside the original raised-bed footprint. Frosted edges and
// thin mullions leave the six planting spots visible from every outside aisle.
export function createGreenhouse() {
  const group=new THREE.Group();group.name='Vented glasshouse';
  const frame=new Form(),frameMaterial=makeMaterial(),glass=glazingMaterial();
  let vent;
  frameMaterial.roughness=.68;frameMaterial.metalness=.10;
  const vertices=[],colors=[],indices=[];
  const up=point(0,1,0), turn=new THREE.Quaternion(), delta=new THREE.Vector3(), tint=new THREE.Color();
  function bar(a,b,width,color=steel,depth=width){
    delta.subVectors(b,a);
    const length=delta.length();
    turn.setFromUnitVectors(up,delta.divideScalar(length));
    frame.box(a.clone().lerp(b,.5),point(width,length,depth),color,turn);
  }
  function pane(a,b,c,d,color){
    const i=vertices.length/3;tint.set(color);
    for(const v of [a,b,c,d]){
      vertices.push(v.x,v.y,v.z);colors.push(tint.r,tint.g,tint.b);
    }
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }

  const sashes=makeWorkSashes({sill:SILL,eave:EAVE,pane,vertices,bar,frame});

  // A hinged roof light opens at the eave, with two stays below the glazing.
  bar(point(xEnds[0]-.04,RIDGE,0),point(xEnds[1]+.04,RIDGE,0),.054,cap);
  for(const side of [-1,1]){
    const z=side*halfDepth;
    bar(point(xEnds[0],SILL,z),point(xEnds[1],SILL,z),.065,joint);
    bar(point(xEnds[0],EAVE,z),point(xEnds[1],EAVE,z),.053,cap);
    for(const x of bays){
      const edge=Math.abs(x)===xEnds[1];
      if(edge)bar(point(x,SILL,z),point(x,EAVE,z),.055,steel);
      bar(point(x,EAVE,z),point(x,RIDGE,0),edge?.042:.031);
      if(edge){
        frame.box(point(x,SILL+.056,z),point(.09,.114,.084),joint,undefined,true);
        frame.oval(point(x,SILL+.063,z+side*.044),point(.015,.015,.004),brass);
      }
    }
    for(let j=0;j<bays.length-1;j++){
      const left=bays[j]+.021,right=bays[j+1]-.021;
      const hatch=side===1 && j===2;
      if(hatch){
        vent=roofVent(group,frame,frameMaterial,glass,left,right,EAVE,RIDGE,z);
      }else{
        pane(point(left,RIDGE,side*.019),point(right,RIDGE,side*.019),point(right,EAVE+.014,z),point(left,EAVE+.014,z),'#c0dacf');
      }
      sashes.add('z',z,bays[j],bays[j+1],j%2?'#cde0d3':'#b4d2c6');
    }
  }
  for(const x of xEnds){
    bar(point(x,SILL,-halfDepth),point(x,SILL,halfDepth),.064,joint);
    bar(point(x,EAVE,-halfDepth),point(x,EAVE,halfDepth),.041,cap);
    bar(point(x,EAVE,0),point(x,RIDGE,0),.03);
    for(const sign of [-1,1]){
      const z=sign*halfDepth;
      sashes.add('x',x,Math.min(z,0),Math.max(z,0),'#c4dcd0');
      pane(point(x,EAVE+.02,sign*.018),point(x,EAVE+.02,z*.942),point(x,RIDGE-.025,sign*.04),point(x,RIDGE-.025,sign*.018),'#c8e0d1');
    }
    frame.rock(point(x,RIDGE+.058,0),point(.035,.078,.035),brass,true);
  }
  const structure=frame.mesh(frameMaterial,'Sage frame and brass vent stays');group.add(structure);
  group.userData.lensDistance=glasshouseLens(group,[structure,...vent.solids]);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
  paneCoordinates(geo,4);group.userData.climate=(conditions,time)=>{glass.userData.climate(conditions,time);vent.update(conditions,time);};
  sashes.bind(geo,structure.geometry);
  group.userData.openWorkSash=(from,to,seconds=1)=>sashes.open(from,to,group.position,seconds);
  group.userData.updateWorkSashes=sashes.update;
  group.userData.resetWorkSashes=sashes.reset;
  group.userData.rainHeight=(x,z)=>{
    const span=Math.abs(z-group.position.z);
    if(Math.abs(x-group.position.x)>xEnds[1]||span>halfDepth)return -Infinity;
    return group.position.y+RIDGE+(EAVE-RIDGE)*(span/halfDepth)+.017;
  };
  const glazing=new THREE.Mesh(geo,glass);glazing.name='Horticultural glass';group.add(glazing);
  group.userData.dispose=()=>{
    group.traverse(child=>child.geometry?.dispose());frameMaterial.dispose();glass.dispose();
  };
  return group;
}
