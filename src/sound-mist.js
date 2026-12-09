import {MIST_STREAMS,MIST_THICKETS,mistChannelX,mistChannelWidth,mistSurface} from './mist-layout.js';

const clamp=n=>Math.max(0,Math.min(1,n));
const near=(d,r)=>clamp(1-d/r)**1.5;

export function mistLandscape(x,z,pan,ambient,seconds){
  // Both channels come from the walkable map. Clamp to the end of each branch before choosing its nearest bank.
  let closest=Infinity,waterPan=0;
  for(const [i,nodes] of MIST_STREAMS.entries()){
    const cz=Math.max(nodes[0][1],Math.min(nodes.at(-1)[1],z));
    const cx=mistChannelX(nodes,cz),dx=cx-x,dz=cz-z;
    const d=Math.max(0,Math.hypot(dx,dz)-mistChannelWidth(i,cz));
    if(d<closest){closest=d;waterPan=pan(dx,dz);}
  }
  let leafDistance=Infinity,leafPan=0;
  for(const [cx,cz,r] of MIST_THICKETS){
    const d=Math.max(0,Math.hypot(cx-x,cz-z)-r);
    if(d<leafDistance){leafDistance=d;leafPan=pan(cx-x,cz-z);}
  }
  const falls=near(Math.hypot(-2-x,-16-z),23),canopy=near(leafDistance,12),brook=near(closest,10);
  const surge=1+.065*Math.sin(seconds*.71)+.035*Math.sin(seconds*1.42+.9);
  const {gust,rain,mist}=ambient;
  return {...ambient,region:'mist',mistGarden:true,indoor:false,island:false,paddy:null,surface:mistSurface(x,z),
    brook,brookPan:waterPan,stream:brook*(rain?.147:.11)*surge,streamHz:1280+brook*520,
    falls,fallsPan:pan(-2-x,-16-z),fallsNoise:falls*(rain?.32:.265)*surge,fallsHz:680+falls*980,
    canopy,leafPan,wind:(.053+.055*canopy)*(.68+.60*gust)*(rain?1.12:mist?.72:1),
    windHz:(660+350*canopy)*(1+.42*gust),windPan:leafPan*.65,
    sea:0,seaPan:0,surf:0,surfHz:560,
    shower:ambient.shower*(1-.24*canopy),insectActivity:ambient.insectActivity*(.63+.37*canopy)};
}
