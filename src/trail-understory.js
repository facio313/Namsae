import {TAU,seeded,smooth} from './world-geometry.js';
import {wetBankAtlas} from './river-margin.js';
import {bankPlants} from './stream-bank-plants.js';
import {steppePlants} from './steppe-sprays.js';
import {VergePlants} from './wild-verge.js';

export function addTrailUnderstory(root,f,keepOpen,pressure){
  const r=seeded(f.spec.seed+1079),wet=bankPlants(wetBankAtlas(),pressure),dry=steppePlants(),hedge=new VergePlants();
  const region=f.spec.id;
  function plant(x,z,type,height,w,angle,tone,lean){
    const y=f.land(x,z);
    if(type==='sedge')wet.tuft(x,y+.003,z,height,w,angle,1,tone,lean,[.86,1.01,.85]);
    else if(type==='rush')wet.tuft(x,y+.003,z,height,w,angle,0,tone,lean,[1.03,.96,.77]);
    else if(type==='brooklime')wet.tuft(x,y+.003,z,height,w,angle,2,tone,lean,[.91,1.02,.93]);
    else if(type==='fescue')dry.tuft(x,y-.016,z,height,w,angle,1,tone,lean,[1.20,1.03,.79]);
    else if(type==='seedhead')dry.tuft(x,y-.016,z,height,w,angle,0,tone,lean,[1.26,1.04,.79]);
    else if(type==='heath')dry.tuft(x,y-.016,z,height,w,angle,2,tone,lean,[.98,1.01,.83]);
    else if(type==='salt')dry.tuft(x,y-.016,z,height,w,angle,3,tone,lean,[.87,.99,.99]);
    else hedge.tuft(x,y-.016,z,height,w,angle,type==='thrift'?2:type==='yarrow'?1:0,tone,lean,[.92,.98,.84]);
  }
  function suitable(x,z,pathMin=.82){
    return f.path(x,z)>pathMin&&!f.wet(x,z)&&!keepOpen(x,z)&&(!f.coastal||f.seaDistance(x,z)<-.98);
  }
  // Saltmarsh rush stands follow the water, with low creeping leaves on
  // sheltered mud. The drier upper belt carries fescue, heath and pink thrift.
  for(let j=0;j<630;j++){
    const x=(r()-.5)*56,side=r()<.5?-1:1,margin=.18+r()**1.35*(region==='estuary'?2.65:1.43);
    const z=f.creekZ(x)+side*(f.creekWidth(x)+margin),bed=f.land(x,z)-f.water(x);
    if(bed>1.75||!suitable(x,z,1.18)||f.path(x,z)>18)continue;
    const pocket=.5+.28*Math.sin(.70*x+.38*z)+.22*Math.cos(.91*x-.66*z);
    if(r()>pocket*.76+.14)continue;
    const count=2+Math.floor(r()*4),inMarsh=region==='estuary',pt=inMarsh&&pocket>.48?'rush':margin<.55?'brooklime':'sedge';
    for(let n=0;n<count;n++){
      const a=r()*TAU,rad=.5*Math.sqrt(r()),xx=x+Math.cos(a)*rad,zz=z+Math.sin(a)*rad*.6;
      if(!suitable(xx,zz,1.03))continue;
      const h=(pt==='rush'?.55+.58*r():pt==='sedge'?.32+.36*r():.11+.18*r())*(.86+.22*pocket);
      plant(xx,zz,pt,h,h*(pt==='brooklime'?.73:.37),.2+r()*2.3,.71+.25*r(),.13+.18*Math.sin(z*.84));
    }
  }
  for(let j=0;j<1600;j++){
    const x=(r()-.5)*47,z=(r()-.5)*78,d=f.path(x,z),bank=Math.abs(z-f.creekZ(x))-f.creekWidth(x);
    if(d<1.01||d>14||bank<1.46||!suitable(x,z))continue;
    const slope=Math.abs(f.land(x+.27,z)-f.land(x-.27,z))+Math.abs(f.land(x,z+.27)-f.land(x,z-.27));
    if(slope>.82)continue;
    const upland=f.progress(z),salt=f.coastal?smooth(-8.,-1.38,f.seaDistance(x,z)):0;
    const moor=region==='pass'?.13+upland*.81:region==='headland'?.41+.44*upland:.09*(1-upland);
    const motion=.51+.23*Math.cos(x*.56+z*.26)+.19*Math.sin(z*.72-x*.41)+.08*Math.sin(x*1.1+z*.95);
    if(r()>(d<4.5?.74:.38)*(.49+motion*.61))continue;
    const pt=moorside();
    function moorside(){
      if(salt>.35)return motion>.61?'salt':motion<.36?'thrift':'fescue';
      if(moor>.38)return motion<.32?'heath':motion>.62?'seedhead':'fescue';
      return motion>.63?'yarrow':'grass';
    }
    const number=2+Math.floor(3.9*r()),az=r()*TAU;
    for(let i=0;i<number;i++){
      const a=az+i*2.399+(.5-r())*.33,rad=Math.sqrt(r())*(.35+.36*motion),xx=x+Math.cos(a)*rad,zz=z+Math.sin(a)*rad;
      if(!suitable(xx,zz,.90)||Math.abs(zz-f.creekZ(xx))<f.creekWidth(xx)+.43)continue;
      const height=(pt==='seedhead'?.41+.40*r():pt==='heath'||pt==='thrift'?.20+.21*r():pt==='salt'?.22+.26*r():.25+.28*r())*(d<1.55?.73:1);
      const half=height*(pt==='heath'||pt==='salt'?.62:pt==='fescue'?.51:.35)*(.80+.26*r());
      plant(xx,zz,pt,height,half,.46*Math.sin(z*.34)+(r()-.5)*2.21,.81+.25*r(),region==='headland'?.40:.18);
    }
  }
  const marsh=wet.finish(root),dryWind=dry.finish(root),hedgeWind=hedge.finish(root);
  return {frame:marsh.frame,update(t,c,reduced){
    marsh.wind(t,c?.weatherId,reduced);dryWind(t,c?.weatherId);hedgeWind(t,c?.weatherId);
  }};
}
