import {grassPressure} from './grass-pressure.js';
import {bankRootDirection} from './riverbank-roots.js';
import {vergeClover} from './verge-clover.js';
import {cottageVerge} from './cottage-verge.js';
import {foldedGrass} from './folded-grass.js';
import {cottageApproach} from './cottage-approach.js';
import {Stonework} from './stonework.js';
import {lowerLaterals} from './woodland-fans.js';
import {coniferCrown} from './woodland-conifers.js';
import {shrubCane} from './woodland-shrubs.js';
import {waysideGrass} from './wayside-grass.js';
import {lowerRiverCobbles} from './meadow-riffles.js';
import {highlandOpening,highlandSward,gatePavingDistance} from './highland-meadow.js';
import {addHighlandGrass} from './steppe-sprays.js';
import {addGardenVerge} from './wild-verge.js';
import {wetBankAtlas} from './river-margin.js';
import {bankPlants,placeBankClump} from './stream-bank-plants.js';
import {yardEdge} from './pot-yard-layout.js';
import * as THREE from 'three';
import { TAU, pick, seeded } from './world-geometry.js';
import { orchardTreeClearing, orchardFootprint } from './orchard-models-layout.js';
import {inRainGarden} from './rain-garden-layout.js';
import {oxRowAt} from './ox-plough-layout.js';
import {inOlivePlot} from './olive-terrace-layout.js';
import {potatoPlotAt} from './potato-field-layout.js';
import {ricePlotAt} from './rice-paddy-layout.js';
import { HABITATS, branchDistance, habitatWater, siteOpen, siteRadius } from './world-habitats.js';
import { BRIDGE_X, RIVER_Y, farmZone, HOME, isOcean, landmarkClearing, onBridge, pathDistance, riverWidth, riverZ, terrainHeight } from './world-terrain.js';

const BARK=['#504b42','#645849','#746552','#82725a'];
const BIRCH=['#a5a793','#b9b39b','#c8c4ab'];
const MEADOW_BARK=['#99835f','#9d8564','#a38c6d','#aa9376'];
function deciduous(s,x,y,z,height,p,random,near,region,canopy,bankRoots) {
  // On the river approach, two mature trees grew towards the water or the
  // sunny bank respectively. The trunks keep their established root positions.
  const streamLean=region==='meadow'&&x===-2.6&&z===-6.8?-height*.43:
    region==='meadow'&&x===8.2&&z===-6.1?height*.44:0;
  const lean=region==='coast'?height*(.09+.11*random()):(random()-.5)*height*.11;
  const spread=height*(.27+random()*.09);
  const pale=region!=='highland' && random()<.38;
  const remote=Math.hypot(x,z)>21;
  const bark=pick(pale?(remote?['#8c9183','#a8aa96','#aaa895']:BIRCH):region==='meadow'?MEADOW_BARK:BARK,random);
  const nearWater=Math.abs(z-riverZ(x))-riverWidth(x)<3.1;
  const leafForm=region==='coast'?(pale?'willow':'oak'):nearWater&&pale?'willow':pale?'birch':'oak';
  const trunk=height*(.50+random()*.06), twist=random()*TAU;
  // A birch keeps a narrow leader, a spreading oak forks from a heavier
  // buttress, and a wet-bank willow reaches into the open water. Coordinate
  // variation changes their scaffold without moving a tree or its roots.
  const mature=.5+.5*Math.sin(2.37*x+z*.79),crook=(pale?.035:.081)*height;
  const sweep=(nearWater?.13:region==='coast'?.115:.068)*height*(.55+.45*mature);
  const bowX=crook*Math.cos(twist),bowZ=crook*Math.sin(twist);
  const canopyDriftZ=streamLean||sweep*Math.sin(1.52*twist),crownZ=z+canopyDriftZ,trunkZ=z+streamLean*.68;
  function axis(t){
    const upper=Math.min(1,t/.78),turn=Math.sin(upper*Math.PI)*(1+.30*Math.sin(upper*TAU-.4));
    return [x+lean*upper+bowX*turn,y+height*t,z+canopyDriftZ*upper*upper+bowZ*turn];
  }
  if(streamLean){
    canopy.boles.add([[x,y-.19,z],[x+lean*.13,y+height*.14,z+streamLean*.047],
      [x+lean*.45,y+trunk*.59,z+.06+streamLean*.19],[x+lean,y+trunk*1.12,trunkZ-.08],
      [x+lean*.91,y+height*.73,z+streamLean*.92],[x+lean,y+height*.86,crownZ]],
      [.077,.049,.036,.028,.017,.006].map(v=>height*v),bark,14,13,true,true,leafForm);
  }else{
    const girth=height*(pale?.037+.007*mature:.050+.008*mature);
    canopy.boles.add([[x,y-.13,z],axis(.12),axis(.29),axis(.46),axis(.63),axis(.81)],
      [1.45,1.03,.85,.68,.44,.12].map(v=>v*girth),bark,near?9:6,near?9:6,true,true,leafForm);
  }
  if(region==='meadow'&&!streamLean&&mature>.74&&Math.hypot(x,z)>10&&Math.hypot(x,z)<27){
    // Several stems can share one old root collar. They separate higher up,
    // where they feed different limbs instead of forming an even row of poles.
    const d=height*(pale?.135:.107),dx=Math.cos(twist+1.51)*d,dz=Math.sin(twist+1.51)*d;
    const coLeader=canopy.boles.add([[x+dx*.13,y-.10,z+dz*.13],[x+dx*.31,y+.18*height,z+dz*.31],
      [x+dx*.77,y+.39*height,z+dz*.77],[x+lean+dx,y+.57*height,crownZ+dz],
      [x+lean+dx*.82,y+.70*height,crownZ+dz*.88]],
      [.030,.024,.018,.013,.004].map(v=>height*v),bark,near?7:5,6,true,true,leafForm);
    const fork=coLeader.getPoint(.88).toArray(),top=coLeader.getPoint(1).toArray();
    const heading=twist+1.51,side=Math.cos(heading)*height*.047,forward=Math.sin(heading)*height*.047;
    const heel=[top[0]+side*.57,top[1]+height*.055,top[2]+forward*.57];
    const tip=[heel[0]+side,heel[1]+height*.044,heel[2]+forward];
    const crown=canopy.boles.add([fork,top,heel,tip],[.0078,.0043,.0026,.0005].map(v=>height*v),
      bark,4,5,false,false,leafForm);
    lowerLaterals(canopy,crown,spread*.48,heading,leafForm,p.trees,Math.round((x+47)*3191+(z+55)*751),near);
  }
  if(near&&!bankRoots){
    for(let i=0;i<4;i++){
      const a=twist+i*1.6;
      const rootReach=height*(.110+.061*(.5+.5*Math.sin(a*2.37+x*.77+z)));
      const endX=x+Math.cos(a)*rootReach,endZ=z+Math.sin(a)*rootReach;
      const midX=x+(endX-x)*.48,midZ=z+(endZ-z)*.48;
      const midY=terrainHeight(region,midX,midZ)+height*.011;
      const rootTip=terrainHeight(region,endX,endZ)-height*.035,origin=streamLean?[x+lean*.057,y+height*.074,z+streamLean*.022]:axis(.074);
      canopy.boles.add([origin,[midX,midY,midZ],[endX,rootTip,endZ]],
        [height*(pale?.025:.035),height*(pale?.017:.025),height*.006],bark,3,6,false,true,leafForm);
    }
  }
  const branchN=near?6:5;
  for(let k=0;k<branchN;k++){
    const a=twist+k/branchN*TAU+(random()-.5)*.6;
    const tier=(k+.38)/branchN;
    const h=height*(.44+.33*tier+.105*random()),arm=spread*(.73+.50*random())*(1.08-.25*tier);
    const dx=Math.cos(a)*arm,dz=Math.sin(a)*arm*(streamLean&&Math.sign(Math.sin(a))!==Math.sign(streamLean)?.61:1);
    const junction=.41+.47*tier+.16*random(),junctionZ=streamLean?z+.06+streamLean*.19+
      (streamLean*.49-.14)*(junction-.56)/.56:z;
    const base=streamLean?[x+lean*.6,y+trunk*junction,junctionZ]:axis(trunk*junction/height);
    const rugged=near&&!streamLean&&mature>.36&&k%2===0;
    const shoulder=[x+lean+dx*.65,y+h*.94,crownZ+dz*.65],wrist=[x+lean+dx,y+h+.19,crownZ+dz];
    const bend=rugged?(k%4===0?1:-1)*(.057+.045*mature)*height:0;
    const elbow=[base[0]+dx*.34+Math.sin(a)*bend,base[1]+(shoulder[1]-base[1])*.49,base[2]+(shoulder[2]-base[2])*.44-Math.cos(a)*bend];
    const upper=[wrist[0]+dx*.106,wrist[1]+height*.046,wrist[2]+dz*.106];
    const limb=canopy.boles.add([base,elbow,shoulder,wrist,upper],[.032,.025,.018,.0075,.0019].map(v=>height*v),
      bark,near?6:4,near?6:4,true,false,leafForm);
    const xx=x+lean+dx,yy=y+h+.44,zz=crownZ+dz;
    const radius=spread*(.63+random()*.33);
    const coreY=radius*(.29+random()*.11),coreZ=radius*(.39+random()*.15),coreTint=pick(p.trees.slice(0,3),random);
    const lift=.18*random(),splay=random()*.16;
    canopy.innerCrown(xx,yy,zz,radius*.80,coreY*1.71,coreZ*1.78,a+splay,lift,near,leafForm,coreTint,limb);
    // Retain the branch's original placement sequence for saved path/obstacle maps.
    const forkTint=random(),forkTilt=random()*.14;
    if(near){
      const ox=Math.cos(a+.61),oz=Math.sin(a+.61),tip=[xx+ox*radius*.62,yy+radius*(.24+forkTilt),zz+oz*radius*.62];
      canopy.boles.add([wrist,[xx+ox*radius*.21,yy+radius*.10,zz+oz*radius*.21],tip],
        [height*(.011+.003*forkTint),height*.0068,height*.0017],bark,4,4,false,false,leafForm);
      const tile=leafForm==='birch'?0:leafForm==='willow'?2:1;
      canopy.sprigs.branch(tip,[ox*radius*.36,radius*(.12+forkTilt),oz*radius*.36],
        [-oz*radius*.14,radius*.058,ox*radius*.14],[ox*.41,.91,oz*.41],coreTint,p.trees[2],tile);
    }
    canopy.spray(xx+.05*radius,yy+.105*radius,zz,radius,radius*.77,radius*.95,near,false,leafForm,p.trees,{anchor:wrist,heading:a});
    lowerLaterals(canopy,limb,radius,a,leafForm,p.trees,Math.round((x+47)*2317+(z+52)*931+k*317),near);
    if(near && k%2===0){
      for(let j=0;j<4;j++){
        const side=random()*TAU,rad=radius*(.59+random()*.3);
        const sprigY=yy+radius*random()*.50,tint=pick(p.trees.slice(2),random),tilt=random()*.35;
        canopy.smallTwig(xx+Math.cos(side)*rad,sprigY,zz+Math.sin(side)*rad,radius*.27,radius*.18,radius*.23,side,tilt,leafForm,tint,wrist);
      }
    }
  }
  const cap=spread*(.89+random()*.23);
  canopy.innerCrown(x+lean,y+height*.87,crownZ,cap*.84,cap*.63,cap*.78,twist,.14,near,leafForm,pick(p.trees.slice(1,4),random));
  canopy.spray(x+lean,y+height*.87,crownZ,cap*1.09,cap*.79,cap*1.04,near,true,leafForm,p.trees,{anchor:streamLean?[x+lean,y+height*.86,crownZ]:axis(.81),heading:twist+.33});
  return leafForm;
}
function pine(s,x,y,z,height,p,random,near,larch,canopy,region,bankRoots) {
  const colors=larch?p.trees.slice(2):p.low;
  const skirt=height*(.22+random()*.05),yaw=random()*TAU;
  const shape=.5+.5*Math.sin(x*.52-z*.62),exposure=region==='coast'?.80:region==='highland'?.31:.13;
  const wind=exposure*(.57+.68*shape),bend=height*wind,bark=larch?'#776251':BARK[2];
  const species=larch?'larch':region==='coast'||region==='meadow'&&shape>.53?'pine':'fir';
  const flare=height*(species==='pine'?.069:.051);
  const axis=t=>[x+bend*.34*t*t+height*.018*Math.sin(Math.PI*t)*Math.cos(yaw),y+height*t,z+bend*.14*t*t+height*.018*Math.sin(Math.PI*t)*Math.sin(yaw)];
  const trunk=canopy.boles.add([[x,y-.12,z],axis(.12),axis(.33),axis(.55),axis(.72),axis(.87),axis(.997)],
    [flare,flare*.72,flare*.62,flare*.45,flare*.31,flare*.14,height*.001],bark,near?12:8,near?9:6,true,true,species);
  if(near&&!bankRoots)for(let i=0;i<4;i++){
    const a=yaw+i*1.62,dx=Math.cos(a),dz=Math.sin(a),radius=flare*(2.1+.76*Math.sin(a*2.3));
    const mid=[x+dx*radius*.56,0,z+dz*radius*.56],end=[x+dx*radius,0,z+dz*radius];
    mid[1]=terrainHeight(region,mid[0],mid[2])+.018;end[1]=terrainHeight(region,end[0],end[2])-.052;
    canopy.boles.add([axis(.049),mid,end],[flare*.51,flare*.22,.013],bark,3,6,false,true,species);
  }
  // Keep the garden's established tree-placement sequence when generating the
  // twenty close bough variations that used to choose the reflected wood tint.
  const variations=near?Array.from({length:20},()=>random()):[];
  coniferCrown(canopy,trunk,skirt,height,yaw,near,colors,species,wind,bark,variations);
  return species;
}
export function addTrees(s,region,p,random,canopy,ground=(x,z)=>terrainHeight(region,x,z)) {
  const trees=[];
  function tree(x,z,h,forced) {
    const clearing=region==='highland'?highlandOpening(x,z):0;
    const established=h;
    if(region==='meadow'&&Math.hypot(x,z)>20){
      const glade=.5+.28*Math.sin(.29*x-.15*z)+.22*Math.cos(.16*x+.23*z);
      if(glade>.56)h*=1.-.47*Math.min(1,(glade-.56)/.34);
      else if(glade<.28)h*=1.07;
    }
    // Keep the established seed sequence and the tall tree positions on each flank.
    // In the exposed saddle the same roots support much shorter, spreading plants.
    if(clearing)h*=1.-.91*clearing;
    const y=terrainHeight(region,x,z)-h*.28*clearing;
    const near=Math.hypot(x,z)<19;
    if(region==='coast' && forced==='broad')h*=.82;
    const pineHere=forced==='pine'||forced!=='broad' && random()<(region==='highland'?.78:region==='coast'?.28:.10);
    const r=clearing>.86?0:(region==='meadow'?established:h)*.071;
    const rootsToward=bankRootDirection(x,z,r,ground,riverZ,riverWidth,RIVER_Y),bankRoots=rootsToward!==null;
    const species=pineHere?pine(s,x,y,z,h,p,random,near,region==='highland' && random()<.29,canopy,region,bankRoots):
      deciduous(s,x,y,z,h,p,random,near,region,canopy,bankRoots);
    trees.push({x,z,h,pine:pineHere,species,r,rootsToward});
  }
  for(const [x,z,h,type] of [
    [-13,2.7,8.2,'broad'],[-7.7,8.6,6.8,'broad'],[-12,-8.4,6.9],[-2.6,-6.8,5.1,'broad'],
    [8.2,-6.1,6.5],[13.9,-3.7,7],[12.6,4.2,6.1],[-13.4,9.4,7.5],
  ]) if(!siteOpen(region,x,z) && !orchardTreeClearing(region,x,z))tree(x,z,h,type);
  const locations=[];
  for(let i=0;i<2500 && locations.length<124;i++){
    const x=(random()-.5)*70,z=(random()-.5)*70, d=Math.hypot(x,z);
    if(d<13 || d>36 || orchardTreeClearing(region,x,z) || branchDistance(region,x,z)<2.35 || landmarkClearing(region,x,z) || isOcean(region,x,z) || pathDistance(x,z,region)<1.49 || Math.abs(z-riverZ(x))<riverWidth(x)+1.15) continue;
    if(x>2 && x<15 && z>5 && z<16)continue;
    if(region==='highland' && ((x-20.8)/4.8)**2+((z-14.3)/4.5)**2<1)continue;
    if(region==='coast' && x<1.8 && x>-5 && z<-10.9 && z>-19.1)continue;
    if(trees.some(t=>(t.x-x)**2+(t.z-z)**2<10))continue;
    tree(x,z,(d>27?4:4.8)+random()*(region==='highland'?5.6:3.7));
    locations.push(1);
  }
  return trees.filter(tree=>tree.r>0);
}

function foliageClump(s,x,y,z,scale,p,r,canopy,region) {
  const tones=p.trees.slice(0,4);
  for(let i=0;i<5;i++){
    const a=i/5*TAU+r()*.72,d=scale*(i===0?.05:.33+r()*.19),sy=scale*(.31+r()*.22);
    const tint=pick(tones,r),tilt=r()*.2;
    const leaves=tones.map((value,j)=>j===1?tint:value);
    shrubCane(canopy,x,y,z,scale,a+tilt,d,sy,i,leaves,region==='coast');
  }
}
export function addCover(group,s,region,p,r,canopy,trees,ground,blooms) {
  const pressure=grassPressure(),grass=foldedGrass(pressure),obstacles=[],waterRocks=[],turf=waysideGrass(pressure);
  const inFurrow=(x,z)=>region==='highland'&&oxRowAt(x,z,.17)!==null;
  const nearHome=(x,z)=>Math.hypot(x-HOME[0],z-HOME[1])<3.65;
  const dry=(x,z)=>yardEdge(x,z)>.18&&!(region==='coast'&&inOlivePlot(x,z,.27))&&!(region==='meadow'&&(ricePlotAt(x,z,.72)||potatoPlotAt(x,z,.22)||inRainGarden(x,z,.16,true)))&&!orchardFootprint(region,x,z) && siteRadius(HABITATS[region],x,z)>.90 && !habitatWater(region,x,z) && !onBridge(x,z) && Math.abs(z-riverZ(x))>riverWidth(x)+.48 && !isOcean(region,x,z);
  const leafyRoots=region==='meadow'?trees.filter(t=>!t.pine&&Math.hypot(t.x,t.z)<25).map(t=>({x:t.x,z:t.z,shade:(t.r+1.58)**2})):null;
  for(let i=0;i<8300;i++){
    const x=(r()-.5)*52,z=(r()-.5)*48;
    if(!dry(x,z)|| farmZone(x,z)||nearHome(x,z)) continue;
    const d=pathDistance(x,z,region);
    if(d<.83 || (d<1.39 && r()<.67))continue;
    const underWood=leafyRoots?.some(t=>(x-t.x)**2+(z-t.z)**2<t.shade);
    const dense=.50+.5*Math.cos(x*.9+z*.45)*Math.sin(.74*z);
    const near=Math.hypot(x,z)<13;
    const height=(near?.14:.18)+r()*(dense*.34+.12);
    const n=near?6+Math.floor(dense*4):4+Math.floor(dense*4);
    const tint=pick(p.grass,r), shade=pick(p.grass.slice(0,2),r), y=ground(x,z);
    const wayside=d<4.7||near||underWood,alpineLane=region==='highland'&&highlandSward(x,z)>.46;
    if(wayside&&!alpineLane&&(underWood?i%4===0:i%3!==0)){
      const wetCoast=region==='coast'&&(z< -12.0||Math.abs(z-riverZ(x))<4.1);
      const kind=region==='highland'?3:wetCoast?2:underWood||i%5<2?0:1;
      const taller=height*(underWood?.50:d<1.47?.61:.86),spread=taller*(1.0+.46*dense);
      if(!inFurrow(x,z))turf.patch(x,z,y,taller,spread,.37+.99*Math.sin(z*.48+x*.39),kind,.79+.27*dense,ground);
    }
    for(let k=0;k<n;k++) {
      const angle=r()*TAU,dx=Math.cos(angle),dz=Math.sin(angle),rad=r()*.11;
      const xx=x+dx*rad,zz=z+dz*rad, width=(.0065+r()*.011)*(1+dense*.29);
      const h=height*(.65+r()*.48);
      if(region==='highland'&&z<-11){
        if(gatePavingDistance(xx,zz)<.98||highlandSward(xx,zz)>.72&&k%3!==0)continue;
      }
      if(wayside&&k%3!==0||underWood&&Math.sin(xx*.73+zz*.93)>.26)continue;
      const blade=underWood?.58:1,tip=underWood?.72:1;
      if(!inFurrow(xx,zz))grass.blade(xx,ground(xx,zz),zz,angle,width*blade*.78,h*tip,tint,shade);
    }
  }
  for(let i=0;i<410;i++) {
    const x=(r()-.5)*42,z=(r()-.5)*40;
    if(!dry(x,z)||farmZone(x,z)||nearHome(x,z)||pathDistance(x,z,region)<1.16) continue;
    const cluster=4+Math.floor(r()*11),tone=pick(p.flowers,r),kind=region==='highland' || r()<.22 ? 1 : 0;
    const spread=.27+r()*.42;
    for(let k=0;k<cluster;k++) {
      const a=r()*TAU,rad=r()*spread,xx=x+Math.cos(a)*rad,zz=z+Math.sin(a)*rad;
      const alpine=region==='highland'&&highlandSward(xx,zz);
      const draw=!alpine || (alpine<.68 && gatePavingDistance(xx,zz)>1.25 && k%4===0);
      const height=(.17+r()*.22)*(.68+r()*.40),lean=r(),variant=r(),turn=r()*TAU;
      const species=kind?'bell':tone===p.flowers[2]?'buttercup':tone===p.flowers[3]?'campion':'daisy';
      if(draw&&!inFurrow(xx,zz))blooms.add(xx,ground(xx,zz),zz,height,turn+lean*.4,species,variant);
    }
  }
  const sedges=bankPlants(wetBankAtlas(),pressure);
  for(let i=0;i<210;i++){
    const x=(r()-.5)*65,z=riverZ(x)+(r()>.5?-1:1)*(riverWidth(x)+.25+r()*.74);
    if(Math.abs(x-BRIDGE_X)<1.6)continue;
    placeBankClump(sedges,x,z,.43+r()*.45,r,ground);
  }
  for(let i=0;i<109;i++){
    const x=(r()-.5)*50,z=(r()-.5)*48;
    if(!dry(x,z)||landmarkClearing(region,x,z)||Math.hypot(x,z)<7.1||pathDistance(x,z,region)<1.4||nearHome(x,z))continue;
    foliageClump(s,x,ground(x,z),z,.43+r()*1.0,p,r,canopy,region);
  }
  const clearOfTrunks=(x,z,radius)=>!trees.some(t=>(t.x-x)**2+(t.z-z)**2<(t.r+radius)**2);
  for(let i=0;i<420;i++){
    const onBank=i<240,x=(r()-.5)*57;
    const z=onBank?riverZ(x)+(r()-.5)*(2*riverWidth(x)+3):(r()-.5)*53;
    if(onBridge(x,z)||farmZone(x,z)||nearHome(x,z)||landmarkClearing(region,x,z)||pathDistance(x,z,region)<1.10)continue;
    // Stones near a bed edge must leave room for both approach points along that side.
    if(!onBank && (Math.hypot(x,z)<6.8 || (Math.abs(x)<6.72 && z>-2.63 && z<6.51)))continue;
    const original=.14+r()*(onBank?.88:1.04),aspectY=.55+r()*.38,aspectZ=.65+r()*.48;
    const surface=ground(x,z),depth=onBank?Math.max(0,RIVER_Y-surface):0;
    // Gravel bars carry many small, low pebbles. Only occasional erratics
    // disturb the channel; the banks retain their exposed, larger boulders.
    const patch=.5+.27*Math.sin(x*.63+z*.34)+.23*Math.sin(z*.94-x*.27);
    const hash=Math.sin(x*17.53+z*37.21)*5431.323,rare=hash-Math.floor(hash);
    const scale=depth>.30&&rare<.90-.09*patch ? .21+.30*patch:depth>.12&&rare<.67?.53+.21*patch:1;
    const a=original*scale,b=a*aspectY*(depth>.30&&scale<.60?.79:1),c=a*aspectZ;
    const low=Math.min(surface,ground(x-a*.55,z),ground(x+a*.55,z),
      ground(x,z-c*.55),ground(x,z+c*.55));
    const y=surface-Math.min(b*.35,(surface-low)*.53),tone=pick(p.rocks,r),pitch=r()*.4,yaw=r()*TAU,tilt=r()*.22;
    if(clearOfTrunks(x,z,Math.max(a,c)*.90)){
      s.part('bankstone',x,y+b*.13,z,a,b,c,tone,pitch,yaw,tilt);
      if(onBank)waterRocks.push({x,z,y:y+b*.13,r:a,rz:c,yaw,pitch,roll:tilt,h:b*.79});
      if(a>.63)obstacles.push({x,z,r:a*.76});
    }
    if(!onBank && r()<.38){
      const px=x+a*.53,pz=z+c*.40,py=ground(px,pz);
      const smallTone=pick(p.rocks,r);
      if(clearOfTrunks(px,pz,Math.max(a*.46,c*.43)*.90))s.part('bankstone',px,py+b*.023,pz,a*.46,b*.35,c*.43,smallTone,0,.07);
    }
  }
  // A few water-washed erratics break the surface near the fast, shallow
  // reaches. Each sits on the measured bed, out of the player's walking area.
  const riffles=region==='meadow'?[[6.85,-.72,.73],[8.65,.94,.73],[.81,.67,.65],[-2.5,-1.01,.91],[-6.4,.72,.62],[14.7,-1.04,.76]]:
    [[6.1,-.70,.71],[-1.37,1.13,.72],[-7.6,-.98,.75],[13.8,.94,.67]];
  for(const [x,side,a] of riffles){
    const z=riverZ(x)+side,bedY=ground(x,z),depth=RIVER_Y-bedY;
    if(depth<.32||waterRocks.some(q=>Math.hypot(q.x-x,q.z-z)<a*.78+q.r*.54&&q.y+q.h>RIVER_Y-.08))continue;
    const b=(depth+.13)/.93,cy=bedY+b*.17,yaw=2.2*x,c=a*.79;
    const tint=region==='meadow'?(side<0?'#afa995':'#c4be9f'):'#9c9e95';
    s.part('bankstone',x,cy,z,a,b,c,tint,.04,yaw,.036);
    waterRocks.push({x,z,y:cy,r:a,rz:c,yaw,pitch:.04,roll:.036,h:b*.79});
  }
  if(region==='meadow')lowerRiverCobbles(s,waterRocks,{centre:riverZ,height:ground,level:RIVER_Y});
  for(let i=0;i<1270;i++){
    const x=(r()-.5)*40,z=(r()-.5)*36;
    if(pathDistance(x,z,region)>.79 || !dry(x,z) || nearHome(x,z))continue;
    const w=.027+r()*.085;
    s.part('rock',x,ground(x,z)+.013,z,w,.015+r()*.014,w*(.52+r()*.31),pick(['#a49476','#beaa83','#cec29f'],r),0,TAU*r());
  }
  const clover=vergeClover(group,pressure);
  cottageVerge(region,grass,turf,clover,ground,(x,z)=>pathDistance(x,z,region),p);clover.finish();
  const reedWind=sedges.finish(group,waterRocks),turfWind=turf.finish(group);
  const brush=addGardenVerge(group,region,seeded(p.seed+921),
    (x,z)=>dry(x,z)&&!farmZone(x,z)&&!nearHome(x,z)&&!(region==='highland'&&highlandSward(x,z)>.40),
    ground,(x,z)=>pathDistance(x,z,region),
    (x,z)=>Math.abs(z-riverZ(x))-riverWidth(x));
  const alpineBrush=region==='highland'?addHighlandGrass(group,ground,dry,(x,z)=>pathDistance(x,z,region)):null;
  grass.finish(group);
  return {obstacles,waterRocks,pressGrass:pressure.press,frameGroundPlants(camera){clover.frame(camera);grass.frame(camera);reedWind.frame(camera);},update(time,weather,reducedMotion) {
    pressure.tick(time);clover.wind(time,weather==='rain');
    reedWind.wind(time,weather,reducedMotion);turfWind(time,weather);brush(time,weather);alpineBrush?.(time,weather);grass.wind(time,weather,region);
  }};
}

export function addFootpathStones(group,ground,r,region) {
  const stones=new Stonework(r);
  // Embedded flags lead from the gate to the doorstep and the bridge.
  const chains=[
    cottageApproach(region),
    [[1.88,-4.22],[2.38,-4.94],[3.08,-5.82]],
    [[.16,5.84],[.59,8.27],[.87,10.74]],
  ];
  for(const chain of chains) for(let j=1;j<chain.length;j++) {
    const [ax,az]=chain[j-1],[bx,bz]=chain[j],dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz);
    const n=Math.ceil(length/.59);
    for(let k=0;k<n;k++) {
      const f=k/n,x=ax+dx*f+(r()-.5)*.18,z=az+dz*f+(r()-.5)*.18;
      const wide=.19+r()*.14;
      // Split faces are bedded into the bank. The bottom ring reaches the
      // measured soil under every edge, including the steep cottage approach.
      const thin=wide*(.61+r()*.29),turn=Math.atan2(dx,dz)+(r()-.5)*1.35;
      const cs=Math.cos(turn),sn=Math.sin(turn),y=ground(x,z);
      const slopeX=(ground(x+wide,z)-ground(x-wide,z))/(2*wide);
      const slopeZ=(ground(x,z+wide)-ground(x,z-wide))/(2*wide);
      const center=new THREE.Vector3(x,y-.072,z),crown=new THREE.Vector3(x,y+.032+r()*.018,z);
      const corners=7+Math.floor(r()*3),edge=[],top=[],buried=[];
      const tone=new THREE.Color(pick(['#c3b9a0','#c9beb1','#bdbaac','#c1bdad','#c5c1ad'],r)),uv=[r(),r()];
      for(let m=0;m<corners;m++){
        const a=TAU*(m+(r()-.5)*.52)/corners;
        const u=Math.cos(a)*wide*(.83+.24*r()),v=Math.sin(a)*thin*(.78+.24*r());
        const ox=cs*u-sn*v,oz=sn*u+cs*v,px=x+ox,pz=z+oz;
        const faceY=crown.y+(ox*slopeX+oz*slopeZ)*.80-.012-.019*r();
        top.push(new THREE.Vector3(x+.92*ox,faceY,z+.92*oz));
        edge.push(new THREE.Vector3(px,faceY-.012-r()*.014,pz));
        buried.push(new THREE.Vector3(x+.94*ox,Math.min(faceY-.042,ground(x+.94*ox,z+.94*oz)-.048),z+.94*oz));
      }
      for(let m=0;m<corners;m++){
        const next=(m+1)%corners;
        stones.face([crown,top[m],top[next]],center,tone,uv);
        stones.face([top[m],edge[m],edge[next],top[next]],center,tone,uv,.94);
        stones.face([edge[m],buried[m],buried[next],edge[next]],center,tone,uv,.75);
      }
    }
  }
  return stones.mesh(group,'오두막과 정원으로 이어지는 디딤돌',.64);
}
