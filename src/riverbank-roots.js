import {seeded} from './world-geometry.js';

export function bankRootDirection(x,z,girth,ground,centre,width,water){
  const bank=centre(x),margin=Math.abs(z-bank)-width(x);
  if(Math.abs(x)>30||girth<.15||margin<.38||margin>3.45||ground(x,z)<water-.08)return null;
  const fallX=ground(x-.30,z)-ground(x+.30,z),fallZ=ground(x,z-.30)-ground(x,z+.30);
  if(Math.hypot(fallX,fallZ)<.12)return null;
  return Math.atan2(fallZ+(bank>z?.16:-.16),fallX);
}

// Erosion exposes the uphill root collar first. Beyond it the thick lateral
// follows the bank, divides, and disappears again into the silt or gravel.
export function addRiverbankRoots(wood,trees,ground){
  for(const {x,z,h,r,species,rootsToward:toward} of trees){
    if(!Number.isFinite(toward))continue;
    const rnd=seeded(Math.round((x+40)*4317+(z+40)*631+h*49));
    const shade=species==='birch'?'#9b8f77':species==='willow'?'#796d5a':'#75624f';
    const reach=Math.min(2.23,.61+h*.19),count=2+(r>.49&&rnd()>.56?1:0);
    for(let row=0;row<count;row++){
      const a=toward+(row/(count-1)-.5)*(1.48+.32*rnd())+(rnd()-.5)*.28;
      const length=reach*(.70+.36*rnd()),dx=Math.cos(a),dz=Math.sin(a);
      const sweep=(rnd()-.5)*length*.44,wiggle=(rnd()-.5)*.16;
      const girth=r*(.18+.075*rnd()),crest=.016+.033*rnd();
      const outline=(t,lift)=>{
        const offset=sweep*Math.sin(t*Math.PI*.98)+wiggle*Math.sin(t*Math.PI*2);
        const xx=x+dx*length*t-dz*offset,zz=z+dz*length*t+dx*offset;
        return [xx,ground(xx,zz)+lift,zz];
      };
      const spine=[outline(.01,r*.22),outline(.15,-girth*.10),outline(.31,-girth*.68),outline(.46,crest*.72),
        outline(.62,-girth*.23),outline(.79,-.045),outline(1,-.095)];
      const parent=wood.add(spine,[girth*1.45,girth,girth*.67,girth*.47,girth*.34,girth*.19,.005],shade,11,7,false,true,species);
      if(!parent)continue;
      for(let i=0;i<3;i++){
        const split=.21+i*.16+.07*rnd(),start=parent.getPoint(split);
        const branchAngle=a+(i%2?-1:1)*(.47+.62*rnd()),spread=length*(.19+.22*rnd())*(1.12-split*.41);
        const xx=start.x+Math.cos(branchAngle)*spread,zz=start.z+Math.sin(branchAngle)*spread;
        const next=[start.x+(xx-start.x)*.38,0,start.z+(zz-start.z)*.38];
        next[1]=ground(next[0],next[2])-.009+.012*rnd();
        const branch=wood.add([start.toArray(),next,[xx,ground(xx,zz)-.023-.045*rnd(),zz]],
          [girth*(.32-.13*split),girth*.13,.0029],shade,5,5,false,i===0,species);
        if(!branch||i===1)continue;
        // Fine roots hang only where moving water has actually removed soil.
        const tip=branch.getPoint(.28+.19*rnd()),gap=tip.y-ground(tip.x,tip.z);
        if(gap<.055)continue;
        const sideX=tip.x+.04*dx-dz*(rnd()-.5)*.09,sideZ=tip.z+.04*dz+dx*(rnd()-.5)*.09;
        wood.add([tip.toArray(),[tip.x+.012,tip.y-gap*.68,tip.z+.024],[sideX,ground(sideX,sideZ)-.013,sideZ]],
          [.008+.003*rnd(),.004,.0016],shade,4,4,false,false,species);
      }
    }
  }
}
