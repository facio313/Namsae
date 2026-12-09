import {advanceCoverCrops,coverBlocksPlanting,waterCoverCrop} from './cover-crops.js';
import {noteNativeWater} from './plant-care-state.js';
import {REGIONS, DAY_SECONDS, getConditions} from './farm.js';

export const SITES=[
  {id:'west',name:'서쪽 울타리',x:-7.6,z:3.5},
  {id:'east',name:'동쪽 풀밭',x:8.15,z:2.85},
  {id:'south',name:'남쪽 길가',x:2.2,z:7.9}
];
export const FIXTURES={
  barrel:{id:'barrel',name:'빗물통',english:'Rain barrel',price:12,icon:'droplets',description:'비가 35초 내리면 한 통이 찹니다. 두 통까지 모아 채소나 풋거름을 기르는 상자 한 곳에 물을 줄 수 있어요.'},
  bin:{id:'bin',name:'퇴비함',english:'Compost bin',price:15,icon:'leaf',description:'이 정원에서 수확한 작물의 잎과 줄기를 모읍니다. 세 번 수확할 때마다 퇴비 한 몫을 꺼내 재배상자에 쓸 수 있습니다.'},
  lamp:{id:'lamp',name:'정원등',english:'Garden lantern',price:7,icon:'sun',description:'해가 지면 자동으로 켜집니다. 어두운 길을 비추도록 원하는 자리와 방향을 고르세요.'}
};
const regions=Object.keys(REGIONS),ids=Object.keys(FIXTURES);
const finite=(v,lo,hi)=>Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):lo;
const empty=()=>({fixture:null,turn:0,rain:0,scraps:0});
export function restoreHomestead(raw){
  const sites={};
  for(const r of regions){
    sites[r]={};
    for(const {id} of SITES){
      const s=raw?.sites?.[r]?.[id];
      sites[r][id]=s&&ids.includes(s.fixture)?{
        fixture:s.fixture,turn:Math.floor(finite(s.turn,0,3)),rain:finite(s.rain,0,70),scraps:Math.floor(finite(s.scraps,0,9))
      }:empty();
    }
  }
  return {sites};
}
const result=(ok,message)=>({ok,message});
function siteAt(home,farm,id){return SITES.some(s=>s.id===id)?home.sites[farm.regionId][id]:null;}
export function installFixture(home,farm,siteId,kind){
  const site=siteAt(home,farm,siteId),f=FIXTURES[kind];
  if(!site||!ids.includes(kind))return result(false,'설비와 설치할 자리를 골라 주세요.');
  if(site.fixture)return result(false,'이미 설비가 있는 자리예요.');
  if(farm.coins<f.price)return result(false,'설치할 동전이 부족해요.');
  Object.assign(site,empty(),{fixture:kind});farm.coins-=f.price;
  return result(true,f.name+'을 놓았어요.');
}
export function turnFixture(home,farm,id){
  const site=siteAt(home,farm,id);if(!site?.fixture)return result(false,'설비가 없는 자리예요.');
  site.turn=(site.turn+1)%4;return result(true,'설비를 한 바퀴의 4분의 1만큼 돌렸어요.');
}
export function takeDownFixture(home,farm,id){
  const site=siteAt(home,farm,id);
  if(!site?.fixture)return result(false,'철거할 설비가 없어요.');
  const value=Math.floor(FIXTURES[site.fixture].price/2);
  farm.coins+=value;Object.assign(site,empty());
  return result(true,'설비를 정리하고 동전 '+value+'개를 회수했어요.');
}
export function recordGardenHarvest(home,region){
  // A harvest produces one portion. Fill the first bin that still has space.
  const sites=home?.sites?.[region];
  if(!sites)return '';
  const bins=Object.values(sites).filter(site=>site.fixture==='bin');
  const bin=bins.find(site=>site.scraps<9);
  if(!bin)return bins.length?' · 이 정원의 퇴비함이 가득 찼어요.':'';
  bin.scraps++;
  return ' · '+REGIONS[region].name+' 퇴비함에 잎·줄기 1몫 ('+bin.scraps+'/9)';
}
export function collectCompost(home,farm,field,siteId){
  const site=siteAt(home,farm,siteId);
  if(site?.fixture!=='bin'||site.scraps<3)return result(false,'수확 부산물 세 몫이 필요해요.');
  site.scraps-=3;field.supplies.compost++;return result(true,'완성된 퇴비 한 몫을 챙겼어요.');
}
export function irrigateBed(home,farm,siteId,bedIndex,cover){
  const s=siteAt(home,farm,siteId),bed=Number.isInteger(bedIndex)&&farm.regions[farm.regionId].beds[bedIndex];
  if(s?.fixture!=='barrel'||s.rain<35)return result(false,'물 한 통이 모이면 사용할 수 있어요.');
  if(!bed)return result(false,'물을 보낼 재배상자를 골라 주세요.');
  if(cover?.version===1&&!cover.readOnly){
    advanceCoverCrops(cover,farm);
    if(coverBlocksPlanting(cover,farm.regionId,bedIndex)){
      const watered=waterCoverCrop(cover,farm,bedIndex,undefined,'barrel');
      if(!watered.ok)return watered;
      s.rain-=35;return result(true,(bedIndex+1)+'번 풋거름 밭에 빗물 한 통을 보냈어요.');
    }
  }
  if(bed.every(c=>c.moisture>=.99))return result(false,'이미 흙이 충분히 젖어 있어요.');
  s.rain-=35;
  for(const [index,cell] of bed.entries()){
    if(farm.plantCare)noteNativeWater(farm,'bed/'+farm.regionId+'/'+bedIndex+'/'+index,cell.moisture,1);
    cell.moisture=1;
  }
  return result(true,(bedIndex+1)+'번 재배상자에 빗물을 보냈어요.');
}
/** Account for every region and split true elapsed game time at midnight. */
export function fillBarrels(home,fromElapsed,toElapsed){
  if(!Number.isSafeInteger(fromElapsed)||!Number.isSafeInteger(toElapsed)||toElapsed<=fromElapsed)return;
  for(const r of regions){
    const barrels=Object.values(home.sites[r]).filter(s=>s.fixture==='barrel'&&s.rain<70);
    if(!barrels.length)continue;
    // At most one complete eight-day weather cycle contains enough rain to fill them.
    let t=fromElapsed;
    const last=Math.min(toElapsed,t+DAY_SECONDS*8);
    while(t<last && barrels.some(s=>s.rain<70)){
      const c=getConditions({elapsed:t},r);
      const secondsInDay=Math.floor((c.hour*60+c.minute)*DAY_SECONDS/1440);
      const step=Math.min(last-t,DAY_SECONDS-secondsInDay);
      if(c.weatherId==='rain'||c.weatherId==='snow')for(const b of barrels)b.rain=Math.min(70,b.rain+step*(c.weatherId==='snow'?.5:1));
      t+=step;
    }
  }
}
