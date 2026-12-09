import {Triangles,TAU,pick,seeded} from './world-geometry.js';
import {VergePlants} from './wild-verge.js';
import {Canopy} from './world-canopy.js';
import {steppePlants} from './steppe-sprays.js';

// Exposed dunes carry pale bent grasses, while the sheltered ground supports
// patches of fleshy salt-tolerant rosettes. All blades share one static mesh.
export function coastalPlants(root,scenery,layout){
  const rnd=seeded(281109),grass=new Triangles(),dunes=new VergePlants();
  const clear=(x,z)=>layout.radius(x,z)<.935&&layout.pathDistance(x,z)>1.38&&
    layout.pits.every(p=>Math.hypot(p.x-x,p.z-z)>p.r+.65)&&
    Math.hypot(x-layout.net.x,z-layout.net.z)>3.52&&Math.hypot(x-layout.lookout.x,z-layout.lookout.z)>1.35;
  const sage=['#8b916d','#85916e','#7a8563','#8c8561','#a49e76'];
  const straw=['#a59d75','#b4a67a','#9b916b','#a89c77','#a9aa82'];
  for(let i=0;i<480;i++){
    const x=(rnd()-.5)*48,z=(rnd()-.5)*50;if(!clear(x,z))continue;
    const shore=layout.radius(x,z)>.71,community=.5+.24*Math.sin(x*.59+z*.39)+.27*Math.cos(z*.56-x*.32);
    if(rnd()>(shore?.66:.43)+community*.42)continue;
    const cluster=3+Math.floor(rnd()*7),flowers=!shore&&community>.7&&rnd()<.45;
    for(let j=0;j<cluster;j++){
      const a=rnd()*TAU,d=rnd()**.56*.94,xx=x+Math.cos(a)*d,zz=z+Math.sin(a)*d;
      if(!clear(xx,zz))continue;
      const y=layout.ground(xx,zz)-.016,scale=.71+rnd()*.89;
      if(!shore&&community>.70&&j%3===1){
        const leaves=5+Math.floor(rnd()*3),rot=rnd()*TAU;
        for(let k=0;k<leaves;k++){
          const ang=rot+k*TAU/leaves,rad=scale*.065;
          scenery.part('leaf',xx+Math.sin(ang)*rad,y+.049*scale,zz+Math.cos(ang)*rad,
            .033*scale,.031*scale,(.085+.031*rnd())*scale,pick(sage,rnd),-.28,ang);
        }
        if(flowers&&j%2){scenery.part('leaf',xx,y+.11*scale,zz,.040*scale,.038*scale,.036*scale,pick(['#d5b0a2','#c7a097','#dfc7a8'],rnd));}
        continue;
      }
      const count=5+Math.floor(rnd()*6),tilt=shore?.8:.48;
      for(let k=0;k<count;k++){
        const a=rnd()*TAU,dx=Math.cos(a),dz=Math.sin(a),h=(.11+rnd()*.23)*scale,d=(.066+rnd()*.10)*scale,w=(.015+rnd()*.016)*scale;
        const base=[xx+dx*.018,y,zz+dz*.018],mid=[xx+dx*d*.38+h*tilt*.27,y+h*.68,zz+dz*d*.38],tip=[xx+dx*d+h*tilt,y+h,zz+dz*d];
        const flank=[base[0]-dz*w,y,base[2]+dx*w],rim=[mid[0]-dz*w*.64,mid[1],mid[2]+dx*w*.64];
        const tint=pick(shore?straw:sage,rnd);grass.tri(base,flank,rim,tint);grass.tri(base,rim,mid,tint);grass.tri(mid,rim,tip,tint);
      }
    }
  }
  grass.mesh(root,{name:'바닷바람에 기운 사구 풀과 나도나물',cast:false});
  // Salt spray favours low flowers and grass in the lee of the sand ridges.
  // Cluster height stays under the knee throughout the walkable island.
  const rr=seeded(81158);
  for(let i=0;i<570;i++){
    const x=(rr()-.5)*49,z=(rr()-.5)*48,radius=layout.radius(x,z);
    if(!clear(x,z)||radius>.90||radius<.35)continue;
    const band=Math.sin(x*.49+z*.31)+.41*Math.sin(z*.87-x*.56);
    if(band<-.07&&rr()>.23)continue;
    const flowers=band>.70 && radius>.60 && rr()<.52;
    const spread=.38+.53*rr(),n=2+Math.floor(rr()*4);
    for(let j=0;j<n;j++){
      const a=rr()*TAU,d=Math.sqrt(rr())*spread,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d;
      if(!clear(px,pz))continue;
      const tile=flowers&&j%3!==0?2:0,h=(tile===2?.22:.30)*(.74+.47*rr());
      dunes.tuft(px,layout.ground(px,pz)-.013,pz,h,h*(tile===2?.47:.49),.40+rr()*1.16,tile,.75+.16*rr(),.43,
        tile===2?[.94,.93,.86]:[1.19,.99,.69]);
    }
  }
  const wormwood=steppePlants();
  // Silver, low wormwood mats root along the calm landward lip of the coastal
  // rocks. Leave the more mobile ash and the planting basins sparsely covered.
  for(const [cx,cz,size] of [[-7.8,15.9,2.9],[1.4,19,2.6],[-15.6,-10.1,3.4],[15.9,-1.5,3.2],[10.7,11.6,2.8],[-16.6,4.5,2.3]]){
    for(let i=0;i<48;i++){
      const angle=rr()*TAU,d=size*Math.sqrt(rr()),xx=cx+Math.cos(angle)*d,zz=cz+Math.sin(angle)*d*.65;
      if(!clear(xx,zz)||rr()<.16+.22*d/size)continue;
      const h=(.18+.25*rr())*(1-.26*d/size);
      wormwood.tuft(xx,layout.ground(xx,zz)-.016,zz,h,h*(.60+.44*rr()),-.54+rr()*2.13,3,.80+.26*rr(),.56,[.9,1.04,1.01]);
    }
  }
  const duneWind=dunes.finish(root),saltWind=wormwood.finish(root);
  const leafColors=['#59684f','#66745a','#818e70','#9ca783'];
  const scrub=new Canopy(41184,{trees:leafColors});
  // Taller, crooked crowns are rooted beyond the playable edge of the northern
  // lava bench. Their windswept form follows the same onshore wind as the grasses.
  for(const [x,z,h] of [[-18.8,-8.6,1.78],[-18.5,-12.6,1.31],[-17.1,-16.5,2.12],[-14.3,-19.6,1.70],[-10.9,-21.8,1.53]]){
    if(layout.canWalk(x,z))continue;
    const y=layout.ground(x,z)-.08;
    scenery.beam(x,y,z,x+.22*h,y+.60*h,z+.10*h,.071*h,'#625c4c','wildwood');
    for(let b=0;b<5;b++){
      const a=(b+.2*rr())*2.399,reach=.42+.31*rr();
      const bx=x+h*(.42+Math.cos(a)*reach),bz=z+h*(.15+Math.sin(a)*reach*.71),by=y+h*(.67+.20*rr());
      scenery.beam(x+.20*h,y+.50*h,z+.07*h,bx,by,bz,.034*h,'#6c6350','wildwood');
      scrub.spray(bx,by+.06*h,bz,.65*h,.29*h,.45*h,false,false,'willow',leafColors);
    }
  }
  const scrubWind=scrub.finish(root);
  for(let i=0;i<180;i++){
    const x=(rnd()-.5)*49,z=(rnd()-.5)*51;
    if(!clear(x,z)||rnd()>.23+.48*layout.radius(x,z))continue;
    const major=.095+.32*rnd()**2.4;
    scenery.part('rock',x,layout.ground(x,z)+.004,z,major,.057+major*.18,major*(.52+rnd()*.46),
      pick(['#595952','#666458','#565857','#6e6c61','#626456'],rnd),0,rnd()*TAU);
  }
  return (time,weather)=>{duneWind(time,weather);saltWind(time,weather);scrubWind(time);};
}
