import {sampleLandscape} from './sound-acoustics.js';
import {createGardenSynth} from './sound-synthesis.js';
import {workSoundKind} from './sound-work.js';
import {trailSpec} from './trail-world-paths.js';

// Creating or configuring a garden stays silent. Only toggle(), called by the
// sound button, opens the device. The graph is reused on subsequent toggles.
export function gardenSound() {
  let ctx=null, synth=null, enabled=false, hidden=globalThis.document?.hidden??false;
  let volume=.65, epoch=0, transitions=Promise.resolve();
  let region='meadow', weather='clear', conditions={}, sample=null, nextSample=0;
  let trail=null,indoor=false,island=false,mistGarden=false;
  const wantsAudio=()=>enabled && !hidden;

  function setup(){
    const Context=globalThis.AudioContext || globalThis.webkitAudioContext;
    if(!Context)throw new Error('이 브라우저에서 소리 장치를 열 수 없어요.');
    ctx=new Context({latencyHint:'interactive'});
    try{synth=createGardenSynth(ctx);}
    catch(error){const failed=ctx;ctx=null;void failed.close().catch(()=>{});throw error;}
  }

  function settle(userGesture=false){
    const ticket=++epoch;
    nextSample=0;
    if(!ctx)return Promise.resolve();
    const device=ctx, graph=synth;
    // Ask for activation in the event handler itself, then serialize the final
    // state in case a second tap or a page-hide arrived while resume awaited.
    const activation=userGesture && wantsAudio() ? device.resume().then(()=>null,e=>e) : null;
    const change=async()=>{
      if(activation){const error=await activation;if(error && ticket===epoch)throw error;}
      if(ticket!==epoch || device!==ctx)return;
      if(wantsAudio()){
        if(device.state!=='running')await device.resume();
        if(ticket!==epoch)return;
        graph.reset(device.currentTime);
        graph.level(device.currentTime,volume);
      }else if(device.state==='running'){
        graph.level(device.currentTime,0);
        // Let the master fader settle before freezing the hardware clock.
        await new Promise(resolve=>setTimeout(resolve,96));
        if(ticket===epoch && !wantsAudio())await device.suspend();
      }
    };
    transitions=transitions.catch(()=>{}).then(change);
    return transitions;
  }

  return {
    get enabled(){return enabled;},
    async toggle(){
      enabled=!enabled;
      try{
        if(enabled && !ctx)setup();
        await settle(true);
        return enabled;
      }catch(error){enabled=false;throw error;}
    },
    environment(id,weatherId,nextConditions={},trailInfo=null,inCottage=false,onIsland=false,inMist=false){
      const nextTrail=!inMist&&!onIsland&&trailInfo?trailSpec(trailInfo.from,trailInfo.to):null;
      if(id!==region || nextTrail!==trail || indoor!==inCottage || island!==onIsland || mistGarden!==inMist){if(synth)synth.reset(ctx.currentTime);}
      region=id;weather=weatherId;conditions=nextConditions;trail=nextTrail;indoor=inCottage;island=onIsland;mistGarden=inMist;nextSample=0;
    },
    tick(time,listener,paddyPlots=null){
      if(!wantsAudio() || !ctx || ctx.state!=='running')return;
      const at=ctx.currentTime;
      if(!sample || at>=nextSample){
        const position=typeof listener==='function'?listener():listener;
        sample=sampleLandscape(region,weather,conditions,position,time,trail,indoor,paddyPlots,island,mistGarden);
        nextSample=at+.21;
      }
      synth.environment(at,sample);
    },
    footstep(surface,speed,pan,bridgeStyle,impact=1){
      if(!wantsAudio()||volume===0||ctx?.state!=='running')return;
      synth.step(ctx.currentTime,surface,speed,pan,bridgeStyle,impact);
    },
    action(action,field,stroke){
      if(!wantsAudio()||volume===0||ctx?.state!=='running')return;
      const kind=workSoundKind(action,field);
      if(kind)synth.action(kind,ctx.currentTime,stroke);
    },
    visibility(value){
      hidden=Boolean(value);
      if(ctx)void settle().catch(()=>{});
    },
    setVolume(value){
      if(Number.isFinite(value))volume=Math.max(0,Math.min(1,value));
      if(wantsAudio() && ctx?.state==='running')synth.level(ctx.currentTime,volume);
      return volume;
    },
    async dispose(){
      ++epoch;enabled=false;
      if(!ctx)return;
      const device=ctx,graph=synth;ctx=null;synth=null;sample=null;
      if(device.state==='running'){
        graph.level(device.currentTime,0);
        await new Promise(resolve=>setTimeout(resolve,96));
      }
      graph.dispose();
      if(device.state!=='closed')await device.close();
    },
  };
}
