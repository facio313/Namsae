// The basalt island connects to the coast by boat; the wet forest connects to the meadow by stairs.
export const OUTDOOR_GATEWAYS={
  island:{name:'검은모래섬',home:'coast',exit:'isle-dock',entrance:'tideLanding'},
  mist:{name:'비안개숲',home:'meadow',exit:'mist-entry',entrance:'springNursery'},
};
const mainland=new Set(['meadow','coast','highland']);

export function worldJourneySteps(from,to){
  const source=Object.hasOwn(OUTDOOR_GATEWAYS,from)?OUTDOOR_GATEWAYS[from]:null;
  const destination=Object.hasOwn(OUTDOOR_GATEWAYS,to)?OUTDOOR_GATEWAYS[to]:null;
  if((!source&&!mainland.has(from))||from===to||(!destination&&!mainland.has(to)))return [];
  const origin=source?.home??from;
  const home=destination?.home??to;
  const steps=source?[{kind:'leave',site:from}]:[];
  if(origin!==home)steps.push({kind:'trail',from:origin,to:home});
  if(destination)steps.push({kind:'enter',site:to});
  return steps;
}

// Movement normally drops its arrival callback on manual input. Settle its pending
// journey promise too, including when the player starts another route immediately.
export function waitForWorldWalk(signal,start){
  if(signal.aborted)return Promise.resolve(false);
  return new Promise(resolve=>{
    const done=ok=>{signal.removeEventListener('abort',abort);resolve(ok&&!signal.aborted);};
    const abort=()=>done(false);
    signal.addEventListener('abort',abort,{once:true});
    if(!start(()=>done(true)))done(false);
  });
}

export function createWorldJourney({perform,stop,show}){
  let active=null;
  function cancel(){
    if(!active)return false;
    const prior=active;active=null;prior.abort();stop();show(null);return true;
  }
  async function follow(to,steps){
    if(!steps.length)return false;
    cancel();
    const task=new AbortController();active=task;show(to);
    try{
      for(const step of steps){
        if(task.signal.aborted||!await perform(step,task.signal))return false;
      }
      return !task.signal.aborted;
    }finally{
      if(active===task){active=null;show(null);}
    }
  }
  return {cancel,follow,start:(from,to)=>follow(to,worldJourneySteps(from,to)),get active(){return active!==null;}};
}
