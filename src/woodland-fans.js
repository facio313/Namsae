import {Vector3} from 'three';
import {clamp,seeded,TAU} from './world-geometry.js';

const lerp=(a,b,t)=>a+(b-a)*t;
const tuple=v=>[v.x,v.y,v.z];
const segmentAt=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
const twigWood={oak:'#736146',birch:'#826a52',willow:'#75764e',laurel:'#6c6850',broad:'#74684c'};
const scanTile={oak:1,birch:0,willow:2,laurel:1,broad:0};

// A fan is an attached piece of a tree's outer scaffold. Its forks emerge
// along the supporting twig. In winter this same wood remains in the crown.
export function woodyFan(canopy,x,y,z,rx,ry,rz,near,main,form,tones,join){
  const random=seeded(Math.round((x+83)*4183+(y+57)*6151+(z+93)*2399)),tone=twigWood[form],tile=scanTile[form];
  const willow=form==='willow',oak=form==='oak',laurel=form==='laurel',generic=form==='broad';
  const span=Math.max(.03,(rx+rz)*.5),angle=join?.heading??random()*TAU;
  const ca=Math.cos(angle),sa=Math.sin(angle),anchor=join?.anchor??[x-ca*rx*.37,y-ry*.22,z-sa*rz*.37];
  const drift=(random()-.5)*.30,endpoint=[x+ca*rx*.37-sa*rx*drift,y+ry*(willow?.12:.42),z+sa*rz*.37+ca*rz*drift];
  const centre=[x,y,z],knee=segmentAt(anchor,centre,.59);knee[1]+=.043*span;
  const radius=span*(main?.026:.019)*(willow?.82:1);
  const central=canopy.boles.add([anchor,knee,centre,endpoint],[radius,radius*.81,radius*.52,radius*.11],tone,4,5);
  const arms=(near?5:4)+(main?2:0),point=new Vector3();
  for(let i=0;i<arms;i++){
    const at=(i+.4)/arms,side=i%2?1:-1;
    const t=.17+at*.70+(random()-.5)*.07;
    const foot=tuple(central.getPoint(t,point));
    // The branch carries alternating laterals. A few grow back toward
    // gaps in the crown; most follow the light at the end of their limb.
    const turn=side*(.48+1.75*(1-at)+random()*.38),heading=angle+turn;
    const dx=Math.cos(heading),dz=Math.sin(heading),length=(.53+.40*random())*(1.-.19*at);
    const rise=(willow?-.45:oak?-.11:.01)+.58*at+(random()-.5)*.55;
    const bend=side*(.07+.07*random())*span;
    const shoulder=[foot[0]+dx*rx*length*.38-dz*bend,foot[1]+ry*(rise*.34+.14),foot[2]+dz*rz*length*.38+dx*bend];
    const end=[foot[0]+dx*rx*length,foot[1]+ry*rise,foot[2]+dz*rz*length];
    const rad=radius*(.59+.08*random())*(1-.47*at);
    const rachis=canopy.boles.add([foot,shoulder,end],[rad,rad*.58,rad*.07],tone,near?4:3,4);
    const tips=near?5:4;
    for(let j=0;j<tips;j++){
      const u=.19+.77*j/(tips-1),fork=tuple(rachis.getPoint(u,point)),hand=(j%2?1:-1)*side;
      const b=heading+hand*(.54+.44*random())*(1-.30*u),bx=Math.cos(b),bz=Math.sin(b);
      const run=(.38+.34*random())*(1.-.20*at),splay=span*(.17+.11*random())*(willow?.74:1);
      const dzY=(willow?-.62:laurel?.06:-.04)+.36*at+(random()-.5)*.53;
      const axis=[bx*rx*run,ry*dzY*run,bz*rz*run];
      const across=[-bz*splay,ry*(random()-.5)*.27,bx*splay];
      const light=clamp(.46+at*.22+u*.12+(random()-.5)*.46);
      const c=Math.min(tones.length-1,Math.floor(light*tones.length));
      canopy.sprigs.branch(fork,axis,across,[bx*.41,.87,bz*.41],tones[Math.max(0,c-1)],tones[c],tile,laurel,generic?'shrub':form);
    }
    const terminal=span*(.38+.21*random()),tipAxis=[dx*terminal,(willow?-.29:.093)*ry,dz*terminal];
    canopy.sprigs.branch(end,tipAxis,[-dz*terminal*.33,terminal*.12,dx*terminal*.33],[dx*.39,.91,dz*.39],tones[1],tones[Math.min(tones.length-1,3)],tile,laurel,generic?'shrub':form);
  }
}

// Small epicormic and lateral shoots soften the underside of old limbs. Their
// roots follow the same centreline as the main mesh, including its curvature.
export function lowerLaterals(canopy,limb,size,heading,form,tones,seed,near){
  const r=seeded(seed),oak=form==='oak',willow=form==='willow',n=near?3:2,point=new Vector3();
  for(let i=0;i<n;i++){
    const t=.29+i*.23+(r()-.5)*.08,foot=tuple(limb.getPoint(t,point)),hand=i%2?1:-1;
    const dir=heading+hand*(.60+.64*r()),dx=Math.cos(dir),dz=Math.sin(dir);
    const long=size*(.30+.29*r())*(i===0?.82:1),rise=long*(willow?-.28:oak?.14:.29);
    const knee=[foot[0]+dx*long*.43,foot[1]+rise*.30+.044*size,foot[2]+dz*long*.43];
    const end=[foot[0]+dx*long,foot[1]+rise,foot[2]+dz*long];
    const radius=size*(.014+.006*r());
    const arm=canopy.boles.add([foot,knee,end],[radius,radius*.49,radius*.08],twigWood[form],4,4);
    for(let j=0;j<(near?4:3);j++){
      const pct=.31+.67*j/(near?3:2),start=tuple(arm.getPoint(pct,point));
      const bearing=dir+(j%2?1:-1)*(.43+.50*r()),bx=Math.cos(bearing),bz=Math.sin(bearing);
      const len=size*(.19+.165*r()),width=len*(willow?.24:.39);
      const tile=scanTile[form],lo=tones[Math.min(tones.length-1,1+Math.floor(r()*2))];
      canopy.sprigs.branch(start,[bx*len,(willow?-.44:(r()-.36)*.7)*len,bz*len],[-bz*width,width*(r()-.5)*.6,bx*width],
        [bx*.43,.88,bz*.43],tones[0],lo,tile,false,form);
    }
  }
}
