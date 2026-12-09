import {Group,MathUtils,Quaternion,Vector3} from 'three';
import {CARE_METRICS} from './plant-care-catalog.js';
import {windFlowYaw} from './care-lens-anchors.js';
import {metricValue} from './care-lens-specimen.js';

const p=(x,y,z)=>new Vector3(x,y,z),brass='#b29e70',steel='#a0aaa4',ivory='#e0d8b8';
const face=new Quaternion().setFromAxisAngle(p(1,0,0),Math.PI/2);
const probeHead=p(.16,.85,0),dialRadius=.20;
const probeRim=[];
for(const x of [-dialRadius,dialRadius])for(const y of [-dialRadius,dialRadius])for(const z of [-.05,.09])
  probeRim.push(probeHead.clone().add(p(x,y,z)));

// Keep the tip in the sampled soil. At close magnification the gardener
// angles the gauge into the free part of the inspection window.
export function frameSoilProbe(model,physical,camera,canvas,stage){
  const point=new Vector3(),anchor=point.copy(model.position).project(camera);
  const px=(anchor.x+1)*canvas.width/2,py=(1-anchor.y)*canvas.height/2;
  if(px<stage.x||px>stage.x+stage.width||py<stage.y||py>stage.y+stage.height)return;
  const pad=Math.min(11,stage.width*.045,stage.height*.045);
  const left=Math.min(px,stage.x+pad),right=Math.max(px,stage.x+stage.width-pad);
  const top=Math.min(py,stage.y+pad),bottom=Math.max(py,stage.y+stage.height-pad);
  const depth=-point.copy(model.position).applyMatrix4(camera.matrixWorldInverse).z;
  const dialPixels=Math.min(86,stage.width*.22,stage.height*.23);
  const size=Math.min(physical,dialPixels*depth/(dialRadius*canvas.height*camera.projectionMatrix.elements[5]));
  if(!(size>0))return;
  const yaw=Math.atan2(camera.position.x-model.position.x,camera.position.z-model.position.z);
  const side=px<stage.x+stage.width/2?-1:1;
  function fits(scale){
    return probeRim.every(rim=>{
      point.copy(rim).multiplyScalar(scale).applyQuaternion(model.quaternion).add(model.position).project(camera);
      const x=(point.x+1)*canvas.width/2,y=(1-point.y)*canvas.height/2;
      return point.z>=-1&&point.z<=1&&x>=left&&x<=right&&y>=top&&y<=bottom;
    });
  }
  let best=-1,roll=0,scale=size;
  for(const angle of [0,side*.50,-side*.50,side*1.02,-side*1.02,side*1.52,-side*1.52,side*2.26,-side*2.26]){
    model.rotation.set(0,yaw,angle,'YXZ');
    let low=0,high=size;
    if(fits(size))low=size;
    else for(let i=0;i<7;i++){
      const trial=(low+high)/2;
      if(fits(trial))low=trial;else high=trial;
    }
    const score=low*(1-.09*Math.abs(angle));
    if(score>best){best=score;roll=angle;scale=low;}
    if(!angle&&low===size)break;
  }
  model.rotation.set(0,yaw,roll,'YXZ');model.scale.setScalar(scale);
}

// Probes and the hand lens rest at the same contact returned by the world's
// ray caster. The dial spans the selected quantity's real range.
export function careInstrument(model,tool,assets,builder,item,id){
  const def=CARE_METRICS[id],leaf=def?.group==='health',air=def?.group==='air';
  let dial=null,rotor=null,vane=null;
  const tip=leaf?p(0,.04,0):p(0,0,0);
  if(leaf){
    model.name='잎 관찰용 황동 확대경';
    const center=p(.03,.12,0),r=.28,n=19;
    function rim(i){const a=i*2*Math.PI/n;return p(center.x+r*Math.cos(a),center.y+r*Math.sin(a),.016);}
    for(let i=0;i<n;i++)tool.rod(rim(i),rim(i+1),.021,brass,'metal');
    tool.add('bead',center,p(r*.95,r*.94,.036),'#d9e7dc',undefined,'glass');
    tool.rod(p(.21,.33,.016),p(.63,.77,.018),.052,'#796747');
    tool.rod(p(.24,.36,.018),p(.31,.43,.018),.058,brass,'metal');
  }else{
    const head=air?p(.13,.66,0):probeHead,r=dialRadius;
    model.name=air?(id==='wind'?'현장 풍속계':'현장 기후 측정기'):'흙층 접촉 측정봉';
    tool.add('disk',head,p(r,.098,r),brass,face,'metal');
    tool.add('disk',head.clone().add(p(0,0,.056)),p(r*.89,.020,r*.89),ivory,face);
    for(let k=0;k<=8;k++){
      const a=-.72*Math.PI+k/8*1.44*Math.PI,s=Math.sin(a),c=Math.cos(a);
      tool.rod(head.clone().add(p(s*r*.71,c*r*.71,.070)),head.clone().add(p(s*r*.83,c*r*.83,.070)),.005,'#555c4f');
    }
    dial=new Group();model.add(dial);dial.position.copy(head).z+=.077;
    const needle=builder(dial,assets,item);
    needle.rod(p(0,-.019,0),p(0,r*.75,0),.008,'#7e4338');needle.add('bead',p(0,0,.007),p(.019,.019,.008),brass);needle.bake();
    if(air){
      tool.rod(p(.10,.48,0),p(.06,.055,0),.059,'#798a7a');
      if(id==='wind'){
        tool.rod(head.clone().add(p(0,r*.7,0)),head.clone().add(p(0,r*1.75,0)),.018,steel,'metal');
        rotor=new Group();rotor.position.copy(head).y+=r*1.77;model.add(rotor);
        const spokes=builder(rotor,assets,item);
        for(let i=0;i<3;i++){
          const a=i*Math.PI*2/3,x=Math.cos(a),z=Math.sin(a);
          spokes.rod(p(0,0,0),p(x*.24,0,z*.24),.013,steel,'metal');
          spokes.add('bead',p(x*.24,0,z*.24),p(.071,.045,.062),'#778c80',undefined,'metal');
        }
        spokes.bake();
        vane=new Group();vane.name='공기가 가는 방향';vane.position.copy(head).y+=r*2.27;model.add(vane);
        const flag=builder(vane,assets,item);
        flag.rod(p(-.19,0,0),p(.22,0,0),.015,brass,'metal');
        flag.rod(p(.13,.043,0),p(.22,0,0),.014,'#ab7c54');flag.rod(p(.13,-.043,0),p(.22,0,0),.014,'#ab7c54');
        flag.add('box',p(-.16,0,0),p(.084,.091,.013),'#7e9181');flag.bake();
      }else{
        for(let i=0;i<4;i++)tool.rod(p(.05,.32+i*.038,.053),p(.13,.32+i*.038,.053),.009,steel);
      }
    }else{
      tool.rod(p(.13,.69,0),p(.065,.36,0),.056,'#7c8b77');
      tool.rod(p(.065,.36,0),p(0,0,0),.012,steel,'metal');
      if(['ph','salinity','surfaceMoisture','moisture'].includes(id))tool.rod(p(.12,.37,0),p(.061,.015,0),.010,'#a49777','metal');
      for(let i=0;i<3;i++)tool.add('bead',p(.020+i*.011,.10+i*.055,0),p(.015,.008,.015),'#7a7c6a');
    }
  }
  function read(value){
    if(!dial||!def)return;
    if(!Number.isFinite(value)){dial.visible=false;return;}
    dial.visible=true;dial.rotation.z=(.5-MathUtils.clamp((value-def.min)/(def.max-def.min),0,1))*1.44*Math.PI;
  }
  read(metricValue(item.metrics,id,NaN));
  return {tip,read,orient(yaw,bearing){if(vane&&Number.isFinite(bearing))vane.rotation.y=windFlowYaw(bearing)-yaw;},tick(dt,reduced){if(rotor&&!reduced)rotor.rotation.y+=dt*(.6+Math.max(0,metricValue(item.metrics,'wind',0))*.85);}};
}
