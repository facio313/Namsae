import {DAY_SECONDS,START_SECONDS,getConditions} from './garden-weather.js';
import {YEAR_DAYS} from './seasons.js';
import {RAIN_BEDS} from './rain-garden-layout.js';

export const RAIN_GARDEN_PRICE=28;
export const RAIN_GARDEN_EXPANSION_PRICE=12;
export const RAIN_FLOWERS={
  iris:{name:'꽃창포',season:'summer',bloom:'여름',moisture:[420,1000]},
  daisy:{name:'구절초',season:'autumn',bloom:'가을',moisture:[170,690]}
};
const mature=1000,year=DAY_SECONDS*YEAR_DAYS;
const cutStemDays=3,regrowthAfterCut=600;
const climates=[
  {floor:130,ceiling:1000,weather:{clear:-2,cloudy:-1,mist:1,rain:8,snow:1}},
  {floor:45,ceiling:830,weather:{clear:-4,cloudy:-2,mist:0,rain:4,snow:1}},
  {floor:90,ceiling:915,weather:{clear:-3,cloudy:-2,mist:1,rain:6,snow:1}},
];
const unreadable=new WeakMap();
const count=n=>Number.isSafeInteger(n)&&n>=0;
const clock=n=>count(n)&&Number.isSafeInteger(n+START_SECONDS);
const known=id=>typeof id==='string'&&Object.hasOwn(RAIN_FLOWERS,id);
const reply=(ok,message)=>({ok,message});
const fresh=at=>({version:3,elapsed:at,owned:false,irises:0,revision:0,divisions:0,bench:null,carriedStem:null,vaseStem:null,
  beds:[{moisture:640,plant:null},{moisture:430,plant:null}]});
function validStem(stem,at,revision,bedCount){
  return stem===null||!!(stem&&known(stem.species)&&count(stem.bed)&&stem.bed<bedCount&&clock(stem.cutAt)&&stem.cutAt<=at&&
    count(stem.cutRevision)&&stem.cutRevision>0&&stem.cutRevision<=revision&&
    getConditions({elapsed:stem.cutAt},'meadow').seasonId===RAIN_FLOWERS[stem.species].season);
}
function validPress(raw,bedCount){
  if(raw.version!==4)return !Object.hasOwn(raw,'flowerPress');
  const press=raw.flowerPress,records=press?.specimens;
  if(!raw.owned||!records||typeof records!=='object'||Array.isArray(records)||!Object.keys(records).every(known))return false;
  const seen=new Set([raw.carriedStem?.cutRevision,raw.vaseStem?.cutRevision]);
  function entryIsValid(entry){
    const stem=entry?.stem,at=entry?.pressedAt;
    if(!stem||!validStem(stem,raw.elapsed,raw.revision,bedCount)||seen.has(stem.cutRevision)||
      !clock(at)||at<stem.cutAt||at>raw.elapsed||at-stem.cutAt>=cutStemDays*DAY_SECONDS||!clock(at+DAY_SECONDS))return false;
    seen.add(stem.cutRevision);return true;
  }
  for(const [id,entry] of Object.entries(records)){
    if(!entryIsValid(entry)||entry.stem.species!==id||!clock(entry.collectedAt)||
      entry.collectedAt<entry.pressedAt+DAY_SECONDS||entry.collectedAt>raw.elapsed)return false;
  }
  return press.active===null?Object.keys(records).length>0:entryIsValid(press.active)&&
    !Object.hasOwn(records,press.active.stem.species)&&!Object.hasOwn(press.active,'collectedAt');
}
function validPlant(plant,at){
  return plant===null||!!(plant&&known(plant.species)&&clock(plant.plantedAt)&&plant.plantedAt<=at&&
    count(plant.growth)&&plant.growth<=mature&&typeof plant.flowered==='boolean'&&(!plant.flowered||plant.growth===mature));
}
function noteSeasonOpening(state){
  if((state.elapsed+START_SECONDS)%DAY_SECONDS!==0)return;
  const {seasonId,seasonDay}=getConditions(state,'meadow');
  if(seasonDay!==1)return;
  for(const {plant} of state.beds){
    if(plant?.growth===mature&&RAIN_FLOWERS[plant.species].season===seasonId)plant.flowered=true;
  }
}
export function restoreRainGarden(raw,farm){
  const state=fresh(farm.elapsed);
  if(raw==null)return state;
  const legacy=raw.version===1,carried=legacy?null:raw.carriedStem,vase=legacy?null:raw.vaseStem;
  const bedCount=raw.beds?.length;
  const valid=(legacy||raw.version===2||raw.version===3||raw.version===4)&&clock(raw.elapsed)&&raw.elapsed<=farm.elapsed&&typeof raw.owned==='boolean'&&
    (bedCount===2||raw.version>=3&&raw.owned&&bedCount===3)&&validPress(raw,bedCount)&&
    validStem(carried,raw.elapsed,raw.revision,bedCount)&&validStem(vase,raw.elapsed,raw.revision,bedCount)&&
    (!carried||!vase||carried.cutRevision!==vase.cutRevision)&&
    count(raw.irises)&&count(raw.revision)&&count(raw.divisions)&&validPlant(raw.bench,raw.elapsed)&&
    Array.isArray(raw.beds)&&Array.from({length:bedCount},(_,i)=>i).every(i=>{
      const b=raw.beds[i],c=climates[i];
      return b&&count(b.moisture)&&b.moisture>=c.floor&&b.moisture<=c.ceiling&&validPlant(b.plant,raw.elapsed);
    })&&(raw.owned||(!raw.irises&&!raw.divisions&&!raw.bench&&!carried&&!vase&&raw.beds.every(b=>!b.plant)));
  if(!valid){unreadable.set(state,structuredClone(raw));return state;}
  Object.assign(state,structuredClone({...raw,version:raw.version===4?4:3,carriedStem:carried,vaseStem:vase}));
  noteSeasonOpening(state);advanceRainGarden(state,farm);return state;
}
export function serializeRainGarden(state){return unreadable.has(state)?structuredClone(unreadable.get(state)):state;}

export function cutStemView(stem,farm){
  if(!stem)return null;
  const {day,year,season,seasonDay}=getConditions({elapsed:stem.cutAt},'meadow');
  const remaining=Math.max(0,cutStemDays*DAY_SECONDS-(farm.elapsed-stem.cutAt));
  return {species:stem.species,name:RAIN_FLOWERS[stem.species].name,source:RAIN_BEDS[stem.bed].name,day,
    date:year+'년 차 '+season+' '+seasonDay+'일',status:remaining?'fresh':'wilted',hoursLeft:Math.ceil(remaining*24/DAY_SECONDS)};
}

export function pressedFlowerSpecimens(state){
  if(!state||unreadable.has(state)||state.version!==4||!validPress(state,state.beds?.length))return [];
  return Object.values(state.flowerPress.specimens).sort((a,b)=>a.collectedAt-b.collectedAt).map(({stem,pressedAt,collectedAt})=>{
    const {species,name,source,date,day}=cutStemView(stem,{elapsed:collectedAt});
    return {species,name,regionId:'meadow',bed:stem.bed,source,cutAt:stem.cutAt,day,date,pressedAt,collectedAt};
  });
}

export function flowerPressView(state,farm){
  const active=state.flowerPress?.active,held=cutStemView(state.carriedStem,farm);
  const remaining=active?Math.max(0,active.pressedAt+DAY_SECONDS-farm.elapsed):0;
  const reason=!held?'':state.flowerPress?.specimens?.[held.species]?'이 종의 첫 압화가 이미 표본첩에 있어요.':
    held.status==='wilted'?'시든 줄기는 누를 수 없어요.':active?'말림판에 다른 줄기가 들어 있어요.':'';
  return {canPress:!!held&&!reason,reason,active:active?{...cutStemView(active.stem,farm),
    ready:remaining===0,hoursLeft:Math.ceil(remaining*24/DAY_SECONDS)}:null};
}

export function workFlowerVase(state,farm,action,revision){
  if(farm.regionId!=='meadow'||unreadable.has(state)||!count(revision)||revision!==state.revision||!count(revision+1)||
    !clock(farm.elapsed)||farm.elapsed<state.elapsed)
    return reply(false,'이슬골 오두막 전시대의 화병을 다시 확인해 주세요.');
  if(action==='press'||action==='collect-press'){
    if(!state.owned||!validPress(state,state.beds.length))return reply(false,'기록된 말림판 상태를 확인해 주세요.');
    const view=flowerPressView(state,farm);
    if(action==='press'){
      if(!view.canPress||!clock(farm.elapsed+DAY_SECONDS))return reply(false,view.reason||'손에 든 싱싱한 꽃을 골라 주세요.');
      advanceRainGarden(state,farm);
      const stem=state.carriedStem;
      state.version=4;state.flowerPress??={active:null,specimens:{}};
      state.flowerPress.active={stem,pressedAt:farm.elapsed};state.carriedStem=null;state.revision++;
      return reply(true,RAIN_FLOWERS[stem.species].name+' 줄기를 종이 사이에 눌렀어요. 정원 시간 하루 뒤에 말림판을 열어 보세요.');
    }
    if(!view.active?.ready)return reply(false,'정원 시간 하루 동안 눌러 말린 뒤에 표본첩에 붙일 수 있어요.');
    advanceRainGarden(state,farm);
    const entry=state.flowerPress.active,id=entry.stem.species;
    state.flowerPress.specimens[id]={...entry,collectedAt:farm.elapsed};state.flowerPress.active=null;state.revision++;
    return reply(true,RAIN_FLOWERS[id].name+'의 첫 압화를 채집지와 함께 수확 표본첩에 붙였어요.');
  }
  if(action==='arrange'&&state.carriedStem){
    const previous=state.vaseStem,stem=state.carriedStem;
    state.vaseStem=stem;state.carriedStem=null;state.revision++;
    return reply(true,(previous?RAIN_FLOWERS[previous.species].name+' 줄기를 거두고 ':'')+RAIN_FLOWERS[stem.species].name+' 한 줄기를 화병에 꽂았어요.');
  }
  if(action==='clear'&&state.vaseStem){
    const name=RAIN_FLOWERS[state.vaseStem.species].name;
    state.vaseStem=null;state.revision++;return reply(true,name+' 줄기를 거두고 화병을 비웠어요.');
  }
  return reply(false,'손에 든 꽃이나 화병에 꽂힌 줄기를 확인해 주세요.');
}

function growBed(bed,index,span,weather,season){
  const {plant}=bed,climate=climates[index],rate=climate.weather[weather],flower=plant&&RAIN_FLOWERS[plant.species];
  if(!plant||plant.growth===mature||season==='winter'){
    bed.moisture=Math.max(climate.floor,Math.min(climate.ceiling,bed.moisture+span*rate));
  }else{
    // Integer end-of-second readings keep a long rest identical to many short visits.
    for(let t=0;t<span;t++){
      bed.moisture=Math.max(climate.floor,Math.min(climate.ceiling,bed.moisture+rate));
      const within=bed.moisture>=flower.moisture[0]&&bed.moisture<=flower.moisture[1];
      const lightGain=index===2?4:index===1||plant.species==='iris'?5:3;
      plant.growth=Math.min(mature,plant.growth+(within?lightGain:1));
    }
  }
  if(plant?.growth===mature&&flower.season===season)plant.flowered=true;
}

export function advanceRainGarden(state,farm){
  if(unreadable.has(state)||!clock(farm.elapsed)||farm.elapsed<=state.elapsed)return;
  if(!state.owned){state.elapsed=farm.elapsed;return;}
  while(state.elapsed<farm.elapsed){
    const left=farm.elapsed-state.elapsed;
    if(left>=2*year&&state.beds.every(b=>!b.plant||b.plant.flowered)){
      // A full year includes saturating rains for both shelves. Retain one
      // cycle so their final moisture also matches an uninterrupted clock.
      state.elapsed+=(Math.floor(left/year)-1)*year;continue;
    }
    const span=Math.min(left,DAY_SECONDS-(state.elapsed+START_SECONDS)%DAY_SECONDS);
    const {weatherId,seasonId}=getConditions(state,'meadow');
    for(const [index,bed] of state.beds.entries())growBed(bed,index,span,weatherId,seasonId);
    state.elapsed+=span;
    noteSeasonOpening(state);
  }
}

export function rainGardenView(state,farm){
  const {seasonId,season,weather}=getConditions(farm,'meadow');
  const locked=unreadable.has(state),expanded=state.beds.length===3;
  return {locked,expanded,extensionPrice:state.owned&&!expanded&&!locked?RAIN_GARDEN_EXPANSION_PRICE:null,season,weather,beds:state.beds.map((bed,i)=>{
    const {plant}=bed,flower=plant&&RAIN_FLOWERS[plant.species];
    const stage=!plant?'empty':seasonId==='winter'?'dormant':plant.growth<180?'sprout':plant.growth<680?'leaf':
      plant.growth===mature&&flower.season===seasonId?'bloom':flower.season===seasonId?'bud':'clump';
    return {...RAIN_BEDS[i],stage,plant,percent:Math.floor((plant?.growth??0)/10),moisture:Math.round(bed.moisture/10),
      canCut:stage==='bloom'&&!state.carriedStem,canDivide:!!plant?.flowered&&seasonId!=='winter',canWater:bed.moisture<=climates[i].ceiling-180};
  })};
}

export function workRainGarden(state,farm,borders,action,index,choice,revision){
  if(farm.regionId!=='meadow'||unreadable.has(state))return reply(false,'이슬골 빗물정원 기록을 확인해 주세요.');
  if(!count(revision)||state.revision!==revision||!count(revision+1))return reply(false,'화단이 달라졌어요. 현재 자리를 다시 확인해 주세요.');
  advanceRainGarden(state,farm);
  const stock=borders.seedlings,bed=Number.isInteger(index)?state.beds[index]:null;
  let message;
  if(action==='build'){
    if(state.owned||!count(farm.coins)||farm.coins<RAIN_GARDEN_PRICE||!count(stock.daisy)||!count(stock.daisy+1))return reply(false,'빗물정원 조성에 필요한 동전과 모종 수량을 확인해 주세요.');
    farm.coins-=RAIN_GARDEN_PRICE;state.owned=true;state.irises=1;stock.daisy++;
    message='물받이와 둑을 만들고 꽃창포와 구절초 모종을 한 포기씩 받았어요.';
  }else if(action==='expand'){
    if(!state.owned||state.beds.length!==2||!count(farm.coins)||farm.coins<RAIN_GARDEN_EXPANSION_PRICE)return reply(false,'두 자리를 조성한 뒤 반그늘 돌단을 넓힐 '+RAIN_GARDEN_EXPANSION_PRICE+'동전이 필요해요.');
    farm.coins-=RAIN_GARDEN_EXPANSION_PRICE;state.beds.push({moisture:520,plant:null});
    message='북쪽에 낮은 돌을 쌓고 흙을 채웠어요. 반그늘 돌단에 한 포기를 더 심을 수 있어요.';
  }else if(!state.owned||!bed)return reply(false,'먼저 정원을 조성하고 손볼 자리를 골라 주세요.');
  else if(action==='plant'){
    const species=choice;
    if(bed.plant||!known(species)||(species==='iris'?state.irises:stock.daisy)<1)return reply(false,'빈 자리와 심을 꽃모종이 필요해요.');
    if(species==='iris')state.irises--;else stock.daisy--;
    bed.plant={species,plantedAt:farm.elapsed,growth:0,flowered:false};
    message=RAIN_BEDS[index].name+'에 '+RAIN_FLOWERS[species].name+' 한 포기를 심었어요.';
  }else if(action==='move'){
    const target=choice===''||choice===undefined?1-index:/^[0-2]$/.test(choice)?Number(choice):-1;
    const other=state.beds[target];
    if(!bed.plant||!other||index===target)return reply(false,'옮길 포기와 다른 자리를 골라 주세요.');
    [bed.plant,other.plant]=[other.plant,bed.plant];
    message=bed.plant?'두 포기가 자리를 바꿨어요.':'포기를 뿌리째 '+RAIN_BEDS[target].name+'에 옮겼어요.';
  }else if(action==='lift'){
    if(!bed.plant||state.bench)return reply(false,'옮겨둘 포기와 비어 있는 대기 화분이 필요해요.');
    state.bench=bed.plant;bed.plant=null;message='포기를 뿌리째 대기 화분에 옮겼어요. 다시 심으면 이어서 자라요.';
  }else if(action==='replant'){
    if(!state.bench||bed.plant)return reply(false,'대기 화분의 포기를 심을 빈자리가 필요해요.');
    bed.plant=state.bench;state.bench=null;message='대기 화분의 포기를 다시 심었어요.';
  }else if(action==='water'){
    if(!rainGardenView(state,farm).beds[index].canWater)return reply(false,'흙에 아직 물기가 충분해요.');
    bed.moisture=Math.min(climates[index].ceiling,bed.moisture+320);message=RAIN_BEDS[index].name+'의 흙에 물을 주었어요.';
  }else if(action==='cut'){
    if(!rainGardenView(state,farm).beds[index].canCut)return reply(false,'빈손으로 꽃이 활짝 핀 포기를 골라 주세요.');
    state.carriedStem={species:bed.plant.species,bed:index,cutAt:farm.elapsed,cutRevision:revision+1};
    bed.plant.growth=regrowthAfterCut;bed.plant.flowered=false;
    message=RAIN_FLOWERS[bed.plant.species].name+' 한 줄기를 잘랐어요. 남은 포기는 다시 자라요. 이슬골 오두막 전시대의 화병에 꽂을 수 있어요.';
  }else if(action==='divide'||action==='divide-into'){
    if(!rainGardenView(state,farm).beds[index].canDivide||!count(state.divisions+1))return reply(false,'꽃이 한 번 핀 포기를 겨울이 지난 뒤 나눌 수 있어요.');
    const id=bed.plant.species;
    if(action==='divide-into'){
      const target=/^[0-2]$/.test(choice)?Number(choice):-1,other=state.beds[target];
      if(state.beds.length!==3||!other||other.plant)return reply(false,'확장한 정원에서 나눈 포기를 받을 빈자리를 골라 주세요.');
      bed.plant.growth=450;bed.plant.flowered=false;
      other.plant={species:id,plantedAt:farm.elapsed,growth:0,flowered:false};
      message=RAIN_FLOWERS[id].name+'의 바깥 포기를 갈라 '+RAIN_BEDS[target].name+'에 심었어요. 원래 자리에 남은 포기도 다시 자라요.';
    }else{
      if(!count((id==='iris'?state.irises:stock.daisy)+2))return reply(false,'모종을 더 보관할 자리가 없어요.');
      if(id==='iris')state.irises+=2;else stock.daisy+=2;
      bed.plant=null;
      message=RAIN_FLOWERS[id].name+' 뿌리를 나눠 모종 두 포기를 얻었어요. 빈자리에 다시 심을 수 있어요.';
    }
    state.divisions++;
  }else return reply(false,'할 일을 골라 주세요.');
  state.revision++;return reply(true,message);
}
