import {CROPS, REGIONS, SOIL_RULES} from './farm.js';
import {FRUIT_TREES} from './orchard.js';
import {RICE_VARIETIES,readablePaddy} from './rice-paddy.js';
import {MIST_CROPS} from './mist-garden.js';
import {VOLCANIC_FRUITS} from './volcanic-garden.js';
import {BASIL,readableWindowBasil} from './window-basil.js';
import {OLIVE_CULTIVAR,oliveView} from './olive-terrace.js';
import {OLIVE_PLOT} from './olive-terrace-layout.js';
import {oxFieldView,readableOxField} from './ox-field.js';
import {POTATO,potatoView} from './potato-field.js';
import {POTATO_PLOTS} from './potato-field-layout.js';
import {PADDY_PLOTS} from './rice-paddy-layout.js';
import {MIST_BEDS} from './mist-layout.js';
import {ISLAND_PITS} from './island-layout.js';
import {WINGS} from './conservatory-layout.js';
import {LIFT_TRAY_AT} from './seed-trays.js';
import {RUNNER_MOTHER_GROWTH} from './strawberry-runners.js';
import {bedTitle} from './field-signs.js';

const species = {...CROPS,...FRUIT_TREES,...MIST_CROPS,...VOLCANIC_FRUITS,rice:{varieties:RICE_VARIETIES},basil:BASIL,potato:POTATO,olive:{varieties:{standard:OLIVE_CULTIVAR}}};
const unit = v => Number.isFinite(v) && v >= 0 && v <= 1;
const index = (n,length) => Number.isInteger(n) && n >= 0 && n < length;
const percent = n => Math.floor(n*100)+'%';
const moisture = n => unit(n) ? ' · 흙 수분 '+percent(n) : '';
const own = (table,key) => typeof key === 'string' && Object.hasOwn(table,key);
function growing(p, soil) {
  if (p.growth === 1) return '수확 가능';
  return '성장 '+percent(p.growth)+(unit(soil)&&soil<=SOIL_RULES.minGrowingMoisture?' · 물 필요':'');
}
function perennial(p, label='열매') {
  if (p.maturity < 1) return '포기 성장 '+percent(p.maturity);
  return p.ripeness === 1 ? '수확 가능' : label+' 성장 '+percent(p.ripeness);
}

/** Index only planted specimens in the stored observation. Opening the collection never advances a clock. */
export function activeCultivarSites(context, cropId, varietyId) {
  if (!context || !own(species,cropId) || !own(species[cropId].varieties,varietyId)) return [];
  const {farm}=context, sites=[];
  function extension(key, savedKey=key) {
    const s=context[key]??context.extensions?.[savedKey];
    return (key==='paddy'?readablePaddy(s):key==='windowBasil'&&s?.version===2?readableWindowBasil(s,farm):s?.version===1)&&!s.readOnly ? s : null;
  }
  const potYard=extension('potYard'), orchard=extension('orchard'), grafts=extension('grafts');
  const trays=extension('seedTrays'), hall=extension('conservatory'), runners=extension('runners','strawberryRunners');
  const cases=extension('travelPlants'), paddy=extension('paddy'), mist=extension('mistGarden'), island=extension('volcanicGarden');
  const cultivar=(p,key='cropId')=>p?.[key]===cropId && p.varietyId===varietyId;
  function add(kind,regionId,address,label,status,location,harvestable=false) {
    sites.push({id:[kind,regionId,...address].join('/'),kind,regionId,label,status,harvestable,...location});
  }
  const basil=extension('windowBasil'),potatoes=extension('potatoes');
  for (const regionId of Object.keys(REGIONS)) {
    if(cropId==='basil'){
      const win=basil?.gardens?.[regionId],station='cottage-basil';
      if(Array.isArray(win?.slots))for(const [slot,p] of win.slots.slice(0,BASIL.extensionPrice.length+1).entries()){
        if(!p||!Number.isInteger(p.shoot)||!unit(p.shoot/100)||!unit(p.waterMl/BASIL.potMl))continue;
        const status=p.shoot===100?'잎 수확 가능':'새잎 생장 '+p.shoot+'%'+(p.waterMl<=BASIL.dryMl?' · 물 필요':'');
        add('basil',regionId,[slot],'오두막 바질 창가 · '+(slot+1)+'번 토분',status,{slot,station},p.shoot===100);
      }
      const tank=win?.reservoir;
      if(tank?.plant){
        const g=tank.plant.shoot;
        const status=g===100?'수확 가능':'새잎 '+g+'%'+(tank.waterMl<=BASIL.hydro.minWaterMl?' · 물 보충':'')+(tank.feed===0?' · 양분 보충':'');
        add('basil',regionId,['jar'],'오두막 바질 창가 · 물재배 병',status,{slot:'jar',station},g===100);
      }
      const roots=win?.cutting?.rooted;
      if(Number.isInteger(roots)&&unit(roots/BASIL.rootSeconds)){
        const status=roots===BASIL.rootSeconds?'뿌리가 내려 옮겨 심기 가능':'뿌리내림 '+percent(roots/BASIL.rootSeconds);
        add('basil',regionId,['jar'],'오두막 바질 창가 · 물꽂이 병',status,{slot:'jar',station});
      }
    }
    const beds=farm?.version===1 ? farm.regions?.[regionId]?.beds : null;
    if (own(CROPS,cropId)) {
      for (let bed=0;bed<4;bed++) {
        const title=bedTitle(context.fieldSigns??context.extensions?.fieldSigns,regionId,bed);
        for (let cell=0;cell<6;cell++) {
          const p=beds?.[bed]?.[cell];
          if (cultivar(p)&&unit(p.growth))
            add('bed',regionId,[bed,cell],title+' · '+(cell+1)+'번 칸',growing(p,p.moisture),{bed,cell},p.growth===1);
        }
        const cup=runners?.gardens?.[regionId]?.[bed];
        if (cropId!=='strawberry'||cup?.varietyId!==varietyId||!unit(cup.roots)||!index(cup.anchorCell,6)) continue;
        const original=beds?.[bed]?.[cup.anchorCell];
        const rooting=cup.stage==='rooting'&&cup.motherCell===cup.anchorCell&&cultivar(original)&&original.growth>=RUNNER_MOTHER_GROWTH;
        if (rooting || (cup.stage==='rooted'&&cup.roots===1)) {
          const status=rooting?'뿌리내림 '+percent(cup.roots)+moisture(cup.moisture):'뿌리가 내려 분리 가능';
          add('runner',regionId,[bed,cup.anchorCell],title+' · '+(cup.anchorCell+1)+'번 칸 번식 화분',status,{bed,cell:cup.anchorCell});
        }
      }
      const pots=potYard?.gardens?.[regionId];
      if (Array.isArray(pots)) for (const p of pots.slice(0,3)) {
        if (!cultivar(p)||!index(p.id,3)||!unit(p.growth)||!Number.isFinite(p.x)||!Number.isFinite(p.z)) continue;
        add('pot',regionId,[p.id],'화분 마당 · '+(p.id+1)+'번 토분',growing(p,p.moisture),{potId:p.id},p.growth===1);
      }
      const tray=trays?.gardens?.[regionId];
      for (let slot=0;slot<3;slot++) {
        const p=tray?.cells?.[slot];
        if (!cultivar(p)||!unit(p.growth)) continue;
        const status='모종 성장 '+percent(p.growth)+(p.growth>=LIFT_TRAY_AT?' · 옮겨 심기 가능':'')+moisture(tray.moisture);
        add('tray',regionId,[slot],'오두막 육묘상자 · '+(slot+1)+'번 칸',status,{slot,station:'cottage-shelf'});
      }
      // The beds imitate three climates inside the highland building.
      const wing=regionId, wingBed=hall?.wings?.[wing];
      for (let slot=0;slot<2;slot++) {
        const p=wingBed?.plots?.[slot];
        if (!cultivar(p)||!unit(p.growth)) continue;
        const note=Number.isSafeInteger(p.recordedDay)&&p.recordedDay>0?' · '+p.recordedDay+'일째 기록':'';
        add('hall','highland',[wing,slot],'식물원 '+WINGS[wing].name+' · '+(slot+1)+'번 자리','전시 성장 '+percent(p.growth)+note,
          {wing,slot,station:'hall-'+wing});
      }
    }
    if (own(FRUIT_TREES,cropId)) for (let slot=0;slot<2;slot++) {
      const tree=orchard?.gardens?.[regionId]?.[slot], branch=grafts?.gardens?.[regionId]?.[slot];
      if (cultivar(tree,'fruitId') && unit(tree.maturity) && unit(tree.ripeness)) {
        add('tree',regionId,[slot],'과수원 '+(slot+1)+'번 · 원줄기',perennial(tree),{slot,station:'orchard'},tree.maturity===1&&tree.ripeness===1);
      }
      if (cultivar(branch,'fruitId') && unit(branch.union) && unit(branch.ripeness) &&
          tree?.fruitId===cropId && tree.maturity===1 && tree.varietyId!==varietyId) {
        const status=branch.union<1?'접가지 활착 '+percent(branch.union):branch.ripeness===1?'수확 가능':'열매 성장 '+percent(branch.ripeness);
        add('graft',regionId,[slot],'과수원 '+(slot+1)+'번 · 접가지',status,{slot,station:'orchard'},branch.union===1&&branch.ripeness===1);
      }
    }
    const box=cases?.cases?.[regionId], p=box?.plant;
    if (cultivar(p) && (own(MIST_CROPS,cropId)||own(VOLCANIC_FRUITS,cropId)) && unit(p.maturity) && unit(p.ripeness))
      add('case',regionId,[],'오두막 여행 식물 유리상자',perennial(p,own(MIST_CROPS,cropId)?'땅속줄기':'열매')+moisture(box.moisture),{station:'cottage-case'},p.maturity===1&&p.ripeness===1);
  }
  if(cropId==='carrot'){
    const field=extension('oxField');
    if(readableOxField(field,farm)&&field.owned)for(const [i,row] of oxFieldView(field).rows.entries()){
      if(row.crop?.varietyId!==varietyId)continue;
      const status=row.readyToHarvest?'당근 세 뿌리 수확 가능':'생장 '+row.progress+'% · 흙 수분 '+row.moisture+'%'+(row.moisture===0?' · 물 필요':'');
      add('garden-station','highland',['oxField',i],'공동 경작지 · '+(i+1)+'번 고랑',status,{station:'oxField',oxRow:i},row.readyToHarvest);
    }
  }
  if(cropId==='olive'){
    const terrace=extension('oliveTerrace');
    if(terrace?.owned&&Number.isSafeInteger(terrace.age)&&terrace.age>=0&&Number.isSafeInteger(farm?.elapsed)){
      const view=oliveView(terrace,farm);
      const status={rest:'새 꽃눈이 자라고 있어요',flowers:'꽃이 피었어요',green:'청과 수확 가능 · 가지에 두면 완숙',ripe:'완숙과 수확 가능'}[view.stage];
      add('garden-station','coast',[OLIVE_PLOT.id],OLIVE_PLOT.name,
        status+(view.dormant?' · 겨울 휴면':view.canWater?' · 물 주기 가능':''),{station:OLIVE_PLOT.id},view.stage==='green'||view.stage==='ripe');
    }
  }
  if(cropId==='potato'&&Array.isArray(potatoes?.plots))for(const [slot,site] of POTATO_PLOTS.entries()){
    if(potatoes.plots[slot]?.planted!==true)continue;
    const view=potatoView(potatoes,slot);
    if(!view.owned||view.locked||!unit(view.growth/100)||!unit(view.moisture/100))continue;
    const ripe=view.stage==='ripe',status=ripe?'감자 캐기 가능 · '+view.quantity+'알':
      '생장 '+view.growth+'%'+(view.dry?' · 물 필요':'')+(view.canHill?' · 북주기 가능':'');
    add('potato','meadow',[slot],site.name,status,{slot,station:site.id},ripe);
  }
  if (cropId==='rice') for (const [slot,site] of PADDY_PLOTS.entries()) {
    const p=paddy?.plots?.[slot];
    if (p?.varietyId===varietyId && unit(p.growth))
      add('rice','meadow',[slot],site.name,(p.growth===1?'벼 베기 가능':'성장 '+percent(p.growth))+(unit(p.water)?' · 수위 '+percent(p.water):''),{slot,station:site.id},p.growth===1);
  }
  if (mist?.visited && own(MIST_CROPS,cropId)) for (const [slot,site] of MIST_BEDS.entries()) {
    const p=mist.plots?.[slot];
    if (cultivar(p) && unit(p.growth))
      add('mist','mist',[slot],site.name,(p.growth===1?'수확 가능':'성장 '+percent(p.growth))+moisture(p.moisture),{slot,station:site.id},p.growth===1);
  }
  if (island?.visited && own(VOLCANIC_FRUITS,cropId)) for (const [slot,site] of ISLAND_PITS.entries()) {
    const p=island.plots?.[slot];
    if (cultivar(p,'fruitId') && unit(p.maturity) && unit(p.ripeness))
      add('island','island',[slot],site.name,perennial(p)+moisture(p.moisture),{slot,station:site.id},p.maturity===1&&p.ripeness===1);
  }
  return sites;
}
