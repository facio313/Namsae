import {Vector3} from 'three';
import {seeded,TAU} from './world-geometry.js';

const tuple=p=>[p.x,p.y,p.z];

// One stem curve supplies the attachment positions for the whorls, the
// terminal candle and the low, shaded remnants of older branches.
export function coniferCrown(canopy,line,skirt,height,yaw,near,colours,species,wind,wood,variations=[]){
  const origin=line.getPoint(0),point=new Vector3();
  const random=seeded(Math.round((origin.x+72)*5323+(origin.z+43)*9437+height*2341));
  const pine=species==='pine',larch=species==='larch',evergreen=!larch;
  const levels=pine?6:larch?8:9,offset=pine?.28:larch?.25:.16;
  const margin=.95-offset,turn=random()*TAU;
  function cluster(from,az,run,wide,rise,lo,hi,bank){
    const dx=Math.cos(az),dz=Math.sin(az);
    canopy.sprigs.branch(from,[dx*run,rise,dz*run],[-dz*wide,bank*wide,dx*wide],
      [dx*.39,.87,dz*.39],lo,hi,3,evergreen,species);
  }
  for(let i=0;i<levels;i++){
    const v=i/(levels-1),at=offset+margin*v,phase=yaw+i*(pine?2.08:2.40)+.22*Math.sin(turn+i*.93);
    const crown=pine?(.56+.49*Math.sin(Math.PI*(.11+.83*v)))*(1-.57*v):Math.pow(1-.92*v,larch?.82:.79);
    const count=Math.max(3,Math.round((near?6:5)*(1-.40*v)+(pine?-1:.29)*Math.sin(i*2.37+turn)));
    for(let a=0;a<count;a++){
      const bearing=phase+TAU*(a+(random()-.5)*.41)/count,dx=Math.cos(bearing),dz=Math.sin(bearing);
      const leeward=.77*dx+.43*dz,variation=variations[(i*count+a)%Math.max(1,variations.length)]??random();
      const long=skirt*crown*(.78+.35*random())*Math.max(.27,1+wind*leeward*.79);
      const foot=tuple(line.getPoint(Math.max(.04,Math.min(.976,at+(random()-.5)*(pine?.092:.052))),point));
      const droop=long*(pine?.088:larch?.18:.27)*(.70+.57*random())*(1-.49*v);
      const sweep=wind*long*(pine?.59:.21),crook=(random()-.5)*long*(pine?.26:.13);
      const shoulder=[foot[0]+dx*long*.34-dz*crook*.36,foot[1]-droop*.23,foot[2]+dz*long*.34+dx*crook*.36];
      const elbow=[foot[0]+dx*long*.71+sweep*.43-dz*crook,foot[1]-droop,foot[2]+dz*long*.71+dx*crook];
      const tip=[foot[0]+dx*long+sweep,foot[1]-droop*(pine?-.51:larch?.54:.83)+long*v*.21,foot[2]+dz*long+sweep*.23];
      const radius=height*(pine?.0125:.010)*Math.max(.15,1-v*.81)*(.80+.33*variation);
      const limb=canopy.boles.add([foot,shoulder,elbow,tip],[radius,radius*.70,radius*.39,radius*.08],wood,near?4:3,near?5:4,false,false,species);
      const tone=Math.min(colours.length-2,Math.floor(v*(colours.length-2)));
      const base=colours[tone],light=colours[tone+1];
      // Several summers of living shoots overlap above the older branch.
      // Fir spreads a broad comb; pine foliage gathers farther out in clusters.
      const skirtStart=tuple(limb.getPoint(pine?.33:.17,point));
      cluster(skirtStart,bearing-.10,long*(pine?.81:1.),long*(pine?.27:larch?.30:.41),
        long*(pine?.12:larch?-.038:-.18),base,light,.21*Math.sin(bearing+turn));
      if(!larch){const crest=tuple(limb.getPoint(.59,point));cluster(crest,bearing+.15,long*.67,long*(pine?.26:.34),
        long*(pine?.18:.043),base,light,-.20*Math.cos(turn+bearing));}
      const laterals=(near?6:5)-(v>.81?1:0),hand=random()<.5?1:-1;
      for(let j=0;j<laterals;j++){
        const t=.20+.68*j/(laterals-1)+(random()-.5)*.064;
        const stem=tuple(limb.getPoint(t,point)),side=(j%2?1:-1)*hand;
        const angle=bearing+side*(.35+(1-t)*.71+.20*random()),reach=long*(.45+.37*(1-t))*(.85+.38*random());
        const rise=reach*(pine?.13:larch?-.22:-.32)+(random()-.5)*reach*.38;
        cluster(stem,angle,reach,reach*(pine?.35:larch?.40:.52),rise,base,light,side*(.23+.42*random()));
      }
      cluster(tip,bearing+(random()-.5)*.32,long*(.46+.26*random()),long*(pine?.16:.21),
        long*(pine?.12:larch?.013:.055),base,light,.35*(random()-.5));
    }
  }
  for(let j=0;j<3;j++){
    const at=.87+.054*j,root=tuple(line.getPoint(at,point));
    cluster(root,yaw+j*2.40,height*(.020+.025*random()),skirt*.056,height*(.05+.033*random()),colours.at(-2),colours.at(-1),0);
  }
  for(let j=0;j<(near?3:1);j++){
    const at=Math.max(.065,offset-.043-.087*j),foot=tuple(line.getPoint(at,point)),angle=yaw+1.1+j*2.399;
    const dx=Math.cos(angle),dz=Math.sin(angle),run=skirt*(.22+.27*random());
    const elbow=[foot[0]+dx*run*.44,foot[1]-run*.17,foot[2]+dz*run*.44];
    const end=[foot[0]+dx*run,foot[1]-run*.051,foot[2]+dz*run];
    canopy.boles.add([foot,elbow,end],[height*.012,height*.007,height*.0008],wood,3,5,false,false,species);
    if(near&&j===1)canopy.boles.add([elbow,[elbow[0]+dx*run*.16-dz*run*.15,elbow[1]+run*.18,elbow[2]+dz*run*.16+dx*run*.15]],
      [height*.0034,height*.0005],wood,1,3,false,false,species);
  }
}
