import {careWindBearing,windFlowVector} from './garden-wind.js';
import * as THREE from 'three';

const side=16,spacing=1.53,count=side*side,height=9.4;
const segments=14,maxHits=96;
function noise(x,z,n){
  let k=Math.imul(x+717,374761393)+Math.imul(z+191,668265263)+Math.imul(n+53,14426951);
  k=Math.imul(k^(k>>>13),1274126177);return ((k^(k>>>16))>>>0)/4294967296;
}
function softGrain(){
  const size=16,pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const xx=(x+.5)/size*2-1,yy=(y+.5)/size*2-1;
    const r=Math.hypot(xx,yy),a=THREE.MathUtils.smoothstep(1-r,.025,.46),i=(y*size+x)*4;
    pixels[i]=pixels[i+1]=pixels[i+2]=255;pixels[i+3]=Math.round(a*255);
  }
  const map=new THREE.DataTexture(pixels,size,size);map.magFilter=map.minFilter=THREE.LinearFilter;map.needsUpdate=true;return map;
}
function particles(geo,key,n){
  const array=new Float32Array(n*3);
  geo.setAttribute(key,new THREE.BufferAttribute(array,3).setUsage(THREE.DynamicDrawUsage));return array;
}
const circle=Array.from({length:segments+1},(_,i)=>[Math.cos(i*2*Math.PI/segments),Math.sin(i*2*Math.PI/segments)]);

// Drops occupy fixed parcels of the world. Walking or turning the camera
// cannot drag the rain with it. Each measured landing starts its own splash.
// The surface callback supplies the local terrain, deck, water or roof height.
export function createPrecipitation(scene,surfaceAt){
  const rainGeo=new THREE.BufferGeometry(),snowGeo=new THREE.BufferGeometry(),ringGeo=new THREE.BufferGeometry(),sprayGeo=new THREE.BufferGeometry();
  const lines=particles(rainGeo,'position',count*2),flakes=particles(snowGeo,'position',count);
  const arcs=particles(ringGeo,'position',maxHits*segments*2),spray=particles(sprayGeo,'position',maxHits*4);
  const soft=softGrain();
  const rain=new THREE.LineSegments(rainGeo,new THREE.LineBasicMaterial({color:'#b8d3db',transparent:true,opacity:.43,depthWrite:false}));
  const snow=new THREE.Points(snowGeo,new THREE.PointsMaterial({map:soft,color:'#f0f4f0',size:.058,transparent:true,opacity:.91,depthWrite:false}));
  const rings=new THREE.LineSegments(ringGeo,new THREE.LineBasicMaterial({color:'#bdced2',transparent:true,opacity:.28,depthWrite:false}));
  const splashes=new THREE.Points(sprayGeo,new THREE.PointsMaterial({map:soft,color:'#d7e1db',size:.031,transparent:true,opacity:.69,depthWrite:false}));
  rain.name='내리는 빗줄기';snow.name='바람에 흩날리는 눈';rings.name='빗방울이 만든 물결';splashes.name='빗방울이 튀는 자리';
  for(const o of [rain,snow,rings,splashes]){o.visible=false;o.frustumCulled=false;scene.add(o);}
  snow.material.addEventListener('dispose',()=>soft.dispose());
  rings.renderOrder=5;splashes.renderOrder=5;
  const drops=Array.from({length:count},(_,i)=>({i,cx:Infinity,cz:Infinity,turn:0,flight:0,x:0,z:0,y:0,water:false}));
  const hits=Array.from({length:maxHits},()=>({age:Infinity,x:0,y:0,z:0,water:false,phase:0}));
  let mode='',nextHit=0;
  function land(d,cx,cz){
    d.cx=cx;d.cz=cz;
    d.x=(cx+.12+.76*noise(cx,cz,d.turn))*spacing;d.z=(cz+.12+.76*noise(cz,cx,d.turn+251))*spacing;
    surfaceAt(d.x,d.z,d);d.speed=8.7+noise(cx,cz,d.turn+39)*3.2;
  }
  function splash(d){
    const hit=hits[nextHit];nextHit=(nextHit+1)%maxHits;
    hit.x=d.x;hit.y=d.y;hit.z=d.z;hit.water=d.water;hit.phase=noise(d.cx,d.cz,d.turn+17)*6.28;hit.age=0;
  }
  function drawHits(dt){
    let r=0,s=0;
    for(const h of hits){
      h.age+=dt;const life=h.age/(h.water?.43:.23);
      if(life>=1)continue;
      if(h.water){
        const radius=.011+.151*life,y=h.y+.014;
        for(let j=0;j<segments;j++){
          // The vanishing ring breaks into short arcs on rough water.
          if(life>.42&&Math.cos(j*1.79+h.phase)<(life-.42)*2.2-.94)continue;
          for(let k=j;k<=j+1;k++){arcs[r++]=h.x+circle[k][0]*radius;arcs[r++]=y;arcs[r++]=h.z+circle[k][1]*radius;}
        }
      }else{
        for(let k=0;k<4;k++){
          const a=h.phase+k*1.64,travel=h.age*(.36+.12*k);
          spray[s++]=h.x+Math.cos(a)*travel;spray[s++]=h.y+.006+Math.max(0,(.72+.15*k)*h.age-4.8*h.age*h.age);
          spray[s++]=h.z+Math.sin(a)*travel;
        }
      }
    }
    ringGeo.setDrawRange(0,r/3);sprayGeo.setDrawRange(0,s/3);rings.visible=r>0;splashes.visible=s>0;
    queuePositions(ringGeo,r);queuePositions(sprayGeo,s);
  }
  function queuePositions(geometry,used){
    if(!used)return;
    const position=geometry.attributes.position;
    position.clearUpdateRanges();position.addUpdateRange(0,used);position.needsUpdate=true;
  }
  function update(dt,t,player,conditions,habitat){
    const weather=conditions.weatherId,wet=weather==='rain',frozen=weather==='snow';
    rain.visible=wet;snow.visible=frozen;
    if(!wet&&!frozen){mode='';rings.visible=splashes.visible=false;return;}
    const light=conditions.daylight??1;
    rain.material.opacity=.24+.21*light;snow.material.opacity=.69+.22*light;
    rings.material.opacity=.13+.16*light;splashes.material.opacity=.40+.29*light;
    const fresh=mode!==weather;mode=weather;
    if(fresh){for(const h of hits)h.age=Infinity;rings.visible=splashes.visible=false;}
    const ox=Math.floor(player.x/spacing)-side/2,oz=Math.floor(player.z/spacing)-side/2;
    let wx=frozen?.19:.13,wz=frozen?.075:.043;
    if(habitat&&Number.isFinite(conditions.day)&&Number.isFinite(conditions.hour)&&Number.isFinite(conditions.minute)){
      const flow=windFlowVector(careWindBearing({habitat},conditions)),slope=Math.hypot(wx,wz);
      wx=flow.x*slope;wz=flow.z*slope;
    }
    for(const d of drops){
      const i=d.i,col=i%side,row=Math.floor(i/side);
      const cx=ox+((col-ox)%side+side)%side,cz=oz+((row-oz)%side+side)%side;
      if(fresh||cx!==d.cx||cz!==d.cz){d.turn=0;land(d,cx,cz);d.flight=height*noise(cx,cz,615);}
      d.flight-=Math.max(0,dt)*d.speed*(frozen?.094:1);
      if(d.flight<=0){
        if(wet)splash(d);
        d.turn++;land(d,cx,cz);d.flight+=height;
      }
      const h=Math.max(0,d.flight),sway=frozen?Math.min(1,h/.72):0;
      const x=d.x-wx*h+sway*Math.sin(t*.69+i)*.29,z=d.z-wz*h+sway*Math.cos(t*.51+i)*.18;
      const buf=frozen?flakes:lines,ix=i*(frozen?3:6);
      buf[ix]=x;buf[ix+1]=d.y+h;buf[ix+2]=z;
      if(wet){const trail=d.speed*.019;buf[ix+3]=x-trail*wx;buf[ix+4]=d.y+h+trail;buf[ix+5]=z-trail*wz;}
    }
    (frozen?snowGeo:rainGeo).attributes.position.needsUpdate=true;
    if(wet)drawHits(Math.max(0,dt));
  }
  update.reset=()=>{mode='';for(const o of [rain,snow,rings,splashes])o.visible=false;};
  return update;
}
