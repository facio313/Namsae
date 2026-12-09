import { DOCK, farmZone, onBridge, onDock, pathDistance, riverWidth, riverZ } from './world-terrain.js';
import {cottageStairSurface} from './cottage-steps.js';
import { HABITATS } from './world-habitats.js';
import { trailLandscape } from './sound-trails.js';
import { samplePaddy } from './sound-paddy.js';
import { islandLandscape } from './sound-island.js';
import { mistLandscape } from './sound-mist.js';

const stairs=Object.fromEntries(['meadow','coast','highland'].map(id=>[id,cottageStairSurface(id)]));
const clamp = x => Math.max(0, Math.min(1, x));
const near = (distance, radius) => clamp(1 - distance / radius) ** 1.4;
function daylight(hour) {
  return clamp((hour - 5.1) / 1.7) * clamp((19.8 - hour) / 1.9);
}

// Nearest audible water and foot surface use the same paths, bridges and
// habitat pools that appear in the world. Pan follows the camera's right axis.
export function sampleLandscape(region, weather, conditions, listener, seconds, trail=null, indoor=false, paddyPlots=null, island=false, inMist=false) {
  const x = Number.isFinite(listener?.x) ? listener.x : 0;
  const z = Number.isFinite(listener?.z) ? listener.z : 1.9;
  const yaw = Number.isFinite(listener?.yaw) ? listener.yaw : 0.55;
  const hour = Number.isFinite(conditions?.hour) ? conditions.hour + (conditions.minute || 0) / 60 : 10;
  const day = daylight(hour);
  const pan = (dx,dz) => (dx*Math.cos(yaw)-dz*Math.sin(yaw)) / Math.max(1, Math.hypot(dx,dz)) * .57;
  const rain = weather === 'rain', mist = weather === 'mist', snow = weather === 'snow';
  const pulse = (.5 + .5*Math.sin(seconds*.78 + .49*Math.sin(seconds*.19))) ** 1.85;
  const gust = .5 + .31*Math.sin(seconds*.34) + .19*Math.sin(seconds*.77 + 1.2);
  const ambient = {hour,day,rain,mist,snow,dawn:clamp(1-Math.abs(hour-7.5)/3.3),
    insectActivity:snow ? 0 : clamp(((conditions?.temperature ?? 19)-6)/10),shower:rain?.135+.038*gust:0};
  if(inMist)return mistLandscape(x,z,pan,{...ambient,gust},seconds);
  if(island)return islandLandscape(x,z,pan,{...ambient,gust},seconds);
  if(indoor){
    const window=near(Math.hypot(x-1.5,z+3.2),9),coastal=region==='coast';
    return {...ambient,region,indoor:true,surface:'wood',brook:0,stream:0,brookPan:0,
      wind:(.017+.018*window)*(.8+gust*.25),windHz:285+210*window,
      surf:coastal?.025*window*(.4+pulse):0,surfHz:400,seaPan:pan(1.5-x,-3.2-z),
      shower:rain?.032+.027*window:0};
  }
  if(trail)return trailLandscape(trail,x,z,pan,{...ambient,pulse,gust},conditions,seconds);
  const river = riverZ(x);
  const shore = Math.max(0, Math.abs(z-river) - riverWidth(x));
  const site = HABITATS[region];
  let brook = near(shore, 13), brookPan = pan(0,river-z);
  if (site?.pool && region === 'meadow') {
    const dx=site.cx+site.pool.x-x, dz=site.cz+site.pool.z-z;
    const spring=near(Math.hypot(dx,dz),10);
    if(spring>brook){brook=spring;brookPan=pan(dx,dz);}
  }
  const cove = region === 'coast' ? near(Math.hypot(x-site.cx,z-site.cz),11) : 0;
  const sea = region === 'coast' ? Math.max(near(Math.max(0,z-DOCK.z),22), cove) : 0;
  const high = region === 'highland';
  const baseWind = high ? .23 : region === 'coast' ? .17 : .12;
  let surface;
  const bridge=onBridge(x,z);
  if(bridge)surface=region==='coast'?'wood':'stone';
  else if(stairs[region]?.(x,z)!=null)surface='stone';
  else if(region==='coast' && onDock(x,z))surface='wood';
  else if(region==='coast' && sea>.61)surface='sand';
  else if(high && site && Math.hypot(x-site.cx,z-site.cz)<4.7)surface='stone';
  else if(farmZone(x,z) || pathDistance(x,z,region)<1.23)surface='earth';
  else surface='grass';
  if(snow && (surface==='grass'||surface==='earth')) surface='snow';
  return {
    ...ambient,region,surface,bridgeStyle:bridge&&surface==='stone'?'arch':undefined,brook,brookPan,sea,
    paddy:region==='meadow'?samplePaddy(x,z,pan,paddyPlots):null,
    seaPan:pan(0,DOCK.z-z),
    wind:baseWind*(.6+gust*.57)*(rain?1.15:mist?.68:snow?.74:1),
    windHz:(high?1150:region==='coast'?850:610)*(1+gust*.6)*(snow?.63:weather==='cloudy'?.86:1),
    surf:region==='coast'?(.053+sea*.32)*(.31+.87*pulse):0,
    surfHz:510+(sea*.6+pulse*.4)*1900,
    stream:brook*(.122+.018*Math.sin(seconds*1.12)),
  };
}
