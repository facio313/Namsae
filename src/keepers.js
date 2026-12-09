import {REGIONS,getConditions} from './farm.js';
import {findPath} from './navigation.js';
import {PLACES} from './fieldwork.js';

export const KEEPERS={
  meadow:{name:'단비',role:'숲 정원의 양봉가',english:'Danbi',habitat:'springNursery',special:'apiary',
    welcome:'벌이 풀꽃 사이로 다닐 때가 가장 좋아요. 오늘은 어떤 씨앗을 심었나요?',
    wet:'비가 그치면 벌이 돌아와요. 지금은 빗물통과 모종원을 살피고 있어요.'},
  coast:{name:'소라',role:'갯마을의 모종지기',english:'Sora',habitat:'tidePool',special:'tideLanding',
    welcome:'바닷바람 부는 밭에서는 흙부터 만져 봐요. 얼마나 말랐는지 금방 알 수 있지요.',
    wet:'비 오는 날엔 나루에 둔 씨앗 자루를 지붕 아래로 들여놓아요.'},
  highland:{name:'마루',role:'고원 정원의 묘목지기',english:'Maru',habitat:'alpineTerrace',special:'stoneGate',
    welcome:'산에서는 계절이 가지 끝에 먼저 보여요. 사과나무에 새 꽃이 피었는지 보셨나요?',
    wet:'찬바람이 불면 모종은 낮은 돌담 곁에서 쉬어 가요.'}
};
const minuteOfDay=c=>c.minuteExact??(c.hour*60+c.minute);
const stationLabels={home:'오두막 앞',beds:'재배상자 옆'};

export function keeperSpeech(farm){
  const id=farm.regionId,person=KEEPERS[id],c=getConditions(farm);
  const cells=farm.regions[id].beds.flat(),ready=cells.filter(s=>s.cropId&&s.growth===1).length;
  const dry=cells.filter(s=>s.cropId&&s.growth<1&&s.moisture<=.24).length;
  const greeting=c.weatherId==='rain'||c.weatherId==='snow'?person.wet:person.welcome;
  const advice=dry?'흙이 말라 성장을 쉬는 작물이 '+dry+'주 있어요. 물을 주면 다시 자라요.'
    :ready?'오늘 '+REGIONS[id].name+'에서 '+ready+'주가 수확을 기다려요.'
    :c.seasonId==='winter'?'겨울에는 작물이 천천히 자라요. 온실에 심었다면 지붕 아래 흙도 살펴보세요.'
    :'수첩에 적힌 수확 의뢰는 이곳에서 기른 작물로 마칠 수 있어요.';
  return {greeting,advice};
}

function station(mark,dx,dz,walkable){
  const candidates=[[dx,dz],[dx,-dz],[-dx,dz],[0,0],[-.8,.8],[.8,.8]];
  for(const [x,z] of candidates){
    const p={x:mark.x+x,z:mark.z+z};
    if(walkable(p.x,p.z))return p;
  }
  return mark;
}

// Each timetable resolves along navigable ground when the region is loaded.
// The same clock re-creates the keeper's location after a save or a day away.
export function createKeeperSchedule(regionId,landmarks,walkable){
  const person=KEEPERS[regionId],byId=id=>landmarks.find(p=>p.id===id);
  const home=station(byId('cottage'),-.95,.72,walkable);
  const beds=station({x:-.35,z:6.45},0,0,walkable);
  const site=station(byId(person.habitat),-.85,.42,walkable);
  const stations={home,beds,site};
  const paths=new Map();
  function path(a,b){
    const key=a+'/'+b;
    if(paths.has(key))return paths.get(key);
    const points=[stations[a],...findPath(stations[a],stations[b],walkable)];
    const lengths=[],total=points.slice(1).reduce((sum,p,i)=>{
      const length=Math.hypot(p.x-points[i].x,p.z-points[i].z);
      lengths.push(length);return sum+length;
    },0);
    const route={points,lengths,total};
    paths.set(key,route);return route;
  }
  function sample(c){
    const minute=minuteOfDay(c);
    const storm=c.weatherId==='rain'||c.weatherId==='snow';
    const afternoon=storm?'home':'site';
    const segments=[
      [365,'home','beds'],[610,'beds',afternoon],[980,afternoon,'beds'],[1110,'beds','home']
    ];
    if(minute<340||minute>=1240)return {...home,visible:false,place:'오두막에서 쉬는 중',angle:0,moving:false};
    let where='home',motion=null;
    for(const [start,from,to] of segments){
      if(minute<start)break;
      const route=path(from,to);
      const travelled=(minute-start)*.235;
      if(travelled<route.total){
        let along=travelled;
        for(const [i,length] of route.lengths.entries()){
          if(along<=length&&length>0){
            const a=route.points[i],b=route.points[i+1],ratio=along/length;
            motion={x:a.x+(b.x-a.x)*ratio,z:a.z+(b.z-a.z)*ratio,
              angle:Math.atan2(b.x-a.x,b.z-a.z),moving:true,visible:true,place:'이동 중'};
            break;
          }
          along-=length;
        }
        break;
      }
      where=to;
    }
    if(motion)return motion;
    return {...stations[where],angle:where==='beds'?Math.PI:where==='site'?-.75:.45,visible:true,moving:false,
      place:stationLabels[where]??PLACES[person.habitat].name};
  }
  return {sample,home};
}
