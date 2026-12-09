import {noteNativeWater} from './plant-care-state.js';
import {REGIONS,getWateringPlan} from './farm.js';
import {coverBlocksPlanting,coverWateringPlan,waterCoverRoots} from './cover-crops.js';
import {SITES} from './homestead.js';
import {ROOT_WATER_ML} from './watering-dose.js';

export const DRIP_PRICE=26;
export const DRIP_BRANCH_PRICE=18;
export const DRIP_INTERVAL=15;
// Six rain units fill one 6,000 mL planting spot.
const mlPerRain=ROOT_WATER_ML.bed/6;
const validBed=b=>Number.isInteger(b)&&b>=0&&b<4;
const knownSite=id=>SITES.some(s=>s.id===id);
const count=value=>Number.isSafeInteger(value)&&value>=0;
const result=(ok,message)=>({ok,message});

function restoreOutlet(saved,linked,elapsed){
  const stamp=linked&&count(saved.lastPulse)&&saved.lastPulse<=elapsed?saved.lastPulse:null;
  return {
    bed:linked?saved.bed:null,enabled:linked&&saved.enabled===true,
    lastCells:stamp!==null&&Array.isArray(saved.lastCells)?[...new Set(saved.lastCells.filter(c=>Number.isInteger(c)&&c>=0&&c<6))]:[],
    pulses:count(saved?.pulses)?saved.pulses:0,lastPulse:stamp,
    lastMl:stamp!==null&&count(saved.lastMl)&&saved.lastMl<=70*mlPerRain?saved.lastMl:null
  };
}

export function restoreIrrigation(raw,farm){
  const gardens={};
  for(const id of Object.keys(REGIONS)){
    const saved=raw?.gardens?.[id],owned=saved?.owned===true;
    const linked=Boolean(owned&&knownSite(saved.siteId)&&validBed(saved.bed));
    const branch=owned&&saved.branch?.owned===true?saved.branch:null;
    gardens[id]={
      owned,siteId:linked?saved.siteId:null,...restoreOutlet(owned?saved:null,linked,farm.elapsed),
      branch:branch?{owned:true,...restoreOutlet(branch,linked&&validBed(branch.bed)&&saved.bed!==branch.bed,farm.elapsed)}:null
    };
  }
  return {gardens};
}

function resetOutlet(line,bed,enabled){
  Object.assign(line,{bed,enabled,lastPulse:null,lastCells:[],lastMl:null});
}

export function connectDrip(irrigation,home,farm,siteId,bed,branch=false){
  const network=irrigation.gardens[farm.regionId],barrel=home.sites[farm.regionId]?.[siteId];
  if(!knownSite(siteId)||barrel?.fixture!=='barrel'||!validBed(bed))return result(false,'빗물통과 물을 보낼 재배상자를 골라 주세요.');
  if(branch&&network.siteId!==siteId)return result(false,'먼저 이 빗물통에 기본 점적관을 연결해 주세요.');
  const other=branch?network:network.branch;
  if(other?.bed===bed)return result(false,'다른 점적관에 연결된 상자예요. 다른 상자를 골라 주세요.');
  const outlet=branch?network.branch:network;
  if(network.siteId===siteId&&outlet?.bed===bed&&outlet.enabled)return result(false,'이미 이 상자에 물을 보내고 있어요.');
  if(!outlet?.owned){
    const price=branch?DRIP_BRANCH_PRICE:DRIP_PRICE;
    if(farm.coins<price)return result(false,(branch?'분기관':'점적관')+'을 설치할 동전이 부족해요.');
    farm.coins-=price;
    if(branch)network.branch={owned:true,pulses:0};
    else network.owned=true;
  }
  if(network.branch&&network.siteId!==siteId)resetOutlet(network.branch,network.branch.bed,network.branch.enabled);
  network.siteId=siteId;
  resetOutlet(branch?network.branch:network,bed,true);
  return result(true,(bed+1)+'번 상자에 '+(branch?'분기':'기본')+' 점적관을 연결했어요.');
}

export function pauseDrip(irrigation,farm,siteId,branch=false){
  const network=irrigation.gardens[farm.regionId],line=branch?network.branch:network;
  if(network.siteId!==siteId||!line?.enabled)return result(false,'이 밸브에서 흐르는 물이 없어요.');
  resetOutlet(line,line.bed,false);
  return result(true,(branch?'분기':'기본')+' 점적관의 밸브를 잠갔어요.');
}

export function activeDripBeds(network){
  if(!network?.siteId)return [];
  return [network,network.branch].filter(line=>line?.enabled).map(line=>line.bed);
}

function plantedStand(cover,region,bed){
  return cover?.version===1&&!cover.readOnly&&coverBlocksPlanting(cover,region,bed)?cover.gardens[region][bed]:null;
}

export function hasGrowingDripBed(irrigation,home,farm,cover){
  for(const [id,network] of Object.entries(irrigation.gardens)){
    if(!network.siteId||home.sites[id]?.[network.siteId]?.fixture!=='barrel')continue;
    for(const bed of activeDripBeds(network)){
      const stand=plantedStand(cover,id,bed);
      if(stand?stand.growth<1&&stand.revision<Number.MAX_SAFE_INTEGER:farm.regions[id].beds[bed]?.some(cell=>cell.cropId&&cell.growth<1))return true;
    }
  }
  return false;
}

function bedDemand(farm,cover,id,line){
  const bed=farm.regions[id].beds[line.bed],stand=plantedStand(cover,id,line.bed);
  const targets=[];
  if(stand){
    if(stand.growth<1&&stand.revision<Number.MAX_SAFE_INTEGER){
      const plan=coverWateringPlan(farm,id,stand);
      if(plan.recommendedMl)targets.push({plant:stand,plan});
    }
  }else{
    for(const [i,plant] of bed.entries()){
      if(!plant.cropId||plant.growth===1)continue;
      const key='bed/'+id+'/'+line.bed+'/'+i,plan=getWateringPlan(plant,farm,key);
      if(plan.recommendedMl)targets.push({i,key,plant,plan});
    }
  }
  const need=targets.reduce((sum,t)=>sum+t.plan.recommendedMl,0);
  return {line,stand,targets,need,cells:stand?bed.map((_,i)=>i):targets.map(t=>t.i)};
}

export function applyDrip(irrigation,home,farm,cover){
  for(const [id,network] of Object.entries(irrigation.gardens)){
    const barrel=home.sites[id]?.[network.siteId];
    if(barrel?.fixture!=='barrel'||barrel.rain<.0001)continue;
    const beds=[network,network.branch].filter(line=>line?.enabled&&line.lastPulse!==farm.elapsed)
      .map(line=>bedDemand(farm,cover,id,line)).filter(row=>row.need>0);
    const required=beds.reduce((sum,row)=>sum+row.need,0);
    if(!required)continue;
    // Plan against both beds before wetting either. Every root, including a
    // six-cell cover stand, receives the same fraction of its own shortfall.
    const supplied=Math.min(required,barrel.rain*mlPerRain),fraction=supplied/required;
    for(const row of beds){
      for(const {plant,plan,key} of row.targets){
        const before=plant.moisture,next=Math.min(1,before+plan.recommendedMl*fraction/plan.capacityMl);
        if(row.stand)waterCoverRoots(farm,id,plant,next,true);
        else{
          if(farm.plantCare)noteNativeWater(farm,key,before,next,{bottom:true});
          plant.moisture=next;
        }
      }
      const line=row.line;
      line.pulses=Math.min(Number.MAX_SAFE_INTEGER,line.pulses+1);
      line.lastPulse=farm.elapsed;line.lastCells=row.cells;line.lastMl=Math.round(row.need*fraction);
    }
    barrel.rain=Math.max(0,barrel.rain-supplied/mlPerRain);
  }
}

export function disconnectMissingDrip(irrigation,home){
  for(const [id,network] of Object.entries(irrigation.gardens)){
    if(network.siteId&&home.sites[id]?.[network.siteId]?.fixture!=='barrel'){
      network.siteId=null;resetOutlet(network,null,false);
      if(network.branch)resetOutlet(network.branch,null,false);
    }
  }
}
