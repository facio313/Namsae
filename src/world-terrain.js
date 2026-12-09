import {HOME,cottageFloor,cottageApproach} from './cottage-approach.js';
export {HOME,cottageFloor} from './cottage-approach.js';
import {depositedGravel} from './meadow-riffles.js';
import {addWoodedRidges} from './world-ridges.js';
import {createGardenWater} from './world-water.js';
import {YARD_PATH,yardEdge} from './pot-yard-layout.js';
import * as THREE from 'three';
import {SITES} from './homestead.js';
import {RAIN_PATH,inRainGarden} from './rain-garden-layout.js';
import {OLIVE_PATH,inOlivePlot} from './olive-terrace-layout.js';
import {POTATO_PATH,potatoPlotAt} from './potato-field-layout.js';
import {PADDY_PATH,PADDY_CISTERN,ricePlotAt,riceTerrain} from './rice-paddy-layout.js';
import { HABITATS, habitatHeight, habitatWater, siteOpen } from './world-habitats.js';
export {habitatWater} from './world-habitats.js';
import { ORCHARDS, orchardClearing } from './orchard-models-layout.js';
import {terrainMaterial} from './terrain-material.js';
import {terrainContact} from './terrain-contact.js';
import {setIndexedNormals} from './indexed-normals.js';
import {distanceToPaths} from './path-distance.js';
import { clamp, smooth } from './world-geometry.js';

export const PALETTES = {
  meadow: {
    ground:['#617f49','#7f9a56','#99af65','#aebd70'], earth:'#a08c69', path:'#b9a581',
    trees:['#3e623d','#547a43','#719347','#8aa052','#9fae58'],
    low:['#394f3b','#516d49','#687d54'], flowers:['#fff2c7','#efe8ea','#f4ca61','#cda4ab'],
    grass:['#5b793b','#7d984c','#a5ad56','#b5b76c'], rocks:['#788173','#9b9c87','#b6b5a0'],
    ridge:['#738d82','#8ea498','#aab9a2'], river:'#76a69b', sea:'#7faeb2', seed:4261,
  },
  coast: {
    ground:['#819669','#9dac75','#b6bb86','#c8c38b'], earth:'#b8a784', path:'#d6c099',
    trees:['#496c53','#678767','#7d9974','#9aac76','#b2bd84'],
    low:['#42655d','#597968','#7b9274'],flowers:['#f4e0ca','#c6b0dc','#e1adc0','#fff0bf'],
    grass:['#7c9768','#a3aa73','#c2bd80','#d0c994'],rocks:['#8b9996','#a5aea7','#c2c1ae'],
    ridge:['#729798','#93adab','#b4c8be'],river:'#72aaa9',sea:'#72a7b4',seed:7293,
  },
  highland: {
    ground:['#718663','#8f9b6a','#a4aa78','#b3ad79'],earth:'#a8997b', path:'#c0b294',
    trees:['#536f55','#6c855e','#8a985d','#b0a255','#c6af5d'],
    low:['#334f4d','#4c6860','#647c68'],flowers:['#b6b0d6','#d4c4de','#e4d998','#eee5ce'],
    grass:['#768a5a','#95a26c','#adb37a','#c5c08b'],rocks:['#7a8583','#929b96','#afb3a9'],
    ridge:['#718586','#8b9b9a','#aeb7b2'],river:'#749b99',sea:'#779c9d',seed:9371,
  },
};

export const BRIDGE_X = 3.1;
export const DOCK={x:5.5,z:-18.4,length:4.4};
export const onDock=(x,z)=>Math.abs(x-DOCK.x)<.91 && Math.abs(z-DOCK.z)<DOCK.length*.5+.14;
export function dockHeight(z) {
  const row=(DOCK.z+DOCK.length*.5-z)*14/DOCK.length;
  return -.27+.35*Math.max(0,1-Math.max(0,row)/5);
}
export const RIVER_Y = -0.7;
export const riverZ = x => -10 + Math.sin(x * 0.145 + 0.4) * 1.55 + 0.45 * Math.sin(x*0.35);
export function riverWidth(x) { return 1.6 + .28*Math.sin(.26*x+1.1); }
export function bridgeLift(z) {
  const t = clamp((z-riverZ(BRIDGE_X)+3.6)/7.2);
  return Math.sin(Math.PI*t)*.53;
}
export const onBridge = (x,z) => Math.abs(x-BRIDGE_X)<1.15 && Math.abs(z-riverZ(BRIDGE_X))<3.62;
const coastShoreZ = x => -17.3 - 2*Math.cos(.16*x);
export function isOcean(region,x,z) {
  if(region!=='coast' || z>=coastShoreZ(x)+1.8)return false;
  if(siteOpen(region,x,z))return !habitatWater(region,x,z) && terrainHeight(region,x,z)<RIVER_Y-.025;
  return z<coastShoreZ(x);
}
export function terrainHeight(region,x,z) {
  const edge = smooth(0,7,Math.max(Math.abs(x)-6.5,Math.abs(z-1.5)-4.3));
  const undulation = 0.45+0.62*Math.sin(x*.19-.8)*Math.cos(z*.16)+.26*Math.cos(.31*z+.28*x);
  const across=z-riverZ(x),d=Math.abs(across);
  let terrain = edge*undulation;
  if (region==='highland') terrain += edge * 1.5 * smooth(8,23,Math.hypot(x*.9,z)) * (.6+.4*Math.cos(z*.3));
  const overBank = smooth(riverWidth(x)-.22,riverWidth(x)+2.1,d);
  const bed=-1.42+(region==='meadow'?depositedGravel(x,across):0);
  terrain = THREE.MathUtils.lerp(bed,terrain,overBank);
  // Flat footings for the house and bridge at either bank.

  const deckY=bridgeLift(z);
  const abut=smooth(.85,2.2,Math.abs(x-BRIDGE_X));
  const bridgeEdge=smooth(2.25,3.35,Math.abs(z-riverZ(BRIDGE_X)))*(1-smooth(3.65,5.2,Math.abs(z-riverZ(BRIDGE_X))));
  terrain = THREE.MathUtils.lerp(terrain,deckY-.035,bridgeEdge*(1-abut));
  if(region==='coast') terrain = THREE.MathUtils.lerp(-1.9,terrain,smooth(-2.8,3.4,z-coastShoreZ(x)));
  terrain=habitatHeight(region,x,z,terrain);
  if(region==='meadow')terrain=riceTerrain(x,z,terrain);
  terrain*=smooth(0,1.05,Math.max(Math.abs(x)-6,-2-z,z-5));
  const dx=x-HOME[0],dz=z-HOME[1],cs=Math.cos(.32),sn=Math.sin(.32);
  const houseX=dx*cs-dz*sn,houseZ=dx*sn+dz*cs;
  const foundation=Math.max(Math.abs(houseX)-2.75,Math.abs(houseZ-.12)-2.17);
  // A narrow working terrace keeps casks and the parked handcart level.
  const service=Math.max(Math.abs(houseX-2.70)-.78,Math.abs(houseZ)-1.85);
  const limit=Math.min(foundation,service);
  return THREE.MathUtils.lerp(cottageFloor(region),terrain,smooth(-.10,1.40,limit));
}
// Large scenery has up to a 1.1m footprint; reserve the installation disk plus that radius.
export function fixtureClearing(x,z) {
  return SITES.some(({x:cx,z:cz})=>(x-cx)**2+(z-cz)**2<2.24**2);
}
export function landmarkClearing(region,x,z) {
  if(fixtureClearing(x,z)||yardEdge(x,z)<1.15)return true;
  if(siteOpen(region,x,z) || orchardClearing(region,x,z))return true;
  if(region==='meadow')return inRainGarden(x,z,1.20)||!!potatoPlotAt(x,z,1.30)||(x>-2 && x<3.35 && z>-18.25 && z<-14.75)||!!ricePlotAt(x,z,2.7)||Math.hypot(x-PADDY_CISTERN.x,z-PADDY_CISTERN.z)<3.1;
  if(region==='coast')return inOlivePlot(x,z,2.75)||Math.hypot(x-5.65,z+17.7)<3.48 || Math.hypot(x+2.24,z+16.9)<2.12;
  const dx=x+1.5,dz=z+18.7,localX=dx*Math.cos(.43)-dz*Math.sin(.43),localZ=dx*Math.sin(.43)+dz*Math.cos(.43);
  return Math.hypot(dx,dz)<3.15||(localZ<-.60&&localZ>-10.5&&Math.abs(localX)<1.70-localZ*.15);
}

export const routes=[
  [[.0,18],[.9,11],[.3,6],[0,3],[0,-.8],[-1,-3]],
  [[-1,-3],[1.1,-4.35],[BRIDGE_X,-6],[BRIDGE_X,-13.2],[2,-17],[-1,-21.7]],
  [[-6,1.9],[-3,2],[0,1.96],[3.1,1.96],[6.2,1.9],[8.7,.7],[11.6,-2.3],[15.9,-3.7]],
];
export const farmZone = (x,z) => Math.abs(x)<5.7 && z>-1.7 && z<5.45;
const biomeRoutes=Object.fromEntries(Object.entries(HABITATS).map(([region,site])=>[region,[...routes,cottageApproach(region),site.trail,ORCHARDS[region].trail,YARD_PATH]]));
biomeRoutes.coast.push(OLIVE_PATH);
biomeRoutes.meadow.push(PADDY_PATH,POTATO_PATH,RAIN_PATH);
export function routesFor(region) { return biomeRoutes[region]??routes; }
const routeDistances=new Map([routes,...Object.values(biomeRoutes)].map(paths=>[paths,distanceToPaths(paths)]));
export function pathDistance(x,z,region) {
  return routeDistances.get(routesFor(region))(x,z);
}

export function addTerrain(group,region,p,random) {
  const material=terrainMaterial(region);
  const count=151, step=.52, middle=(count-1)/2;
  const geo=new THREE.BufferGeometry();
  const positions=new Float32Array(count*count*3), colors=new Float32Array(positions.length), substrate=new Float32Array(count*count*4), index=[];
  const c=new THREE.Color(), c2=new THREE.Color(), base=p.ground.map(s=>new THREE.Color(s));
  const earth=new THREE.Color(p.earth), path=new THREE.Color(p.path);
  const rock=new THREE.Color(p.rocks[1]),sand=new THREE.Color('#d2c4a4');
  for(let j=0;j<count;j++) for(let i=0;i<count;i++) {
    const x=(i-middle+(random()-.5)*.38)*step,z=(j-middle+(random()-.5)*.38)*step;
    const y=terrainHeight(region,x,z);
    const k=(j*count+i)*3;
    positions[k]=x;positions[k+1]=y;positions[k+2]=z;
    const noise = (Math.sin(.42*x+.12*z)+Math.cos(.34*z+.16*x)+Math.sin(.95*x-.53*z))/3;
    const tint=clamp(.42+noise*.27+(random()-.5)*.13)*3;
    c.copy(base[Math.floor(tint)]).lerp(base[Math.min(3,Math.floor(tint)+1)],tint%1);
    const d=Math.abs(z-riverZ(x))-riverWidth(x);
    c.lerp(rock,.72*(1-smooth(-.48,1.15,d)));
    if(region==='coast') c.lerp(sand,(1-smooth(-1,5,z-coastShoreZ(x)))*.95);
    c2.copy(path).lerp(earth,.25+random()*.55);
    const pathBoost=1-smooth(.44,1.38,pathDistance(x,z,region)+noise*.3+(random()-.5)*.38);
    const farmBoost=(1-smooth(4.15,6.2,Math.abs(x)))*(1-smooth(2.8,4.0,Math.abs(z-1.85)))*.64;
    const yard=1-smooth(-.1,.58,yardEdge(x,z)+noise*.19);
    c.lerp(c2,Math.max(pathBoost,farmBoost,yard*.68));
    const gardenEdge=Math.max(Math.abs(x)-5.35,Math.abs(z-1.85)-3.06);
    const gardenGravel=1-smooth(-.19,.63,gardenEdge+noise*.15);
    const shore=region==='coast'?1-smooth(-1,3,z-coastShoreZ(x)):0;
    const si=(j*count+i)*4;
    substrate[si]=pathBoost*.94*(1-shore*.91);
    substrate[si+3]=Math.max(gardenGravel,yard*.9)*(1-shore*.91);
    const woodland=smooth(7.4,13.8,Math.hypot(x,z-1))*smooth(.03,.60,noise*.65+.40);
    substrate[si+1]=region==='coast'?shore:woodland*(region==='meadow'?.92:.54);
    const shoreline=(1-smooth(1.63,2.85,d))*(1-smooth(RIVER_Y+.06,RIVER_Y+.74,y));
    substrate[si+2]=Math.max(1-smooth(-.41,.86,d),shoreline);
    colors[k]=c.r;colors[k+1]=c.g;colors[k+2]=c.b;
    if(i<count-1 && j<count-1) {
      const a=j*count+i,b=a+1,dv=a+count,e=dv+1;
      if((j+i)%2) index.push(a,dv,b,b,dv,e);
      else index.push(a,dv,e,a,e,b);
    }
  }
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3));
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geo.setAttribute('substrate',new THREE.BufferAttribute(substrate,4));
  const hollows=new Float32Array(count*count);
  for(let j=2;j<count-2;j++)for(let i=2;i<count-2;i++){
    const at=j*count+i,y=positions[at*3+1];
    const left=positions[(at-2)*3+1],right=positions[(at+2)*3+1];
    const front=positions[(at-count*2)*3+1],back=positions[(at+count*2)*3+1];
    const outlet=Math.min(left,right,front,back)-y;
    const rim=(left+right+front+back)*.25-y;
    hollows[at]=smooth(-.075,.018,outlet)*smooth(-.025,.044,rim);
  }
  geo.setAttribute('hollow',new THREE.BufferAttribute(hollows,1));
  geo.setIndex(index);
  setIndexedNormals(geo);
  const land=new THREE.Mesh(geo,material);
  land.name='valley-ground';land.receiveShadow=true;group.add(land);

  addWoodedRidges(group,region,p,random);
  return terrainContact(geo,count,step,(x,z)=>terrainHeight(region,x,z));
}

export function addWater(group,region,p,random,rocks=[],trees=[],floor=(x,z)=>terrainHeight(region,x,z)) {
  return createGardenWater(group,region,p,random,{
    bridgeX:BRIDGE_X,level:RIVER_Y,centre:riverZ,width:riverWidth,height:floor,
    shore:region==='coast'?coastShoreZ:null
  },rocks,trees);
}
