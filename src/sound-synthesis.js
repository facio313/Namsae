import {createWorkSounds} from './sound-work.js';

// The same generator works in real time and in an OfflineAudioContext. All
// scheduling uses audio-clock seconds. Voices free their own nodes on ended.
function nextRandomBits(value) {
  value^=value<<13;value^=value>>>17;return value^(value<<5);
}

function noiseBuffer(ctx, seconds, warm, sequence) {
  let bits=sequence.value;
  const length=Math.ceil(ctx.sampleRate*seconds), blend=Math.ceil(ctx.sampleRate*.065);
  const buffer=ctx.createBuffer(2,length,ctx.sampleRate);
  for(let ch=0;ch<2;ch++){
    const wave=buffer.getChannelData(ch), tail=new Float32Array(blend);
    let pink=0, low=0;
    for(let i=0;i<length+blend;i++){
      bits=nextRandomBits(bits);
      const white=(bits>>>0)/2147483648-1;
      pink=.77*pink+.23*white;
      low=.967*low+.033*white;
      const value=warm ? (.19*white+.68*pink+.39*low)*1.5 : white*.84;
      if(i<length)wave[i]=value;else tail[i-length]=value;
    }
    // Crossfade the extrapolated tail into the head, including both channels.
    for(let i=0;i<blend;i++){
      const mix=i/(blend-1);
      wave[i]=tail[i]*(1-mix)+wave[i]*mix;
    }
  }
  sequence.value=bits;return buffer;
}

const smooth=(param,value,time,response)=>param.setTargetAtTime(value,time,response);

export function createGardenSynth(ctx, seed=Math.floor(Math.random()*0xffffffff)) {
  const sequence={value:seed>>>0||1};
  const warm=noiseBuffer(ctx,5.47,true,sequence), fine=noiseBuffer(ctx,6.13,false,sequence);
  const random=()=>{sequence.value=nextRandomBits(sequence.value);return (sequence.value>>>0)/4294967296;};
  const between=(a,b)=>a+(b-a)*random();
  const output=ctx.createGain(), bus=ctx.createGain(), cut=ctx.createBiquadFilter(), limiter=ctx.createDynamicsCompressor();
  output.gain.value=0;
  cut.type='highpass';cut.frequency.value=53;cut.Q.value=.6;
  limiter.threshold.value=-16;limiter.knee.value=9;limiter.ratio.value=4;
  limiter.attack.value=.005;limiter.release.value=.14;
  bus.connect(cut);cut.connect(limiter);limiter.connect(output);output.connect(ctx.destination);
  const voices=new Set();

  function liveBand(buffer, type, cutoff, q, rate, pan) {
    const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), amp=ctx.createGain(), stereo=ctx.createStereoPanner();
    source.buffer=buffer;source.loop=true;source.playbackRate.value=rate;
    filter.type=type;filter.frequency.value=cutoff;filter.Q.value=q;stereo.pan.value=pan;amp.gain.value=0;
    source.connect(filter);filter.connect(amp);amp.connect(stereo);stereo.connect(bus);
    source.start(0,random()*buffer.duration);
    return {source,filter,amp,stereo};
  }
  const wind=liveBand(warm,'lowpass',960,.54,.74,-.08);
  const surf=liveBand(warm,'lowpass',1200,.73,.9,.16);
  const stream=liveBand(fine,'bandpass',1630,.72,.76,.14);
  const shower=liveBand(fine,'highpass',1770,.6,.91,-.04);
  const sluice=liveBand(fine,'bandpass',1800,1.12,1.23,0);
  const wheelBus=ctx.createGain(),wheelStereo=ctx.createStereoPanner();
  wheelBus.gain.value=0;wheelBus.connect(wheelStereo);wheelStereo.connect(bus);
  const bands=[wind,surf,stream,shower,sluice];
  let fadeStart=0, fadeEnd=0, fadeFrom=0, fadeTo=0;

  function envelope(amp,t,length,attack,peak) {
    const a=Math.min(attack,length*.4);
    amp.gain.setValueAtTime(0,t);
    amp.gain.linearRampToValueAtTime(peak,t+a);
    amp.gain.exponentialRampToValueAtTime(Math.max(.000012,peak*.015),t+length*.88);
    amp.gain.linearRampToValueAtTime(0,t+length);
  }

  function schedule(source, chain, t, duration, offset) {
    const voice={source,nodes:[source,...chain]};
    voices.add(voice);
    source.onended=()=>{
      for(const n of voice.nodes)n.disconnect();
      voices.delete(voice);
    };
    if(offset===undefined)source.start(t);else source.start(t,offset);
    source.stop(t+duration+.008);
  }

  function note(t, from, to, length, peak, {type='sine',pan=0,attack=.012,crest,route=bus}={}) {
    const osc=ctx.createOscillator(), amp=ctx.createGain(), stereo=ctx.createStereoPanner();
    osc.type=type;osc.frequency.setValueAtTime(from,t);
    if(crest)osc.frequency.exponentialRampToValueAtTime(crest,t+length*.44);
    osc.frequency.exponentialRampToValueAtTime(to,t+length);
    envelope(amp,t,length,attack,peak);stereo.pan.value=pan;
    osc.connect(amp);amp.connect(stereo);stereo.connect(route);
    schedule(osc,[amp,stereo],t,length);
  }

  function rustle(t, length, peak, hz, {pan=0,attack=.009,q=.8,endHz=hz*.63,buffer=fine,route=bus}={}) {
    const source=ctx.createBufferSource(), filter=ctx.createBiquadFilter(), amp=ctx.createGain(), stereo=ctx.createStereoPanner();
    source.buffer=buffer;source.loop=true;source.playbackRate.value=between(.83,1.2);
    filter.type='bandpass';filter.Q.value=q;
    filter.frequency.setValueAtTime(hz,t);filter.frequency.exponentialRampToValueAtTime(endHz,t+length);
    envelope(amp,t,length,attack,peak);stereo.pan.value=pan;
    source.connect(filter);filter.connect(amp);amp.connect(stereo);stereo.connect(route);
    schedule(source,[filter,amp,stereo],t,length,random()*buffer.duration);
  }

  let nextCall=0,nextBubble=0,nextRain=0,nextAir=0,nextMix=-Infinity;
  let spatialWind=false;
  let nextWheel=0,spoke=0,paddyAudible=false;
  function silencePaddy(t) {
    for(const amp of [sluice.amp,wheelBus]){
      amp.gain.cancelScheduledValues(t);
      amp.gain.setValueAtTime(0,t);
    }
    nextWheel=t+.13;paddyAudible=false;
  }
  function wheelTurn(t) {
    // The paddle catches water, then the wet timber rolls against its axle.
    rustle(t,.32,.145,1580,{route:wheelBus,attack:.068,q:.76,endHz:780});
    rustle(t+.09,.24,.20,510,{route:wheelBus,attack:.039,q:1.08,endHz:242,buffer:warm});
    note(t+.11,between(126,139),83,.156,.135,{route:wheelBus,type:'triangle',attack:.014});
    if(spoke++%3===0)note(t+.225,248,170,.064,.036,{route:wheelBus,attack:.006});
  }
  function birds(t,env) {
    const pan=env.mistGarden?env.leafPan*.72+between(-.19,.19):between(-.64,.64);
    const gain=between(.035,.062)*(env.mist?.7:1);
    if(env.mistGarden){
      const pitch=between(1130,1530);
      note(t,pitch,pitch*1.18,.17,gain,{pan,crest:pitch*1.31,attack:.036});
      note(t+.235,pitch*1.38,pitch*.92,.24,gain*.76,{pan,crest:pitch*1.42,attack:.053});
      if(env.dawn>.45)note(t+.67,pitch*.87,pitch,.15,gain*.49,{pan:-pan*.6,attack:.035});
    }else if(env.region==='coast'){
      const f=between(800,1140);
      note(t,f,f*.81,.28,gain,{pan,attack:.041,crest:f*1.24});
      if(random()>.48)note(t+.34,f*1.16,f*.97,.19,gain*.74,{pan,attack:.026});
    }else{
      const f=env.region==='highland'?between(1540,2050):between(1730,2420);
      const forest=env.region==='meadow';
      note(t,f,f*1.12,.097,gain,{pan,attack:.019,crest:f*1.27});
      note(t+.14,f*1.18,f*.91,.15,gain*.88,{pan,attack:.017,crest:f*1.26});
      if(forest && random()>.29)note(t+.39,f*.98,f*1.16,.089,gain*.72,{pan,attack:.016});
      if(forest && random()>.61)note(t+.53,f*1.18,f*.87,.12,gain*.71,{pan});
    }
  }
  function crickets(t,env) {
    const pitch=env.mistGarden?between(2430,3370):between(3040,4350);
    const pan=env.mistGarden?env.leafPan*.8+between(-.16,.16):between(-.76,.76),n=env.region==='highland'?2:4;
    for(let i=0;i<n;i++){
      const at=t+i*.071;
      note(at,pitch,pitch*.97,.044,.021,{pan,attack:.007,crest:pitch*1.017});
      if(i%2===0)rustle(at,.047,.027,pitch*.91,{pan,q:3.8,attack:.008,endHz:pitch});
    }
  }
  function trailAir(t,env){
    if(env.reeds>.12){
      const pan=env.banksPan+between(-.20,.20),gain=env.reeds*(env.rain?.041:.072);
      rustle(t,between(.49,.90),gain,between(2300,3100),{pan,attack:.18,q:1.28,endHz:1450});
      if(env.dusk>.32 && env.insectActivity>.55 && !env.rain && random()>.40){
        // A paired, low wetland call carries beneath the evening crickets.
        const pitch=between(380,480),crest=pitch*1.22;
        note(t+.20,pitch,pitch*.62,.15,gain*.58,{crest,pan,attack:.036});
        note(t+.46,pitch*.91,pitch*.57,.12,gain*.39,{crest,pan,attack:.029});
      }
    }else if(env.pines>.18){
      const pan=env.windPan+between(-.22,.22);
      rustle(t,between(.86,1.34),env.pines*(env.snow?.052:.085),between(1180,1760),
        {pan,attack:.32,q:1.26,endHz:between(2080,2680),buffer:warm});
    }
  }
  function forestLeaves(t,env){
    if(env.canopy<.12)return;
    const pan=env.leafPan+between(-.10,.10);
    rustle(t,between(.40,.78),(.023+.052*env.canopy)*(env.rain?.70:1),between(1550,2350),
      {pan,attack:.15,buffer:warm,q:1.23,endHz:between(2250,3100)});
    if(env.rain||env.mist){
      const pitch=between(610,990);
      note(t+.47,pitch,pitch*.55,.083,.013+env.canopy*.02,{pan,attack:.005});
    }
  }
  function environment(t,env) {
    if(t>=nextMix){
      nextMix=t+.22;
      smooth(wind.amp.gain,env.wind,t,.46);smooth(wind.filter.frequency,env.windHz,t,.56);
      // The sheltered basin uses the low water band for the waterfall beneath the higher-pitched channel water.
      smooth(surf.amp.gain,env.fallsNoise??env.surf,t,.35);smooth(surf.filter.frequency,env.fallsHz??env.surfHz,t,.42);smooth(surf.stereo.pan,env.fallsPan??env.seaPan,t,.44);
      smooth(stream.amp.gain,env.stream,t,.29);smooth(stream.stereo.pan,env.brookPan,t,.34);
      smooth(shower.amp.gain,env.shower,t,.53);
      if(env.paddy){
        const p=env.paddy;
        smooth(sluice.amp.gain,p.sluice*.23,t,.12);
        smooth(sluice.stereo.pan,p.sluicePan,t,.13);
        smooth(sluice.filter.frequency,p.sluiceHz,t,.18);
        smooth(wheelBus.gain,p.wheel,t,.13);
        smooth(wheelStereo.pan,p.wheelPan,t,.13);
        paddyAudible=true;
      }else if(paddyAudible)silencePaddy(t);
      if(env.trail || env.island || env.mistGarden || spatialWind){
        smooth(wind.stereo.pan,env.windPan??-.08,t,.58);
        smooth(stream.filter.frequency,env.streamHz??1630,t,.42);
        spatialWind=Boolean(env.trail||env.island||env.mistGarden);
      }
    }
    if(env.paddy?.wheel>.018 && t>=nextWheel){
      wheelTurn(t);nextWheel=t+between(.77,.91);
    }
    if(t>=nextCall){
      if(env.rain || env.snow || env.indoor || env.island){nextCall=t+between(2.6,4.8);}
      else if(env.day>.58){
        birds(t,env);
        nextCall=t+between(4.1,10.6)*(env.region==='highland'?1.5:1)*(1-env.dawn*.25);
      }else if(env.day<.39 && env.insectActivity>.22){
        crickets(t,env);
        nextCall=t+between(1.8,4.1)*(env.region==='highland'?1.32:1)/env.insectActivity;
      }else nextCall=t+1.3;
    }
    if(t>=nextBubble){
      nextBubble=t+between(.37,.96);
      if(env.brook>.22){
        const pitch=between(460,1120);
        note(t,pitch,pitch*1.42,between(.034,.073),.009+env.brook*.019,{pan:env.brookPan+between(-.08,.08),attack:.006});
        if(random()>.6)note(t+.081,pitch*.76,pitch*1.05,.054,env.brook*.017,{pan:env.brookPan});
      }
    }
    if(t>=nextRain){
      nextRain=t+between(.41,1.22);
      if(env.rain)rustle(t,between(.036,.082),env.indoor?between(.010,.018):between(.021,.042),env.indoor?between(620,1080):between(1200,2900),{pan:between(-.7,.7),q:1.3,attack:.004});
    }
    if((env.trail || env.mistGarden) && t>=nextAir){
      nextAir=t+between(2.85,5.9);
      if(env.mistGarden)forestLeaves(t,env);
      else trailAir(t,env);
    }
  }

  function step(t,surface,speed,pan,bridgeStyle,impact=1) {
    if(surface==='water')return;
    const strength=Math.min(1.23,.75+speed*.076)*impact, jitter=between(.9,1.11);
    const f=(hz)=>hz*jitter;
    if(surface==='wood'){
      const rope=bridgeStyle==='rope',pier=bridgeStyle==='pier';
      note(t,f(rope?154:pier?163:192),f(rope?72:pier?81:89),rope?.139:.105,.115*strength,{type:'triangle',pan,attack:.005});
      note(t+.008,f(rope?338:pier?370:422),f(rope?196:pier?218:241),.069,.043*strength,{pan,attack:.004});
      rustle(t,.074,.093*strength,f(915),{pan,q:1.4,buffer:warm});
      if(rope && pan<0 && random()>.40){
        rustle(t+.034,.168,.064*strength,f(715),{pan,attack:.049,q:3.1,endHz:f(1070),buffer:warm});
      }
    }else if(surface==='stone'){
      note(t,f(450),f(262),.056,.087*strength,{type:'triangle',pan,attack:.005});
      rustle(t,.066,.17*strength,f(1640),{pan,attack:.0035});
      if(bridgeStyle==='arch')note(t+.047,f(308),f(242),.100,.027*strength,{pan:-pan,attack:.012});
    }else if(surface==='snow'){
      rustle(t,.17,.22*strength,f(1160),{pan,attack:.017,q:.7,endHz:580});
      rustle(t+.049,.085,.097*strength,f(2130),{pan,attack:.01,q:1.2});
    }else{
      const grass=surface==='grass', sand=surface==='sand';
      rustle(t,sand?.16:grass?.124:.088,(sand?.19:grass?.16:.18)*strength,f(grass?1940:sand?1430:740),{pan,attack:sand?.019:.012,q:sand?.55:.83});
      if(grass)rustle(t+.043,.086,.078*strength,f(3230),{pan,q:1.1,attack:.011});
      note(t,f(sand?107:138),f(72),.089,.064*strength,{pan,attack:.009});
    }
  }

  const action=createWorkSounds({note,rustle,warm,between});

  return {
    environment,step,action,
    level(t,volume){
      const target=.68*volume**1.18;
      if(target===fadeTo)return;
      const phase=fadeEnd>fadeStart ? Math.max(0,Math.min(1,(t-fadeStart)/(fadeEnd-fadeStart))) : 1;
      const held=fadeFrom+(fadeTo-fadeFrom)*phase;
      // Preserve a partially completed fade when the user toggles twice, and
      // reach an exact zero before suspend instead of freezing a nonzero tail.
      output.gain.cancelScheduledValues(t);
      if(t>fadeStart && t<fadeEnd)output.gain.linearRampToValueAtTime(held,t);
      else output.gain.setValueAtTime(held,t);
      fadeStart=t;fadeEnd=t+.075;fadeFrom=held;fadeTo=target;
      output.gain.linearRampToValueAtTime(target,fadeEnd);
    },
    reset(t){
      // On resumption start discrete calls after a short listening interval.
      nextMix=t;nextCall=t+between(.72,1.63);nextBubble=t+between(.2,.75);nextRain=t+.4;
      nextAir=t+.72;
      silencePaddy(t);
    },
    dispose(){
      for(const v of voices){
        v.source.onended=null;
        v.source.stop();
        for(const n of v.nodes)n.disconnect();
      }
      voices.clear();
      for(const b of bands){b.source.stop();for(const n of Object.values(b))n.disconnect();}
      wheelBus.disconnect();wheelStereo.disconnect();
      bus.disconnect();cut.disconnect();limiter.disconnect();output.disconnect();
    },
  };
}
