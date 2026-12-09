import {Vector3} from 'three';
import {cropSelection} from './crop-pigments.js';
import {point,polar,randomSource} from './model-form.js';
import {CropForm} from './model-wilt.js';
import {botanicalMaterial} from './botanical-surface.js';
import {tomatoFruit} from './botanical-tomato.js';
import {carrotRoot,strawberryFruit} from './botanical-rosettes.js';
import {peaPod,pumpkinFruit,squashPeduncle} from './botanical-fruiting-vines.js';
import {eggplantFruit,cornEar} from './botanical-field-plants.js';
import {lettuce,lavenderSpike} from './botanical-herbs.js';

const handles={
  carrot(f,p){
    carrotRoot(f,1,.48);
    for(let j=0;j<5;j++){
      const a=j*2.399+.45,tip=polar(a,.029+.022*(j%2),.075+.024*(j%3));
      f.stem(point(0,.018,0),tip,.0057,.0030,j%2?'#628849':'#829854',5);
      if(j%2===0)for(const s of [-1,1])f.blade(tip,a+s*.85,.048,.007,.022,'#769b54',{kind:'carrot'});
    }
  },
  tomato(f,p){tomatoFruit(f,p,.47,.067,1,1);f.stem(p,point(.002,.023,-.005),.0035,.0029,'#739255',5);},
  pea(f,p){peaPod(f,p,.30,1);f.stem(p,point(.013,.030,.004),.0036,.0025,'#819b5c',5);},
  strawberry(f,p){strawberryFruit(f,p,.63,.074,1,0);f.stem(p,point(.007,.020,-.007),.003,.002,'#79964f',5);},
  pumpkin(f,p){
    const sy=f.cultivar==='early'?.91:f.cultivar==='heirloom'?.87:1;
    const seat=pumpkinFruit(f,p,.19,sy,.54,1),mid=seat.clone().add(point(-.011,.033,.008));
    squashPeduncle(f,[mid.clone().add(point(-.029,.027,.012)),mid,seat],[.012,.013,.014],1);
  },
  eggplant(f,p){eggplantFruit(f,p,.32,1,0);f.stem(p,point(-.014,.035,.012),.005,.004, '#786757',6);},
  corn(f,p){cornEar(f,p,.44,1,1);},
  lettuce(f){lettuce(f,1,randomSource(803));},
  lavender(f,p){
    const stems=[[.119,.225,-.014],[-.039,.291,.019],[.067,.313,.013]];
    for(const [j,d] of stems.entries()){
      const end=point(...d),axis=end.clone().normalize(),a=.53+j*2.40;
      f.stem(p,end,.0041,.0024,'#849675',5);
      const at=end.clone().multiplyScalar(.18);
      for(const side of [-1,1])f.blade(at,a+side*1.25,.067,.0065,.024,'#8aa282',{kind:'lavender'});
      lavenderSpike(f,end,axis,a,1,j);
    }
  },
};

/** The same fruit, spike, cob, root or lettuce head as the growing plant.
 * Normalized to a 19 cm hand prop. The caller owns the geometry and material. */
export function makeHarvestSpecimen(cropId,varietyId='standard'){
  if(!Object.hasOwn(handles,cropId))throw new RangeError('Unknown crop '+cropId);
  const selection=cropSelection(cropId,varietyId),form=new CropForm(selection?.colors,cropId,false);
  form.cultivar=varietyId;
  handles[cropId](form,point(0,0,0));
  const material=botanicalMaterial(),geometry=form.mesh(material,'수확한 '+cropId).geometry;
  if(selection?.habit)geometry.scale(...selection.habit);
  geometry.computeBoundingBox();
  const size=geometry.boundingBox.getSize(new Vector3()),scale=.19/Math.max(size.x,size.y,size.z);
  const center=geometry.boundingBox.getCenter(new Vector3());
  geometry.translate(-center.x,-center.y,-center.z);geometry.scale(scale,scale,scale);
  return {geometry,material};
}
