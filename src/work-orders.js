import {CROPS,getWateringPlan} from './farm.js';

export const WORK_LABELS={plant:'심기',water:'물주기',harvest:'수확',inspect:'살펴보기'};

export function availableWork(cell,kind,farm,key){
  if(!cell)return false;
  if(kind==='plant')return !cell.cropId;
  if(kind==='water')return getWateringPlan(cell,farm,key).recommendedMl>0;
  if(kind==='harvest')return !!cell.cropId&&cell.growth===1;
  return kind==='inspect';
}

function targetsFor(b,cells,kind){
  if(!Array.isArray(cells))return [];
  const seen=new Set(),targets=[];
  for(const cell of cells){
    const coded=cell!==null&&typeof cell==='object';
    const c=coded?cell.c:cell;
    if(!Number.isInteger(c)||c<0||c>=6||seen.has(c))continue;
    const target={b,c};
    if(coded&&kind==='plant'){
      if(typeof cell.cropId!=='string'||typeof cell.varietyId!=='string'||
        !Object.hasOwn(CROPS,cell.cropId)||!Object.hasOwn(CROPS[cell.cropId].varieties,cell.varietyId))continue;
      target.cropId=cell.cropId;target.varietyId=cell.varietyId;
    }
    seen.add(c);targets.push(target);
  }
  return targets;
}

export function createWorkQueue({go,cancelPath,onUpdate,onEnd}){
  let active=null,delay=0,waiting=false;
  function report(){onUpdate(active?{done:active.done,total:active.targets.length,kind:active.kind}:null);}
  function finish(message){
    if(!active)return;
    active=null;waiting=false;delay=0;cancelPath();report();
    if(message)onEnd(message);
  }
  return {
    start(b,cells,kind){
      finish();
      if(![0,1,2,3].includes(b)||!Object.hasOwn(WORK_LABELS,kind))return false;
      const targets=targetsFor(b,cells,kind);
      if(!targets.length)return false;
      active={targets,kind,done:0};report();return true;
    },
    tick(dt){
      if(!active||waiting)return;
      delay-=dt;if(delay>0)return;
      const job=active,index=job.done;waiting=true;
      const arrived=result=>{
        if(active!==job||!waiting||job.done!==index)return;
        waiting=false;
        if(!result?.ok){finish(result?.message??'작업을 멈췄어요.');return;}
        job.done++;
        if(job.done===job.targets.length){finish(WORK_LABELS[job.kind]+' '+job.done+'칸을 마쳤어요.');return;}
        delay=.78;report();
      };
      if(!go(job.targets[index],arrived)&&active===job&&waiting)finish('선택한 칸에 다가갈 수 없어 작업을 멈췄어요.');
    },
    cancel(){finish();},
    get running(){return !!active;}
  };
}
