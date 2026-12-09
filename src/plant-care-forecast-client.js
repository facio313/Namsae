import {resolveCareSite} from './care-sites.js';
import {copyCareSimulation} from './plant-care-forecast.js';
import {forecastPlantCare,previewPlantCare} from './plant-care.js';

const cancelled=()=>({ok:false,message:'선택이 바뀌어 이전 예측을 닫았습니다.'});

// Object identity in a quote belongs to the live garden. Validate it here,
// then let the worker advance only its own copies of the same moment.
export function createCareForecastClient(makeWorker){
  let worker=null,job=null;
  function stop(){
    if(worker){worker.terminate();worker=null;}
  }
  function cancel(){
    stop();
    if(job){job.resolve(cancelled());job=null;}
  }
  function fallback(current){
    setTimeout(()=>{
      if(current!==job)return;
      const {world,selection,action,dose,options}=current.request;
      job=null;
      try{current.resolve(forecastPlantCare(world,selection,action,dose,options));}
      catch(error){current.reject(error);}
    },0);
  }
  async function forecast(ctx,selection,action,dose,{token,...options}={}){
    if(job)cancel();
    const quote=previewPlantCare(ctx,selection,action,dose,options);
    if(token!==undefined&&quote.token!==token)return {ok:false,message:'식물이나 선택이 달라졌습니다. 새 미리보기를 확인해 주세요.'};
    if(!quote.ok)return quote;
    const sites=selection.targets.map(a=>resolveCareSite(ctx,a));
    const request={world:copyCareSimulation(ctx,sites),selection:structuredClone(selection),action,dose,options:structuredClone(options)};
    return new Promise((resolve,reject)=>{
      const current=job={request,resolve,reject};
      try{
        worker??=makeWorker();
        worker.onmessage=event=>{if(job===current){job=null;resolve(event.data);}};
        worker.onerror=event=>{
          event.preventDefault?.();
          if(job===current){stop();fallback(current);}
        };
        worker.postMessage(request);
      }catch{stop();fallback(current);}
    });
  }
  return {forecast,cancel};
}
