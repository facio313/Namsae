import {coverApproachCell,coverPlantCount} from './cover-layout.js';

// All six vegetable cells have equal area. A cover stand's reservoir averages
// its individual tufts; the wooden number plate makes the row counts uneven.
const areas=new Map();
export function coverWaterShare(field,species){
  if(!field)return 0;
  const [,,bed,cell]=field.split('/'),key=bed+'/'+species;
  if(!areas.has(key)){
    const n=coverPlantCount(species),counts=Array(6).fill(0);
    for(let i=0;i<n;i++)counts[coverApproachCell(Number(bed),species,i)]++;
    areas.set(key,counts.map(k=>n/(6*k)));
  }
  return areas.get(key)[cell];
}

function addFlow(out,at,start,seconds,rate,weight,initial){
  if(!seconds||!rate||at>=start+seconds)return;
  if(at<start){out.next=Math.min(out.next,start);return;}
  const remaining=start+seconds-at;
  const pending=initial===undefined?rate*remaining:initial*remaining/seconds;
  out.rate+=rate*weight;out.pending+=pending*weight;
  out.duration=Math.max(out.duration,remaining);out.next=Math.min(out.next,start+seconds);
}
function sampleRecord(out,record,at,weight){
  if(!record)return;
  const f=record.surface;
  if(f?.duration)addFlow(out,at,f.at,f.duration,f.pending/f.duration,weight,f.pending);
  const pore=record.seepage;
  if(pore)for(const [seconds,rate] of pore.streams)addFlow(out,at,pore.at,seconds,rate,weight);
}
const dry=Object.freeze({rate:0,pending:0,duration:0,next:Infinity});
export function rootFlowAt(record,at,field,share=0){
  if(!record?.surface?.pending&&!record?.seepage&&!field?.surface?.pending&&!field?.seepage)return dry;
  const out={...dry};sampleRecord(out,record,at,1);
  if(share)sampleRecord(out,field,at,share);
  return out;
}
export function coverReservoirFlow(state,address,species,at){
  let pending=0,duration=0;
  if(state){
    for(const [kind,count] of [['bed',6],['cover',coverPlantCount(species)]]){
      const prefix=kind+'/'+address.regionId+'/'+address.bed+'/';
      for(let i=0;i<count;i++){
        const local=rootFlowAt(state.soils[prefix+i],at);
        pending+=local.pending/count;duration=Math.max(duration,local.duration);
      }
    }
  }
  return {sharedPending:pending*100,sharedDuration:duration};
}

// Keep different arrival times on the turned soil. A second sowing or turning
// cannot release the same water twice. A finished stream needs no new record.
export function mergeSeepage(previous,streams,at){
  const ends=new Map();
  function add(left,rate){if(left>0)ends.set(left,(ends.get(left)??0)+rate);}
  if(previous)for(const [seconds,rate] of previous.streams)add(previous.at+seconds-at,rate);
  for(const [seconds,rate] of streams)add(seconds,rate);
  return {at,streams:[...ends].sort((a,b)=>a[0]-b[0])};
}

export function validSeepage(value,elapsed){
  if(!value||!Object.hasOwn(value,'at')||!Object.hasOwn(value,'streams')||Object.keys(value).length!==2||
      !Number.isSafeInteger(value.at)||value.at<0||value.at>elapsed||
      !Array.isArray(value.streams)||!value.streams.length||value.streams.length>90)return false;
  let last=0;
  return value.streams.every(pair=>{
    if(!Array.isArray(pair)||pair.length!==2)return false;
    const [seconds,rate]=pair;
    if(!Number.isInteger(seconds)||seconds<=last||seconds>90||!Number.isFinite(rate)||rate<=0||rate>Number.MAX_SAFE_INTEGER)return false;
    last=seconds;return true;
  });
}
