import {door,stairStart,tread,stairWidth,stairDimensions,cottagePoint} from './cottage-approach.js';
import {seeded,TAU,pick} from './world-geometry.js';

// These narrow verges flank the stone steps and field paths. Blades, stolons
// and clover crowns stay outside the treads and the weathered wheel tracks.
export function cottageVerge(region,grass,turf,clover,ground,path,palette){
  const rnd=seeded(palette.seed+407),end=stairStart+stairDimensions(region).count*tread;
  const cool=region==='highland',coast=region==='coast';
  function patch(x,z,radius,cover,besideStairs){
    const groundY=ground(x,z),d=path(x,z);
    if(groundY<-.44 || !besideStairs&&d<.61)return;
    const near=d<.91,short=near?.66:1;
    const h=(.085+.100*rnd())*short*(cool?.89:1);
    const heading=rnd()*TAU,shade=pick(palette.grass.slice(0,2),rnd);
    const pigment=pick(palette.grass.slice(0,3),rnd);
    if(rnd()<cover+.10)turf.patch(x,z,groundY,h*(.77+.35*rnd()),h*.87,heading,coast?2:cool?3:0,.85+.15*rnd(),ground);
    for(let i=0;i<9+14*cover;i++){
      const a=rnd()*TAU,reach=Math.sqrt(rnd())*radius;
      const xx=x+Math.cos(a)*reach,zz=z+Math.sin(a)*reach;
      const fall=.33+.67*(1-reach/radius);
      grass.blade(xx,ground(xx,zz),zz,a+(rnd()-.5)*1.48,.0015+.0034*rnd(),h*fall*(.65+.74*rnd()),pigment,shade);
    }
    if(cool&&rnd()>.63)return;
    const arms=2+Math.floor(cover*5),fork=rnd()*TAU;
    for(let i=0;i<arms;i++){
      const a=fork+i*2.4+rnd()*.45,radiusHere=radius*(.36+.65*rnd());
      const xx=x+Math.cos(a)*radiusHere,zz=z+Math.sin(a)*radiusHere;
      const variant=rnd()<.12&&cover>.52?1:rnd()<.47?0:2;
      clover.add(xx,zz,ground,a+.4*rnd(),(.84+.53*rnd())*short,variant);
    }
  }
  for(let i=0;i<155;i++){
    const z=stairStart+.39+rnd()*(end-stairStart+.70);
    const x=door+(rnd()<.43?-1:1)*(stairWidth*.5+.24+rnd()**1.39*1.75);
    const cover=.5+.26*Math.sin(z*4.3+x*2.8)+.24*Math.cos(x*.86-z*3.22);
    if(rnd()>.29+.64*cover)continue;
    const [wx,wz]=cottagePoint(x,z);
    if(z>end-.10&&path(wx,wz)<.72)continue;
    patch(wx,wz,.085+.12*rnd(),cover,true);
  }
  // The bank of clover thins out into the worn path. Small adjacent patches
  // share runners, while the compacted middle remains bare soil.
  const borders=[[-5.0,-2.87],[-3.9,-2.84],[2.8,-2.86],[4.52,-2.91],[6.73,-.76],[6.77,4.70],[-6.75,3.53]];
  for(const [x,z] of borders)for(let j=0;j<13;j++){
    const xx=x+(rnd()-.5)*1.08,zz=z+(rnd()-.5)*.42;
    patch(xx,zz,.065+.11*rnd(),.32+.68*rnd(),false);
  }
}
