import {CatmullRomCurve3, Color, MathUtils, Vector3} from 'three';
import {botanicalMaterial} from './botanical-surface.js';
import {CropForm} from './model-wilt.js';
import {cropSelection} from './crop-pigments.js';
import {randomSource} from './random-source.js';
import {peaBlossom, radialFlower, squashBlossom} from './botanical-organs.js';
import {applyTomatoCuticle} from './plant-tomato-cuticle.js';
import {stalk} from './botanical-stalk.js';
import {tomatoFruit} from './botanical-tomato.js';
import {cornEar, eggplantFruit} from './botanical-field-plants.js';
import {peaPod, pumpkinFruit} from './botanical-fruiting-vines.js';
import {strawberryFruit, carrotRoot} from './botanical-rosettes.js';
import {lavenderSpike} from './botanical-herbs.js';
import {bearingBlossom, orchardFruit} from './botanical-tree-organs.js';
import {orchardPalette} from './orchard-models.js';
import {orchardOrganSurface, OrchardOrganForm} from './orchard-organ-surface.js';
import {islandHandSample} from './volcanic-fruit-3d.js';
import {cactusFlower, grapeInflorescence} from './botanical-island-blossoms.js';
import {borderFlowerHead} from './model-border-flowers.js';
import {CoverForm} from './model-cover-crops.js';
import {closeBuckwheatFlowers, closeCloverHead, closeRyeEar} from './model-cover-close.js';
import {panicle} from './rice-paddy-plants.js';

const origin = new Vector3();
const up = new Vector3(0,1,0);
const trees = new Set(['apple','plum','satsuma']);
const border = new Set(['daisy','pink','gentian']);
const cover = new Set(['clover','rye','buckwheat']);
const flowerAt = {tomato:.30, pea:.35, strawberry:.33, eggplant:.35, pumpkin:.35, lavender:.36, corn:.49, rice:.56};
const setAt = {tomato:.42, pea:.49, strawberry:.48, eggplant:.48, pumpkin:.46};

function fieldOrgan(form,id,angle,progress,fruit,index,model,close){
  if(id==='lavender')return lavenderSpike(form,origin,up,angle,progress,index);
  if(id==='corn')return cornEar(form,origin,angle,progress,.78);
  if(id==='rice'){
    const ranges=[];
    panicle(form,origin,angle,model.varietyId==='noeul',ranges,index%2===1,false,true);
    const gold=new Color(),current=new Color();
    for(const [start,end,color] of ranges){
      gold.set(color);
      for(let i=start;i<end;i+=3)
        current.fromArray(form.colors,i).lerp(gold,progress).toArray(form.colors,i);
    }
    return;
  }
  if(!fruit){
    if(id==='pea')return peaBlossom(form,origin,angle,.057);
    if(id==='pumpkin')return squashBlossom(form,origin,angle,.075);
    return radialFlower(form,origin,angle,id==='strawberry'?.047:.030,id);
  }
  if(id==='tomato'){
    const radius=.026+.052*progress,reach=.026+radius*.81,ca=Math.cos(angle),sa=Math.sin(angle);
    const touch=new Vector3(ca*reach,-.19*reach,sa*reach);
    const path=[origin,new Vector3(ca*reach*.28,reach*.21,sa*reach*.28),
      new Vector3(ca*reach*.71,reach*.16,sa*reach*.71),touch];
    const stem=close?new CatmullRomCurve3(path).getPoints(18):path;
    const radii=stem.map((_,i)=>.00265+.00095*(.5+.5*Math.cos(i/(stem.length-1)*Math.PI*2)));
    stalk(form,stem,radii,stem.map((_,i)=>i===stem.length-1?'#6b8041':'#778b47'),{sides:close?16:7,pattern:'stalk'});
    return tomatoFruit(form,touch,angle,radius,progress,index,close);
  }
  if(id==='pea')return peaPod(form,origin,angle,.48+.52*progress);
  if(id==='strawberry')return strawberryFruit(form,origin,angle,.024+.042*progress,progress,index);
  if(id==='eggplant')return eggplantFruit(form,origin,angle,progress,index);
  const radius=.045+.13*progress;
  pumpkinFruit(form,new Vector3(0,-radius*.65,0),radius,.84,angle,progress);
}

function makePart(model,organ,index,close){
  const {cropId:id,varietyId,growth:g}=model,stage=model.development?.stage;
  const rng=randomSource(organ.seed),angle=rng()*Math.PI*2,variation=.82+.34*rng();
  const mat=botanicalMaterial();
  let form,scale=variation;
  if(trees.has(id)){
    const palette=orchardPalette(id,varietyId);
    form=new OrchardOrganForm();
    orchardOrganSurface(mat);
    const parts={fruit:form,flowers:form};
    if(stage==='bloom')bearingBlossom(parts,origin,angle,id,palette,rng);
    else orchardFruit(parts,origin,angle,id,palette,stage==='ripe'?1:model.fruitProgress,rng);
    scale*=.69;
  }else if(id==='cactus'||id==='grape'){
    if(stage==='fruit'||stage==='ripe'){
      const value=model.fruitProgress??1;
      const mesh=islandHandSample('fruit',id,varietyId,mat,value,organ.seed);
      // Register the fruit neck, not the midpoint of the hand specimen, on its shoot.
      if(id==='grape')mesh.geometry.translate(.012,-.16,.017);
      else mesh.geometry.translate(0,.070,0);
      mesh.scale.setScalar(variation*(.34+.66*value));
      return mesh;
    }
    form=new CropForm(null,id,false);
    if(id==='grape')grapeInflorescence(form,origin,variation,rng);
    else cactusFlower(form,origin,variation,angle);
  }else if(cover.has(id)){
    form=new CoverForm();
    if(id==='clover')closeCloverHead(form,origin,1);
    else if(id==='rye')closeRyeEar(form,origin,angle,1);
    else closeBuckwheatFlowers(form,origin,angle,1);
  }else{
    form=new CropForm(cropSelection(id,varietyId)?.colors,id,false);
    form.cultivar=varietyId;
    if(id==='carrot')carrotRoot(form,MathUtils.smoothstep(g,.34,.98),angle);
    else if(border.has(id))borderFlowerHead(form,id,origin,stage,1,angle,rng()*.5-.25,rng()*.5-.25);
    else{
      const onset=(setAt[id]??flowerAt[id])+.05*rng();
      const progress=MathUtils.smoothstep(g,onset,.99);
      fieldOrgan(form,id,angle,progress,g>=onset,index,model,close);
    }
  }
  const mesh=form.mesh(mat,id+' 꽃·열매');
  if(id==='tomato'&&close)applyTomatoCuticle(mesh,form,organ);
  mesh.scale.setScalar(scale);
  return mesh;
}

// Attachment is absolute along the original shoot. Shortening that shoot past
// a fruit or a flower takes the attached organ with it in both viewports.
export function addMacroReproductiveParts(group,model,{close=true}={}){
  const {cropId:id,growth:g}=model,stage=model.development?.stage;
  const seasonal=trees.has(id)||id==='grape'||id==='cactus';
  if(seasonal&&!['bloom','fruit','ripe'].includes(stage))return;
  if(border.has(id)&&!['bloom','bud'].includes(stage))return;
  if(cover.has(id)&&g<.65)return;
  if(!seasonal&&!border.has(id)&&!cover.has(id)&&!(id==='carrot'?g>.34:g>=flowerAt[id]))return;
  const count=id==='carrot'||id==='pumpkin'?1:seasonal&&stage!=='bloom'?(model.fruitCount??3):id==='corn'?2:4;
  const supports=id==='carrot'?[model.organs[0]?.id]:model.bearingShoots;
  for(const [index,idOfShoot] of supports.slice(0,count).entries()){
    const shoot=group.userData.organMeshes.get(idOfShoot);
    if(!shoot)continue;
    const organ=shoot.userData.organ;
    const t=id==='carrot'?0:id==='corn'?.64:.82+.15*randomSource(organ.seed)();
    if(organ.retained<t)continue;
    const mesh=makePart(model,organ,index,close);
    mesh.position.copy(shoot.userData.pointAt(t));
    mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.supportId=organ.id;
    group.add(mesh);
  }
}
