import test from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three';
import {createSoilCore} from '../src/care-lens-soil.js';
import {createFarm} from '../src/farm.js';
import {inspectPlantCare,applyPlantCare} from '../src/plant-care.js';
import {emptyPlantCare,soilAt} from '../src/plant-care-state.js';

const key='bed/meadow/0/0';
function model(entry,light=false){
  const root=new Group(),rows=[];
  const assets={light,soils:new Map()};
  const builder=()=>({
    add(shape,at,size,color){rows.push({shape,at:at.toArray(),size:size.toArray(),color});},
    rod(start,end,radius,tint){rows.push({shape:'rod',at:start.toArray(),end:end.toArray(),radius,color:tint?.isColor?tint.getHexString():tint});},
    bake(){},
  });
  createSoilCore(entry,root,assets,builder);
  const face=root.userData.careFace;
  const tints=Array.from(face.geometry.attributes.color.array);
  face.geometry.dispose();
  for(const m of assets.soils.values())m.dispose();
  const salt=rows.filter(r=>r.color==='#cdc4a1'),pollutants=rows.filter(r=>r.color==='#565b5a'),fibres=rows.filter(r=>r.color==='#514536');
  const minerals=rows.filter(r=>r.shape==='stone'&&!salt.includes(r)&&!pollutants.includes(r));
  const roots=rows.filter(r=>r.shape==='rod'&&!['#514536','#766147','#704e35','#b3aa8b'].includes(r.color));
  return {rows,salt,pollutants,fibres,minerals,roots,tints};
}
function properSubset(fewer,more,label){
  const all=new Set(more.map(r=>JSON.stringify(r)));
  assert(fewer.length<more.length,label+' count');
  assert(fewer.every(r=>all.has(JSON.stringify(r))),label+' preserved positions');
}

test('watering, rinsing, cleaning and composting preserve the actual bed sample’s minerals and established roots',()=>{
  const farm=createFarm(),ctx={farm};
  farm.plantCare=emptyPlantCare();farm.coins=500;
  const soil=soilAt(farm.plantCare,key,farm.elapsed);
  Object.assign(soil.values,{salinity:95,pollution:95,organic:15});farm.plantCare.soils[key]=soil;
  function snapshot(){
    const target=inspectPlantCare(ctx,key).targets[0];
    return model({...target,site:target.address,metrics:target.readings});
  }
  const initial=snapshot();
  function treat(id){
    const result=applyPlantCare(ctx,key,id,3);
    assert(result.ok,result.message);
    const next=snapshot();
    assert.deepEqual(next.minerals,initial.minerals,id+' moved permanent grains');
    assert.deepEqual(next.roots,initial.roots,id+' changed established roots');
    return next;
  }
  const watered=treat('water');assert.notDeepEqual(watered.tints,initial.tints);
  const wet=treat('rinse');properSubset(wet.salt,watered.salt,'rinsed salt');
  const clean=treat('clean');properSubset(clean.pollutants,wet.pollutants,'removed debris');
  const amended=treat('compost');properSubset(clean.fibres,amended.fibres,'added fibres');
});

test('real growth extends anchored root paths; only accumulated wetland response changes fresh tips',()=>{
  const sample={key:'mist/mist/0',site:{kind:'mist',regionId:'mist'},cropId:'taro',growth:.4};
  const mids={moisture:44,surfaceMoisture:50,rootGrowth:68};
  const original=model({...sample,metrics:mids}),wet=model({...sample,metrics:{...mids,moisture:99,surfaceMoisture:100}});
  assert.deepEqual(wet.roots,original.roots);
  assert(wet.rows.filter(r=>r.color==='#a4b5a9').length>0);
  assert.equal(original.rows.filter(r=>r.color==='#a4b5a9').length,0);
  const later=model({...sample,metrics:{...mids,rootGrowth:91}});
  assert.notDeepEqual(later.roots,original.roots);
  for(const color of ['#a38a63','#a59472','#ab9670','#9a8667']){
    assert.deepEqual(later.roots.filter(r=>r.color===color),original.roots.filter(r=>r.color===color));
  }
  const mature=model({...sample,growth:1,metrics:mids});
  assert(mature.roots.length>original.roots.length);
  for(const r of original.roots.filter(r=>r.color==='#ab9670')){
    assert(mature.roots.some(s=>JSON.stringify(s)===JSON.stringify(r)),'a pre-existing lateral moved');
  }
  assert.deepEqual(mature.minerals,original.minerals);
});

test('a bed restores its centimetre sample, while legacy and shared rootstock samples retain their identity',()=>{
  const entry={key,site:{kind:'bed',regionId:'meadow'},growth:1},spot={x:12,z:-38};
  const at=coreOffsetCm=>model({...entry,coreOffsetCm},true).minerals;
  assert.notDeepEqual(at(spot),at({...spot,x:13}));assert.deepEqual(at(spot),at({...spot}));
  assert.deepEqual(at(undefined),at({x:12.5,z:-38}));
  const stocked={key:'tree/meadow/0',site:{kind:'tree',regionId:'meadow'},cropId:'apple',growth:1};
  const tree=model(stocked,true);
  const graft=model({...stocked,key:'graft/meadow/0',site:{kind:'graft',regionId:'meadow'},soilKey:stocked.key,growth:.02,coreOffsetCm:spot},true);
  assert.deepEqual(graft.minerals,tree.minerals);assert.deepEqual(graft.roots,tree.roots);
});

test('a mature cactus and carrot leave different fine root traces through the same soil',()=>{
  const entry={key,site:{kind:'bed',regionId:'meadow'},growth:1};
  const cactus=model({...entry,cropId:'cactus'}),carrot=model({...entry,cropId:'carrot'});
  const main=sample=>sample.roots.filter(r=>r.color==='#a38a63'||r.color==='#a59472');
  const deepest=sample=>Math.min(...main(sample).map(r=>r.end[1]));
  const spread=sample=>main(sample).reduce((n,r)=>n+Math.abs(r.end[0]-r.at[0]),0);
  assert(deepest(cactus)>deepest(carrot)+.1);
  assert(spread(cactus)>spread(carrot));
  assert.deepEqual(cactus.minerals,carrot.minerals);
});
