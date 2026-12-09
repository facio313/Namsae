import {Euler,MathUtils,Quaternion,Vector3} from 'three';
import {createArmReach} from './gardener-reach.js';

const smooth=MathUtils.smoothstep;
const grip=new Vector3(0,-.056,.018);
const workStyles={
  meadow:{free:0,stow:[-.209,.158,.026],restAngle:[.03,-1.30,-.29],brace:[-.130,.258,.267],tip:[.028,.083,.149]},
  coast:{free:1,stow:[.201,.100,.021],restAngle:[.10,.05,-.15],brace:[.089,.162,.278],tip:[0,-.019,.243]},
  highland:{free:0,stow:[-.107,.404,-.239],restAngle:[-.19,-.31,.09],brace:[-.101,.224,.271],tip:[.037,-.061,.151]},
};

export function keeperProfession(region,model){
  const c=workStyles[region],body=model.body,sample=model.specimen,free=model.arms[c.free],loaded=model.arms[1-c.free];
  const stow=new Vector3(...c.stow),restRotation=new Quaternion().setFromEuler(new Euler(...c.restAngle,'YXZ'));
  const brace=new Vector3(...c.brace),tip=new Vector3(...c.tip);
  const looseTarget=new Vector3(),palm=new Vector3(),toolEnd=new Vector3(),wristTarget=new Vector3(),dropEnd=new Vector3();
  const basis=new Quaternion(),handPose=new Quaternion(),samplePose=new Quaternion(),toolPose=new Quaternion(),euler=new Euler();
  const palms=model.arms.map((arm,i)=>createArmReach(body,null,arm,{mount:arm.wrist.position,poleX:i?.78:-.78}));
  function alignWrist(i,target,facing,amount){
    const arm=model.arms[i];
    body.localToWorld(wristTarget.copy(target));
    palms[i](wristTarget,amount);
    basis.copy(arm.shoulder.quaternion).multiply(arm.elbow.quaternion).invert().multiply(facing);
    arm.wrist.quaternion.slerp(basis,amount);
  }
  function palmInBody(arm,local,out){
    arm.wrist.localToWorld(out.copy(local));return body.worldToLocal(out);
  }
  function drops(work,phase,pour){
    if(!model.drops.length)return;
    const visible=work>.80&&pour>.27;
    if(visible){
      palmInBody(loaded,tip,toolEnd);
      dropEnd.set(0,.047,0).applyQuaternion(sample.quaternion).add(sample.position);
    }
    for(let i=0;i<model.drops.length;i++){
      const drop=model.drops[i],t=(phase*1.17+i/model.drops.length)%1;
      if(!visible||toolEnd.y-dropEnd.y<.025){drop.scale.setScalar(0);continue;}
      drop.position.lerpVectors(toolEnd,dropEnd,t*t);
      drop.position.x+=.005*Math.sin(Math.PI*t);
      drop.scale.setScalar(.28+.72*Math.sin(Math.PI*t));
    }
  }
  function update(work,phase){
    if(work<.004){
      sample.position.copy(stow);sample.quaternion.copy(restRotation);
      for(const drop of model.drops)drop.scale.setScalar(0);
      return;
    }
    const pulse=.5+.5*Math.sin(phase),pour=smooth(pulse,.12,.88),hold=smooth(work,.06,.86);
    const side=c.free?1:-1;
    looseTarget.copy(brace);
    looseTarget.y+=region==='meadow'?.026*Math.sin(phase*.55):.011*Math.sin(phase*.55);
    looseTarget.z+=.009*Math.sin(phase*.77);
    handPose.setFromEuler(euler.set(-.47,side*.31,-side*.26,'YXZ'));
    palm.copy(looseTarget).sub(wristTarget.copy(grip).applyQuaternion(handPose));
    alignWrist(c.free,palm,handPose,hold);
    palmInBody(free,grip,palm);
    const draw=smooth(work,.10,.80);
    sample.position.lerpVectors(stow,palm,draw);
    sample.position.x+=side*(region==='highland'?.17:.047)*Math.sin(draw*Math.PI);
    sample.position.y+=(region==='highland'?.075:.025)*Math.sin(draw*Math.PI);
    if(region==='meadow')euler.set(-.24-.28*pulse,.16+.09*Math.sin(phase*.6),.065,'YXZ');
    else if(region==='coast')euler.set(-.06,.09,.04,'YXZ');
    else euler.set(.14,.12-.15*pulse,-.19,'YXZ');
    samplePose.setFromEuler(euler);sample.quaternion.slerpQuaternions(restRotation,samplePose,draw);

    // Each real implement touches a different part of the specimen. Work in
    // the body frame so this holds on a sloping path or after turning to talk.
    if(region==='meadow'){
      toolEnd.set(.158-.115*pulse,-.019+.020*Math.sin(phase*.5),.073);
      euler.set(-.17-.15*pulse,-.91-.20*pulse,.19,'YXZ');
    }else if(region==='coast'){
      toolEnd.set(-.014,.097+.050*pour,.008);
      euler.set(.21+.83*pour,1.13,.16,'YXZ');
    }else{
      toolEnd.set(.023+.013*pulse,.093+.054*pulse,.008);
      euler.set(-.13+.29*pulse,-1.08-.29*pulse,-.21,'YXZ');
    }
    toolEnd.applyQuaternion(sample.quaternion).add(sample.position);
    toolPose.setFromEuler(euler);
    looseTarget.copy(toolEnd).sub(wristTarget.copy(tip).applyQuaternion(toolPose));
    alignWrist(1-c.free,looseTarget,toolPose,smooth(work,.15,.95));
    drops(work,phase,pour);
  }
  update(0,0);
  return update;
}
