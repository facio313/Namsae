import {CROPS,DAY_SECONDS,START_SECONDS,REGIONS,SEEDS_PER_PACKET,buySeeds,varietyAvailable} from './farm.js';
import {weatherForDay} from './garden-weather.js';
import {recordGardenHarvest} from './homestead.js';
import {receiveProduce,payoutNote} from './produce-payout.js';

export const OX_LAND_PRICE=36,OX_HIRE_PER_ROW=1;
export const OX_ROW_PLANTS=3,OX_HAND_STROKES=3,OX_PASS_SECONDS=7,OX_TURN_SECONDS=18;
const varieties=CROPS.carrot.varieties;
const preserved=new WeakMap();
const count=n=>Number.isSafeInteger(n)&&n>=0;
const clock=n=>count(n)&&count(n+START_SECONDS);
const rowIndex=n=>count(n)&&n<3;
const kind=id=>id==='standard'||id==='early';
const blank=()=>({prepared:false,worked:0,crop:null});
const fail=message=>({ok:false,message});
const success=(message,extra={})=>({ok:true,message,...extra});
const rowEnd=(job,i)=>job.startedAt+OX_PASS_SECONDS+i*(OX_PASS_SECONDS+OX_TURN_SECONDS);

function valid(s,farm){
  if(s?.version!==1||!clock(s.elapsed)||s.elapsed>farm.elapsed||typeof s.owned!=='boolean'||!count(s.revision)||
     !count(s.harvests?.standard)||!count(s.harvests?.early)||s.harvests.standard%3||s.harvests.early%3||
     !Array.isArray(s.rows)||s.rows.length!==3)return false;
  for(const row of s.rows){
    if(typeof row?.prepared!=='boolean'||!count(row.worked)||row.worked>OX_HAND_STROKES||row.prepared!==(row.worked===OX_HAND_STROKES))return false;
    const p=row.crop;
    if(p!==null&&(!kind(p?.varietyId)||!row.prepared||!count(p.growth)||p.growth>varieties[p.varietyId].growSeconds||
       !count(p.moisture)||p.moisture>100))return false;
  }
  if(!s.owned&&(s.job!==null||s.rows.some(r=>r.worked||r.crop)||s.harvests.standard||s.harvests.early))return false;
  if(s.job===null)return true;
  const j=s.job;
  if(j?.kind!=='hire'||!clock(j.startedAt)||j.startedAt>s.elapsed||!Array.isArray(j.rows)||
    (j.rows.length<2||j.rows.length>3)||
    !j.rows.every((id,i)=>rowIndex(id)&&(!i||id>j.rows[i-1]))||!clock(rowEnd(j,j.rows.length-1))||s.elapsed>=rowEnd(j,j.rows.length-1))return false;
  return j.rows.every((id,i)=>s.elapsed>=rowEnd(j,i)||!s.rows[id].prepared&&!s.rows[id].crop);
}

// The atlas and fieldbook read this snapshot without advancing its clock.
export function readableOxField(state,farm){
  return !!state&&!state.readOnly&&valid(state,farm??{elapsed:state.elapsed});
}

export function restoreOxField(raw,farm){
  const fresh={version:1,elapsed:farm.elapsed,owned:false,revision:0,rows:[blank(),blank(),blank()],job:null,harvests:{standard:0,early:0}};
  if(raw==null)return fresh;
  if(!valid(raw,farm)){
    Object.defineProperty(fresh,'readOnly',{value:true});preserved.set(fresh,structuredClone(raw));return fresh;
  }
  const state=structuredClone(raw);advanceOxField(state,farm);return state;
}
export const serializeOxField=state=>preserved.has(state)?structuredClone(preserved.get(state)):state;

function growCrops(state,until){
  const crops=state.rows.flatMap(r=>r.crop?[r.crop]:[]);
  let t=state.elapsed;
  while(t<until&&crops.some(p=>p.growth<varieties[p.varietyId].growSeconds)){
    const clock=t+START_SECONDS,day=1+Math.floor(clock/DAY_SECONDS);
    const span=Math.min(until-t,DAY_SECONDS-clock%DAY_SECONDS),wet=weatherForDay(REGIONS.highland,day)==='rain';
    for(const p of crops){
      const remaining=varieties[p.varietyId].growSeconds-p.growth;
      if(!remaining)continue;
      const used=wet?Math.min(remaining,span):Math.min(remaining,span,p.moisture);
      p.growth+=used;p.moisture=wet?Math.min(100,p.moisture+used):Math.max(0,p.moisture-used);
    }
    t+=span;
  }
}
export function advanceOxField(state,farm){
  if(state.readOnly||!clock(farm.elapsed)||farm.elapsed<=state.elapsed)return;
  growCrops(state,farm.elapsed);
  const job=state.job;
  if(job){
    job.rows.forEach((id,i)=>{
      const end=rowEnd(job,i);
      if(state.elapsed<end&&end<=farm.elapsed){state.rows[id].prepared=true;state.rows[id].worked=OX_HAND_STROKES;}
    });
    if(farm.elapsed>=rowEnd(job,job.rows.length-1))state.job=null;
  }
  state.elapsed=farm.elapsed;
}
export function oxJobView(state,at=state.elapsed){
  const j=state.job;if(!j)return null;
  const seconds=Math.max(0,at-j.startedAt),period=OX_PASS_SECONDS+OX_TURN_SECONDS;
  const index=Math.min(j.rows.length-1,Math.floor(seconds/period));
  const passed=seconds-index*period,passDuration=OX_PASS_SECONDS;
  const turning=passed>=passDuration&&index+1<j.rows.length;
  return {kind:j.kind,row:j.rows[index],next:turning?j.rows[index+1]:null,turning,
    fraction:Math.min(1,turning?(passed-passDuration)/OX_TURN_SECONDS:passed/passDuration),
    remaining:Math.max(0,rowEnd(j,j.rows.length-1)-at),done:j.rows.filter((_,i)=>at>=rowEnd(j,i)).length,
    targets:j.rows.slice(),refund:j.rows.filter((_,i)=>at<rowEnd(j,i)).length*OX_HIRE_PER_ROW};
}
export function oxFieldView(state){
  const job=oxJobView(state);
  const rows=state.rows.map((r,i)=>{
    const p=r.crop,progress=p?Math.floor(p.growth*100/varieties[p.varietyId].growSeconds):0;
    const queued=!!job&&job.targets.includes(i)&&state.elapsed<rowEnd(state.job,job.targets.indexOf(i));
    const stage=p?(progress===100?'ripe':'growing'):r.prepared?'prepared':queued?'working':'bare';
    return {crop:p&&{...p},worked:r.worked,stage,progress,moisture:p?.moisture??0,readyToHarvest:stage==='ripe',ready:stage==='prepared',queued};
  });
  const bare=rows.flatMap((r,i)=>r.stage==='bare'?[i]:[]);
  return {locked:state.readOnly===true,owned:state.owned,revision:state.revision,rows,job,bare,hirePrice:bare.length*OX_HIRE_PER_ROW};
}

export function workOxField(state,farm,basket,action,row,revision,varietyId,home){
  if(state.readOnly||farm.regionId!=='highland'||revision!==state.revision||!count(revision+1)||!clock(farm.elapsed))
    return fail('구름재 공동 경작지의 표찰을 다시 확인해 주세요.');
  advanceOxField(state,farm);
  const v=oxFieldView(state),slot=state.rows[row];
  const canPay=amount=>count(farm.coins)&&farm.coins>=amount;
  let result;
  if(action==='buy'){
    if(state.owned||!canPay(OX_LAND_PRICE))return fail('공동 경작지 세 고랑을 사려면 '+OX_LAND_PRICE+'동전이 필요해요.');
    state.owned=true;farm.coins-=OX_LAND_PRICE;result=success('구름재 세 고랑의 땅을 샀어요. 씨를 뿌릴 흙을 준비하세요.');
  }else if(!state.owned)return fail('먼저 이 경작지를 매입해 주세요.');
  else if(action==='hand'){
    if(!rowIndex(row)||!v.bare.includes(row))return fail('갈지 않은 빈 고랑을 골라 주세요.');
    slot.worked++;
    if(slot.worked===OX_HAND_STROKES)slot.prepared=true;
    result=success((row+1)+'번 고랑의 '+slot.worked+'번째 구간을 손으로 갈았어요.'+(slot.prepared?' 이제 당근을 심을 수 있어요.':''));
  }else if(action==='hire'){
    if(state.job)return fail('진행 중인 밭갈이가 있어요.');
    const targets=v.bare;
    if(targets.length<2)return fail('일소에 맡기려면 갈지 않은 빈 고랑이 두 줄 이상 필요해요.');
    if(!canPay(v.hirePrice))return fail('일소 작업 대금 '+v.hirePrice+'동전이 필요해요.');
    const job={kind:'hire',rows:targets,startedAt:farm.elapsed};
    if(!clock(rowEnd(job,targets.length-1)))return fail('정원 시계를 확인해 주세요.');
    farm.coins-=v.hirePrice;state.job=job;result=success('이웃 일소와 쟁기에 '+targets.length+'고랑을 맡겼어요.');
  }else if(action==='cancel'){
    if(!v.job)return fail('취소할 밭갈이가 없어요.');
    if(!count(farm.coins)||!count(farm.coins+v.job.refund))return fail('돌려받을 대금이 지갑에 들어갈 자리가 필요해요.');
    state.job=null;farm.coins+=v.job.refund;
    result=success('밭갈이를 멈췄어요. 다 간 고랑은 그대로예요.'+(v.job.refund?' 남은 '+v.job.refund+'동전을 돌려받았어요.':''));
  }else if(action==='seed-pack'){
    if(!count(farm.seeds?.carrot)||!count(farm.seeds.carrot+SEEDS_PER_PACKET)||!canPay(CROPS.carrot.price))return fail('당근 씨앗 수와 구입 대금을 확인해 주세요.');
    result=buySeeds(farm,'carrot');if(!result.ok)return result;
  }else{
    if(!rowIndex(row))return fail('세 고랑 중 한 곳을 골라 주세요.');
    const current=v.rows[row];
    if(action==='sow'){
      if(!current.ready||!kind(varietyId)||!varietyAvailable(farm,'carrot',varietyId)||
        !count(farm.seeds?.carrot)||farm.seeds.carrot<OX_ROW_PLANTS)return fail('밭갈이를 마친 빈 고랑과 당근 씨앗 세 알이 필요해요.');
      farm.seeds.carrot-=OX_ROW_PLANTS;slot.crop={varietyId,growth:0,moisture:28};
      result=success((row+1)+'번 고랑에 '+varieties[varietyId].name+' 씨앗 세 알을 뿌렸어요.');
    }else if(action==='water'){
      if(current.stage!=='growing'||slot.crop.moisture>=100)return fail('자라고 있는 당근의 마른 흙을 골라 주세요.');
      slot.crop.moisture=100;result=success((row+1)+'번 고랑의 흙에 물을 주었어요.');
    }else if(action==='harvest'){
      if(!current.readyToHarvest)return fail('세 뿌리가 다 자라면 당근을 캘 수 있어요.');
      const id=slot.crop.varietyId,n=OX_ROW_PLANTS;
      if(!count(state.harvests[id]+n)||!count(farm.seeds?.carrot)||!count(farm.seeds.carrot+n)||
        !count(farm.harvests?.carrot)||!count(farm.harvests.carrot+n))return fail('당근 수확과 씨앗 기록을 확인해 주세요.');
      const payout=receiveProduce(basket,farm,'carrot',id,n,varieties[id].value);
      if(!payout)return fail('당근을 받을 바구니와 지갑을 확인해 주세요.');
      state.harvests[id]+=n;farm.harvests.carrot+=n;farm.seeds.carrot+=n;
      state.rows[row]=blank();
      const scraps=recordGardenHarvest(home,farm.regionId);
      result=success(varieties[id].name+' 세 뿌리를 캤어요. 씨앗 +3'+payoutNote(payout)+scraps,payout);
    }else return fail('경작지에서 할 일을 다시 골라 주세요.');
  }
  state.revision++;return result;
}
