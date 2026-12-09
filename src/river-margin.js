import {waterCrowfoot} from './water-crowfoot.js';
import {landscapeAtlas} from './landscape-atlas.js';
import {seeded,TAU} from './world-geometry.js';

const asset=new URL('./art/wetbank.webp',import.meta.url);
export const wetBankAtlas=landscapeAtlas(asset,'rush, sedge, brooklime and water crowfoot',2);

// Floating rosettes are horizontal, attached in sheltered shallow water. Their
// roots remain in the lee of the bank/stone; the stems give slightly in the current.
export function addBrookweed(group,channel,rocks,seed){
  const r=seeded(seed),sites=[],{level,width,centre,height}=channel;
  for(let j=0;j<370;j++){
    const x=(r()-.5)*57,bank=(r()<.5?-1:1),z=centre(x)+bank*(width(x)+.42+r()*.83);
    const depth=level-height(x,z),pocket=Math.sin(x*.43+bank*.69)+.42*Math.cos(x*.89-z*.22);
    if(depth<.07||depth>.48||pocket<.16)continue;
    if(rocks.some(s=>s.y+s.h>level-.10&&Math.hypot(x-s.x,z-s.z)<s.r*.90))continue;
    const count=2+Math.floor(r()*4),spread=.17+.40*r();
    for(let n=0;n<count;n++){
      const xx=x+(r()-.5)*spread*2,zz=z+(r()-.5)*spread*.91,d=level-height(xx,zz);
      if(d<.045||d>.55)continue;
      const scale=.080+.093*r(),yaw=TAU*r(),width=scale*(.77+.30*r()),angle=yaw+(r()-.5)*.14;
      if(!rocks.some(s=>s.y+s.h>level&&Math.hypot(xx-s.x,zz-s.z)<s.r*.87))sites.push({x:xx,y:level+.011,z:zz,scale,width,angle});
    }
  }
  return waterCrowfoot(group,sites,channel,wetBankAtlas());
}
