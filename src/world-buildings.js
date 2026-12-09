import {gardenDaylight} from './sky-orbit.js';
import * as THREE from 'three';
import {gardenWheelbarrow,gardenRake} from './garden-wheelbarrow.js';
import {gardenProp} from './garden-props.js';
import {createPlant} from './model-crops.js';
import {scannedMaterial} from './surface-maps.js';
import {COTTAGE_YAW,cottageGround,cottageMasonry} from './cottage-steps.js';
import {cottageRainware} from './cottage-rainware.js';
import {cottageIvy} from './cottage-ivy.js';
import {cottageRoof} from './cottage-roof.js';
import {cottageFacade} from './cottage-facade.js';
import {meadowBridge} from './bridge-architecture.js';
import { pick } from './world-geometry.js';
import { BRIDGE_X, bridgeLift, riverZ, HOME, cottageFloor, terrainHeight } from './world-terrain.js';

const WOOD=['#70533c','#806248','#937452','#a2835e','#80674a'];
const BEAM='#65523b', STONE=['#929385','#aaa594','#b6ad95','#969484'];
const cabinYaw=COTTAGE_YAW;
export function insideCabin(x,z) {
  const dx=x-HOME[0], dz=z-HOME[1];
  const cx=dx*Math.cos(cabinYaw)-dz*Math.sin(cabinYaw);
  const cz=dx*Math.sin(cabinYaw)+dz*Math.cos(cabinYaw);
  return Math.abs(cx)<2.58 && Math.abs(cz)<2.1;
}

function porchHerb(parent,x,z,height,species,seed){
  gardenProp(parent,'pot',x,0,z,height,seed*.37);
  const soil=new THREE.Mesh(new THREE.CylinderGeometry(height*.518,height*.51,.032,32),scannedMaterial('soil',{relief:.51}));
  soil.position.set(x,height*.86,z);soil.receiveShadow=true;parent.add(soil);
  const herb=createPlant(species,.83,seed);herb.position.set(x,height*.88,z);herb.scale.setScalar(height*1.39);parent.add(herb);
}
const CABIN={
  meadow:{wall:'#d7c89c',plaster:'#e3d3a7',roof:['#4b6a64','#56736c','#608074','#6b8277','#5d776e'],shutter:'#6f8780',shade:'#516f69',glass:'#657b73',flowers:['#e5b297','#c87a5d','#dfbb72']},
  coast:{wall:'#d2ccaf',plaster:'#e4d8bb',roof:['#946c57','#ad7861','#b48368','#997461','#a07b65'],shutter:'#648c91',shade:'#527575',glass:'#73898b',flowers:['#ceadbf','#ddb7cd','#dbb19a']},
  highland:{wall:'#cbbca2',plaster:'#d8ceb7',roof:['#556461','#697575','#75807a','#69706a','#66766b'],shutter:'#97805d',shade:'#74694f',glass:'#627775',flowers:['#ae9bb5','#d5bcdd','#dabd78']},
};
export function addCottage(s,region,r) {
  const p=CABIN[region],floor=cottageFloor(region)+.01;
  const house=new THREE.Group();house.name='골조와 석회벽 오두막';
  house.position.set(HOME[0],floor,HOME[1]);house.rotation.y=cabinYaw;s.group.add(house);
  let facade;
  s.frame(HOME[0],floor,HOME[1],cabinYaw,()=>{
    const w=4.8,d=3.5,wall=2.35,roofH=region==='highland'?1.92:1.5;
    const zfront=d/2,ridgeY=wall+roofH+.56,eaveY=wall+.36;
    // The valley roof drains towards the stream. Its two tiled slopes are
    // visible from both banks, with the gables over the front and rear walls.
    const ridgeTurn=region==='meadow'?Math.PI/2:0,ridgeRun=ridgeTurn?d:w,gableSpan=ridgeTurn?w:d;
    const roofW=ridgeRun+.82,eaveZ=gableSpan/2+.37,pitch=Math.atan2(ridgeY-eaveY,eaveZ);
    const slope=Math.hypot(ridgeY-eaveY,eaveZ);
    cottageMasonry(house,region,r);
    facade=cottageFacade(house,s,p,r);
    for (const side of [-1,1]){
      for(const xx of [-2.31,0,2.31]) s.part('timber',xx,wall*.5+.42,side*(zfront+.017),.13,wall+.03,.13,BEAM);
      s.part('timber',0,.55,side*(zfront+.025),w+.06,.15,.14,BEAM);
      s.part('timber',0,2.53,side*(zfront+.03),w+.12,.17,.14,BEAM);
    }
    s.part('timber',0,.42,0,w+.18,.16,d+.13,'#74624b');
    s.frame(0,0,0,ridgeTurn,()=>{
      s.part('gable',0,wall+.43+roofH*.5-.05,0,ridgeRun,roofH,gableSpan,p.plaster);
      for(const side of [-1,1]){
        const xx=side*(ridgeRun/2+.02);
        s.part('timber',xx,2.54,0,.12,.16,gableSpan+.05,BEAM);
        s.part('timber',xx,3.10,0,.15,1.43,.12,BEAM);
        for(const end of [-1,1])s.beam(xx,2.63,end*(gableSpan*.5-.25),xx,3.45,end*.23,.10,BEAM,'timber');
        s.part('timber',xx+side*.045,3.18,0,.06,.58,.58,p.shade);
        for(let j=0;j<4;j++)s.part('timber',xx+side*.10,2.98+j*.12,0,.08,.042,.54,WOOD[3]);
        s.part('timber',0,(ridgeY+eaveY)/2-.095,side*eaveZ/2,roofW,.115,slope,'#5f5342',side*pitch);
        s.part('timber',0,eaveY-.025,side*eaveZ,roofW+.07,.20,.15,p.shade);
        for(const end of [-1,1]){
          s.part('timber',end*roofW*.5,(ridgeY+eaveY)/2+.07,side*eaveZ*.5,.11,.19,slope+.14,'#635e48',side*pitch);
        }
      }
    });
    const tiles=cottageRoof(house,region,roofW,ridgeY,eaveY,eaveZ,r);
    tiles.rotation.y=ridgeTurn;
    const ridgeYaw=cabinYaw+ridgeTurn,cs=Math.cos(ridgeYaw),sn=Math.sin(ridgeYaw);
    const roofRay=new THREE.Raycaster(),roofHits=[];roofRay.ray.direction.set(0,-1,0);
    house.userData.rainHeight=(x,z)=>{
      const dx=x-HOME[0],dz=z-HOME[1],along=dx*cs-dz*sn,across=dx*sn+dz*cs;
      if(Math.abs(along)>roofW*.5+.03||Math.abs(across)>eaveZ+.031)return -Infinity;
      const chimneyX=dx*Math.cos(cabinYaw)-dz*Math.sin(cabinYaw)+1.42,chimneyZ=dx*Math.sin(cabinYaw)+dz*Math.cos(cabinYaw)+.44;
      if(Math.abs(chimneyX)<.345&&Math.abs(chimneyZ)<.35)return floor+ridgeY+1.11;
      roofRay.ray.origin.set(x,floor+ridgeY+2,z);roofHits.length=0;
      const tile=roofRay.intersectObject(tiles,false,roofHits)[0];
      if(tile)return tile.point.y;
      return floor+ridgeY+(eaveY-ridgeY)*Math.abs(across)/eaveZ-.04;
    };
    cottageIvy(house,region,r);
    // Chimney stones with a dark cap and flue.
    const lowest=ridgeTurn?-2:0;
    for(let j=lowest;j<7;j++)s.part('masonry',-1.42,ridgeY-.54+j*.23,-.44,.51+((Math.abs(j)%2)*.04),.215,.56,j<0?STONE[2+j]:pick(STONE,r));
    s.part('timber',-1.42,ridgeY+1.00,-.44,.69,.19,.70,'#787c70');
    s.part('timber',-1.42,ridgeY+1.105,-.44,.40,.025,.37,'#524f43');

    const doorX=-.92;
    porchHerb(house,-1.88,2.14,.414,'lavender',107);
    porchHerb(house,1.91,2.08,.318,'strawberry',523);
    const ground=(x,z)=>cottageGround(region,x,z)-floor;
    gardenProp(house,'barrel',2.85,ground(2.85,-.70),-.70,.85,.47);
    gardenProp(house,'barrel',3.03,ground(3.03,-1.55),-1.55,.63,-.68);
    const bucket=ridgeTurn?[-eaveZ+.11,roofW/2-.80]:[-1.99,-2.02];
    gardenProp(house,'bucket',bucket[0],ground(...bucket),bucket[1],.34,.72);
    gardenProp(house,'can',1.48,0,2.18,.30,-.83,'watering_can_metal_01');
    gardenProp(house,'lantern',doorX-.73,1.57,zfront+.265,.36,.09,'wooden_lantern_01_glass');
    gardenRake(house,-2.79,ground(-2.79,.54),.54);
    const spade=gardenProp(house,'spade',-2.65,ground(-2.65,.80),.80,1.08,-.22);
    spade.rotation.z=-.17;spade.rotation.x=-.10;
    if(region==='meadow')gardenWheelbarrow(house,region);
    facade.rain=cottageRainware(house,roofW,eaveY,eaveZ,doorX-.73,ridgeTurn);
    // Firewood under the sheltered side of the cottage.
    for(let j=0;j<3;j++) for(let k=0;k<4-j;k++){
      const x=-2.65-k*.2-j*.1,y=.18+j*.19;
      s.beam(x,y,-.89,x+.02,y,-.12,.13,WOOD[(j+k)%WOOD.length]);
      s.part('round',x,y,-.107,.095,.025,.095,'#c0a273',Math.PI/2);
    }
  });
  house.updateMatrixWorld(true);
  const doorway=new THREE.Vector3(-.92,0,1.88).applyMatrix4(house.matrixWorld);
  return (dt,player,conditions)=>{
    if(!player)return;
    const dx=player.x-doorway.x,dz=player.z-doorway.z,near=dx*dx+dz*dz<2.05;
    facade.door.rotation.y=THREE.MathUtils.damp(facade.door.rotation.y,near?.84:0,4,dt);
    const dusk=1-gardenDaylight(conditions,region);
    facade.rain(dusk,conditions);
    facade.cloth.emissive.setHex(0xffb677);facade.cloth.emissiveIntensity=.18*dusk;
  };
}
export function addBridge(s,region,r) {
  const z0=riverZ(BRIDGE_X),len=7.15, w=2.45;
  if(region==='meadow'){meadowBridge(s.group,r);return;}
  if(region==='highland') { addStoneBridge(s,z0,len,w,r); return; }
  for(let i=0;i<26;i++) {
    const z=z0+((i+.5)/26-.5)*len;
    const y=bridgeLift(z);
    const ang=-Math.atan((bridgeLift(z+.05)-bridgeLift(z-.05))/.1);
    s.part('timber',BRIDGE_X+(r()-.5)*.04,y-.065,z,w+r()*.07,.13,len/26-.015,pick(WOOD.slice(1),r),ang,0,(r()-.5)*.012);
    for(const side of [-1,1]) s.part('round',BRIDGE_X+side*1.02,y+.003,z,.024,.011,.024,'#5d5c4a');
  }
  for(const side of [-1,1]) for(let i=0;i<5;i++) {
    const x=BRIDGE_X+side*1.28,z=z0+len*(i/4-.5),y=bridgeLift(z);
    s.part('limb',x,y-.35,z,.104,2.56,.102,WOOD[1],0,r()*.45);
    if(i<4) {
      const zz=z+len/4, yy=bridgeLift(zz);
      s.beam(x,y+.74,z,x,yy+.74,zz,.085,WOOD[2],'timber',.11);
      s.beam(x,y+.43,z,x,yy+.43,zz,.052,WOOD[3],'timber',.07);
    }
    if(region==='coast') s.part('round',x,y+.7,z,.138,.12,.14,'#b79f73');
  }
}
export function addWaypost(s,x,z,region,r) {
  const y=terrainHeight(region,x,z);
  s.frame(x,y,z,.48,()=>{
    s.part('timber',0,.76,0,.105,1.55,.11,BEAM,0,.12,-.035);
    s.part('timber',.11,1.27,0,.93,.22,.095,WOOD[3],0,.08,.065);
    s.part('timber',-.04,1.03,-.035,.70,.16,.09,WOOD[1],0,-.11,-.07);
    s.part('leaf',.32,1.28,.055,.10,.036,.012,'#d7c897',0,0,.26);
    s.part('leaf',.21,1.32,.055,.065,.03,.012,'#d7c897',0,0,-.55);
  });
}

export function addCottageDetails(s,region,r) {
  s.frame(HOME[0],cottageFloor(region)+.01,HOME[1],cabinYaw,()=>{
    if(region==='coast'){
      s.beam(2.78,.02,1.26,2.48,1.68,.71,.044,'#bda97e');
      s.part('leaf',2.74,.30,1.18,.16,.37,.054,'#799da0',-.38,0,.15);
      for(let i=0;i<3;i++){
        const z=-.28+i*.26;
        s.part('rock',2.67,.22,z,.18,.23,.17,i%2?'#cebd95':'#a27860');
        s.part('round',2.67,.42,z,.059,.08,.056,'#756545');
      }
    }
    if(region==='highland'){
      for(let i=0;i<4;i++){
        const x=2.84+i*.11;
        s.beam(x,.17,1.32,x+.05,.19,2.02,.12,'#8a7052');
        s.part('round',x+.05,.19,2.035,.10,.03,.11,'#c6ae80',Math.PI*.5);
      }
    }
  });
}

function addStoneBridge(s,z0,len,width,r) {
  const stone=['#919a8e','#a3a798','#b1b09e','#939e94','#a1a599'];
  const groups=14;
  for(let j=0;j<groups;j++){
    const z=z0+((j+.5)/groups-.5)*len,y=bridgeLift(z),step=len/groups;
    const tilt=-Math.atan((bridgeLift(z+.05)-bridgeLift(z-.05))/.1);
    s.part('masonry',BRIDGE_X,y-.11,z,width,.23,step+.018,'#858d83',tilt);
    const slabs=j%2===0?3:2;
    for(let n=0;n<slabs;n++)
      s.part('masonry',BRIDGE_X+((n+.5)/slabs-.5)*width,y-.032,z,width/slabs-.022,.065,step-.023,pick(stone,r),tilt);
    for(const side of [-1,1]){
      const x=BRIDGE_X+side*(width*.52);
      s.part('masonry',x,y+.14,z,.31,.29,step-.018,pick(stone,r),tilt);
      s.part('masonry',x,y+.32,z,.34,.12,step-.012,j%4===2?'#889577':'#a6a697',tilt);
      // Visible vaulted arch below the balustrade. The runoff passes under its centre.
      const t=(z-z0)/(len*.5),archHeight=-.34-1.22*Math.pow(Math.abs(t),2.9);
      const bevel=-Math.atan(-1.22*2.9*Math.pow(Math.abs(t),1.9)*Math.sign(t)/(len*.5));
      const h=y-.13-archHeight;
      s.part('masonry',x,archHeight+h*.5,z,.31,h,step+.015,pick(stone,r));
      s.part('masonry',x,archHeight,z,.38,.18,step+.039,pick(stone,r),bevel);
    }
  }
  for(const side of [-1,1]) for(const end of [-1,1]) {
    const x=BRIDGE_X+side*width*.52,z=z0+end*len*.48,y=bridgeLift(z);
    s.part('masonry',x,y+.31,z,.42,.63,.44,'#90998f');
    s.part('masonry',x,y+.65,z,.47,.10,.48,'#b4b3a1');
    s.part('rock',x,y+.78,z,.17,.14,.16,'#99a08e',0,.18);
  }
}
