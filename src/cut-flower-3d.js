import {Form,point} from './model-form.js';
import {borderFlowerHead,irisFlowerHead} from './model-border-flowers.js';
import {cutStemView} from './rain-garden.js';

const tau=2*Math.PI;
function ceramic(){
  const f=new Form();
  // The profile turns back inside the lip so an empty vessel has a visible opening.
  const bands=[[.061,0,'#678379'],[.068,.022,'#68918b'],[.109,.087,'#96b5a3'],[.113,.138,'#a7c3ae'],
    [.101,.183,'#aac7b3'],[.065,.226,'#a0beb0'],[.039,.251,'#88ac9b'],[.037,.290,'#86a998'],
    [.046,.294,'#768d76'],[.047,.305,'#a9bc9f'],[.029,.307,'#71877a'],[.027,.284,'#4e675c'],[.030,.26,'#394b42']];
  for(let i=1;i<bands.length;i++){
    const [lower,y]=bands[i-1],[upper,h,color]=bands[i];
    for(let j=0;j<24;j++){
      const a=j*tau/24,b=(j+1)*tau/24;
      const p=point(lower*Math.cos(a),y,lower*Math.sin(a)),q=point(lower*Math.cos(b),y,lower*Math.sin(b));
      const r=point(upper*Math.cos(b),h,upper*Math.sin(b)),s=point(upper*Math.cos(a),h,upper*Math.sin(a));
      f.triangle(p,s,q,color);f.triangle(q,s,r,color);
    }
  }
  f.oval(point(0,.260,0),point(.030,.002,.030),'#42635e');
  return f;
}
export function cutFlowerStemForm(species,wilted=false){
  const f=new Form(),base=point(0,.265,0),mid=point(-.024,.478,.024);
  const shoulder=wilted?point(-.067,.535,.064):point(-.053,.584,.046);
  const head=wilted?point(-.124,.457,.081):point(-.069,.652,.058);
  const green=wilted?'#888453':'#567e54';
  f.stem(base,mid,.009,.0065,green,7);f.stem(mid,shoulder,.0065,.005,green,7);
  f.stem(shoulder,head,.005,.004,green,7);
  f.leaf(point(-.011,.373,.011),2.6,.108,species==='iris'?.013:.025,wilted?-.03:.123,green,{arch:.26,narrow:species==='iris'});
  if(species==='iris')irisFlowerHead(f,head,.72,wilted);
  else if(!wilted)borderFlowerHead(f,'daisy',head,'bloom',1.23,.18,-.85,.95);
  else{
    f.oval(head,point(.026,.016,.024),'#a58755');
    for(let i=0;i<16;i++)f.leaf(head,tau*i/16,.051,.009,-.065,i%3?'#b9ab92':'#c6b8a1',{arch:.15,curl:.004});
  }
  return f;
}

export function createFlowerVase(display,material){
  const vessel=ceramic().mesh(material,'이슬골 한 송이 화병');
  vessel.position.set(3.58,.898,1.46);display.add(vessel);
  let key='',stem=null;
  return (state,farm)=>{
    const flower=state?.vaseStem&&farm?cutStemView(state.vaseStem,farm):null;
    const next=flower?flower.species+'/'+flower.status:'';
    if(key===next)return;
    if(stem){stem.removeFromParent();stem.geometry.dispose();stem=null;}
    if(flower){
      const wilted=flower.status==='wilted';
      stem=cutFlowerStemForm(flower.species,wilted).mesh(material,'화병의 '+(wilted?'시든 ':'')+flower.name+' 한 줄기');
      vessel.add(stem);
    }
    key=next;
  };
}
