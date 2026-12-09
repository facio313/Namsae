import {DynamicDrawUsage,MathUtils,Vector3} from 'three';
import {GardenerForm,finish as C,pipe} from './gardener-surface.js';
import {point} from './model-form.js';

const up=new Vector3(0,1,0),restLength=.46;

// A retractable, padded fruit gripper for the far side of a raised bed.
// All sections share one mesh. The shaft slides and the two jaws pivot
// about their pins without a material switch or a second skeleton.
export function createFieldPicker(parent,material,name='먼 열매를 집는 접이식 수확 집게'){
  const f=new GardenerForm(),expand=[],jaw=[];
  function section(draw,weight,side=0){
    const first=f.positions.length/3;
    draw();
    for(let v=first;v<f.positions.length/3;v++){
      expand[v]=typeof weight==='function'?weight(f.positions[v*3+1]):weight;
      jaw[v]=side;
    }
  }
  section(()=>{
    f.stem(point(0,.004,0),point(0,.075,0),.011,.014,C.hide,9);
    f.stem(point(0,.071,0),point(0,.082,0),.016,.016,C.brass,9);
    for(let j=0;j<3;j++)f.stem(point(0,.013+j*.016,0),point(0,.017+j*.016,0),.012,.012,C.crease,9);
  },0);
  section(()=>f.stem(point(0,.076,0),point(0,restLength*.58,0),.0113,.010,C.ironLight,8),
    y=>(y-.076)/(restLength*.58-.076)*.58);
  section(()=>{
    f.stem(point(0,restLength*.58-.006,0),point(0,restLength*.58+.006,0),.012,.012,C.brass,8);
  },.58);
  section(()=>f.stem(point(0,restLength*.58,0),point(0,restLength,0),.0079,.0073,C.brassEdge,8),
    y=>y/restLength);
  section(()=>{
    f.stem(point(-.027,restLength,0),point(.027,restLength,0),.007,.007,C.bronze,8);
    f.stem(point(0,restLength-.015,0),point(0,restLength+.006,0),.009,.010,C.ironLight,8);
  },1);
  for(const side of[-1,1]){
    section(()=>{
      const p=[point(side*.014,restLength,0),point(side*.046,restLength+.016,.002),
        point(side*.055,restLength+.045,.004),point(side*.043,restLength+.062,.006)];
      pipe(f,p,.0053,C.brass,7);
      f.stem(p[2],p[3],.0068,.0062,C.sage,7);
    },1,side);
  }
  const mesh=f.mesh(material,name);mesh.visible=false;
  // These vertices only span a short-lived motion, occasionally longer than
  // the bind shape. An explicit generous bound prevents frame-edge popping.
  mesh.geometry.boundingSphere.radius=2.1;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);
  const pos=mesh.geometry.attributes.position,original=pos.array.slice(),axis=new Vector3(),from=new Vector3(),to=new Vector3();
  pos.setUsage(DynamicDrawUsage);
  let previousLength=NaN,previousJaw=NaN;
  function display(a,b,deploy,close){
    from.copy(a);to.copy(b);parent.worldToLocal(from);parent.worldToLocal(to);
    axis.subVectors(to,from);const distance=axis.length();
    mesh.visible=deploy>.012&&distance>.10;
    if(!mesh.visible)return;
    axis.divideScalar(distance);mesh.position.copy(from);mesh.quaternion.setFromUnitVectors(up,axis);
    const length=Math.max(.065,distance-.051)*deploy;
    const closure=MathUtils.clamp(close,0,1);
    if(Math.abs(length-previousLength)<.0002&&Math.abs(closure-previousJaw)<.002)return;
    previousLength=length;previousJaw=closure;
    for(let i=0;i<pos.count;i++){
      let x=original[i*3],y=original[i*3+1];
      if(jaw[i]){
        const foot=jaw[i]*.014,dx=x-foot,dy=y-restLength,angle=jaw[i]*(closure-.5)*.38;
        x=foot+dx*Math.cos(angle)-dy*Math.sin(angle);
        y=restLength+dx*Math.sin(angle)+dy*Math.cos(angle);
      }
      pos.setXY(i,x,y+(length-restLength)*expand[i]);
    }
    pos.needsUpdate=true;
  }
  return {mesh,display,hide(){mesh.visible=false;}};
}
