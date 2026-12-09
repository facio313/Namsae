import {Group,Vector3} from 'three';
import {Form,makeMaterial,point} from './model-form.js';
import {botanicalMaterial} from './botanical-surface.js';
import {makeMistSpecimen} from './mist-plants.js';

const up=point(0,1,0);

export function createMistWorkProps(parent,kind,row){
  const group=new Group();group.name='비안개숲 정원 작업';parent.add(group);
  const material=makeMaterial(),form=new Form();
  // The ferrule sits 16 cm behind the fork tips. Local +Y points along the shaft.
  form.stem(point(0,0,0),point(0,.064,0),.021,.025,'#677267',7);
  if(kind==='harvest'){
    form.stem(point(-.071,.054,0),point(.071,.054,0),.019,.015,'#7f8979',7);
    for(const x of [-.055,0,.055]){
      const neck=point(x,.053,0),bend=point(x,.102,.016),tine=point(x*.93,.165,.043);
      form.stem(neck,bend,.011,.009,'#849083',6);form.stem(bend,tine,.009,.002,'#a8aa90',5);
    }
  }else if(kind==='plant'){
    const left=point(-.065,.048,.006),right=point(.065,.048,.006),from=point(0,.048,-.019);
    const fold=point(0,.115,-.029),tip=point(0,.165,.024);
    form.triangle(left,from,fold,'#8c9988');form.triangle(fold,from,right,'#9aaa96');
    form.triangle(left,fold,tip,'#869382');form.triangle(fold,right,tip,'#a6ad96');
  }else{
    const hook=[point(0,.04,0),point(0,.129,0),point(0,.170,.038),point(0,.154,.077),point(0,.119,.087)];
    for(let i=1;i<hook.length;i++)form.stem(hook[i-1],hook[i],.011,.009,'#a7a687',6);
  }
  const tool=form.mesh(material,kind==='harvest'?'뿌리를 드는 세 갈래 고무래':kind==='plant'?'씨뿌리를 받치는 모종삽':'갈고리 장대');
  const wood=new Form();
  wood.stem(point(0,-.5,0),point(0,.5,0),.019,.014,'#906e49',8);
  for(const y of [-.45,-.40,-.35,-.30])wood.stem(point(0,y,0),point(0,y+.017,0),.021,.021,'#be9d68',8);
  const shaft=wood.mesh(material,'정원사 손 안의 물푸레나무 자루');group.add(shaft,tool);
  const direction=new Vector3(),socket=new Vector3();
  let item=null,plantMaterial=null;
  if(kind==='plant'||kind==='harvest'){
    plantMaterial=botanicalMaterial();
    item=makeMistSpecimen(row.cropId,row.varietyId,kind==='harvest'?'harvest':'seedling',plantMaterial);
    item.name='비안개숲 손에 든 '+row.cropId+' · '+row.varietyId;item.castShadow=true;group.add(item);
  }
  function aim(hand,contact){
    direction.subVectors(contact,hand);const length=direction.length();
    if(length<.01){tool.visible=false;shaft.visible=false;return;}
    tool.visible=true;shaft.visible=true;direction.divideScalar(length);
    const mount=Math.min(.165,length*.58);
    socket.copy(contact).addScaledVector(direction,-mount);
    tool.position.copy(socket);tool.quaternion.setFromUnitVectors(up,direction);tool.scale.setScalar(mount/.165);
    // The robot slides its grip on a one-piece handle as the tool is lowered.
    const shaftLength=Math.max(.41,length-mount+.18);
    shaft.position.copy(socket).addScaledVector(direction,-shaftLength*.5);
    shaft.quaternion.copy(tool.quaternion);shaft.scale.y=shaftLength;
  }
  return {item,aim,dispose(){group.removeFromParent();group.traverse(o=>o.geometry?.dispose());plantMaterial?.dispose();material.dispose();}};
}
