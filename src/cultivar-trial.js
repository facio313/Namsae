import {CROPS,REGIONS} from './farm.js';
import {STAGES,stageOf} from './seed-archive.js';

export const TRIAL_PAGE_LIMIT=6;
const labels=['A','B'],endings=['harvest','lift','replaced','empty','archived'];
const careWaters={careWater:'water',careSprinkle:'sprinkle'};
const works=['water','harvest','lift','plant','transplant',...Object.keys(careWaters)];
const opaque=new WeakMap();
const count=n=>Number.isSafeInteger(n)&&n>=0;
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
const known=(table,key)=>typeof key==='string'&&Object.hasOwn(table,key);
const validSite=(id,b,c)=>known(REGIONS,id)&&count(b)&&b<4&&count(c)&&c<6;
const validPlant=cell=>known(CROPS,cell?.cropId)&&known(CROPS[cell.cropId].varieties,cell.varietyId)&&unit(cell.growth)&&unit(cell.moisture);
const same=(p,cell)=>p.cropId===cell?.cropId&&p.varietyId===cell.varietyId;
const reply=(ok,message,extra={})=>({ok,message,...extra});
const failed=()=>reply(false,'비교 기록이 바뀌었어요. 수첩을 다시 확인해 주세요.');
const allowed=(state,rev)=>!state.readOnly&&rev===state.revision&&count(state.revision+1);
const fresh=()=>({version:1,revision:0,slots:{A:null,B:null},pages:[]});

function readPlant(p,revision){
  if(!p||!count(p.id)||p.id<1||p.id>revision||!validSite(p.regionId,p.b,p.c)||!validPlant(p)||
    ![p.startAt,p.lastAt,p.waters,p.workRevision].every(count)||p.lastAt<p.startAt||p.waters>p.workRevision||
    ![p.startGrowth,p.startMoisture,p.minMoisture,p.maxMoisture].every(unit)||p.startGrowth>p.growth||
    p.minMoisture>Math.min(p.moisture,p.startMoisture)||p.maxMoisture<Math.max(p.moisture,p.startMoisture)||
    !Array.isArray(p.stages)||p.stages.length!==STAGES.length)return null;
  // Older pages recorded a count but no volume. Only sum doses we measured.
  const measuredWaters=p.measuredWaters??0,waterMl=p.waterMl??0;
  if(!count(measuredWaters)||measuredWaters>p.waters||!count(waterMl)||(!measuredWaters&&waterMl))return null;
  const initial=stageOf(p.startGrowth),last=stageOf(p.growth),stages=[];
  for(let stage=0;stage<STAGES.length;stage++){
    const s=p.stages[stage];
    if(stage<initial||stage>last){if(s!==null)return null;stages.push(null);continue;}
    if(!s||!count(s.to)||s.to<p.startAt||s.to>p.lastAt)return null;
    if(stage===initial?(s.from!==null||s.to!==p.startAt):(!count(s.from)||s.from<p.startAt||s.from>s.to||s.to<stages[stage-1].to))return null;
    stages.push({from:s.from,to:s.to});
  }
  let end=null;
  if(p.end!==null){
    const v=p.end;
    if(!v||!endings.includes(v.kind)||!count(v.from)||!count(v.to)||v.from<p.startAt||v.to<v.from||v.to<p.lastAt||
      (v.kind==='harvest'?(!count(v.quantity)||v.quantity<1):v.quantity!==null))return null;
    end={kind:v.kind,from:v.from,to:v.to,quantity:v.quantity};
  }
  const {id,regionId,b,c,cropId,varietyId,startAt,startGrowth,startMoisture,lastAt,growth,moisture,minMoisture,maxMoisture,waters,workRevision}=p;
  return {id,regionId,b,c,cropId,varietyId,startAt,startGrowth,startMoisture,lastAt,growth,moisture,minMoisture,maxMoisture,waters,measuredWaters,waterMl,workRevision,stages,end};
}

export function restoreCultivarTrial(raw,farm){
  const state=fresh();if(raw==null)return state;
  let bad=raw.version!==1||!count(raw.revision)||!raw.slots||!Array.isArray(raw.pages);
  if(!bad){
    state.revision=raw.revision;const ids=new Set();
    const read=p=>{
      const copy=readPlant(p,state.revision);
      if(!copy||ids.has(copy.id)||(farm&&(copy.end?.to??copy.lastAt)>farm.elapsed)){bad=true;return null;}
      ids.add(copy.id);return copy;
    };
    for(const key of labels)if(raw.slots[key]!==null)state.slots[key]=read(raw.slots[key]);
    const {A,B}=state.slots;
    if(A&&B&&!A.end&&!B.end&&A.regionId===B.regionId&&A.b===B.b&&A.c===B.c)bad=true;
    if(raw.pages.length>TRIAL_PAGE_LIMIT)bad=true;
    for(const page of raw.pages.slice(0,TRIAL_PAGE_LIMIT)){
      if(!count(page?.id)||page.id<1||page.id>state.revision||ids.has(page.id)||!count(page.archivedAt)||(farm&&page.archivedAt>farm.elapsed)){bad=true;continue;}
      ids.add(page.id);const a=read(page.slots?.A),b=read(page.slots?.B);
      if(!a?.end||!b?.end||a.end.to>page.archivedAt||b.end.to>page.archivedAt){bad=true;continue;}
      state.pages.push({id:page.id,archivedAt:page.archivedAt,slots:{A:a,B:b}});
    }
    state.pages.sort((a,b)=>b.id-a.id);
  }
  if(bad){Object.defineProperty(state,'readOnly',{value:true});opaque.set(state,structuredClone(raw));}
  else if(farm)observeTrial(state,farm);
  return state;
}
export function serializeCultivarTrial(state){return opaque.has(state)?structuredClone(opaque.get(state)):state;}

function finish(p,kind,from,to,quantity=null){p.end={kind,from,to,quantity};}
function observePlant(p,farm){
  const now=farm.elapsed;if(p.end||now<p.lastAt)return;
  const cell=farm.regions[p.regionId].beds[p.b][p.c];
  if(!validPlant(cell)||!same(p,cell)||cell.growth+1e-10<p.growth){
    finish(p,cell.cropId?'replaced':'empty',p.lastAt,now);return;
  }
  const lastStage=stageOf(p.growth),newStage=stageOf(cell.growth);
  for(let stage=lastStage+1;stage<=newStage;stage++)p.stages[stage]={from:p.lastAt,to:now};
  p.lastAt=now;p.growth=cell.growth;p.moisture=cell.moisture;
  p.minMoisture=Math.min(p.minMoisture,cell.moisture);p.maxMoisture=Math.max(p.maxMoisture,cell.moisture);
}

/** Sample the two actual cells at this clock, without inventing intervening observations. */
export function observeTrial(state,farm){
  if(state.readOnly||!count(farm.elapsed))return;
  for(const k of labels){const p=state.slots[k];if(p)observePlant(p,farm);}
}
export function registerTrialPlant(state,farm,key,b,c,revision,regionId=farm.regionId){
  if(!allowed(state,revision))return failed();
  if(!labels.includes(key)||regionId!==farm.regionId||!validSite(regionId,b,c))return reply(false,'지금 살펴보는 정원의 밭에서 포기를 골라 주세요.');
  if(state.slots[key])return reply(false,key+' 자리에 이미 기록이 있어요. 보관하거나 정리한 뒤 새로 등록해 주세요.');
  observeTrial(state,farm);
  const cell=farm.regions[regionId].beds[b][c];if(!validPlant(cell))return reply(false,'실제로 자라고 있는 포기를 골라 주세요.');
  if(labels.some(k=>{const p=state.slots[k];return p&&!p.end&&p.regionId===regionId&&p.b===b&&p.c===c;}))return reply(false,'이 포기는 이미 반대쪽 비교 자리에 등록되어 있어요.');
  const now=farm.elapsed,stages=STAGES.map(()=>null);stages[stageOf(cell.growth)]={from:null,to:now};
  const id=++state.revision;
  state.slots[key]={id,regionId,b,c,cropId:cell.cropId,varietyId:cell.varietyId,startAt:now,startGrowth:cell.growth,startMoisture:cell.moisture,
    lastAt:now,growth:cell.growth,moisture:cell.moisture,minMoisture:cell.moisture,maxMoisture:cell.moisture,waters:0,measuredWaters:0,waterMl:0,workRevision:0,stages,end:null};
  return reply(true,key+' 자리에 '+CROPS[cell.cropId].varieties[cell.varietyId].name+' 한 포기를 등록했어요.',{id});
}

/** Capture a specific living plant before a regular action can water, lift, or clear it. */
export function prepareTrialWork(state,farm,work){
  if(state.readOnly||!works.includes(work?.kind)||work.regionId!==farm.regionId||!validSite(work.regionId,work.b,work.c))return null;
  for(const key of labels){
    const p=state.slots[key];
    if(!p||p.end||p.regionId!==work.regionId||p.b!==work.b||p.c!==work.c)continue;
    observePlant(p,farm);if(p.end)return null;
    return {key,id:p.id,sequence:p.workRevision,kind:work.kind,elapsed:farm.elapsed,moisture:p.moisture,
      ...(Object.hasOwn(careWaters,work.kind)?{careRevision:farm.plantCare?.revision??0}:{})};
  }
  return null;
}

export function recordTrialWork(state,farm,token,receipt){
  if(!token||receipt?.ok!==true||state.readOnly||!labels.includes(token.key)||token.elapsed!==farm.elapsed)return false;
  const p=state.slots[token.key];
  if(!p||p.end||p.id!==token.id||p.regionId!==farm.regionId||p.workRevision!==token.sequence||!count(p.workRevision+1))return false;
  const cell=farm.regions[p.regionId].beds[p.b][p.c],now=farm.elapsed;
  if(token.kind==='water'||Object.hasOwn(careWaters,token.kind)){
    if(!same(p,cell)||!count(p.waters+1))return false;
    const site='bed/'+p.regionId+'/'+p.b+'/'+p.c;
    let ml;
    if(token.kind==='water'){
      if(receipt.key!==site||receipt.beforeMoisture!==token.moisture||receipt.afterMoisture!==cell.moisture||cell.moisture<=token.moisture)return false;
      ml=Math.round(receipt.appliedMl);
    }else{
      const event=farm.plantCare?.log.at(-1);
      if(!event||!(farm.plantCare.revision>token.careRevision)||event.at!==now||event.action!==careWaters[token.kind]||!event.targets.includes(site))return false;
      if(token.kind==='careWater'&&cell.moisture<=token.moisture)return false;
      ml=receipt.affectedTargets?.find(t=>t.key===site)?.appliedMl;
    }
    if(count(ml)&&count(p.waterMl+ml)){p.measuredWaters++;p.waterMl+=ml;}
    p.waters++;observePlant(p,farm);
  }else if(token.kind==='harvest'){
    if(cell.cropId!==null||cell.lastCropId!==p.cropId||!count(receipt.quantity)||receipt.quantity===0)return false;
    finish(p,'harvest',now,now,receipt.quantity);
  }else if(token.kind==='lift'){
    if(cell.cropId!==null)return false;
    finish(p,'lift',now,now);
  }else if(token.kind==='plant'||token.kind==='transplant'){
    if(!cell.cropId)return false;
    finish(p,'replaced',now,now);
  }else return false;
  p.workRevision++;return true;
}

export function clearTrialSlot(state,key,revision){
  if(!allowed(state,revision))return failed();
  if(!labels.includes(key)||!state.slots[key])return reply(false,'정리할 비교 자리를 골라 주세요.');
  state.slots[key]=null;state.revision++;return reply(true,key+' 자리의 관찰 기록을 정리했어요.');
}
export function archiveTrialPair(state,farm,revision){
  if(!allowed(state,revision))return failed();
  if(!state.slots.A||!state.slots.B)return reply(false,'A와 B 두 자리에 포기를 등록해 주세요.');
  if(state.pages.length>=TRIAL_PAGE_LIMIT)return reply(false,'비교장 여섯 장이 모두 찼어요. 비울 기록을 먼저 골라 주세요.');
  observeTrial(state,farm);
  for(const key of labels){const p=state.slots[key];if(!p.end)finish(p,'archived',farm.elapsed,farm.elapsed);}
  const id=++state.revision;state.pages.unshift({id,archivedAt:farm.elapsed,slots:state.slots});state.slots={A:null,B:null};
  return reply(true,'두 포기의 기록을 비교장 한 장에 보관했어요.',{id});
}
export function removeTrialPage(state,id,revision){
  if(!allowed(state,revision))return failed();
  const at=state.pages.findIndex(p=>p.id===id);if(at<0)return reply(false,'정리할 비교장을 골라 주세요.');
  state.pages.splice(at,1);state.revision++;return reply(true,'선택한 비교장 한 장을 정리했어요.');
}
