import * as THREE from 'three';
import { seeded, smooth } from './world-geometry.js';
import {terrainContact} from './terrain-contact.js';
import {setIndexedNormals} from './indexed-normals.js';
import {walkingGround} from './trail-ground-finish.js';
import {addWoodedRidges} from './world-ridges.js';
import {addTrailStream} from './trail-stream.js';
import { pathDistance, trailWaterways } from './trail-world-paths.js';

const palettes={
  estuary:{start:['#81995a','#adbb76','#c6b183'],end:['#9bac81','#c9c38b','#d5c198'],bank:'#a89979',water:'#6eaaa4',sea:'#77adb3',haze:['#849e92','#a5bab0','#c0cfba']},
  pass:{start:['#708c52','#adba70','#b6a37f'],end:['#7b8b68','#acae77','#b4a98a'],bank:'#8e9285',water:'#71a39a',sea:'#83aea8',haze:['#718d88','#92a9a2','#aabeb3']},
  headland:{start:['#879e76','#bdc18b','#d4ba90'],end:['#808f72','#aeb084','#b5ad91'],bank:'#848e88',water:'#6f9f9a',sea:'#76abb3',haze:['#718e8d','#92aaaa','#adbfbd']},
};
export function landscape(spec){
  const id=spec.id,bridge=spec.bridge,bx=bridge.x;
  const {progress,creekZ,creekWidth,seaY,shore,seaDistance,coastal,onDeck}=trailWaterways(spec);
  const water=x=>id==='estuary'?seaY+.07+.015*Math.max(0,bx-x):
    id==='pass'?1.28+.047*(x-bx)+.70*smooth(6.12,6.43,x-bx):.07+.042*(x-bx)+.47*smooth(8,9.8,x-bx);
  const path=(x,z)=>pathDistance(spec.route,x,z);
  const plateau=z=>id==='estuary'?1.37-1.02*progress(z):id==='pass'?.35+7.39*progress(z):1.28+5.69*progress(z);
  const bridgeCenter=plateau(0)+({estuary:.11,pass:.056,headland:.22}[id]);
  const deck=z=>bridgeCenter+(id==='pass'?.28:id==='headland'?-.35:.07)*Math.max(0,1-(z/bridge.half)**2)-z*(id==='estuary'?.013:.052);
  const land=(x,z,trail=path(x,z))=>{
    const v=z-creekZ(x),dist=Math.abs(v),off=smooth(1.2,11.5,trail),p=progress(z);
    let h=plateau(z)+(.40*Math.sin(x*.32+z*.18)+.27*Math.cos(z*.41-x*.18)+.48*Math.cos(x*.19-z*.13))*(.15+.85*off);
    if(id==='pass')h+=off*(1.4+2.3*p)*(1+.68*Math.sin(x*.20-z*.081));
    if(id==='headland')h+=off*(1.09+1.4*p)*(.84+.69*Math.cos(x*.24+z*.14));
    if(id==='estuary')h+=off*(.30+1.05*(1-p))*(.85+.66*Math.sin(z*.14-x*.16));
    // Match each abutment to the continuous deck, independently of the noise in
    // the adjacent valley. The streambed remains physically below the boards.
    const footing=(1-smooth(1.38,3.53,Math.abs(x-bx)))*(1-smooth(.09,3.35,Math.abs(Math.abs(z)-bridge.half)));
    h=THREE.MathUtils.lerp(h,deck(Math.sign(z)*bridge.half),footing);
    const w=creekWidth(x);
    h=THREE.MathUtils.lerp(water(x)-.46-.19*Math.cos(x*.46),h,smooth(w*.76,w+1.09,dist));
    if(coastal)h=THREE.MathUtils.lerp(h,seaY-1.5,smooth(-2.0,1.95,seaDistance(x,z)));
    return h;
  };
  const groundHeight=(x,z)=>onDeck(x,z)?deck(z):land(x,z);
  const wet=(x,z)=>Math.abs(z-creekZ(x))<creekWidth(x)+.12 || (coastal && seaDistance(x,z)>-.96);
  const canWalk=(x,z)=>{
    if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(z)>32.5||Math.abs(x)>24)return false;
    if(onDeck(x,z))return true;
    if(Math.abs(z)<bridge.half-.1 && Math.abs(x-bx)<bridge.width*.5+.4)return false;
    if(wet(x,z)||path(x,z)>7.25)return false;
    return Math.abs(land(x+.2,z)-land(x-.2,z))<.38 && Math.abs(land(x,z+.2)-land(x,z-.2))<.38;
  };
  return {spec,p:palettes[id],bridge,progress,creekZ,creekWidth,seaY,shore,coastal,seaDistance,water,path,land,deck,onDeck,groundHeight,wet,canWalk};
}

function groundMesh(root,field){
  const {p,spec}=field,rnd=seeded(spec.seed+17),nx=173,nz=187,step=.65;
  const positions=[],colors=[],groundMix=[],indices=[],grassA=p.start.map(c=>new THREE.Color(c)),grassB=p.end.map(c=>new THREE.Color(c));
  const base=new THREE.Color(),bright=new THREE.Color(),path=new THREE.Color(),bank=new THREE.Color(p.bank),sand=new THREE.Color('#c5b99b');
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
    const x=(i-(nx-1)/2+(rnd()-.5)*.30)*step,z=(j-(nz-1)/2+(rnd()-.5)*.30)*step;
    const distance=field.path(x,z),h=field.land(x,z,distance),t=field.progress(z);
    const variation=.50+.14*Math.sin(.33*x-.26*z)+.15*Math.cos(.19*x+.43*z)+.12*Math.sin(.75*x+z*.16)+.09*(rnd()-.5);
    base.copy(grassA[0]).lerp(grassB[0],t);bright.copy(grassA[1]).lerp(grassB[1],t);base.lerp(bright,variation);
    const bed=Math.abs(z-field.creekZ(x))-field.creekWidth(x);
    base.lerp(bank,.86*(1-smooth(.05,1.42,bed)));
    if(spec.id!=='estuary' && distance>1.25){
      const face=(1-smooth(.97,1.78,bed))*smooth(-.94,-.28,bed);
      const strata=.50+.22*Math.sin(h*9.2+x*.27)+.12*Math.cos(x*1.19-z*.77);
      base.lerp(bright.copy(bank).multiplyScalar(.66+strata*.31),face*.83);
    }
    if(field.coastal)base.lerp(sand,.75*smooth(-4.8,.25,field.seaDistance(x,z)));
    path.copy(grassA[2]).lerp(grassB[2],t);
    const edge=distance+.13*Math.sin(x*2.4-z*.7)+.14*Math.sin(z*.94)+.10*(rnd()-.5);
    base.lerp(path,(1-smooth(.61,1.67,edge))*(.86+.10*variation));
    const salt=field.coastal?smooth(-4.6,.5,field.seaDistance(x,z)):0;
    const rock=1-smooth(-.16,1.43,bed),tread=1-smooth(.61,1.67,edge);
    groundMix.push(tread,salt,rock,spec.id==='estuary'?.36+.36*t+.21*variation:t);
    positions.push(x,h,z);colors.push(base.r,base.g,base.b);
    if(i<nx-1&&j<nz-1){
      const a=j*nx+i,b=a+1,c=a+nx,d=c+1;
      if((i+j)%2)indices.push(a,c,d,a,d,b);else indices.push(a,c,b,b,c,d);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geo.setAttribute('groundMix',new THREE.Float32BufferAttribute(groundMix,4));
  geo.setIndex(indices);setIndexedNormals(geo);geo.computeBoundingSphere();
  field.land=terrainContact(geo,nx,step,field.land,nz);
  field.groundHeight=(x,z)=>field.onDeck(x,z)?field.deck(z):field.land(x,z);
  const mat=walkingGround(spec.id);
  const mesh=new THREE.Mesh(geo,mat);mesh.name='valley-ground';mesh.receiveShadow=true;root.add(mesh);
}
function horizon(root,f){
  const estuary=f.spec.id==='estuary',high=f.spec.id==='pass';
  const options={radii:[66,88,113],height:estuary?1.04:1.28,rotate:estuary?.26:high?-.56:1.23};
  if(f.coastal)options.seaward=[estuary?1:-1,0];
  addWoodedRidges(root,estuary?'meadow':'highland',{ridge:f.p.haze},seeded(f.spec.seed+7),options);
}
export function addTrailLand(root,field){groundMesh(root,field);horizon(root,field);return addTrailStream(root,field);}
