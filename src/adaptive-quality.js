// All intervals are measured between real foreground frames, in seconds.
const warmupSeconds=2.4;
const windowSeconds=.60;
const pressureSeconds=4.8;
const headroomSeconds=20.4;
const slowFrame=1/27.5;
const fastFrame=1/50;

// Keep the fraction of a display tick that overshot a deadline. Movement
// receives only the real time since the last draw, never this scheduling carry.
export function createFramePacer(){
  let elapsed=0,phase=0,lastRate=0;
  return (dt,rate,force=false)=>{
    if(rate!==lastRate){phase=0;lastRate=rate;}
    elapsed+=dt;phase+=dt;
    if(rate&&!force){
      const period=1/rate;
      // WebKit can report foreground frame timestamps in whole milliseconds.
      const periods=Math.floor((phase+.00075)/period);
      if(!periods)return null;
      phase-=periods*period;
    }else phase=0;
    const actual=elapsed;elapsed=0;return actual;
  };
}

export function createAdaptiveQuality(){
  let ratios=[1],level=0,lightScenery=false;
  let state=Object.freeze({pixelRatio:1,lightScenery:false});
  let warmup,span,frames,slowTime,fastTime,pressure,headroom,previousHeavy;

  function clearWindow(){span=0;frames=0;slowTime=0;fastTime=0;}
  function restartSampling(){
    warmup=warmupSeconds;pressure=0;headroom=0;previousHeavy=false;clearWindow();
  }
  function publish(){
    state=Object.freeze({pixelRatio:ratios[level],lightScenery});
    return state;
  }
  function reset(baseRatio=1){
    const base=Number.isFinite(baseRatio)&&baseRatio>0?baseRatio:1,floor=Math.min(base,.75);
    ratios=[base];
    for(const factor of [.85,.71,.60]){
      const ratio=Math.max(floor,base*factor);
      if(ratio<ratios.at(-1))ratios.push(ratio);
    }
    level=0;lightScenery=false;restartSampling();return publish();
  }
  function sample(seconds){
    if(!Number.isFinite(seconds)||seconds<=0){restartSampling();return null;}
    // Ignore an isolated pause. Consecutive costly foreground frames are real
    // pressure, even when each one exceeds the old interruption threshold.
    if(seconds>=.35&&!previousHeavy){restartSampling();previousHeavy=true;return null;}
    previousHeavy=seconds>=.1;
    seconds=Math.min(seconds,.35);
    if(warmup>0){warmup=Math.max(0,warmup-seconds);return null;}
    span+=seconds;frames++;
    if(seconds>slowFrame)slowTime+=seconds;
    if(seconds<=fastFrame+1e-10)fastTime+=seconds;
    if(span+1e-9<windowSeconds)return null;
    // A single long frame changes the mean. Require the long frames to also
    // occupy the majority of this interval before accumulating pressure.
    const slow=span/frames>slowFrame&&slowTime/span>.55;
    const fast=span/frames<=fastFrame+1e-10&&fastTime/span>=.80;
    pressure=slow?pressure+span:0;
    headroom=fast?headroom+span:0;
    clearWindow();
    if(pressure+1e-9>=pressureSeconds){
      pressure=0;
      if(level<ratios.length-1)level++;
      else if(!lightScenery)lightScenery=true;
      else return null;
      return publish();
    }
    if(headroom+1e-9>=headroomSeconds){
      headroom=0;
      if(lightScenery)lightScenery=false;
      else if(level>0)level--;
      else return null;
      return publish();
    }
    return null;
  }
  restartSampling();
  return {reset,sample,get state(){return state;}};
}
