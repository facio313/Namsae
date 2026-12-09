import {pathDistance, trailWaterways} from './trail-world-paths.js';

const clamp=value=>Math.max(0,Math.min(1,value));
const near=(d,r)=>clamp(1-d/r)**1.45;
const waterways=new WeakMap();

// Distances here refer to the physical, canonical trail. Walking the reverse
// itinerary changes the camera heading, while the sea and the spring stay put.
export function trailLandscape(spec,x,z,pan,ambient,conditions,seconds) {
  let map=waterways.get(spec);
  if(!map){map=trailWaterways(spec);waterways.set(spec,map);}
  const {rain,mist,snow,pulse,gust}=ambient;
  const progress=map.progress(z), estuary=spec.id==='estuary', pass=spec.id==='pass';
  const upland=estuary?0:progress;
  const coast=estuary?progress:pass?0:1-progress;
  const forest=1-upland-coast;
  const season=conditions?.seasonId, winter=season==='winter', spring=season==='spring';
  const creek=map.creekZ(x), banks=Math.max(0,Math.abs(z-creek)-map.creekWidth(x));
  const river=near(banks,pass?18:14);
  const seaX=pass?x:map.shore(z);
  const shore=pass?Infinity:Math.abs(seaX-x);
  const sea=pass?0:near(shore,35);
  const seaPan=pass?0:pan(seaX-x,0);
  // Water spills from the ledge just east of the stone arch. The mix and
  // stereo image shift continuously from the falls to the nearest riverbank.
  const springX=spec.bridge.x+6.35, springZ=map.creekZ(springX);
  const falls=pass?near(Math.hypot(springX-x,springZ-z),19):0;
  const brook=river*(pass?.83:estuary?.55:.27);
  const bankPan=pan(0,creek-z),fallPan=pan(springX-x,springZ-z);
  const brookPan=(bankPan*brook+fallPan*falls*.82)/Math.max(.001,brook+falls*.82);
  const flow=winter?.64:spring?1.17:season==='summer'?.92:1;
  const reeds=estuary?near(banks,12)*(.83+.17*coast):0;
  const pines=upland*(pass?.82:1);
  const exposure=(.12*forest+.16*coast+.27*upland)+(spec.id==='headland'?.038:0);
  const bridgeStyle=map.onDeck(x,z)?spec.bridge.style:null;
  let surface;
  if(bridgeStyle)surface=bridgeStyle==='arch'?'stone':'wood';
  else if(snow)surface='snow';
  else if(shore<5)surface='sand';
  else surface=pathDistance(spec.route,x,z)<1.18?'earth':'grass';
  const birdRegion=spec.regions[progress<.5?0:1];
  return {
    ...ambient,region:birdRegion,trail:spec.id,bridgeStyle,surface,
    brook:clamp((brook+falls*.40)*flow),brookPan,sea,seaPan,
    reeds:reeds*(winter?.46:season==='autumn'?1.16:1),
    pines:pines*(winter?1.18:1),
    dusk:clamp(1-Math.abs(ambient.hour-18.4)/2.7),
    insectActivity:ambient.insectActivity*(winter?.12:1),
    wind:exposure*(.58+.61*gust)*(rain?1.17:mist?.70:snow?.82:1)*(winter?1.10:1),
    windHz:(590*forest+890*coast+1360*upland)*(1+.52*gust)*(snow?.68:1),
    windPan:pass?pan(0,-1)*.40:seaPan*.38,
    surf:pass?0:(.259*sea+.041*coast)*(estuary?.89:1.13)*(.33+.89*pulse),
    surfHz:650+(sea*.63+pulse*.37)*1710,
    stream:(brook*(.115+.012*Math.sin(seconds*1.06))+falls*.106)*flow,
    streamHz:pass?1420+falls*690:estuary?1130:1630,
    banksPan:pan(spec.bridge.x-x,creek-z),
  };
}
