// A portrait records the rigid joints that change while the gardener moves.
// Translations are in millimetres and unit quaternions use three decimals.
// The joint order is part of the album format, independent of carried props.
const scale=1000;
const values=6+18*4;
const pelvisValues=values+5;

export function validPortraitStance(data){
  if(!Array.isArray(data)||(data.length!==values&&data.length!==pelvisValues))return false;
  for(let i=0;i<data.length;i++){
    if(!Number.isInteger(data[i])||Math.abs(data[i])>scale)return false;
  }
  if(data[2]<0||data[5]<0)return false;
  for(let i=6;i<values;i+=4){
    if(Math.abs(Math.hypot(data[i],data[i+1],data[i+2],data[i+3])-scale)>2)return false;
  }
  if(data.length===pelvisValues&&Math.abs(Math.hypot(...data.slice(values,values+4))-scale)>2)return false;
  return true;
}

function parts(keeper){
  const hips=keeper.getObjectByName('Step'),body=hips?.getObjectByName('Apron and shell');
  const head=body?.getObjectByName('Visor and sapling'),eyes=head?.getObjectByName('Eyes');
  if(!eyes)return null;
  const joints=[body,head,head.getObjectByName('Living cap sprout'),body.getObjectByName('Field pack straps')];
  for(const side of ['Left hip','Right hip']){
    const hip=hips.getObjectByName(side),knee=hip?.getObjectByName('Knee');
    joints.push(hip,knee,knee?.getObjectByName('Work boot'));
  }
  const shoulders=body.children.filter(p=>p.name==='Shoulder'),covers=body.children.filter(p=>p.name==='Shoulder cover');
  for(let side=0;side<2;side++){
    const shoulder=shoulders[side],elbow=shoulder?.getObjectByName('Elbow');
    joints.push(shoulder,covers[side],elbow,elbow?.getObjectByName('Finger knuckles'));
  }
  return joints.every(Boolean)?{hips,body,eyes,joints}:null;
}

function read({hips,body,eyes,joints}){
  const data=[hips.position.x,hips.position.y,body.position.y,body.position.z,eyes.position.x,eyes.scale.y];
  for(const joint of joints)joint.quaternion.toArray(data,data.length);
  hips.quaternion.toArray(data,data.length);data.push(hips.position.z);
  return data;
}

function write({hips,body,eyes,joints},data,normalize){
  [hips.position.x,hips.position.y,body.position.y,body.position.z,eyes.position.x,eyes.scale.y]=data;
  if(data.length===pelvisValues){
    hips.quaternion.fromArray(data,values);if(normalize)hips.quaternion.normalize();hips.position.z=data[values+4];
  }else{hips.quaternion.identity();hips.position.z=0;}
  for(let i=0;i<joints.length;i++){
    const rotation=joints[i].quaternion.fromArray(data,6+i*4);
    if(normalize)rotation.normalize();
  }
}

export function capturePortraitStance(keeper){
  const rig=parts(keeper);
  if(!rig)return null;
  const data=read(rig).map(v=>Math.round(v*scale)||0);
  if(data[values]===0&&data[values+1]===0&&data[values+2]===0&&data[values+3]===scale&&data[values+4]===0)data.length=values;
  return validPortraitStance(data)?data:null;
}

export function applyPortraitStance(keeper,data){
  if(!validPortraitStance(data))return null;
  const rig=parts(keeper);
  if(!rig)return null;
  const live=read(rig);
  write(rig,data.map(v=>v/scale),true);
  keeper.updateWorldMatrix(true,true);
  return ()=>{
    write(rig,live,false);
    keeper.updateWorldMatrix(true,true);
  };
}
