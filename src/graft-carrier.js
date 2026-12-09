import {Form,makeMaterial,point} from './model-form.js';

const bark={plum:'#765547',satsuma:'#817249',apple:'#785c48'};
const buds={plum:'#c88c8c',satsuma:'#b4c586',apple:'#bf8b75'};

// A scion stays in the side pocket while the gardener's hands use other tools.
export function createGraftCarrier(avatar){
  const back=avatar.getObjectByName('Apron and shell');
  let mesh=null,material=null,key='';
  function sync(held){
    const next=held?held.fruitId+'/'+held.varietyId:'';
    if(next===key)return;
    key=next;
    if(mesh){mesh.removeFromParent();mesh.geometry.dispose();mesh=null;}
    if(!held)return;
    const f=new Form(),end=point(.052,.39,-.018),fork=point(.034,.235,-.011);
    f.stem(point(0,0,0),end,.017,.006,bark[held.fruitId],7);
    f.stem(fork,point(-.024,.326,.011),.010,.004,bark[held.fruitId],6);
    f.oval(point(-.024,.330,.012),point(.014,.025,.013),buds[held.fruitId]);
    f.oval(end,point(.015,.024,.012),buds[held.fruitId]);
    f.leaf(fork,1.79,.135,.047,.049,'#8c9e58');
    f.stem(point(.009,.065,-.004),point(.018,.112,-.005),.033,.032,'#b58d5b',10);
    f.box(point(.018,.105,-.026),point(.079,.044,.013),held.varietyId==='early'?'#ad8560':'#8c9c7a');
    material??=makeMaterial();mesh=f.mesh(material,'Carried orchard scion');
    mesh.position.set(.207,.213,-.355);mesh.rotation.z=-.21;back.add(mesh);
  }
  return {sync,dispose(){sync(null);material?.dispose();material=null;}};
}
