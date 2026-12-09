import {gardenDaylight} from './sky-orbit.js';
import * as THREE from 'three';
import {Form,point} from './model-form.js';
import {paneCoordinates} from './glasshouse-glazing.js';

const up=point(0,1,0),hingeAxis=point(1,0,0);
export function roofOpening(conditions={}){
  const {temperature=18,weatherId='clear'}=conditions;
  if(weatherId==='snow'||weatherId==='rain')return 0;
  const warm=THREE.MathUtils.smoothstep(temperature,14,28);
  const sun=gardenDaylight(conditions);
  return warm*(.32+.68*sun)*(weatherId==='mist'?.33:weatherId==='cloudy'?.77:1)*.30;
}

export function roofVent(parent,frame,frameMat,glass,left,right,eave,ridge,z){
  const hinge=point(0,ridge+.012,.015),end=point(0,eave+.023-ridge-.012,z-.015);
  const lid=new THREE.Group();lid.position.copy(hinge);lid.name='온도에 따라 열리는 천창';parent.add(lid);
  const metal=new Form(),green='#8b9d8d',brass='#b99c60',bronze='#827653';
  const bar=(f,a,b,w,d,color)=>{
    const delta=b.clone().sub(a);const q=new THREE.Quaternion().setFromUnitVectors(up,delta.clone().normalize());
    f.box(a.clone().lerp(b,.5),point(w,delta.length(),d),color,q);
  };
  const root=x=>point(x,.003,.010),lip=x=>point(x,end.y,end.z);
  for(const x of [left,right])bar(metal,root(x),lip(x),.033,.031,green);
  bar(metal,lip(left),lip(right),.034,.033,green);
  bar(metal,root(left),root(right),.030,.031,green);
  for(const x of [left+.106,right-.106]){
    const axis=point(x,ridge+.022,.019);
    frame.stem(axis.clone().add(point(-.066,0,0)),axis.clone().add(point(.066,0,0)),.015,.015,bronze,10);
    metal.stem(point(x-.035,.011,.004),point(x+.036,.011,.004),.020,.020,brass,12);
    bar(metal,point(x,.004,.021),point(x,end.y*.071,end.z*.071),.043,.011,brass);
  }
  const structure=metal.mesh(frameMat,'회전 천창의 테두리');lid.add(structure);
  const g=new THREE.BufferGeometry(),verts=[],colors=[],c=new THREE.Color('#c6dfd1');
  for(const p of [root(left),root(right),lip(right),lip(left)]){
    verts.push(p.x,p.y+.003,p.z);colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex([0,2,1,0,3,2]);g.computeVertexNormals();paneCoordinates(g,4);
  const pane=new THREE.Mesh(g,glass);pane.name='천창 유리';lid.add(pane);

  const x=(left+right)*.5,fixed=point(x,eave-.205,z-.083),lug=point(x,end.y*.83-.025,end.z*.83);
  for(const side of [-1,1])bar(frame,point(x+side*.085,eave+.003,z),fixed,.023,.025,bronze);
  frame.box(fixed,point(.121,.041,.096),bronze,undefined,true);
  frame.stem(fixed.clone().add(point(-.051,.026,0)),fixed.clone().add(point(.051,.026,0)),.015,.015,brass,9);
  const lugForm=new Form();lugForm.box(lug,point(.106,.05,.059),bronze,undefined,true);
  lugForm.stem(lug.clone().add(point(-.062,-.011,0)),lug.clone().add(point(.062,-.011,0)),.013,.013,brass,9);
  const bracket=lugForm.mesh(frameMat,'천창 피스톤의 연결핀');lid.add(bracket);
  fixed.y+=.023;
  const strut=new THREE.Group();strut.position.copy(fixed);strut.name='천창의 온도식 개폐 실린더';parent.add(strut);
  const cylinder=new Form();cylinder.stem(point(0,.012,0),point(0,.225,0),.017,.017,bronze,9);
  cylinder.stem(point(0,.204,0),point(0,.239,0),.020,.020,brass,10);
  const barrel=cylinder.mesh(frameMat,'천창 실린더 몸체');strut.add(barrel);
  const rod=new Form();rod.stem(point(0,0,0),point(0,1,0),.008,.008,'#c4bcb0',8);
  const piston=rod.mesh(frameMat,'천창 피스톤 봉');piston.position.y=.234;strut.add(piston);
  const reaches=[structure,bracket,barrel,piston],axis=new THREE.Vector3(),endPoint=new THREE.Vector3();
  let previous=null,angle=0,applied=false;
  const reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function update(conditions,t=0){
    const desired=roofOpening(conditions),dt=previous===null?Infinity:Math.min(1,Math.max(0,t-previous));previous=t;
    const next=angle+(desired-angle)*(reduce?1:1-Math.exp(-dt*.95));
    if(applied&&Math.abs(next-angle)<.00003)return;applied=true;
    angle=next;lid.rotation.x=-angle;
    endPoint.copy(lug).applyAxisAngle(hingeAxis,-angle).add(hinge);
    axis.copy(endPoint).sub(fixed);const length=axis.length();strut.quaternion.setFromUnitVectors(up,axis.normalize());
    piston.scale.y=Math.max(.005,length-piston.position.y);
  }
  update({},0);previous=null;
  return {update,solids:reaches};
}

// Test the whole central silhouette in the photograph. A horizontal rail can
// cover a tassel well above a completely clear ray through the stem.
export function glasshouseLens(group,solids){
  const axis=new THREE.Vector3(),right=new THREE.Vector3(),vertical=new THREE.Vector3(),point=new THREE.Vector3();
  const distances=[],horizontal=[],heights=[];
  return (from,to)=>{
    const length=axis.subVectors(to,from).length();
    if(!group.visible||length<.02||Math.abs(from.x-group.position.x)>3.7||Math.abs(from.z-group.position.z)>2.8)return length;
    axis.multiplyScalar(1/length);right.crossVectors(up,axis);
    if(right.lengthSq()<.00001)right.set(1,0,0);else right.normalize();
    vertical.crossVectors(axis,right).normalize();
    const halfW=Math.min(.43,length*.21),halfH=Math.min(.87,length*.34);
    group.updateWorldMatrix(true,true);let free=length;
    for(const mesh of solids){
      const pos=mesh.geometry.attributes.position,indices=mesh.geometry.index;
      for(let i=0;i<pos.count;i++){
        point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).sub(from);
        distances[i]=point.dot(axis);horizontal[i]=point.dot(right);heights[i]=point.dot(vertical);
      }
      for(let k=0;k<indices.count;k+=3){
        const a=indices.getX(k),b=indices.getX(k+1),c=indices.getX(k+2),za=distances[a],zb=distances[b],zc=distances[c];
        const back=Math.max(za,zb,zc),front=Math.min(za,zb,zc);
        if(back<.045||front>=free||front>length)continue;
        const fa=1-za/length,fb=1-zb/length,fc=1-zc/length;
        const xa=horizontal[a],xb=horizontal[b],xc=horizontal[c],ya=heights[a],yb=heights[b],yc=heights[c];
        if(xa>halfW*fa&&xb>halfW*fb&&xc>halfW*fc || -xa>halfW*fa&&-xb>halfW*fb&&-xc>halfW*fc ||
           ya>halfH*fa&&yb>halfH*fb&&yc>halfH*fc || -ya>halfH*fa&&-yb>halfH*fb&&-yc>halfH*fc)continue;
        // Clip the triangle edges against the four sides before computing
        // the clearance. Long rails can continue behind the plant elsewhere.
        let minimum=Infinity;
        for(const [i,j] of [[a,b],[b,c],[c,a]]){
          let enter=0,leave=1;
          const clip=(left,right)=>{
            if(left<0&&right<0){leave=-1;return;}
            if(left<0)enter=Math.max(enter,left/(left-right));
            else if(right<0)leave=Math.min(leave,left/(left-right));
          };
          const di=distances[i],dj=distances[j],fi=1-di/length,fj=1-dj/length;
          clip(di-.045,dj-.045);clip(length-di,length-dj);
          clip(halfW*fi-horizontal[i],halfW*fj-horizontal[j]);clip(halfW*fi+horizontal[i],halfW*fj+horizontal[j]);
          clip(halfH*fi-heights[i],halfH*fj-heights[j]);clip(halfH*fi+heights[i],halfH*fj+heights[j]);
          if(enter<=leave)minimum=Math.min(minimum,di+(dj-di)*(dj>di?enter:leave));
        }
        if(Number.isFinite(minimum))free=Math.min(free,Math.max(.065,minimum-.060));
      }
    }
    return free;
  };
}
