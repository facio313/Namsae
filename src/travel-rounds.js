import {REGIONS} from './farm.js';
import {ISLAND_PITS,ISLAND_NAME} from './island-layout.js';
import {MIST_BEDS} from './mist-layout.js';
import {getMistPlots,MIST_CROPS} from './mist-garden.js';
import {getVolcanicPlots,VOLCANIC_FRUITS,VOLCANIC_WATER} from './volcanic-garden.js';
import {caseWateringPlan,getTravelCase,TRAVEL_CROPS} from './travel-plants.js';

export const OUTDOOR_GARDENS={mist:'비안개숲',island:ISLAND_NAME};
const percent=n=>Math.round(n*100)+'%';

export function travelRoundJobs({farm,mistGarden,volcanicGarden,travelPlants},filter){
  const jobs=[];
  function add(place,station,title,detail,button){
    jobs.push({id:place+'/'+station,place,station,title,detail,button});
  }
  if(travelPlants&&!travelPlants.readOnly){
    for(const region of Object.keys(REGIONS)){
      const box=getTravelCase(travelPlants,farm,region),p=box.plant,held=travelPlants.hand;
      if(!p){
        if(filter==='tray'&&held)add(region,'cottage-case','빈 오두막 유리상자',TRAVEL_CROPS[held.cropId].varieties[held.varietyId].name+' 한 포기를 들고 있어요.','오두막으로 걷기');
        continue;
      }
      const crop=TRAVEL_CROPS[p.cropId],name=crop.varieties[p.varietyId].name;
      const dose=filter==='water'&&box.stage!=='ripe'?caseWateringPlan(farm,region,box).recommendedMl:0;
      const detail=filter==='harvest'&&box.stage==='ripe'?name+' · 수확 '+box.quantity+'개':
        dose?name+' · 흙 수분 '+percent(box.moisture)+' · 권장 '+dose.toLocaleString('ko-KR')+' mL':null;
      if(detail)add(region,'cottage-case','오두막 유리상자',detail,'오두막으로 걷기');
    }
  }
  if(filter==='tray')return jobs;
  if(mistGarden?.visited&&!mistGarden.readOnly){
    const plots=getMistPlots(mistGarden,farm),growing=plots.filter(p=>p.cropId&&!p.canHarvest);
    if(filter==='harvest'){
      for(const p of plots.filter(p=>p.canHarvest)){
        const b=MIST_BEDS[p.index],v=MIST_CROPS[p.cropId].varieties[p.varietyId];
        add('mist',b.id,b.name,v.name+' · 수확 '+p.quantity+'개','숲 두둑으로 걷기');
      }
    }else if(filter==='water'){
      // One gate serves the three beds. Opening it protects flooded ginger even in mixed plantings.
      const flooded=growing.filter(p=>p.cropId==='ginger'&&(p.waterlogging>=.35||p.moisture>=.89));
      const dry=growing.filter(p=>p.cropId==='taro'&&p.moisture<=.35);
      if(flooded.length&&mistGarden.drain==='hold'){
        add('mist','mist-drain','돌물꼬',MIST_BEDS[flooded[0].index].name+' 생강 뿌리에 물이 고였어요. 수문을 열어 물을 빼 주세요.','숲 수문으로 걷기');
      }else if(!flooded.length&&dry.length&&mistGarden.drain==='soft-drain'){
        add('mist','mist-drain','돌물꼬',MIST_BEDS[dry[0].index].name+' 토란 흙 수분 '+percent(dry[0].moisture)+' · 수문을 닫아 물기를 지킬 수 있어요.','숲 수문으로 걷기');
      }
    }
  }
  if(volcanicGarden?.visited){
    const plots=getVolcanicPlots(volcanicGarden,farm);
    let needsDew=false;
    plots.forEach((p,i)=>{
      if(!p.fruitId)return;
      const b=ISLAND_PITS[i],v=VOLCANIC_FRUITS[p.fruitId].varieties[p.varietyId];
      if(filter==='harvest'&&p.canHarvest)add('island',b.id,b.name,v.name+' · 수확 '+p.quantity+'개','배 타고 돌담밭으로');
      if(filter==='water'&&!p.canHarvest&&p.moisture<VOLCANIC_WATER.irrigation){
        if(p.canWater)add('island',b.id,b.name,v.name+' · 흙 수분 '+percent(p.moisture)+' · 물통 '+volcanicGarden.tank+'바가지','배 타고 돌담밭으로');
        else needsDew=true;
      }
    });
    if(needsDew&&volcanicGarden.dew+1e-10>=1)add('island','isle-net','안개 그물','물통이 비었어요. 그물에 맺힌 물 '+Math.floor(volcanicGarden.dew+1e-10)+'바가지를 받을 수 있어요.','배 타고 그물로');
  }
  return jobs;
}
