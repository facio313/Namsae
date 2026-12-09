import {randomSource} from './random-source.js';

export const BORDER_CROWNS=7,BORDER_TROUGH_OFFSET=1.925,BORDER_CROWN_WIDTH=.79;
const heights={daisy:.31,pink:.20,gentian:.29};
const arrangement=new Map();

// One planted border divides into seven crowns along its narrow flower trough.
// The offsets match the existing mesh at every stage, including winter crowns.
export function borderCrownPose(bed,crown,flowerId){
  if(!Number.isInteger(bed)||bed<0||bed>=4||!Number.isInteger(crown)||crown<0||crown>=BORDER_CROWNS||
      !Object.hasOwn(heights,flowerId))return null;
  const key=bed+'/'+flowerId;
  if(!arrangement.has(key)){
    const species=Object.keys(heights).indexOf(flowerId),random=randomSource(1171+bed*313+species*981);
    const poses=Array.from({length:BORDER_CROWNS},(_,index)=>Object.freeze({
      x:(random()-.5)*.039,z:-.72+1.44*index/(BORDER_CROWNS-1)+(random()-.5)*.022,
      angle:random()*Math.PI*2,height:heights[flowerId]*(.82+random()*.34),
      tiltX:(random()-.5)*.65,tiltZ:(random()-.30)*.95,headSize:.84+random()*.22,
      bendX:(random()-.5)*.055,bendZ:(random()-.5)*.083,
    }));
    arrangement.set(key,poses);
  }
  return arrangement.get(key)[crown];
}
