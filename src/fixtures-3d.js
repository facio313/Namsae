import {gardenDaylight} from './sky-orbit.js';
import * as THREE from 'three';
import {Form,point,makeMaterial,withDispose} from './model-form.js';
import {SITES} from './homestead.js';

const darkWood='#66523e',wood='#947657',sunWood='#ad916c',metal='#59695f';
function barrel(f,water){
  for(const x of [-.29,.29])f.box(point(x,.15,.04),point(.17,.29,.82),darkWood,[0,0,0],true);
  f.stem(point(0,.24,0),point(0,.84,0),.38,.44,wood,16);
  f.stem(point(0,.84,0),point(0,1.24,0),.44,.395,wood,16);
  for(const [y,r] of [[.37,.404],[.78,.452],[1.12,.422]])f.stem(point(0,y,0),point(0,y+.05,0),r,r,metal,16);
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    const radial=(r,y)=>point(Math.sin(a)*r,y,Math.cos(a)*r);
    f.stem(radial(.383,.27),radial(.432,.81),.008,.009,darkWood,4);
    f.stem(radial(.432,.81),radial(.394,1.245),.009,.006,darkWood,4);
    f.stem(radial(.39,1.247),point(Math.sin(a+.38)*.39,1.247,Math.cos(a+.38)*.39),.027,.027,sunWood,5);
  }
  // A dark lining and inset surface show the amount available inside the rim.
  f.stem(point(0,1.242,0),point(0,1.248,0),.358,.358,water>.1?'#648e87':'#574b39',16);
  if(water>.1){
    f.oval(point(-.05,1.251,.055),point(.14,.003,.018),'#a4c2b0');
    f.oval(point(.11,1.254,-.062),point(.069,.002,.012),'#bdd7c6');
  }
  const brass='#b29a56';f.stem(point(0,.51,.365),point(0,.51,.502),.049,.045,brass,8);
  f.stem(point(0,.51,.49),point(0,.43,.50),.04,.038,brass,8);
  f.stem(point(0,.55,.446),point(0,.624,.446),.016,.017,metal,8);
  f.box(point(0,.629,.446),point(.14,.032,.044),brass,[0,-.2,0],true);
  f.box(point(-.21,1.264,.16),point(.33,.04,.21),sunWood,[0,.16,0],true);
  const qty=Math.min(2,Math.floor(water/35));
  for(let i=0;i<2;i++)f.oval(point(.13,.92+i*.085,.391),point(.027,.026,.008),i<qty?'#9cc3ae':'#635b49');
}
function compost(f,stock){
  for(const x of [-.44,.44])for(const z of [-.38,.38])f.box(point(x,.48,z),point(.109,.96,.109),darkWood,[0,0,0],true);
  for(let i=0;i<5;i++){
    const y=.15+i*.177,shade=i%2?wood:sunWood;
    for(const x of [-.45,.45])f.box(point(x,y,0),point(.055,.145,.79),shade,[0,0,0],true);
    f.box(point(0,y,-.38),point(.88,.14,.056),shade,[0,0,0],true);
    if(i<4)f.box(point(0,y,.38),point(.88,.14,.056),shade,[0,0,0],true);
  }
  const y=.22+(stock/9)*.40;
  f.rock(point(0,y,0),point(.44,.16,.35),'#564333',true);
  for(let j=0;j<5+stock;j++){
    const a=j*2.399;
    f.leaf(point(Math.cos(a)*.30,y+.09,Math.sin(a)*.22),a,.15,.065,.04,['#9c874b','#8b8246','#b39856'][j%3]);
  }
  f.stem(point(-.32,.16,-.35),point(-.46,1.34,-.32),.025,.026,sunWood);
  f.box(point(-.453,1.32,-.324),point(.16,.077,.044),metal,[0,.06,.1],true);
}
function lantern(f){
  f.rock(point(0,.08,0),point(.30,.14,.27),'#929786',true);
  f.box(point(0,.94,0),point(.13,1.73,.13),wood,[0,0,0],true);
  f.box(point(0,1.76,.17),point(.13,.11,.51),sunWood,[0,0,0],true);
  f.stem(point(0,1.51,0),point(0,1.73,.31),.036,.032,darkWood,5);
  f.stem(point(0,1.74,.34),point(0,1.63,.34),.016,.016,metal,5);
  f.stem(point(0,1.58,.34),point(0,1.66,.34),.19,.043,'#586857',4);
  f.stem(point(0,1.30,.34),point(0,1.57,.34),.112,.135,'#ecd599',4);
  for(const [x,z] of [[-.09,-.09],[.09,-.09],[-.09,.09],[.09,.09]]){
    f.stem(point(x*.82,1.30,.34+z*.82),point(x,1.58,.34+z),.011,.012,metal,5);
  }
  f.stem(point(0,1.26,.34),point(0,1.31,.34),.091,.15,metal,4);
}
function glowTexture(){
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=64;
  const g=canvas.getContext('2d'),grad=g.createRadialGradient(32,32,0,32,32,32);
  grad.addColorStop(0,'rgba(255,239,175,1)');grad.addColorStop(.18,'rgba(255,204,119,.68)');grad.addColorStop(1,'rgba(255,183,79,0)');
  g.fillStyle=grad;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(canvas);
}
export function createFurnishings(scene){
  const root=new THREE.Group(),glow=glowTexture(),installed=new Map();
  scene.add(root);
  function remove(id){const old=installed.get(id);if(!old)return;old.object.removeFromParent();old.object.userData.dispose();old.sprite?.material.dispose();old.light?.dispose();installed.delete(id);}
  return {
    sync(home,region,world,conditions){
      for(const site of SITES){
        const data=home.sites[region][site.id],kind=data.fixture,stamp=region+kind+':'+Math.floor(data.rain/35)+':'+data.scraps;
        let old=installed.get(site.id);
        if(old?.stamp!==stamp){remove(site.id);old=null;}
        if(!kind)continue;
        if(!old){
          const f=new Form(),material=makeMaterial(),object=new THREE.Group();
          if(kind==='barrel')barrel(f,data.rain);else if(kind==='bin')compost(f,data.scraps);else lantern(f);
          object.add(f.mesh(material,kind));withDispose(object,material);root.add(object);
          old={object,stamp,light:null,sprite:null};
          if(kind==='lamp'){
            old.light=new THREE.PointLight(0xffce78,0,7,1.7);old.light.position.set(0,1.42,.34);
            old.sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:glow,transparent:true,depthWrite:false,opacity:0,color:0xffd18b,blending:THREE.AdditiveBlending}));
            old.sprite.position.copy(old.light.position);old.sprite.scale.setScalar(.8);object.add(old.sprite,old.light);
          }
          installed.set(site.id,old);
        }
        old.object.position.set(site.x,world.groundHeight(site.x,site.z),site.z);old.object.rotation.y=data.turn*Math.PI/2;
        if(old.light){
          const night=1-gardenDaylight(conditions,region);
          old.light.intensity=night*4.8;old.sprite.material.opacity=night*.72;old.sprite.visible=night>.01;
        }
      }
    },
    blocked(x,z){for(const site of SITES)if(installed.has(site.id)&&Math.hypot(x-site.x,z-site.z)<.69)return true;return false;},
    nearby(p){return SITES.filter(s=>installed.has(s.id)).find(s=>Math.hypot(p.x-s.x,p.z-s.z)<1.85);},
    dispose(){for(const id of [...installed.keys()])remove(id);glow.dispose();root.removeFromParent();}
  };
}
